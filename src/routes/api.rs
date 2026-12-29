use laravel::prelude::*;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::{discovery, midtrans_notifications, sandbox_api, system};

pub fn routes(route: &mut Router) {
    route.get("/public/catalog", discovery::public_catalog);
    route.get("/system-status", system::status);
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

    route.post("/midtrans/notification", midtrans_notifications::store);

    // Signature-gated sandbox contract routes matching official Shopee v2 & TikTok Shop/Tokopedia schemas.
    route.get(
        "/sandbox/shopee/v2/payment/get_escrow_detail",
        sandbox_api::mock_shopee_escrow,
    );
    route.get(
        "/sandbox/tiktok/finance/202501/statements/{statement_id}/statement_transactions",
        sandbox_api::mock_tiktok_finance,
    );
    route.post(
        "/sandbox/tiktok/return_refund/202309/returns/search",
        sandbox_api::mock_tiktok_returns,
    );
}
