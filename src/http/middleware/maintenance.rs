use laravel::http::{IntoResponse, Next, middleware};
use laravel::inertia::props;
use laravel::prelude::*;
use serde_json::json;

use crate::actions::platform_settings::{
    DEFAULT_MAINTENANCE_MESSAGE, PublicMaintenanceSnapshot, get_maintenance_config, get_site_server_settings,
    save_maintenance_config,
};
use crate::models::User;
use crate::services::totp::constant_time_eq;

pub const MAINTENANCE_BYPASS_COOKIE: &str = "nw_maintenance_bypass";

pub type MaintenanceState = PublicMaintenanceSnapshot;

pub async fn get_maintenance_state() -> PublicMaintenanceSnapshot {
    let cfg = get_maintenance_config().await;
    let site_cfg = get_site_server_settings().await;
    let now_sec = laravel::now().timestamp().as_second();
    cfg.to_public_snapshot(now_sec, false, site_cfg.normalized_timezone())
}

pub async fn get_maintenance_state_for_request(request: &Request) -> PublicMaintenanceSnapshot {
    let cfg = get_maintenance_config().await;
    let site_cfg = get_site_server_settings().await;
    let now_sec = laravel::now().timestamp().as_second();
    let bypass_active = is_request_bypass_cookie_valid(request, &cfg.bypass_digest());
    cfg.to_public_snapshot(now_sec, bypass_active, site_cfg.normalized_timezone())
}

pub async fn set_maintenance_state(
    enabled: bool,
    message: Option<String>,
    updated_by: Option<String>,
) -> laravel::Result<PublicMaintenanceSnapshot> {
    let mut cfg = get_maintenance_config().await;
    cfg.enabled = enabled;
    cfg.message = message
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .unwrap_or(DEFAULT_MAINTENANCE_MESSAGE)
        .to_string();

    if !enabled {
        cfg.auto_enable = false;
    }

    let saved = save_maintenance_config(cfg, updated_by.as_deref()).await?;
    let site_cfg = get_site_server_settings().await;
    let now_sec = laravel::now().timestamp().as_second();
    Ok(saved.to_public_snapshot(now_sec, false, site_cfg.normalized_timezone()))
}

fn is_request_bypass_cookie_valid(request: &Request, expected_digest: &Option<String>) -> bool {
    let Some(expected) = expected_digest.as_deref() else {
        return false;
    };
    request
        .cookie(MAINTENANCE_BYPASS_COOKIE)
        .is_some_and(|actual| constant_time_eq(expected.as_bytes(), actual.as_bytes()))
}

#[middleware]
pub async fn maintenance_mode(request: Request, next: Next) -> Response {
    let cfg = get_maintenance_config().await;
    let site_cfg = get_site_server_settings().await;
    let now_sec = laravel::now().timestamp().as_second();

    if !cfg.is_effectively_active(now_sec) || is_bypassed_path(request.path()) {
        return next.run(request).await;
    }

    let has_bypass_cookie = is_request_bypass_cookie_valid(&request, &cfg.bypass_digest());
    let is_super_admin = request
        .user::<User>()
        .await
        .ok()
        .flatten()
        .is_some_and(|user| user.is_super_admin());

    if has_bypass_cookie || is_super_admin {
        let mut resp = next.run(request).await;
        if has_bypass_cookie {
            resp = resp.with_header("x-nusawache-maintenance-bypass", "active");
        }
        return resp;
    }

    let snapshot = cfg.to_public_snapshot(now_sec, false, site_cfg.normalized_timezone());
    let retry_after = site_cfg.maintenance_retry_after_secs.clamp(60, 86_400).to_string();

    if request.header("X-Inertia").is_none() && request.wants_json() {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "maintenance": true,
                "message": snapshot.message,
                "estimated_duration": snapshot.estimated_duration,
                "scheduled_start_wib": snapshot.scheduled_start_wib,
                "scheduled_end_wib": snapshot.scheduled_end_wib,
                "updated_at": snapshot.updated_at,
            })),
        )
            .into_response()
            .with_header("retry-after", &retry_after);
    }

    if let Some(inertia_ctx) = request.inertia() {
        let page = inertia_ctx.render("Maintenance", props! { maintenance => &snapshot });
        return (StatusCode::SERVICE_UNAVAILABLE, page)
            .into_response()
            .with_header("retry-after", &retry_after);
    }

    (StatusCode::SERVICE_UNAVAILABLE, snapshot.message)
        .into_response()
        .with_header("retry-after", &retry_after)
}

fn is_bypassed_path(path: &str) -> bool {
    let trimmed = path.trim_end_matches('/');
    let normalized = if trimmed.is_empty() { "/" } else { trimmed };

    matches!(
        normalized,
        "/admin"
            | "/login"
            | "/logout"
            | "/sandbox/enter"
            | "/sandbox/role"
            | "/maintenance/bypass/clear"
            | "/up"
            | "/robots.txt"
            | "/sitemap.xml"
            | "/llms.txt"
            | "/llms-full.txt"
            | "/.well-known/agent.json"
            | "/site.webmanifest"
            | "/favicon.ico"
            | "/favicon.png"
            | "/apple-touch-icon.png"
    ) || normalized.starts_with("/admin/")
        || normalized.starts_with("/maintenance/bypass/")
        || normalized.starts_with("/build/")
        || normalized.starts_with("/images/")
}
