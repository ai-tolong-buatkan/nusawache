use laravel::prelude::*;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;

pub fn routes(route: &mut Router) {
    route.get("/version", async || {
        let app_cfg = laravel::config();
        let cfg = app_cfg.section::<NusawacheIntegrations>();
        Json(json!({
            "app": "Nusawache",
            "laravel": laravel::VERSION,
            "ai_engine_mode": cfg.engine_mode(),
        }))
    });

    route.post("/tts", crate::http::handlers::tts::synthesize);
}
