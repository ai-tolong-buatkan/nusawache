use laravel::auth::Auth;
use laravel::cache;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::ToSpan;
use laravel::validation::{InvalidInput, ValidRequest};
use serde::{Deserialize, Serialize};

use crate::actions::sandbox;
use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::dashboard;
use crate::models::{ROLE_OWNER, Store, User};
use crate::services::crypto::sha256_hex;

const MAX_FAILED_LOGIN_ATTEMPTS: u32 = 5;
const LOGIN_LOCKOUT_SECS: i64 = 60;
const LOGIN_FAIL_WINDOW_SECS: i64 = 600;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct LoginThrottleState {
    fails: u32,
    locked_until: i64,
}

fn login_guard_key(email: &str, ip: &str) -> String {
    let normalized = format!("{}|{}", email.trim().to_ascii_lowercase(), ip.trim());
    format!("nw_login_guard_{}", sha256_hex(normalized.as_bytes()))
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct RegisterInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, unique(User::email))]
    pub email: String,
    #[validate(required, min_length(8))]
    pub password: Password,
    #[validate(required, max_length(160))]
    pub entity_name: String,
    #[validate(required, max_length(32))]
    pub tax_id: String,
    #[validate(required)]
    pub tax_status: String,
    #[serde(default)]
    pub shopee: bool,
    #[serde(default)]
    pub tiktok: bool,
    #[serde(default)]
    pub tokopedia: bool,
    #[serde(default)]
    pub load_sample: bool,
}

#[laravel::auth::page(login)]
pub async fn show_login() -> Page {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    inertia::render(
        "Auth/Login",
        props! {
            googleAuthEnabled => cfg.has_google_oauth(),
        },
    )
}

pub async fn login(auth: Auth<User>, input: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let client_ip = request.ip_network();
    let guard_key = login_guard_key(&form.email, &client_ip);

    let mut state = cache::get::<LoginThrottleState>(&guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();

    // Short-circuit before bcrypt and auth logging so repeated attempts do not flood server logs.
    if state.locked_until > now_sec {
        let wait_secs = state.locked_until - now_sec;
        let message = format!(
            "Terlalu banyak percobaan gagal ({MAX_FAILED_LOGIN_ATTEMPTS}/{MAX_FAILED_LOGIN_ATTEMPTS}). Silakan tunggu {wait_secs} detik sebelum mencoba lagi."
        );
        return Err(InvalidInput::new().with("email", message).into());
    }

    if state.locked_until > 0 && state.locked_until <= now_sec {
        state = LoginThrottleState::default();
    }

    match auth
        .attempt(&form.email, &form.password)
        .remember(form.remember)
        .await
    {
        Ok(_user) => {
            let _ = cache::forget(&guard_key).await;
            inertia::flash("toast", "Selamat datang kembali di Nusawache.")?;
            Ok(Redirect::intended(dashboard::show, ()))
        }
        Err(err) => {
            if !err.is::<InvalidInput>() {
                return Err(err);
            }

            state.fails = state.fails.saturating_add(1);
            if state.fails >= MAX_FAILED_LOGIN_ATTEMPTS {
                state.locked_until = now_sec + LOGIN_LOCKOUT_SECS;
                let _ = cache::put(&guard_key, &state, (LOGIN_LOCKOUT_SECS + 60).seconds()).await;
                tracing::warn!(
                    key_prefix = &guard_key[..27],
                    lockout_secs = LOGIN_LOCKOUT_SECS,
                    "Login locked after max failed attempts"
                );
                let message = format!(
                    "Percobaan gagal mencapai batas {MAX_FAILED_LOGIN_ATTEMPTS}/{MAX_FAILED_LOGIN_ATTEMPTS}. Silakan tunggu {LOGIN_LOCKOUT_SECS} detik sebelum mencoba lagi."
                );
                return Err(InvalidInput::new().with("email", message).into());
            }

            let remaining = MAX_FAILED_LOGIN_ATTEMPTS - state.fails;
            let _ = cache::put(&guard_key, &state, LOGIN_FAIL_WINDOW_SECS.seconds()).await;
            let message = format!(
                "Email atau kata sandi tidak cocok. Sisa {remaining} percobaan sebelum tunggu {LOGIN_LOCKOUT_SECS} detik."
            );
            Err(InvalidInput::new().with("email", message).into())
        }
    }
}

pub async fn show_register() -> Page {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    inertia::render(
        "Auth/Register",
        props! {
            googleAuthEnabled => cfg.has_google_oauth(),
        },
    )
}

pub async fn register(auth: Auth<User>, Valid(form): Valid<RegisterInput>) -> laravel::Result<Redirect> {
    let tax_status = if form.tax_status == "pkp_over_500m" {
        "pkp_over_500m"
    } else {
        "under_500m"
    };
    let has_exemption = tax_status == "under_500m";

    let user = create!(User {
        name: &form.name,
        email: &form.email,
        email_verified_at: laravel::now(),
        password: &form.password,
        role: ROLE_OWNER,
        entity_name: &form.entity_name,
        npwp16: &form.tax_id,
        tax_status,
        has_exemption_letter: has_exemption,
        is_sandbox: false,
    })
    .await?;

    if form.load_sample {
        sandbox::seed_sandbox_for_user(&user, false).await?;
    } else {
        if form.shopee {
            create!(Store {
                user_id: user.id,
                name: format!("{} · Shopee", form.entity_name),
                platform: "shopee",
                shop_code: format!("SHP-{}", user.id),
                contract_fee_bps: 600,
                active: true,
            })
            .await?;
        }
        if form.tiktok {
            create!(Store {
                user_id: user.id,
                name: format!("{} · TikTok Shop", form.entity_name),
                platform: "tiktok",
                shop_code: format!("TTS-{}", user.id),
                contract_fee_bps: 650,
                active: true,
            })
            .await?;
        }
        if form.tokopedia {
            create!(Store {
                user_id: user.id,
                name: format!("{} · Tokopedia", form.entity_name),
                platform: "tokopedia",
                shop_code: format!("TKP-{}", user.id),
                contract_fee_bps: 550,
                active: true,
            })
            .await?;
        }
    }

    auth.login(&user).await?;
    inertia::flash("toast", "Akun toko Anda sudah aktif.")?;
    Ok(redirect!(dashboard::show))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();
    inertia::flash("toast", "Anda telah keluar dari Nusawache.")?;
    Ok(Redirect::to("/"))
}
