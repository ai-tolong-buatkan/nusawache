use laravel::auth::Auth;
use laravel::cache;
use laravel::hash::{self, Password};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::{Timestamp, ToSpan};
use laravel::validation::{InvalidInput, ValidRequest, invalid};
use serde_json::json;

use crate::actions::platform_settings::get_site_server_settings;
use crate::actions::sandbox;
use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::{dashboard, security};
use crate::models::{ModelHasRole, PLAN_FREE, ROLE_OWNER, Store, User, sync_user_role_pivot};
use crate::services::audit;
use crate::services::crypto::sha256_hex;
use crate::services::sanitize::ThrottleState;

const MAX_FAILED_LOGIN_ATTEMPTS: u32 = 5;
const LOGIN_LOCKOUT_SECS: i64 = 60;
const LOGIN_FAIL_WINDOW_SECS: i64 = 600;
const MAX_IP_LOGIN_FAILS: u32 = 15;
const IP_LOGIN_LOCKOUT_SECS: i64 = 120;
const MAX_IP_REGISTERS: u32 = 5;
const IP_REGISTER_WINDOW_SECS: i64 = 900;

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
    #[validate(max_length(24))]
    pub intended_plan: Option<String>,
}

#[laravel::auth::page(login)]
pub async fn show_login() -> Page {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let site_cfg = get_site_server_settings().await;
    let seed_shortcuts = if app_cfg.app.env.is_local() {
        json!([
            {
                "label": "Owner · Toko Fesyen Nusantara",
                "email": "keuangan@fesyen-nusantara.id",
                "password": "password123",
            }
        ])
    } else {
        json!([])
    };

    inertia::render(
        "Auth/Login",
        props! {
            googleAuthEnabled => cfg.has_google_oauth() && site_cfg.google_oauth_enabled,
            seedShortcuts => seed_shortcuts,
        },
    )
}

async fn record_failed_login(guard_key: &str, ip_guard_key: &str, now_sec: i64, max_attempts: u32) -> String {
    let mut state = cache::get::<ThrottleState>(guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if state.locked_until > 0 && state.locked_until <= now_sec {
        state = ThrottleState::default();
    }

    let mut ip_state = cache::get::<ThrottleState>(ip_guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if ip_state.locked_until > 0 && ip_state.locked_until <= now_sec {
        ip_state = ThrottleState::default();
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
    if state.fails >= max_attempts {
        state.locked_until = now_sec + LOGIN_LOCKOUT_SECS;
        let _ = cache::put(guard_key, &state, (LOGIN_LOCKOUT_SECS + 60).seconds()).await;
        tracing::warn!(
            key_prefix = &guard_key[..27],
            lockout_secs = LOGIN_LOCKOUT_SECS,
            "Login locked after max failed attempts"
        );
        return format!(
            "Percobaan gagal mencapai batas {max_attempts}/{max_attempts}. Silakan tunggu {LOGIN_LOCKOUT_SECS} detik sebelum mencoba lagi."
        );
    }

    let remaining = max_attempts.saturating_sub(state.fails);
    let _ = cache::put(guard_key, &state, LOGIN_FAIL_WINDOW_SECS.seconds()).await;
    format!("Email atau kata sandi tidak cocok. Sisa {remaining} percobaan sebelum tunggu {LOGIN_LOCKOUT_SECS} detik.")
}

async fn increment_db_failed_attempts(
    account: &mut User,
    client_ip: &str,
    max_attempts: i32,
    lockout_minutes: i64,
) -> laravel::Result<()> {
    let attempts = account.failed_login_attempts + 1;
    if attempts >= max_attempts {
        let lock_until = laravel::now().plus(lockout_minutes.minutes()).timestamp();
        update!(account {
            failed_login_attempts: attempts,
            locked_until: Some(lock_until),
        })
        .await?;

        let _ = audit::record(
            account.id,
            "SECURITY",
            &account.name,
            "security",
            &format!("ACCOUNT_LOCKED · Akun dikunci {lockout_minutes} menit setelah {max_attempts} percobaan gagal"),
            &format!("USER-{}", account.id),
            &json!({ "attempts": attempts, "ip": client_ip }),
            "Terkunci",
        )
        .await;
    } else {
        update!(account {
            failed_login_attempts: attempts,
        })
        .await?;
    }
    Ok(())
}

pub enum AuthSecurityOutcome {
    LoggedIn(Box<User>),
    TwoFactorRequired,
}

pub(crate) async fn finalize_authenticated_login(
    auth: &Auth<User>,
    request: &Request,
    user: &mut User,
    remember: bool,
    from_admin_portal: bool,
) -> laravel::Result<()> {
    let client_ip = request.ip().to_string();
    let now_ts = laravel::now().timestamp();
    update!(user {
        failed_login_attempts: 0,
        locked_until: None::<Timestamp>,
        last_login_at: Some(now_ts),
        last_login_ip: Some(client_ip.clone()),
    })
    .await?;

    let has_pivot = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user.id))
        .count()
        .await?
        > 0;
    if !has_pivot {
        sync_user_role_pivot(user.id, &user.role).await?;
    }

    auth.login(user).remember(remember).await?;
    crate::http::middleware::mark_session_activity(request);

    let _ = audit::record(
        user.id,
        if user.is_super_admin() { "SUPER_ADMIN" } else { "AUTH" },
        &user.name,
        "security",
        if from_admin_portal || user.is_super_admin() {
            "SUPER_ADMIN_LOGIN · Autentikasi Super Admin berhasil"
        } else {
            "USER_LOGIN · Autentikasi akun UMKM berhasil"
        },
        &format!("USER-{}", user.id),
        &json!({ "ip": client_ip, "role": user.role }),
        "Sukses",
    )
    .await;

    Ok(())
}

pub async fn login(auth: Auth<User>, input: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let client_ip = request.ip_network();
    let raw_ip = request.ip().to_string();
    let guard_key = login_guard_key(&form.email, &client_ip);
    let ip_guard_key = login_ip_guard_key(&client_ip);

    // Check global per-IP lockout first to slow credential-stuffing across many email addresses.
    let ip_state = cache::get::<ThrottleState>(&ip_guard_key)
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

    let site_cfg = get_site_server_settings().await;
    let max_attempts = u32::try_from(site_cfg.login_max_attempts.clamp(3, 15)).unwrap_or(MAX_FAILED_LOGIN_ATTEMPTS);
    let lockout_mins = i64::from(site_cfg.login_lockout_minutes.clamp(1, 120));

    // Check per-account+IP lockout before bcrypt so repeated attempts do not flood server CPU/logs.
    let state = cache::get::<ThrottleState>(&guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if state.locked_until > now_sec {
        let wait_secs = state.locked_until - now_sec;
        let message = format!(
            "Terlalu banyak percobaan gagal ({max_attempts}/{max_attempts}). Silakan tunggu {wait_secs} detik sebelum mencoba lagi."
        );
        return Err(InvalidInput::new().with("email", message).into());
    }

    let user_opt = User::first_where(User::email.eq(&form.email)).await?;
    let Some(mut user) = user_opt else {
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec, max_attempts).await;
        return Err(InvalidInput::new().with("email", msg).into());
    };

    if let Err(reason) = user.can_sign_in() {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "LOGIN_BLOCKED · Upaya masuk pada akun nonaktif/terkunci",
            &format!("USER-{}", user.id),
            &json!({ "reason": reason, "ip": raw_ip }),
            "Ditolak",
        )
        .await;
        return Err(InvalidInput::new().with("email", reason).into());
    }

    let Some(ref password_hash) = user.password else {
        increment_db_failed_attempts(&mut user, &raw_ip, max_attempts as i32, lockout_mins).await?;
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec, max_attempts).await;
        return Err(InvalidInput::new().with("email", msg).into());
    };

    if !hash::check(form.password.as_str(), password_hash).await {
        increment_db_failed_attempts(&mut user, &raw_ip, max_attempts as i32, lockout_mins).await?;
        let msg = record_failed_login(&guard_key, &ip_guard_key, now_sec, max_attempts).await;
        return Err(InvalidInput::new().with("email", msg).into());
    }

    let _ = cache::forget(&guard_key).await;

    if user.has_two_factor() {
        security::begin_pending_two_factor_challenge(&request, user.id, form.remember)?;
        return Ok(Redirect::to("/two-factor-challenge"));
    }

    finalize_authenticated_login(&auth, &request, &mut user, form.remember, false).await?;
    security::notify_new_login(&user, "Email & Kata Sandi", &request).await;

    if user.is_super_admin() {
        inertia::flash("toast", "Selamat datang kembali di Konsol Super Admin Nusawache.")?;
        return Ok(Redirect::intended(crate::http::handlers::super_admin::index, ()));
    }

    inertia::flash("toast", "Selamat datang kembali di Nusawache.")?;
    Ok(Redirect::intended(dashboard::show, ()))
}

pub async fn authenticate_with_security(
    auth: &Auth<User>,
    request: &Request,
    email: &str,
    password: &Password,
    remember: bool,
    super_admin_only: bool,
) -> laravel::Result<AuthSecurityOutcome> {
    let normalized_email = email.trim().to_lowercase();
    let client_ip = request.ip().to_string();
    let ip_network = request.ip_network();
    let now_sec = laravel::now().timestamp().as_second();
    let guard_key = login_guard_key(&normalized_email, &ip_network);
    let ip_guard_key = login_ip_guard_key(&ip_network);

    let ip_state = cache::get::<ThrottleState>(&ip_guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if ip_state.locked_until > now_sec {
        let wait_secs = ip_state.locked_until - now_sec;
        invalid!(
            email => format!("Terlalu banyak percobaan gagal dari jaringan ini. Silakan tunggu {wait_secs} detik.")
        );
    }

    let existing = User::query().filter(User::email.eq(&normalized_email)).first().await?;

    if let Some(ref account) = existing
        && let Err(reason) = account.can_sign_in()
    {
        let _ = audit::record(
            account.id,
            "SECURITY",
            &account.name,
            "security",
            "LOGIN_BLOCKED · Upaya masuk pada akun nonaktif/terkunci",
            &format!("USER-{}", account.id),
            &json!({ "reason": reason, "ip": client_ip }),
            "Ditolak",
        )
        .await;

        invalid!(email => reason);
    }

    let site_cfg = get_site_server_settings().await;
    let max_attempts_i32 = site_cfg.login_max_attempts.clamp(3, 15);
    let max_attempts_u32 = u32::try_from(max_attempts_i32).unwrap_or(MAX_FAILED_LOGIN_ATTEMPTS);
    let lockout_mins = i64::from(site_cfg.login_lockout_minutes.clamp(1, 120));

    let Some(mut user) = existing else {
        let _ = record_failed_login(&guard_key, &ip_guard_key, now_sec, max_attempts_u32).await;
        invalid!(email => "Email atau kata sandi tidak sesuai dengan catatan kami.");
    };

    let valid_password = match user.password {
        Some(ref password_hash) => hash::check(password.as_str(), password_hash).await,
        None => false,
    };

    if !valid_password {
        increment_db_failed_attempts(&mut user, &client_ip, max_attempts_i32, lockout_mins).await?;
        let _ = record_failed_login(&guard_key, &ip_guard_key, now_sec, max_attempts_u32).await;
        invalid!(email => "Email atau kata sandi tidak sesuai dengan catatan kami.");
    }

    if super_admin_only && !user.is_super_admin() {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "ADMIN_PORTAL_DENIED · Akun non-Super Admin mencoba masuk lewat /admin/login",
            &format!("USER-{}", user.id),
            &json!({ "role": user.role, "ip": client_ip }),
            "Ditolak",
        )
        .await;

        invalid!(email => "Portal ini khusus Super Admin pemilik platform. Gunakan /login untuk akun UMKM.");
    }

    if let Err(reason) = user.can_sign_in() {
        invalid!(email => reason);
    }

    let _ = cache::forget(&guard_key).await;

    if user.has_two_factor() {
        security::begin_pending_two_factor_challenge(request, user.id, remember)?;
        return Ok(AuthSecurityOutcome::TwoFactorRequired);
    }

    finalize_authenticated_login(auth, request, &mut user, remember, super_admin_only).await?;

    Ok(AuthSecurityOutcome::LoggedIn(Box::new(user)))
}

pub async fn show_register() -> Page {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let site_cfg = get_site_server_settings().await;
    inertia::render(
        "Auth/Register",
        props! {
            googleAuthEnabled => cfg.has_google_oauth() && site_cfg.google_oauth_enabled,
            registrationEnabled => site_cfg.registration_enabled,
        },
    )
}

pub async fn register(auth: Auth<User>, input: ValidRequest<RegisterInput>) -> laravel::Result<Redirect> {
    let site_cfg = get_site_server_settings().await;
    if !site_cfg.registration_enabled {
        return Err(laravel::abort_with(
            403,
            "Pendaftaran akun baru sementara ditutup oleh Super Admin. Hubungi administrator platform.",
        ));
    }
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let reg_key = register_ip_guard_key(&request.ip_network());

    let mut reg_state = cache::get::<ThrottleState>(&reg_key)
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
        reg_state = ThrottleState::default();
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

    let normalized_intended = form
        .intended_plan
        .as_deref()
        .map(str::trim)
        .map(str::to_ascii_lowercase);

    let user = create!(User {
        name: &form.name,
        email: &form.email,
        email_verified_at: None::<laravel::time::Timestamp>,
        password: &form.password,
        role: ROLE_OWNER,
        plan_tier: PLAN_FREE,
        entity_name: &form.entity_name,
        npwp16: &form.tax_id,
        tax_status,
        has_exemption_letter: has_exemption,
        is_sandbox: false,
        is_active: true,
        failed_login_attempts: 0,
    })
    .await?;

    sync_user_role_pivot(user.id, ROLE_OWNER).await?;

    if form.load_sample {
        sandbox::seed_sandbox_for_user(&user, false).await?;
    } else {
        // Free plan starts with 1 primary marketplace store; additional stores unlock after upgrading to Plus/Pro.
        let primary_store = if form.shopee {
            Some(("Shopee", "shopee", "SHP", 600))
        } else if form.tiktok {
            Some(("TikTok Shop", "tiktok", "TTS", 650))
        } else if form.tokopedia {
            Some(("Tokopedia", "tokopedia", "TKP", 550))
        } else {
            Some(("Shopee", "shopee", "SHP", 600))
        };

        if let Some((label, platform, prefix, fee_bps)) = primary_store {
            create!(Store {
                user_id: user.id,
                name: format!("{} · {label}", form.entity_name),
                platform,
                shop_code: format!("{prefix}-{}", user.id),
                contract_fee_bps: fee_bps,
                active: true,
            })
            .await?;
        }
    }

    let delivery = security::issue_verification_email(&user, &request)
        .await
        .unwrap_or_else(|_| "failed".into());

    auth.login(&user).await?;
    crate::http::middleware::mark_session_activity(&request);
    let toast = if crate::services::email::is_sent(&delivery) {
        format!(
            "Akun toko aktif. Cek {} untuk memverifikasi alamat email Anda.",
            user.email
        )
    } else {
        "Akun toko aktif. Buka menu Keamanan untuk memverifikasi alamat email Anda.".into()
    };
    inertia::flash("toast", toast)?;
    if let Some(plan) = normalized_intended
        .as_deref()
        .filter(|plan| matches!(*plan, "plus" | "pro"))
    {
        return Ok(Redirect::to(format!("/billing?plan={plan}")));
    }
    Ok(redirect!(dashboard::show))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();
    inertia::flash("toast", "Anda telah keluar dari Nusawache.")?;
    Ok(Redirect::to("/"))
}
