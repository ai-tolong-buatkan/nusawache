use laravel::auth::social::Provider;
use laravel::auth::{Auth, Authenticated, RememberToken};
use laravel::cache;
use laravel::crypt;
use laravel::db::{col, table};
use laravel::hash::{self, Password};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::ToSpan;
use laravel::validation::{InvalidInput, ValidRequest};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::{auth as auth_handler, dashboard};
use crate::models::{EmailVerificationToken, PasswordResetToken, User};
use crate::services::crypto::sha256_hex;
use crate::services::sanitize::ThrottleState;
use crate::services::{audit, email, sanitize, totp};

pub const PENDING_2FA_USER_KEY: &str = "pending_2fa_user_id";
pub const PENDING_2FA_REMEMBER_KEY: &str = "pending_2fa_remember";
pub const PENDING_2FA_EXPIRES_KEY: &str = "pending_2fa_expires_at";
pub const PENDING_2FA_TTL_SECS: i64 = 300;
const EMAIL_VERIFY_TTL_SECS: i64 = 86_400;
const EMAIL_RESEND_COOLDOWN_SECS: i64 = 60;
const PASSWORD_RESET_TTL_SECS: i64 = 3_600;
const RESET_EMAIL_COOLDOWN_SECS: i64 = 60;
const RESET_IP_WINDOW_SECS: i64 = 900;
const MAX_RESET_IP_REQUESTS: u32 = 10;
const MAX_2FA_FAILS: u32 = 5;
const LOCKOUT_2FA_SECS: i64 = PENDING_2FA_TTL_SECS;
const MAX_REAUTH_FAILS: u32 = 5;
const LOCKOUT_REAUTH_SECS: i64 = 60;
const VERIFY_TOKEN_IP_MAX_PER_MIN: u32 = 15;
const CONFIRM_2FA_MAX_PER_MIN: u32 = 10;
const SECURITY_OTP_TTL_SECS: i64 = 600;
const SECURITY_OTP_COOLDOWN_SECS: i64 = 60;
const SECURITY_OTP_MAX_REQ_PER_15M: u32 = 5;
const SECURITY_OTP_MAX_FAILS: u32 = 5;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct EmailOtpChallenge {
    target_email: String,
    otp_hash: String,
    expires_at: i64,
    fails: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PasswordOtpChallenge {
    otp_hash: String,
    expires_at: i64,
    fails: u32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfileInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[serde(default)]
    pub entity_name: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RequestEmailChangeOtpInput {
    #[transform(lowercase)]
    #[validate(required, email, max_length(190))]
    pub new_email: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub code: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ConfirmEmailChangeOtpInput {
    #[validate(required, max_length(16))]
    pub otp: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ConfirmPasswordOtpInput {
    #[validate(required, max_length(16))]
    pub otp: String,
    #[serde(default)]
    pub current_password: String,
    #[validate(required, min_length(8))]
    pub password: Password,
    #[validate(required, min_length(8))]
    pub password_confirmation: Password,
}

fn email_otp_key(user_id: u64) -> String {
    format!("nw_email_otp_{user_id}")
}

fn password_otp_key(user_id: u64) -> String {
    format!("nw_pw_otp_{user_id}")
}

fn otp_delivery_toast(delivery: &str, target: &str) -> String {
    if email::is_sent(delivery) {
        format!("Kode OTP 6 digit telah dikirim ke {target} (berlaku 10 menit).")
    } else if delivery == "logged_local" {
        "Kode OTP dicatat secara lokal karena layanan email belum aktif.".into()
    } else {
        format!("Pengiriman email OTP belum berhasil ({delivery}). Periksa konfigurasi provider email.")
    }
}

fn clean_numeric_otp(raw: &str) -> Option<String> {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    (digits.len() == 6).then_some(digits)
}

#[laravel::input]
#[validate(authenticated)]
pub struct ConfirmTwoFactorInput {
    #[validate(required, max_length(16))]
    pub code: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ReauthActionInput {
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub code: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct TwoFactorChallengeInput {
    #[validate(required, max_length(32))]
    pub code: String,
    #[serde(default)]
    pub mode: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ForgotPasswordInput {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResetPasswordInput {
    #[validate(required, max_length(128))]
    pub token: String,
    #[validate(required, min_length(8))]
    pub password: Password,
    #[validate(required, min_length(8))]
    pub password_confirmation: Password,
}

pub async fn revoke_user_sessions(user_id: u64) {
    let _ = table("sessions").filter(col("user_id").eq(user_id)).delete().await;
}

fn challenge_throttle_key(user_id: u64) -> String {
    format!("nw_2fa_user_{user_id}")
}

fn reauth_throttle_key(user_id: u64, ip: &str) -> String {
    let raw = format!("reauth|{user_id}|{}", ip.trim());
    format!("nw_reauth_guard_{}", sha256_hex(raw.as_bytes()))
}

fn reset_ip_guard_key(ip: &str) -> String {
    format!("nw_reset_ip_{}", sha256_hex(ip.trim().as_bytes()))
}

fn reset_email_cooldown_key(email: &str) -> String {
    let normalized = email.trim().to_ascii_lowercase();
    format!("nw_reset_mail_{}", sha256_hex(normalized.as_bytes()))
}

pub async fn notify_new_login(user: &User, method: &str, request: &Request) {
    if user.is_sandbox {
        return;
    }

    let ip = request.ip_network();
    let user_agent = request
        .header("user-agent")
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(140).collect::<String>())
        .unwrap_or_else(|| "Perangkat tidak diketahui".into());
    let origin = verification_origin(request);
    let security_url = format!("{origin}/security");
    let occurred_at = laravel::now()
        .to_string()
        .chars()
        .take(19)
        .collect::<String>()
        .replace('T', " ");

    let delivery = email::send_new_login_alert_email(
        &user.email,
        &user.name,
        method,
        &ip,
        &user_agent,
        &occurred_at,
        &security_url,
    )
    .await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        "Auth Security",
        "security",
        &format!("NEW_LOGIN_ALERT · {method} · {delivery}"),
        "AUTH-LOGIN",
        &json!({ "email": user.email, "method": method, "ip": ip, "delivery": delivery }),
        if email::is_sent(&delivery) { "Terkirim" } else { "Lokal" },
    )
    .await;
}

fn verification_origin(request: &Request) -> String {
    let app_url = laravel::config().app.url.trim_end_matches('/').to_string();
    if let Some(host) = request.header("host").map(str::trim).filter(|h| !h.is_empty()) {
        let lower = host.to_ascii_lowercase();
        if lower.starts_with("localhost:") || lower.starts_with("127.0.0.1:") {
            return format!("http://{lower}");
        }
    }
    app_url
}

pub fn begin_pending_two_factor_challenge(request: &Request, user_id: u64, remember: bool) -> laravel::Result<()> {
    let session = request.session()?;
    let expires_at = laravel::now().timestamp().as_second() + PENDING_2FA_TTL_SECS;
    session.put(PENDING_2FA_USER_KEY, user_id);
    session.put(PENDING_2FA_REMEMBER_KEY, remember);
    session.put(PENDING_2FA_EXPIRES_KEY, expires_at);
    Ok(())
}

pub fn clear_pending_two_factor_challenge(request: &Request) {
    if let Ok(session) = request.session() {
        session.forget(PENDING_2FA_USER_KEY);
        session.forget(PENDING_2FA_REMEMBER_KEY);
        session.forget(PENDING_2FA_EXPIRES_KEY);
    }
}

pub async fn issue_verification_email(user: &User, request: &Request) -> laravel::Result<String> {
    EmailVerificationToken::query()
        .filter(EmailVerificationToken::user_id.eq(user.id))
        .delete()
        .await?;

    let raw_token = totp::random_hex_32()?;
    let token_hash = sha256_hex(raw_token.as_bytes());
    let expires_at = laravel::now() + EMAIL_VERIFY_TTL_SECS.seconds();

    create!(EmailVerificationToken {
        user_id: user.id,
        token_hash,
        expires_at,
    })
    .await?;

    let origin = verification_origin(request);
    let verify_url = format!("{origin}/email/verify/{raw_token}");
    let delivery = email::send_verification_email(&user.email, &user.name, &verify_url).await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        "Auth Security",
        "security",
        &format!("EMAIL_VERIFY_SENT · {delivery}"),
        "AUTH-EMAIL",
        &json!({ "email": user.email, "delivery": delivery }),
        if email::is_sent(&delivery) { "Terkirim" } else { "Lokal" },
    )
    .await;

    Ok(delivery)
}

fn recovery_hashes_of(user: &User) -> Vec<String> {
    user.two_factor_recovery_codes
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Vec<String>>(raw).ok())
        .unwrap_or_default()
}

fn decrypt_user_totp_secret(user: &User) -> Option<String> {
    let encrypted = user.two_factor_secret.as_deref()?;
    crypt::decrypt_string(encrypted).ok()
}

async fn record_reauth_failure(
    user: &User,
    guard_key: &str,
    mut state: ThrottleState,
    now_sec: i64,
    field: &'static str,
    base_msg: &str,
) -> InvalidInput {
    state.fails = state.fails.saturating_add(1);
    if state.fails >= MAX_REAUTH_FAILS {
        state.locked_until = now_sec + LOCKOUT_REAUTH_SECS;
        let _ = cache::put(guard_key, &state, (LOCKOUT_REAUTH_SECS + 60).seconds()).await;
        let _ = audit::record(
            user.owner_id(),
            "SECURITY",
            &user.name,
            "security",
            "2FA_REAUTH_LOCKED",
            "TOTP-REAUTH",
            &json!({ "email": user.email, "lockout_secs": LOCKOUT_REAUTH_SECS }),
            "Terkunci",
        )
        .await;
        return InvalidInput::new().with(
            field,
            format!(
                "Percobaan konfirmasi gagal mencapai batas {MAX_REAUTH_FAILS}/{MAX_REAUTH_FAILS}. Tunggu {LOCKOUT_REAUTH_SECS} detik sebelum mencoba lagi."
            ),
        );
    }

    let remaining = MAX_REAUTH_FAILS - state.fails;
    let _ = cache::put(guard_key, &state, 600.seconds()).await;
    InvalidInput::new().with(field, format!("{base_msg} Sisa {remaining} percobaan."))
}

async fn verify_reauth(user: &mut User, input: &ReauthActionInput, client_ip: &str) -> Result<(), InvalidInput> {
    let now_sec = laravel::now().timestamp().as_second();
    let guard_key = reauth_throttle_key(user.id, client_ip);
    let mut state = cache::get::<ThrottleState>(&guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();

    let default_field = if user.has_password() { "password" } else { "code" };
    if state.locked_until > now_sec {
        let wait = state.locked_until - now_sec;
        return Err(InvalidInput::new().with(
            default_field,
            format!(
                "Terlalu banyak percobaan konfirmasi gagal ({MAX_REAUTH_FAILS}/{MAX_REAUTH_FAILS}). Tunggu {wait} detik sebelum mencoba lagi."
            ),
        ));
    }
    if state.locked_until > 0 && state.locked_until <= now_sec {
        state = ThrottleState::default();
    }

    if user.has_password() && !input.password.is_empty() {
        let Some(ref hash_val) = user.password else {
            return Err(record_reauth_failure(
                user,
                &guard_key,
                state,
                now_sec,
                "password",
                "Kata sandi tidak ditemukan.",
            )
            .await);
        };
        if hash::check(input.password.as_str(), hash_val).await {
            let _ = cache::forget(&guard_key).await;
            return Ok(());
        }
        return Err(record_reauth_failure(
            user,
            &guard_key,
            state,
            now_sec,
            "password",
            "Kata sandi saat ini tidak cocok.",
        )
        .await);
    }

    if !input.code.trim().is_empty()
        && let Some(secret) = decrypt_user_totp_secret(user)
    {
        if let Some(step) =
            totp::verify_totp_with_replay_guard(&secret, &input.code, now_sec, user.two_factor_last_step)
        {
            if update!(*user {
                two_factor_last_step: Some(step),
            })
            .await
            .is_ok()
            {
                let _ = cache::forget(&guard_key).await;
                return Ok(());
            }
            return Err(InvalidInput::new().with("code", "Gagal memperbarui status verifikasi 2FA."));
        }
        return Err(record_reauth_failure(
            user,
            &guard_key,
            state,
            now_sec,
            "code",
            "Kode authenticator 6 digit tidak valid atau sudah dipakai.",
        )
        .await);
    }

    if user.has_password() {
        Err(InvalidInput::new().with("password", "Masukkan kata sandi saat ini atau kode 2FA 6 digit."))
    } else {
        Err(InvalidInput::new().with("code", "Masukkan kode 2FA 6 digit dari aplikasi authenticator Anda."))
    }
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let cfg = laravel::config();
    let integrations = cfg.section::<NusawacheIntegrations>();
    let resend_configured = integrations.has_email_provider();

    let two_factor_enabled = user.has_two_factor();
    let (pending_setup_secret, pending_setup_uri) = if !two_factor_enabled {
        match decrypt_user_totp_secret(&user) {
            Some(secret) => {
                let uri = totp::otpauth_uri("Nusawache", &user.email, &secret);
                (Some(secret), Some(uri))
            }
            None => (None, None),
        }
    } else {
        (None, None)
    };

    let recovery_remaining = recovery_hashes_of(&user).len();
    let now_sec = laravel::now().timestamp().as_second();
    let pending_email_otp = cache::get::<EmailOtpChallenge>(&email_otp_key(user.id))
        .await
        .ok()
        .flatten()
        .filter(|c| c.expires_at > now_sec);
    let pending_pw_otp = cache::get::<PasswordOtpChallenge>(&password_otp_key(user.id))
        .await
        .ok()
        .flatten()
        .filter(|c| c.expires_at > now_sec);
    let session_encrypted = std::env::var("SESSION_ENCRYPT")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "true" | "1" | "yes"))
        .unwrap_or(false);

    Ok(inertia::render(
        "Security/Index",
        props! {
            account => json!({
                "name": user.name,
                "entityName": user.entity_name,
                "roleLabel": user.role_label(),
                "canEditEntity": user.can_manage_team(),
                "email": user.email,
                "provider": user.provider.as_ref().map(|p| p.to_string()),
                "hasPassword": user.has_password(),
                "emailVerified": user.email_verified_at.is_some(),
                "emailVerifiedAt": user.email_verified_at.map(|t| t.to_string()),
                "twoFactorEnabled": two_factor_enabled,
                "twoFactorConfirmedAt": user.two_factor_confirmed_at.map(|t| t.to_string()),
                "recoveryCodesRemaining": recovery_remaining,
                "lastLoginAt": user.last_login_at.map(|t| t.to_string()),
                "lastLoginIp": user.last_login_ip,
                "isSandbox": user.is_sandbox,
            }),
            pendingTwoFactor => json!({
                "active": pending_setup_secret.is_some(),
                "secret": pending_setup_secret,
                "otpauthUri": pending_setup_uri,
            }),
            pendingEmailChange => json!({
                "active": pending_email_otp.is_some(),
                "targetEmailHint": pending_email_otp.as_ref().map(|c| mask_email(&c.target_email)),
                "expiresInSecs": pending_email_otp.as_ref().map(|c| (c.expires_at - now_sec).max(1)).unwrap_or(0),
            }),
            pendingPasswordOtp => json!({
                "active": pending_pw_otp.is_some(),
                "expiresInSecs": pending_pw_otp.as_ref().map(|c| (c.expires_at - now_sec).max(1)).unwrap_or(0),
            }),
            posture => json!({
                "sessionEncrypted": session_encrypted,
                "bcryptRounds": std::env::var("BCRYPT_ROUNDS").ok().and_then(|v| v.parse::<u32>().ok()).unwrap_or(12),
                "resendConfigured": resend_configured,
                "httpsEnforced": cfg.app.url.starts_with("https://"),
                "idleTimeoutMinutes": crate::http::middleware::IDLE_TIMEOUT_SECS / 60,
            }),
        },
    ))
}

pub async fn update_profile(
    Authenticated(mut user): Authenticated<User>,
    Valid(input): Valid<UpdateProfileInput>,
) -> laravel::Result<Redirect> {
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengubah profil, email, atau kata sandi.",
        ));
    }

    let next_name = input.name.trim();
    if next_name.chars().count() < 2 {
        return Err(InvalidInput::new()
            .with("name", "Nama lengkap minimal 2 karakter.")
            .into());
    }

    let next_entity = if user.can_manage_team() {
        let trimmed = input.entity_name.trim();
        if !trimmed.is_empty() && trimmed.chars().count() < 2 {
            return Err(InvalidInput::new()
                .with("entity_name", "Nama toko atau usaha minimal 2 karakter.")
                .into());
        }
        if trimmed.is_empty() {
            user.entity_name.clone()
        } else {
            trimmed.chars().take(120).collect()
        }
    } else {
        user.entity_name.clone()
    };

    update!(user {
        name: next_name.to_string(),
        entity_name: next_entity,
    })
    .await?;

    let _ = audit::record(
        user.owner_id(),
        "HUMAN",
        &user.name,
        "security",
        "PROFILE_UPDATED",
        "ACCOUNT-PROFILE",
        &json!({ "name": user.name, "entity_name": user.entity_name }),
        "Tersimpan",
    )
    .await;

    inertia::flash("toast", "Profil akun berhasil diperbarui.")?;
    Ok(Redirect::back())
}

pub async fn request_email_change_otp(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<RequestEmailChangeOtpInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengganti alamat email.",
        ));
    }
    if user.provider.is_some() && !user.has_password() {
        return Err(InvalidInput::new()
            .with(
                "new_email",
                "Atur kata sandi akun terlebih dahulu pada kartu Kata Sandi sebelum mengganti email login Google.",
            )
            .into());
    }

    let next_email = form.new_email.trim().to_ascii_lowercase();
    if next_email == user.email.trim().to_ascii_lowercase() {
        return Err(InvalidInput::new()
            .with("new_email", "Alamat email baru harus berbeda dari email saat ini.")
            .into());
    }

    let existing = User::query()
        .filter(User::email.eq(&next_email) & User::id.ne(user.id))
        .first()
        .await?;
    if existing.is_some() {
        return Err(InvalidInput::new()
            .with("new_email", "Alamat email tersebut sudah digunakan oleh akun lain.")
            .into());
    }

    let reauth = ReauthActionInput {
        password: form.password,
        code: form.code,
    };
    if let Err(err) = verify_reauth(&mut user, &reauth, &request.ip_network()).await {
        return Err(err.into());
    }

    let now_sec = laravel::now().timestamp().as_second();
    let cd_key = format!("nw_email_otp_cd_{}", user.id);
    if let Ok(Some(allowed_at)) = cache::get::<i64>(&cd_key).await
        && allowed_at > now_sec
    {
        return Err(InvalidInput::new()
            .with(
                "new_email",
                format!("Tunggu {} detik sebelum meminta kode OTP baru.", allowed_at - now_sec),
            )
            .into());
    }
    let rl_key = format!("nw_rl_email_otp_{}", user.id);
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SECURITY_OTP_MAX_REQ_PER_15M, 900).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan OTP ganti email. Tunggu {wait_secs} detik."),
        ));
    }

    let otp = totp::generate_numeric_otp_6()?;
    let challenge = EmailOtpChallenge {
        target_email: next_email.clone(),
        otp_hash: sha256_hex(otp.as_bytes()),
        expires_at: now_sec + SECURITY_OTP_TTL_SECS,
        fails: 0,
    };
    let _ = cache::put(&email_otp_key(user.id), &challenge, SECURITY_OTP_TTL_SECS.seconds()).await;
    let _ = cache::put(
        &cd_key,
        &(now_sec + SECURITY_OTP_COOLDOWN_SECS),
        SECURITY_OTP_COOLDOWN_SECS.seconds(),
    )
    .await;

    let security_url = format!("{}/security", verification_origin(&request));
    let delivery = email::send_security_otp_email(
        &next_email,
        &user.name,
        "Konfirmasi ganti alamat email",
        &otp,
        "masukkan kode OTP berikut untuk mengonfirmasi pemindahan email akun Nusawache Anda.",
        &security_url,
    )
    .await;
    let masked = mask_email(&next_email);
    let _ = email::send_security_notice_email(
        &user.email,
        &user.name,
        "Permintaan ganti email akun",
        &format!("ada permintaan untuk memindahkan email akun Nusawache Anda ke {masked}. Jika bukan Anda, segera ganti kata sandi dan periksa 2FA."),
        &security_url,
    )
    .await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "EMAIL_CHANGE_OTP_SENT",
        "ACCOUNT-EMAIL",
        &json!({ "target_hint": masked, "delivery": delivery }),
        if email::is_sent(&delivery) { "Terkirim" } else { "Lokal" },
    )
    .await;

    inertia::flash("toast", otp_delivery_toast(&delivery, &masked))?;
    Ok(Redirect::back())
}

pub async fn confirm_email_change_otp(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<ConfirmEmailChangeOtpInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengganti alamat email.",
        ));
    }

    let now_sec = laravel::now().timestamp().as_second();
    let key = email_otp_key(user.id);
    let Some(mut challenge) = cache::get::<EmailOtpChallenge>(&key).await.ok().flatten() else {
        return Err(InvalidInput::new()
            .with(
                "otp",
                "Permintaan ganti email belum ada atau sudah kedaluwarsa. Minta kode OTP baru.",
            )
            .into());
    };
    if challenge.expires_at <= now_sec {
        let _ = cache::forget(&key).await;
        return Err(InvalidInput::new()
            .with(
                "otp",
                "Kode OTP sudah kedaluwarsa (batas 10 menit). Minta kode OTP baru.",
            )
            .into());
    }

    let Some(otp) = clean_numeric_otp(&form.otp) else {
        return Err(InvalidInput::new()
            .with("otp", "Masukkan 6 digit angka kode OTP.")
            .into());
    };

    let candidate_hash = sha256_hex(otp.as_bytes());
    if !totp::constant_time_eq(candidate_hash.as_bytes(), challenge.otp_hash.as_bytes()) {
        challenge.fails = challenge.fails.saturating_add(1);
        if challenge.fails >= SECURITY_OTP_MAX_FAILS {
            let _ = cache::forget(&key).await;
            return Err(InvalidInput::new()
                .with(
                    "otp",
                    "Kode OTP salah 5/5. Permintaan dibatalkan; silakan minta kode baru.",
                )
                .into());
        }
        let rem = SECURITY_OTP_MAX_FAILS - challenge.fails;
        let ttl = (challenge.expires_at - now_sec).max(1);
        let _ = cache::put(&key, &challenge, ttl.seconds()).await;
        return Err(InvalidInput::new()
            .with("otp", format!("Kode OTP tidak cocok. Sisa {rem} percobaan."))
            .into());
    }

    let _ = cache::forget(&key).await;

    let taken = User::query()
        .filter(User::email.eq(&challenge.target_email) & User::id.ne(user.id))
        .first()
        .await?;
    if taken.is_some() {
        return Err(InvalidInput::new()
            .with("otp", "Alamat email baru tersebut sudah terdaftar pada akun lain.")
            .into());
    }

    let old_email = user.email.clone();
    let new_email = challenge.target_email;
    update!(user {
        email: new_email.clone(),
        email_verified_at: Some(laravel::now()),
        provider: None::<Provider>,
        provider_id: None::<String>,
    })
    .await?;

    EmailVerificationToken::query()
        .filter(EmailVerificationToken::user_id.eq(user.id))
        .delete()
        .await?;

    let security_url = format!("{}/security", verification_origin(&request));
    let _ = email::send_security_notice_email(
        &old_email,
        &user.name,
        "Email akun berhasil dipindahkan",
        &format!("email akun Nusawache Anda telah dipindahkan ke {}. Jika bukan Anda, segera hubungi dukungan dan amankan akun.", mask_email(&new_email)),
        &security_url,
    )
    .await;
    let _ = email::send_security_notice_email(
        &new_email,
        &user.name,
        "Alamat email baru aktif",
        "alamat email ini sekarang aktif dan terverifikasi untuk akun toko Nusawache Anda.",
        &security_url,
    )
    .await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "EMAIL_CHANGED",
        "ACCOUNT-EMAIL",
        &json!({ "old_hint": mask_email(&old_email), "new_hint": mask_email(&new_email) }),
        "Diperbarui",
    )
    .await;

    inertia::flash(
        "toast",
        format!("Alamat email akun berhasil dipindahkan ke {new_email}."),
    )?;
    Ok(Redirect::back())
}

pub async fn cancel_email_change_otp(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    let _ = cache::forget(&email_otp_key(user.id)).await;
    inertia::flash("toast", "Permintaan ganti email dibatalkan.")?;
    Ok(Redirect::back())
}

pub async fn request_password_otp(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengatur atau mengganti kata sandi.",
        ));
    }

    let now_sec = laravel::now().timestamp().as_second();
    let cd_key = format!("nw_pw_otp_cd_{}", user.id);
    if let Ok(Some(allowed_at)) = cache::get::<i64>(&cd_key).await
        && allowed_at > now_sec
    {
        return Err(InvalidInput::new()
            .with(
                "otp",
                format!("Tunggu {} detik sebelum meminta kode OTP baru.", allowed_at - now_sec),
            )
            .into());
    }
    let rl_key = format!("nw_rl_pw_otp_{}", user.id);
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SECURITY_OTP_MAX_REQ_PER_15M, 900).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan OTP kata sandi. Tunggu {wait_secs} detik."),
        ));
    }

    let otp = totp::generate_numeric_otp_6()?;
    let challenge = PasswordOtpChallenge {
        otp_hash: sha256_hex(otp.as_bytes()),
        expires_at: now_sec + SECURITY_OTP_TTL_SECS,
        fails: 0,
    };
    let _ = cache::put(&password_otp_key(user.id), &challenge, SECURITY_OTP_TTL_SECS.seconds()).await;
    let _ = cache::put(
        &cd_key,
        &(now_sec + SECURITY_OTP_COOLDOWN_SECS),
        SECURITY_OTP_COOLDOWN_SECS.seconds(),
    )
    .await;

    let security_url = format!("{}/security", verification_origin(&request));
    let purpose = if user.has_password() {
        "Konfirmasi ganti kata sandi"
    } else {
        "Konfirmasi buat kata sandi baru"
    };
    let delivery = email::send_security_otp_email(
        &user.email,
        &user.name,
        purpose,
        &otp,
        "masukkan kode OTP berikut untuk mengonfirmasi perubahan kata sandi akun Nusawache Anda.",
        &security_url,
    )
    .await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "PASSWORD_CHANGE_OTP_SENT",
        "ACCOUNT-PASSWORD",
        &json!({ "email_hint": mask_email(&user.email), "delivery": delivery }),
        if email::is_sent(&delivery) { "Terkirim" } else { "Lokal" },
    )
    .await;

    inertia::flash("toast", otp_delivery_toast(&delivery, &mask_email(&user.email)))?;
    Ok(Redirect::back())
}

pub async fn confirm_password_otp(
    auth: Auth<User>,
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<ConfirmPasswordOtpInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengatur atau mengganti kata sandi.",
        ));
    }
    if form.password.as_str() != form.password_confirmation.as_str() {
        return Err(InvalidInput::new()
            .with("password_confirmation", "Konfirmasi kata sandi baru tidak cocok.")
            .into());
    }

    let now_sec = laravel::now().timestamp().as_second();
    let key = password_otp_key(user.id);
    let Some(mut challenge) = cache::get::<PasswordOtpChallenge>(&key).await.ok().flatten() else {
        return Err(InvalidInput::new()
            .with(
                "otp",
                "Permintaan OTP kata sandi belum ada atau sudah kedaluwarsa. Kirim kode OTP terlebih dahulu.",
            )
            .into());
    };
    if challenge.expires_at <= now_sec {
        let _ = cache::forget(&key).await;
        return Err(InvalidInput::new()
            .with(
                "otp",
                "Kode OTP sudah kedaluwarsa (batas 10 menit). Minta kode OTP baru.",
            )
            .into());
    }

    if user.has_password() {
        if form.current_password.is_empty() {
            return Err(InvalidInput::new()
                .with("current_password", "Masukkan kata sandi saat ini.")
                .into());
        }
        let reauth = ReauthActionInput {
            password: form.current_password,
            code: String::new(),
        };
        if let Err(err) = verify_reauth(&mut user, &reauth, &request.ip_network()).await {
            let mapped = err
                .errors()
                .get("password")
                .and_then(|v| v.first())
                .cloned()
                .unwrap_or_else(|| "Kata sandi saat ini tidak cocok.".into());
            return Err(InvalidInput::new().with("current_password", mapped).into());
        }
    }

    let Some(otp) = clean_numeric_otp(&form.otp) else {
        return Err(InvalidInput::new()
            .with("otp", "Masukkan 6 digit angka kode OTP.")
            .into());
    };
    let candidate_hash = sha256_hex(otp.as_bytes());
    if !totp::constant_time_eq(candidate_hash.as_bytes(), challenge.otp_hash.as_bytes()) {
        challenge.fails = challenge.fails.saturating_add(1);
        if challenge.fails >= SECURITY_OTP_MAX_FAILS {
            let _ = cache::forget(&key).await;
            return Err(InvalidInput::new()
                .with(
                    "otp",
                    "Kode OTP salah 5/5. Permintaan dibatalkan; silakan minta kode baru.",
                )
                .into());
        }
        let rem = SECURITY_OTP_MAX_FAILS - challenge.fails;
        let ttl = (challenge.expires_at - now_sec).max(1);
        let _ = cache::put(&key, &challenge, ttl.seconds()).await;
        return Err(InvalidInput::new()
            .with("otp", format!("Kode OTP tidak cocok. Sisa {rem} percobaan."))
            .into());
    }

    let _ = cache::forget(&key).await;
    let new_hash = hash::make(form.password.as_str()).await?;
    let verified_at = user.email_verified_at.unwrap_or_else(|| laravel::now().into());
    update!(user {
        password: Some(new_hash),
        remember_token: None::<RememberToken>,
        email_verified_at: Some(verified_at),
    })
    .await?;

    let security_url = format!("{}/security", verification_origin(&request));
    let _ = email::send_security_notice_email(
        &user.email,
        &user.name,
        "Kata sandi akun diperbarui",
        "kata sandi akun Nusawache Anda baru saja diubah dan seluruh sesi aktif lain telah dikeluarkan.",
        &security_url,
    )
    .await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "PASSWORD_CHANGED",
        "ACCOUNT-PASSWORD",
        &json!({ "email_hint": mask_email(&user.email) }),
        "Diperbarui",
    )
    .await;

    revoke_user_sessions(user.id).await;
    let _ = auth.logout().await;
    inertia::flash(
        "toast",
        "Kata sandi berhasil diperbarui. Silakan masuk ulang dengan kata sandi baru Anda.",
    )?;
    Ok(redirect!(auth_handler::show_login).with(
        "status",
        "Kata sandi berhasil diperbarui. Silakan masuk ulang dengan kata sandi baru Anda.",
    ))
}

pub async fn cancel_password_otp(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    let _ = cache::forget(&password_otp_key(user.id)).await;
    inertia::flash("toast", "Permintaan OTP kata sandi dibatalkan.")?;
    Ok(Redirect::back())
}

pub async fn revoke_all_sessions(
    auth: Auth<User>,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    if user.is_sandbox {
        return Err(laravel::abort_with(
            422,
            "Akun Sandbox bersama tidak dapat mengeluarkan sesi pengguna lain.",
        ));
    }

    revoke_user_sessions(user.id).await;
    let _ = auth.logout().await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "SESSIONS_REVOKED_ALL",
        "ACCOUNT-SESSION",
        &json!({ "email_hint": mask_email(&user.email) }),
        "Dihentikan",
    )
    .await;

    inertia::flash("toast", "Seluruh sesi aktif telah dikeluarkan. Silakan masuk kembali.")?;
    Ok(redirect!(auth_handler::show_login)
        .with("status", "Seluruh sesi aktif telah dikeluarkan. Silakan masuk kembali."))
}

pub async fn begin_two_factor(Authenticated(mut user): Authenticated<User>) -> laravel::Result<Redirect> {
    if user.has_two_factor() {
        return Err(laravel::abort_with(422, "2FA sudah aktif pada akun ini."));
    }

    let secret = totp::generate_secret_base32()?;
    let encrypted = crypt::encrypt_string(&secret)
        .map_err(|_| laravel::abort_with(500, "Gagal mengenkripsi rahasia 2FA dengan APP_KEY."))?;

    update!(user {
        two_factor_secret: Some(encrypted),
        two_factor_recovery_codes: None::<String>,
        two_factor_confirmed_at: None::<laravel::time::Timestamp>,
        two_factor_last_step: None::<i64>,
    })
    .await?;

    inertia::flash(
        "toast",
        "Pindai kode QR di aplikasi authenticator lalu konfirmasi 6 digit kode.",
    )?;
    Ok(Redirect::back())
}

pub async fn cancel_two_factor_setup(Authenticated(mut user): Authenticated<User>) -> laravel::Result<Redirect> {
    if user.has_two_factor() {
        return Err(laravel::abort_with(422, "2FA sudah aktif. Gunakan tombol nonaktifkan."));
    }
    update!(user {
        two_factor_secret: None::<String>,
        two_factor_recovery_codes: None::<String>,
        two_factor_confirmed_at: None::<laravel::time::Timestamp>,
        two_factor_last_step: None::<i64>,
    })
    .await?;
    inertia::flash("toast", "Persiapan 2FA dibatalkan.")?;
    Ok(Redirect::back())
}

pub async fn confirm_two_factor(
    Authenticated(mut user): Authenticated<User>,
    Valid(input): Valid<ConfirmTwoFactorInput>,
) -> laravel::Result<Redirect> {
    if user.has_two_factor() {
        return Err(laravel::abort_with(422, "2FA sudah dikonfirmasi sebelumnya."));
    }
    let rl_key = format!("nw_rl_2fa_confirm_{}", user.id);
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, CONFIRM_2FA_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak percobaan konfirmasi 2FA. Tunggu {wait_secs} detik."),
        ));
    }
    let Some(secret) = decrypt_user_totp_secret(&user) else {
        return Err(InvalidInput::new()
            .with("code", "Klik Aktifkan 2FA terlebih dahulu untuk membuat kode QR.")
            .into());
    };

    let now_sec = laravel::now().timestamp().as_second();
    let Some(step) = totp::verify_totp_with_replay_guard(&secret, &input.code, now_sec, user.two_factor_last_step)
    else {
        return Err(InvalidInput::new()
            .with(
                "code",
                "Kode 6 digit tidak cocok. Pastikan jam perangkat Anda otomatis.",
            )
            .into());
    };

    let (plain_codes, hashed_codes) = totp::generate_recovery_codes()?;
    let hashed_json = serde_json::to_string(&hashed_codes)
        .map_err(|_| laravel::abort_with(500, "Gagal menyimpan kode pemulihan."))?;

    update!(user {
        two_factor_confirmed_at: Some(laravel::now()),
        two_factor_recovery_codes: Some(hashed_json),
        two_factor_last_step: Some(step),
    })
    .await?;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "2FA_ENABLED",
        "TOTP-RFC6238",
        &json!({ "email": user.email }),
        "Aktif",
    )
    .await;

    inertia::flash("recovery_codes", plain_codes)?;
    inertia::flash(
        "toast",
        "2FA aktif. Simpan 8 kode pemulihan sekali pakai Anda di tempat aman.",
    )?;
    Ok(Redirect::back())
}

pub async fn regenerate_recovery_codes(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<ReauthActionInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if !user.has_two_factor() {
        return Err(laravel::abort_with(422, "Aktifkan 2FA terlebih dahulu."));
    }
    if let Err(err) = verify_reauth(&mut user, &form, &request.ip_network()).await {
        return Err(err.into());
    }

    let (plain_codes, hashed_codes) = totp::generate_recovery_codes()?;
    let hashed_json = serde_json::to_string(&hashed_codes)
        .map_err(|_| laravel::abort_with(500, "Gagal menyimpan kode pemulihan baru."))?;

    update!(user {
        two_factor_recovery_codes: Some(hashed_json),
    })
    .await?;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "2FA_RECOVERY_REGENERATED",
        "TOTP-RFC6238",
        &json!({ "email": user.email }),
        "Diperbarui",
    )
    .await;

    inertia::flash("recovery_codes", plain_codes)?;
    inertia::flash("toast", "8 kode pemulihan baru dibuat. Kode lama tidak lagi berlaku.")?;
    Ok(Redirect::back())
}

pub async fn disable_two_factor(
    Authenticated(mut user): Authenticated<User>,
    input: ValidRequest<ReauthActionInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    if !user.has_two_factor() {
        return Err(laravel::abort_with(422, "2FA belum aktif pada akun ini."));
    }
    if let Err(err) = verify_reauth(&mut user, &form, &request.ip_network()).await {
        return Err(err.into());
    }

    update!(user {
        two_factor_secret: None::<String>,
        two_factor_recovery_codes: None::<String>,
        two_factor_confirmed_at: None::<laravel::time::Timestamp>,
        two_factor_last_step: None::<i64>,
    })
    .await?;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "2FA_DISABLED",
        "TOTP-RFC6238",
        &json!({ "email": user.email }),
        "Nonaktif",
    )
    .await;

    inertia::flash("toast", "2FA berhasil dinonaktifkan pada akun Anda.")?;
    Ok(Redirect::back())
}

pub async fn resend_verification(
    Authenticated(user): Authenticated<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    if user.email_verified_at.is_some() {
        inertia::flash("toast", "Email Anda sudah terverifikasi.")?;
        return Ok(Redirect::back());
    }

    let cooldown_key = format!("nw_verify_resend_{}", user.id);
    if let Ok(Some(locked_until)) = cache::get::<i64>(&cooldown_key).await {
        let now_sec = laravel::now().timestamp().as_second();
        if locked_until > now_sec {
            let wait = locked_until - now_sec;
            return Err(InvalidInput::new()
                .with(
                    "email",
                    format!("Tunggu {wait} detik sebelum mengirim ulang email verifikasi."),
                )
                .into());
        }
    }

    let next_allowed = laravel::now().timestamp().as_second() + EMAIL_RESEND_COOLDOWN_SECS;
    let _ = cache::put(&cooldown_key, &next_allowed, EMAIL_RESEND_COOLDOWN_SECS.seconds()).await;

    let delivery = issue_verification_email(&user, &request).await?;
    if email::is_sent(&delivery) {
        inertia::flash("toast", format!("Tautan verifikasi dikirim ke {}.", user.email))?;
    } else if delivery == "logged_local" {
        inertia::flash(
            "toast",
            "Tautan verifikasi dicatat secara lokal karena layanan email belum aktif.",
        )?;
    } else {
        inertia::flash(
            "toast",
            format!("Pengiriman email verifikasi belum berhasil ({delivery}). Periksa konfigurasi provider email."),
        )?;
    }

    Ok(Redirect::back())
}

pub async fn verify_email(Params(token): Params<String>, request: Request) -> laravel::Result<Redirect> {
    let rl_key = format!("nw_rl_verify_ip_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, VERIFY_TOKEN_IP_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak percobaan verifikasi email. Tunggu {wait_secs} detik."),
        ));
    }

    let trimmed = token.trim();
    if trimmed.len() < 32 {
        inertia::flash("toast", "Tautan verifikasi email tidak valid.")?;
        return Ok(redirect!(auth_handler::show_login));
    }

    let is_signed_in = request.user::<User>().await.ok().flatten().is_some();
    let token_hash = sha256_hex(trimmed.as_bytes());
    let Some(record) = EmailVerificationToken::first_where(EmailVerificationToken::token_hash.eq(&token_hash)).await?
    else {
        inertia::flash("toast", "Tautan verifikasi sudah dipakai atau tidak ditemukan.")?;
        return Ok(if is_signed_in {
            Redirect::to("/security")
        } else {
            redirect!(auth_handler::show_login)
        });
    };

    if record.expires_at <= laravel::now().into() {
        EmailVerificationToken::query()
            .filter(EmailVerificationToken::id.eq(record.id))
            .delete()
            .await?;
        inertia::flash("toast", "Tautan verifikasi sudah kedaluwarsa. Silakan kirim ulang.")?;
        return Ok(if is_signed_in {
            Redirect::to("/security")
        } else {
            redirect!(auth_handler::show_login)
        });
    }

    let consumed = EmailVerificationToken::query()
        .filter(EmailVerificationToken::id.eq(record.id))
        .delete()
        .await?;
    if consumed == 0 {
        inertia::flash("toast", "Tautan verifikasi sudah dipakai atau tidak ditemukan.")?;
        return Ok(if is_signed_in {
            Redirect::to("/security")
        } else {
            redirect!(auth_handler::show_login)
        });
    }

    if let Some(mut user) = User::first_where(User::id.eq(record.user_id)).await? {
        update!(user {
            email_verified_at: Some(laravel::now()),
        })
        .await?;

        EmailVerificationToken::query()
            .filter(EmailVerificationToken::user_id.eq(user.id))
            .delete()
            .await?;

        let _ = audit::record(
            user.owner_id(),
            "SECURITY",
            &user.name,
            "security",
            "EMAIL_VERIFIED",
            "AUTH-EMAIL",
            &json!({ "email": user.email }),
            "Terverifikasi",
        )
        .await;
    }

    inertia::flash("toast", "Alamat email Anda berhasil diverifikasi.")?;
    Ok(if is_signed_in {
        Redirect::to("/security")
    } else {
        redirect!(auth_handler::show_login).with("status", "Email berhasil diverifikasi. Silakan masuk.")
    })
}

pub async fn show_two_factor_challenge(request: Request) -> laravel::Result<Response> {
    let now_sec = laravel::now().timestamp().as_second();
    let session = request.session()?;
    let user_id = session.get::<u64>(PENDING_2FA_USER_KEY);
    let expires_at = session.get::<i64>(PENDING_2FA_EXPIRES_KEY).unwrap_or(0);

    let Some(uid) = user_id else {
        return Ok(redirect!(auth_handler::show_login).into_response());
    };
    if expires_at <= now_sec {
        clear_pending_two_factor_challenge(&request);
        inertia::flash("toast", "Sesi verifikasi 2FA kedaluwarsa. Silakan masuk ulang.")?;
        return Ok(redirect!(auth_handler::show_login).into_response());
    }

    let Some(user) = User::first_where(User::id.eq(uid)).await? else {
        clear_pending_two_factor_challenge(&request);
        return Ok(redirect!(auth_handler::show_login).into_response());
    };

    let page: Page = inertia::render(
        "Auth/TwoFactorChallenge",
        props! {
            emailHint => mask_email(&user.email),
            expiresInSeconds => (expires_at - now_sec).max(1),
        },
    );
    Ok(page.into_response())
}

fn mask_email(email: &str) -> String {
    let Some((local, domain)) = email.split_once('@') else {
        return "***".into();
    };
    let head: String = local.chars().take(2).collect();
    format!("{head}***@{domain}")
}

pub async fn verify_two_factor_challenge(
    auth: Auth<User>,
    input: ValidRequest<TwoFactorChallengeInput>,
) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let session = request.session()?;

    let Some(user_id) = session.get::<u64>(PENDING_2FA_USER_KEY) else {
        return Ok(redirect!(auth_handler::show_login).with("status", "Silakan masuk kembali."));
    };
    let expires_at = session.get::<i64>(PENDING_2FA_EXPIRES_KEY).unwrap_or(0);
    if expires_at <= now_sec {
        clear_pending_two_factor_challenge(&request);
        return Ok(redirect!(auth_handler::show_login).with("status", "Sesi 2FA berakhir. Silakan masuk ulang."));
    }
    let remember = session.get::<bool>(PENDING_2FA_REMEMBER_KEY).unwrap_or(false);

    let guard_key = challenge_throttle_key(user_id);
    let mut state = cache::get::<ThrottleState>(&guard_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();

    if state.locked_until > now_sec {
        let wait = state.locked_until - now_sec;
        return Err(InvalidInput::new()
            .with(
                "code",
                format!("Terlalu banyak kode 2FA salah ({MAX_2FA_FAILS}/{MAX_2FA_FAILS}). Tunggu {wait} detik."),
            )
            .into());
    }
    if state.locked_until > 0 && state.locked_until <= now_sec {
        state = ThrottleState::default();
    }

    let Some(mut user) = User::first_where(User::id.eq(user_id)).await? else {
        clear_pending_two_factor_challenge(&request);
        return Ok(redirect!(auth_handler::show_login));
    };

    let use_recovery = form.mode == "recovery";
    let passed = if use_recovery {
        let hashes = recovery_hashes_of(&user);
        if let Some(remaining) = totp::consume_recovery_code(&form.code, &hashes) {
            let next_json = serde_json::to_string(&remaining)
                .map_err(|_| laravel::abort_with(500, "Gagal memperbarui kode pemulihan."))?;
            update!(user {
                two_factor_recovery_codes: Some(next_json),
            })
            .await?;
            let _ = audit::record(
                user.owner_id(),
                "SECURITY",
                &user.name,
                "security",
                "2FA_RECOVERY_USED",
                "TOTP-RECOVERY",
                &json!({ "remaining": remaining.len() }),
                "Digunakan",
            )
            .await;
            true
        } else {
            false
        }
    } else if let Some(secret) = decrypt_user_totp_secret(&user) {
        if let Some(step) = totp::verify_totp_with_replay_guard(&secret, &form.code, now_sec, user.two_factor_last_step)
        {
            update!(user {
                two_factor_last_step: Some(step),
            })
            .await?;
            true
        } else {
            false
        }
    } else {
        false
    };

    if !passed {
        state.fails = state.fails.saturating_add(1);
        if state.fails >= MAX_2FA_FAILS {
            state.locked_until = now_sec + LOCKOUT_2FA_SECS;
            let _ = cache::put(&guard_key, &state, (LOCKOUT_2FA_SECS + 60).seconds()).await;
            clear_pending_two_factor_challenge(&request);
            return Err(InvalidInput::new()
                .with(
                    "code",
                    format!(
                        "Kode 2FA salah {MAX_2FA_FAILS}/{MAX_2FA_FAILS}. Sesi verifikasi direset; tunggu {LOCKOUT_2FA_SECS} detik lalu masuk ulang."
                    ),
                )
                .into());
        }
        let remaining = MAX_2FA_FAILS - state.fails;
        let _ = cache::put(&guard_key, &state, 600.seconds()).await;
        let msg = if use_recovery {
            format!("Kode pemulihan tidak cocok atau sudah dipakai. Sisa {remaining} percobaan.")
        } else {
            format!("Kode 6 digit tidak valid atau sudah digunakan. Sisa {remaining} percobaan.")
        };
        return Err(InvalidInput::new().with("code", msg).into());
    }

    let _ = cache::forget(&guard_key).await;
    clear_pending_two_factor_challenge(&request);
    let is_super_admin = user.is_super_admin();
    auth_handler::finalize_authenticated_login(&auth, &request, &mut user, remember, is_super_admin).await?;
    notify_new_login(
        &user,
        if use_recovery {
            "Kode Pemulihan 2FA"
        } else {
            "Authenticator 2FA"
        },
        &request,
    )
    .await;
    inertia::flash(
        "toast",
        if use_recovery {
            "Berhasil masuk dengan kode pemulihan. Segera buat kode baru jika tersisa sedikit."
        } else {
            "Verifikasi 2FA berhasil. Selamat datang kembali di Nusawache."
        },
    )?;
    if user.is_super_admin() {
        return Ok(Redirect::intended(crate::http::handlers::super_admin::index, ()));
    }
    Ok(Redirect::intended(dashboard::show, ()))
}

pub async fn cancel_two_factor_challenge(inertia: Inertia, request: Request) -> laravel::Result<Redirect> {
    clear_pending_two_factor_challenge(&request);
    inertia.clear_history();
    Ok(redirect!(auth_handler::show_login))
}

pub async fn show_forgot_password() -> Page {
    inertia::render("Auth/ForgotPassword", props! {})
}

pub async fn send_reset_link(input: ValidRequest<ForgotPasswordInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let now_sec = laravel::now().timestamp().as_second();
    let ip_key = reset_ip_guard_key(&request.ip_network());

    let mut ip_state = cache::get::<ThrottleState>(&ip_key)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();
    if ip_state.locked_until > now_sec {
        let wait = ip_state.locked_until - now_sec;
        return Err(InvalidInput::new()
            .with(
                "email",
                format!("Terlalu banyak permintaan reset dari jaringan ini. Silakan tunggu {wait} detik."),
            )
            .into());
    }
    if ip_state.locked_until > 0 && ip_state.locked_until <= now_sec {
        ip_state = ThrottleState::default();
    }
    ip_state.fails = ip_state.fails.saturating_add(1);
    if ip_state.fails > MAX_RESET_IP_REQUESTS {
        ip_state.locked_until = now_sec + RESET_IP_WINDOW_SECS;
        let _ = cache::put(&ip_key, &ip_state, (RESET_IP_WINDOW_SECS + 60).seconds()).await;
        return Err(InvalidInput::new()
            .with(
                "email",
                "Batas permintaan atur ulang kata sandi sementara tercapai untuk jaringan ini. Coba lagi nanti.",
            )
            .into());
    }
    let _ = cache::put(&ip_key, &ip_state, RESET_IP_WINDOW_SECS.seconds()).await;

    let neutral_status = "Jika email tersebut terdaftar, tautan atur ulang kata sandi telah dikirim. Periksa kotak masuk atau folder spam Anda.";

    let cooldown_key = reset_email_cooldown_key(&form.email);
    if let Ok(Some(next_allowed)) = cache::get::<i64>(&cooldown_key).await
        && next_allowed > now_sec
    {
        return Ok(Redirect::back().with("status", neutral_status));
    }
    let _ = cache::put(
        &cooldown_key,
        &(now_sec + RESET_EMAIL_COOLDOWN_SECS),
        RESET_EMAIL_COOLDOWN_SECS.seconds(),
    )
    .await;

    if let Some(user) = User::first_where(User::email.eq(&form.email)).await?
        && !user.is_sandbox
    {
        PasswordResetToken::query()
            .filter(PasswordResetToken::user_id.eq(user.id))
            .delete()
            .await?;

        let raw_token = totp::random_hex_32()?;
        let token_hash = sha256_hex(raw_token.as_bytes());
        let expires_at = laravel::now() + PASSWORD_RESET_TTL_SECS.seconds();

        create!(PasswordResetToken {
            user_id: user.id,
            token_hash,
            expires_at,
        })
        .await?;

        let origin = verification_origin(&request);
        let reset_url = format!("{origin}/reset-password/{raw_token}");
        let delivery = email::send_password_reset_email(&user.email, &user.name, &reset_url).await;

        let _ = audit::record(
            user.owner_id(),
            "SECURITY",
            "Auth Security",
            "security",
            &format!("PASSWORD_RESET_REQUESTED · {delivery}"),
            "AUTH-RESET",
            &json!({ "email": user.email, "delivery": delivery }),
            if email::is_sent(&delivery) { "Terkirim" } else { "Lokal" },
        )
        .await;
    }

    Ok(Redirect::back().with("status", neutral_status))
}

pub async fn show_reset_password(Params(token): Params<String>) -> laravel::Result<Page> {
    let trimmed = token.trim().to_string();
    let mut valid_token = false;
    let mut email_hint: Option<String> = None;

    if trimmed.len() >= 32 {
        let token_hash = sha256_hex(trimmed.as_bytes());
        if let Some(record) = PasswordResetToken::first_where(PasswordResetToken::token_hash.eq(&token_hash)).await? {
            if record.expires_at > laravel::now().into() {
                valid_token = true;
                if let Some(user) = User::first_where(User::id.eq(record.user_id)).await? {
                    email_hint = Some(mask_email(&user.email));
                }
            } else {
                PasswordResetToken::query()
                    .filter(PasswordResetToken::id.eq(record.id))
                    .delete()
                    .await?;
            }
        }
    }

    Ok(inertia::render(
        "Auth/ResetPassword",
        props! {
            token => trimmed,
            validToken => valid_token,
            emailHint => email_hint,
        },
    ))
}

pub async fn reset_password(input: ValidRequest<ResetPasswordInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let rl_key = format!("nw_rl_pwreset_ip_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, VERIFY_TOKEN_IP_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak percobaan atur ulang kata sandi. Tunggu {wait_secs} detik."),
        ));
    }
    if form.password.as_str() != form.password_confirmation.as_str() {
        return Err(InvalidInput::new()
            .with("password_confirmation", "Konfirmasi kata sandi tidak cocok.")
            .into());
    }

    let trimmed = form.token.trim();
    if trimmed.len() < 32 {
        return Err(InvalidInput::new()
            .with("token", "Tautan atur ulang kata sandi tidak valid.")
            .into());
    }

    let token_hash = sha256_hex(trimmed.as_bytes());
    let Some(record) = PasswordResetToken::first_where(PasswordResetToken::token_hash.eq(&token_hash)).await? else {
        return Err(InvalidInput::new()
            .with(
                "token",
                "Tautan reset sudah dipakai atau tidak ditemukan. Silakan minta tautan baru.",
            )
            .into());
    };

    if record.expires_at <= laravel::now().into() {
        PasswordResetToken::query()
            .filter(PasswordResetToken::id.eq(record.id))
            .delete()
            .await?;
        return Err(InvalidInput::new()
            .with(
                "token",
                "Tautan reset sudah kedaluwarsa (batas 60 menit). Silakan minta tautan baru.",
            )
            .into());
    }

    let Some(mut user) = User::first_where(User::id.eq(record.user_id)).await? else {
        PasswordResetToken::query()
            .filter(PasswordResetToken::id.eq(record.id))
            .delete()
            .await?;
        return Err(InvalidInput::new()
            .with("token", "Akun terkait tautan reset tidak ditemukan.")
            .into());
    };

    let consumed = PasswordResetToken::query()
        .filter(PasswordResetToken::id.eq(record.id))
        .delete()
        .await?;
    if consumed == 0 {
        return Err(InvalidInput::new()
            .with(
                "token",
                "Tautan reset sudah dipakai atau tidak ditemukan. Silakan minta tautan baru.",
            )
            .into());
    }

    let new_hash = hash::make(form.password.as_str()).await?;
    let verified_at = user.email_verified_at.unwrap_or_else(|| laravel::now().into());

    update!(user {
        password: Some(new_hash),
        remember_token: None::<RememberToken>,
        email_verified_at: Some(verified_at),
    })
    .await?;

    PasswordResetToken::query()
        .filter(PasswordResetToken::user_id.eq(user.id))
        .delete()
        .await?;

    auth_handler::clear_login_guard(&user.email, &request.ip_network()).await;
    revoke_user_sessions(user.id).await;

    let _ = audit::record(
        user.owner_id(),
        "SECURITY",
        &user.name,
        "security",
        "PASSWORD_RESET_COMPLETED",
        "AUTH-RESET",
        &json!({ "email": user.email }),
        "Diperbarui",
    )
    .await;

    inertia::flash(
        "toast",
        "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.",
    )?;
    Ok(redirect!(auth_handler::show_login).with(
        "status",
        "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.",
    ))
}
