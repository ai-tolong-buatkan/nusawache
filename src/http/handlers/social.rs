use laravel::auth::Auth;
use laravel::auth::social::{self, Provider};
use laravel::config::social::{Credentials, Social};
use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::actions::platform_settings::get_site_server_settings;
use crate::http::handlers::{auth as auth_handler, dashboard, security};
use crate::models::{PLAN_FREE, ROLE_OWNER, User, sync_user_role_pivot};
use crate::services::{audit, sanitize};

pub async fn redirect(Params(provider): Params<Provider>, request: Request) -> laravel::Result<Redirect> {
    if provider != Provider::GOOGLE {
        return Err(laravel::abort_with(404, "Penyedia login tidak tersedia."));
    }
    if !get_site_server_settings().await.google_oauth_enabled {
        return Err(laravel::abort_with(
            403,
            "Login menggunakan Google OAuth dinonaktifkan sementara oleh Super Admin.",
        ));
    }

    let mut flow = social::provider(provider).with([("prompt", "select_account")]);
    if let Some(creds) = credentials_for_request(&request) {
        flow = flow.client(creds);
    }

    flow.redirect()
}

pub async fn callback(
    Params(provider): Params<Provider>,
    auth: Auth<User>,
    request: Request,
) -> laravel::Result<Redirect> {
    if provider != Provider::GOOGLE {
        return Err(laravel::abort_with(404, "Penyedia login tidak tersedia."));
    }
    if !get_site_server_settings().await.google_oauth_enabled {
        return Err(laravel::abort_with(
            403,
            "Login menggunakan Google OAuth dinonaktifkan sementara oleh Super Admin.",
        ));
    }

    let mut flow = social::provider(provider);
    if let Some(creds) = credentials_for_request(&request) {
        flow = flow.client(creds);
    }

    let profile = match flow.user().await {
        Ok(profile) => profile,
        Err(social::Error::Denied) => {
            inertia::flash("toast", "Login dengan Google dibatalkan.")?;
            return Ok(redirect!(auth_handler::show_login).with("status", "Login dengan Google dibatalkan."));
        }
        Err(error) => return Err(error.into()),
    };

    let Some(mut user) = find_or_create_user(&profile).await? else {
        inertia::flash("toast", "Email Google Anda belum terverifikasi.")?;
        return Ok(redirect!(auth_handler::show_login).with(
            "status",
            "Kami tidak dapat memverifikasi alamat email dari akun Google Anda.",
        ));
    };

    if let Err(reason) = user.can_sign_in() {
        inertia::flash("toast", reason.clone())?;
        return Ok(redirect!(auth_handler::show_login).with("status", reason));
    }

    if user.has_two_factor() {
        security::begin_pending_two_factor_challenge(&request, user.id, false)?;
        return Ok(Redirect::to("/two-factor-challenge"));
    }

    let now_ts = laravel::now().timestamp();
    let client_ip = request.ip().to_string();
    update!(user {
        failed_login_attempts: 0,
        locked_until: None::<laravel::time::Timestamp>,
        last_login_at: Some(now_ts),
        last_login_ip: Some(client_ip.clone()),
    })
    .await?;
    sync_user_role_pivot(user.id, &user.role).await?;

    auth.login(&user).remember(false).await?;
    crate::http::middleware::mark_session_activity(&request);
    let _ = audit::record(
        user.id,
        "AUTH",
        &user.name,
        "security",
        "GOOGLE_OAUTH_LOGIN · Masuk dengan Google OAuth berhasil",
        &format!("USER-{}", user.id),
        &serde_json::json!({ "ip": client_ip, "role": user.role }),
        "Sukses",
    )
    .await;
    security::notify_new_login(&user, "Google OAuth", &request).await;
    inertia::flash("toast", format!("Selamat datang di Nusawache, {}!", user.name))?;

    Ok(Redirect::intended(dashboard::show, ()))
}

fn credentials_for_request(request: &Request) -> Option<Credentials> {
    let app_cfg = laravel::config();
    let base = app_cfg.section::<Social>().client("google")?.clone();

    let host_header = request.header("host").map(str::trim).filter(|value| !value.is_empty());

    let redirect = if let Some(explicit) = base
        .redirect
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(explicit.to_string())
    } else {
        host_header.and_then(|host| allowed_redirect_for_host(host, &app_cfg.app.url))
    };

    Some(Credentials {
        client_id: base.client_id,
        client_secret: base.client_secret,
        redirect,
    })
}

fn allowed_redirect_for_host(host: &str, app_url: &str) -> Option<String> {
    let lower = host.to_ascii_lowercase();
    if matches!(lower.as_str(), "localhost:8000" | "127.0.0.1:8000") {
        return Some(format!("http://{lower}/auth/google/callback"));
    }

    if let Some(rest) = app_url.strip_prefix("https://") {
        let app_host = rest.split('/').next().unwrap_or_default().to_ascii_lowercase();
        if lower == app_host {
            return Some(format!("https://{lower}/auth/google/callback"));
        }
    }

    if let Some(rest) = app_url.strip_prefix("http://") {
        let app_host = rest.split('/').next().unwrap_or_default().to_ascii_lowercase();
        if lower == app_host {
            return Some(format!("http://{lower}/auth/google/callback"));
        }
    }

    None
}

async fn find_or_create_user(profile: &social::User) -> laravel::Result<Option<User>> {
    let safe_avatar = profile
        .avatar
        .as_deref()
        .filter(|url| sanitize::is_safe_https_url(url))
        .map(str::to_string);

    if let Some(mut linked) =
        User::first_where(User::provider.eq(&profile.provider) & User::provider_id.eq(&profile.id)).await?
    {
        if safe_avatar.is_some() && linked.avatar_url != safe_avatar {
            update!(linked {
                avatar_url: safe_avatar.clone(),
            })
            .await?;
        }
        return Ok(Some(linked));
    }

    let Some(email) = profile.verified_email().map(str::to_lowercase) else {
        return Ok(None);
    };

    if let Some(mut user) = User::first_where(User::email.eq(&email)).await? {
        if user.email_verified_at.is_none() {
            update!(user {
                password: None::<laravel::hash::PasswordHash>,
                remember_token: None::<laravel::auth::RememberToken>,
                email_verified_at: laravel::now(),
            })
            .await?;
            security::revoke_user_sessions(user.id).await;
        }

        if user.provider.is_none() {
            update!(user {
                provider: &profile.provider,
                provider_id: &profile.id,
                avatar_url: safe_avatar.clone(),
            })
            .await?;
        }

        return Ok(Some(user));
    }

    let display_name = profile
        .name
        .as_deref()
        .map(|name| sanitize::clean_single_line(name, 120))
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| email.clone());

    let entity_name = format!("Toko {display_name}").chars().take(150).collect::<String>();

    let user = create!(User {
        name: display_name,
        email: &email,
        email_verified_at: laravel::now(),
        provider: &profile.provider,
        provider_id: &profile.id,
        avatar_url: safe_avatar,
        role: ROLE_OWNER,
        plan_tier: PLAN_FREE,
        entity_name,
        npwp16: "",
        tax_status: "under_500m",
        has_exemption_letter: false,
        is_sandbox: false,
        is_active: true,
        failed_login_attempts: 0,
    })
    .await?;

    sync_user_role_pivot(user.id, ROLE_OWNER).await?;

    Ok(Some(user))
}
