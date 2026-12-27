use laravel::auth::Auth;
use laravel::cache;
use laravel::hash::{self, Password};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::time::ToSpan;
use laravel::validation::{InvalidInput, ValidRequest};
use serde::{Deserialize, Serialize};

use crate::actions::sandbox;
use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::{dashboard, security};
use crate::models::{ROLE_OWNER, Store, User};
use crate::services::crypto::sha256_hex;

const MAX_FAILED_LOGIN_ATTEMPTS: u32 = 5;
const LOGIN_LOCKOUT_SECS: i64 = 60;
const LOGIN_FAIL_WINDOW_SECS: i64 = 600;
const MAX_IP_LOGIN_FAILS: u32 = 15;
const IP_LOGIN_LOCKOUT_SECS: i64 = 120;
const MAX_IP_REGISTERS: u32 = 5;
const IP_REGISTER_WINDOW_SECS: i64 = 900;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct LoginThrottleState {
    fails: u32,
    locked_until: i64,
}

fn login_guard_key(email: &str, ip: &str) -> String {
    let normalized = format!("{}|{}", email.trim().to_ascii_lowercase(), ip.trim());
    format!("nw_login_guard_{}", sha256_hex(normalized.as_bytes()))
}

pub async fn clear_login_guard(email: &str, ip: &str) {
    let key = login_guard_key(email, ip);
    let _ = cache::forget(&key).await;
}

fn login_ip_guard_key(ip: &str) -> String {
    format!("nw_login_ip_{}", sha256_hex(ip.trim().as_bytes()))
}

fn register_ip_guard_key(ip: &str) -> String {
    format!("nw_reg_ip_{}", sha256_hex(ip.trim().as_bytes()))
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

async fn record_failed_login(guard_key: &str, ip_guard_key: &str, now_sec: i64) -> String {
    let mut state = cache::get::<LoginThrottleState>(guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if state.locked_until > 0 && state.locked_until <= now_sec {
        state = LoginThrottleState::default();
    }

    let mut ip_state = cache::get::<LoginThrottleState>(ip_guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if ip_state.locked_until > 0 && ip_state.locked_until <= now_sec {
        ip_state = LoginThrottleState::default();
    }
    ip_state.fails = ip_state.fails.saturating_add(1);
    if ip_state.fails >= MAX_IP_LOGIN_FAILS {
        ip_state.locked_until = now_sec + IP_LOGIN_LOCKOUT_SECS;
        let _ = cache::put(ip_guard_key, &ip_state, (IP_LOGIN_LOCKOUT_SECS + 120).seconds()).await;
        tracing::warn!(
            key_prefix = &ip_guard_key[..20],
            lockout_secs = IP_LOGIN_LOCKOUT_SECS,
            "Global IP login locked after repeated failures"
        );
    } else {
        let _ = cache::put(ip_guard_key, &ip_state, LOGIN_FAIL_WINDOW_SECS.seconds()).await;
    }

    state.fails = state.fails.saturating_add(1);
    if state.fails >= MAX_FAILED_LOGIN_ATTEMPTS {
        state.locked_until = now_sec + LOGIN_LOCKOUT_SECS;
        let _ = cache::put(guard_key, &state, (LOGIN_LOCKOUT_SECS + 60).seconds()).await;
        tracing::warn!(
            key_prefix = &guard_key[..27],
            lockout_secs = LOGIN_LOCKOUT_SECS,
            "Login locked after max failed attempts"
        );
        return format!(
            "Percobaan gagal mencapai batas {MAX_FAILED_LOGIN_ATTEMPTS}/{MAX_FAILED_LOGIN_ATTEMPTS}. Silakan tunggu {LOGIN_LOCKOUT_SECS} detik sebelum mencoba lagi."
        );
    }

    let remaining = MAX_FAILED_LOGIN_ATTEMPTS - state.fails;
    let _ = cache::put(guard_key, &state, LOGIN_FAIL_WINDOW_SECS.seconds()).await;
    format!("Email atau kata sandi tidak cocok. Sisa {remaining} percobaan sebelum tunggu {LOGIN_LOCKOUT_SECS} detik.")
}

pub async fn login(auth: Auth<User>, input: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let client_ip = request.ip_network();
    let guard_key = login_guard_key(&form.email, &client_ip);
    let ip_guard_key = login_ip_guard_key(&client_ip);

    // Check global per-IP lockout first to slow credential-stuffing across many email addresses.
    let ip_state = cache::get::<LoginThrottleState>(&ip_guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if ip_state.locked_until > now_sec {
        let wait_secs = ip_state.locked_until - now_sec;
        return Err(InvalidInput::new()
            .with(
                "email",
                format!("Terlalu banyak percobaan gagal dari jaringan ini. Silakan tunggu {wait_secs} detik."),
            )
            .into());
    }

    // Check per-account+IP lockout before bcrypt so repeated attempts do not flood server CPU/logs.
    let state = cache::get::<LoginThrottleState>(&guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if state.locked_until > now_sec {
        let wait_secs = state.locked_until - now_sec;
        let message = format!(
            "Terlalu banyak percobaan gagal ({MAX_FAILED_LOGIN_ATTEMPTS}/{MAX_FAILED_LOGIN_ATTEMPTS}). Silakan tunggu {wait_secs} detik sebelum mencoba lagi."
        );
        return Err(InvalidInput::new().with("email", message).into());
    }

    let user_opt = User::first_where(User::email.eq(&form.email)).await?;
    let Some(user) = user_opt else {
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec).await;
        return Err(InvalidInput::new().with("email", msg).into());
    };

    let Some(ref password_hash) = user.password else {
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec).await;
        return Err(InvalidInput::new().with("email", msg).into());
    };

    if !hash::check(form.password.as_str(), password_hash).await {
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec).await;
        return Err(InvalidInput::new().with("email", msg).into());
    }

    let _ = cache::forget(&guard_key).await;

    if user.has_two_factor() {
        security::begin_pending_two_factor_challenge(&request, user.id, form.remember)?;
        return Ok(Redirect::to("/two-factor-challenge"));
    }

    auth.login(&user).remember(form.remember).await?;
    security::notify_new_login(&user, "Email & Kata Sandi", &request).await;
    inertia::flash("toast", "Selamat datang kembali di Nusawache.")?;
    Ok(Redirect::intended(dashboard::show, ()))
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

pub async fn register(auth: Auth<User>, input: ValidRequest<RegisterInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let reg_key = register_ip_guard_key(&request.ip_network());

    let mut reg_state = cache::get::<LoginThrottleState>(&reg_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if reg_state.locked_until > now_sec {
        let wait_secs = reg_state.locked_until - now_sec;
        return Err(InvalidInput::new()
            .with(
                "email",
                format!("Terlalu banyak pendaftaran dari jaringan ini. Silakan tunggu {wait_secs} detik."),
            )
            .into());
    }
    if reg_state.locked_until > 0 && reg_state.locked_until <= now_sec {
        reg_state = LoginThrottleState::default();
    }
    reg_state.fails = reg_state.fails.saturating_add(1);
    if reg_state.fails > MAX_IP_REGISTERS {
        reg_state.locked_until = now_sec + IP_REGISTER_WINDOW_SECS;
        let _ = cache::put(&reg_key, &reg_state, (IP_REGISTER_WINDOW_SECS + 60).seconds()).await;
        return Err(InvalidInput::new()
            .with(
                "email",
                "Batas pendaftaran akun sementara tercapai untuk jaringan ini. Silakan coba lagi nanti.",
            )
            .into());
    }
    let _ = cache::put(&reg_key, &reg_state, IP_REGISTER_WINDOW_SECS.seconds()).await;

    let tax_status = if form.tax_status == "pkp_over_500m" {
        "pkp_over_500m"
    } else {
        "under_500m"
    };
    let has_exemption = tax_status == "under_500m";

    let user = create!(User {
        name: &form.name,
        email: &form.email,
        email_verified_at: None::<laravel::time::Timestamp>,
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

    let delivery = security::issue_verification_email(&user, &request)
        .await
        .unwrap_or_else(|_| "failed".into());

    auth.login(&user).await?;
    let toast = if delivery == "resend:sent" {
        format!(
            "Akun toko aktif. Cek {} untuk memverifikasi alamat email Anda.",
            user.email
        )
    } else {
        "Akun toko aktif. Buka menu Keamanan untuk memverifikasi alamat email Anda.".into()
    };
    inertia::flash("toast", toast)?;
    Ok(redirect!(dashboard::show))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();
    inertia::flash("toast", "Anda telah keluar dari Nusawache.")?;
    Ok(Redirect::to("/"))
}
