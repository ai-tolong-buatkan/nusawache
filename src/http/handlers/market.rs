use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::config::services::NusawacheIntegrations;
use crate::models::User;
use crate::services::market_price::{self, MarketPriceReport};
use crate::services::sanitize;

const MARKET_CHECK_MAX_PER_MIN: u32 = 15;

#[laravel::input]
#[validate(authenticated)]
pub struct CheckMarketPriceInput {
    #[validate(required, min_length(3), max_length(120))]
    pub query: String,
    pub sku_code: Option<String>,
    pub current_price_idr: Option<i64>,
    pub recommended_price_idr: Option<i64>,
}

pub async fn check(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<CheckMarketPriceInput>,
) -> laravel::Result<Json<MarketPriceReport>> {
    if !user.can_view_financials() {
        return Err(laravel::abort_with(
            403,
            "Admin Gudang tidak memiliki akses pengecekan harga pasar kompetitor.",
        ));
    }

    let rl_key = format!("nw_rl_mkt_{}", user.owner_id());
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, MARKET_CHECK_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak pencarian harga pasar dalam satu menit. Tunggu {wait_secs} detik."),
        ));
    }

    let clean_query = sanitize::clean_single_line(&input.query, 120);
    if clean_query.chars().count() < 3 {
        return Err(laravel::abort_with(422, "Kata kunci produk minimal 3 karakter."));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let report = market_price::check_competitor_prices(
        cfg,
        &clean_query,
        input.sku_code.as_deref(),
        input.current_price_idr,
        input.recommended_price_idr,
    )
    .await;

    Ok(Json(report))
}
