use laravel::auth::Auth;
use laravel::http::{IntoResponse, Next, middleware};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{User, user_has_permission, user_has_role};
use crate::services::audit;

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
pub async fn require_role(
    auth: Auth<User>,
    request: Request,
    next: Next,
    expected_role: &'static str,
) -> laravel::Result<Response> {
    let Some(user) = auth.user().await? else {
        return Err(laravel::abort_with(401, "Autentikasi diperlukan."));
    };

    if let Err(reason) = user.can_sign_in() {
        auth.logout().await?;
        return Err(laravel::abort_with(403, reason));
    }

    if !user_has_role(&user, expected_role).await? {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "ROLE_MISMATCH · Middleware Spatie RBAC menolak peran tidak sesuai",
            request.path(),
            &json!({
                "expected_role": expected_role,
                "actual_role": user.role,
                "ip": request.ip().to_string(),
            }),
            "HTTP 403",
        )
        .await;

        return Err(laravel::abort_with(
            403,
            "Peran akun Anda tidak memenuhi otorisasi rute ini.",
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

        return Err(laravel::abort_with(
            403,
            format!("Izin RBAC `{permission}` diperlukan untuk tindakan ini."),
        ));
    }

    Ok(next.run(request).await)
}

#[middleware]
pub async fn account_security_headers(request: Request, next: Next) -> Response {
    let is_sensitive = request.path().starts_with("/admin")
        || request.path().starts_with("/dashboard")
        || request.path().starts_with("/approvals")
        || request.path().starts_with("/audit")
        || request.authenticated().await.unwrap_or(false);

    let response = next.run(request).await;
    let response = response
        .with_header("x-frame-options", "DENY")
        .with_header("referrer-policy", "strict-origin-when-cross-origin");

    if is_sensitive {
        response
            .with_header("cache-control", "no-store, no-cache, must-revalidate, private")
            .with_header("pragma", "no-cache")
    } else {
        response
    }
}
