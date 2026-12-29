use laravel::auth::Auth;
use laravel::http::{IntoResponse, Next, middleware};
use laravel::inertia;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{User, user_has_permission};
use crate::services::audit;

pub const IDLE_TIMEOUT_SECS: i64 = 60 * 60;
pub const LAST_ACTIVITY_SESSION_KEY: &str = "nw_last_active_at";
const IDLE_TIMEOUT_MESSAGE: &str =
    "Sesi Anda berakhir otomatis karena tidak aktif selama 1 jam. Silakan masuk kembali.";

pub fn mark_session_activity(request: &Request) {
    if let Ok(session) = request.session() {
        session.put(LAST_ACTIVITY_SESSION_KEY, laravel::now().timestamp().as_second());
    }
}

fn idle_redirect_path(path: &str) -> Option<&'static str> {
    if path == "/admin" || (path.starts_with("/admin/") && path != "/admin/login") {
        Some("/admin/login")
    } else if matches!(
        path,
        "/dashboard"
            | "/ingest"
            | "/agent"
            | "/approvals"
            | "/analytics"
            | "/audit"
            | "/security"
            | "/billing"
            | "/logout"
            | "/sandbox/reset"
            | "/sandbox/role"
    ) || path.starts_with("/ingest/")
        || path.starts_with("/agent/")
        || path.starts_with("/approvals/")
        || path.starts_with("/analytics/")
        || path.starts_with("/audit/")
        || path.starts_with("/security/")
        || path.starts_with("/billing/")
    {
        Some("/login")
    } else {
        None
    }
}

#[middleware]
pub async fn enforce_idle_session(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        return Ok(next.run(request).await);
    };

    let session = request.session()?;
    let now_sec = laravel::now().timestamp().as_second();
    let expired_by_remember = auth.via_remember().await?;
    let last_active = session.get::<i64>(LAST_ACTIVITY_SESSION_KEY);
    let expired_by_idle = last_active.is_some_and(|ts| now_sec.saturating_sub(ts) >= IDLE_TIMEOUT_SECS);

    if expired_by_remember || expired_by_idle {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "SESSION_IDLE_TIMEOUT · Sesi dihentikan otomatis setelah 1 jam tidak aktif",
            &format!("USER-{}", user.id),
            &json!({
                "reason": if expired_by_remember { "session_expired_via_remember" } else { "idle_timeout_1h" },
                "path": request.path(),
                "ip": request.ip().to_string(),
            }),
            "Auto Logout",
        )
        .await;

        auth.logout().await?;

        if let Some(login_path) = idle_redirect_path(request.path()) {
            let is_stream = request
                .header("accept")
                .is_some_and(|v| v.contains("text/event-stream"));
            if request.header("X-Inertia").is_none() && (request.wants_json() || is_stream) {
                return Ok((
                    StatusCode::UNAUTHORIZED,
                    Json(json!({ "message": IDLE_TIMEOUT_MESSAGE })),
                )
                    .into_response());
            }
            let _ = inertia::flash("toast", IDLE_TIMEOUT_MESSAGE);
            return Ok(Redirect::to(login_path).into_response());
        }

        return Ok(next.run(request).await);
    }

    if last_active.is_none_or(|ts| now_sec.saturating_sub(ts) >= 1) {
        session.put(LAST_ACTIVITY_SESSION_KEY, now_sec);
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn ensure_active_account(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    if let Some(user) = auth.user().await?
        && let Err(reason) = user.can_sign_in()
    {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "SESSION_REVOKED · Sesi dihentikan karena akun nonaktif atau dikunci",
            &format!("USER-{}", user.id),
            &json!({
                "reason": reason,
                "path": request.path(),
                "ip": request.ip().to_string(),
            }),
            "Diblokir",
        )
        .await;

        auth.logout().await?;
        return Err(laravel::abort_with(403, reason));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_super_admin(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        if request.wants_json() {
            return Ok((
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Autentikasi Super Admin diperlukan." })),
            )
                .into_response());
        }

        return Ok(Redirect::to("/admin/login").into_response());
    };

    if let Err(reason) = user.can_sign_in() {
        auth.logout().await?;
        return Err(laravel::abort_with(403, reason));
    }

    if !user.is_super_admin() || !user_has_permission(&user, "platform.admin").await? {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "UNAUTHORIZED_ADMIN_ROUTE · Upaya akses rute Super Admin ditolak",
            request.path(),
            &json!({
                "role": user.role,
                "ip": request.ip().to_string(),
            }),
            "HTTP 403",
        )
        .await;

        return Err(laravel::abort_with(
            403,
            "Konsol Platform & Maintenance hanya dapat diakses oleh Super Admin (Pemilik Website).",
        ));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn require_permission(
    auth: Auth<User>,
    request: Request,
    next: Next,
    permission: &'static str,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        return Err(laravel::abort_with(401, "Autentikasi diperlukan."));
    };

    if let Err(reason) = user.can_sign_in() {
        auth.logout().await?;
        return Err(laravel::abort_with(403, reason));
    }

    if !user_has_permission(&user, permission).await? {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "PERMISSION_DENIED · Izin RBAC Spatie tidak terpenuhi",
            request.path(),
            &json!({
                "permission": permission,
                "role": user.role,
                "ip": request.ip().to_string(),
            }),
            "HTTP 403",
        )
        .await;

        crate::models::ensure_user_permission(&user, permission, "Tindakan ini").await?;
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn account_security_headers(request: Request, next: Next) -> Response {
    let path = request.path();
    let is_public_discovery = matches!(
        path,
        "/sitemap.xml" | "/llms.txt" | "/llms-full.txt" | "/.well-known/agent.json"
    );
    let is_sensitive = !is_public_discovery
        && (path.starts_with("/admin")
            || path.starts_with("/dashboard")
            || path.starts_with("/approvals")
            || path.starts_with("/audit")
            || path.starts_with("/security")
            || request.authenticated().await.unwrap_or(false));

    let response = next.run(request).await;

    if is_sensitive {
        response
            .with_header("cache-control", "no-store, no-cache, must-revalidate, private")
            .with_header("pragma", "no-cache")
    } else {
        response
    }
}
