use std::time::{Duration, Instant};

use laravel::http::{Response, StatusCode};
use laravel::prelude::*;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;

pub async fn status() -> Response {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let started = Instant::now();

    let db_result = tokio::time::timeout(
        Duration::from_secs(3),
        laravel::db::query!("SELECT 1").scalar::<i64>(),
    )
    .await;

    let db_ok = matches!(db_result, Ok(Ok(Some(1))));
    let db_latency_ms = started.elapsed().as_millis() as u64;
    let http_status = if db_ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };

    let body = json!({
        "status": if db_ok { "ok" } else { "degraded" },
        "server": "ok",
        "database": if db_ok { "ok" } else { "error" },
        "db_latency_ms": db_latency_ms,
        "ai_engine_mode": cfg.engine_mode(),
        "checked_at": laravel::now().to_string(),
    });

    (http_status, Json(body))
        .into_response()
        .with_header("cache-control", "no-store, no-cache, must-revalidate")
}
