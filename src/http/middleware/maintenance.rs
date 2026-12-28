use laravel::http::{IntoResponse, Next, middleware};
use laravel::inertia::props;
use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::User;

const MAINTENANCE_CACHE_KEY: &str = "platform:maintenance";
const DEFAULT_MAINTENANCE_MESSAGE: &str = "Platform Nusawache sedang dalam pemeliharaan terjadwal oleh Super Admin. Data transaksi, bukti gudang, dan arsip pajak tetap aman.";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaintenanceState {
    pub enabled: bool,
    pub message: String,
    pub updated_by: Option<String>,
    pub updated_at: Option<String>,
}

impl Default for MaintenanceState {
    fn default() -> Self {
        Self {
            enabled: false,
            message: DEFAULT_MAINTENANCE_MESSAGE.to_string(),
            updated_by: None,
            updated_at: None,
        }
    }
}

pub async fn get_maintenance_state() -> MaintenanceState {
    laravel::cache::get::<MaintenanceState>(MAINTENANCE_CACHE_KEY)
        .await
        .ok()
        .flatten()
        .unwrap_or_default()
}

pub async fn set_maintenance_state(
    enabled: bool,
    message: Option<String>,
    updated_by: Option<String>,
) -> laravel::Result<MaintenanceState> {
    let cleaned_message = message
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .unwrap_or(DEFAULT_MAINTENANCE_MESSAGE)
        .to_string();

    let now = laravel::now();
    let updated_at = now
        .in_tz("Asia/Jakarta")
        .map(|dt| dt.format("%d %b %Y %H:%M WIB"))
        .unwrap_or_else(|_| now.format("%d %b %Y %H:%M UTC"));

    let state = MaintenanceState {
        enabled,
        message: cleaned_message,
        updated_by,
        updated_at: Some(updated_at),
    };

    if enabled {
        laravel::cache::put(MAINTENANCE_CACHE_KEY, state.clone(), 30.days()).await?;
    } else {
        laravel::cache::forget(MAINTENANCE_CACHE_KEY).await?;
    }

    Ok(state)
}

#[middleware]
pub async fn maintenance_mode(request: Request, next: Next) -> Response {
    let state = get_maintenance_state().await;
    if !state.enabled || is_bypassed_path(request.path()) {
        return next.run(request).await;
    }

    let is_super_admin = request
        .user::<User>()
        .await
        .ok()
        .flatten()
        .is_some_and(|user| user.is_super_admin());

    if is_super_admin {
        return next.run(request).await;
    }

    if request.header("X-Inertia").is_none() && request.wants_json() {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "maintenance": true,
                "message": state.message,
                "updated_at": state.updated_at,
            })),
        )
            .into_response()
            .with_header("retry-after", "3600");
    }

    if let Some(inertia_ctx) = request.inertia() {
        let page = inertia_ctx.render("Maintenance", props! { maintenance => &state });
        return (StatusCode::SERVICE_UNAVAILABLE, page)
            .into_response()
            .with_header("retry-after", "3600");
    }

    (StatusCode::SERVICE_UNAVAILABLE, state.message)
        .into_response()
        .with_header("retry-after", "3600")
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
        || normalized.starts_with("/build/")
        || normalized.starts_with("/images/")
}
