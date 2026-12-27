use laravel::auth::Authenticated;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::models::User;
use crate::services::connectors::{
    OngkirQuery, SANDBOX_SHOPEE_PARTNER_ID, SANDBOX_TIKTOK_APP_KEY, SHOPEE_ESCROW_PATH, TIKTOK_FINANCE_PATH,
    TIKTOK_RETURNS_PATH, build_sandbox_shopee_escrow_payload, build_sandbox_tiktok_finance_payload,
    build_sandbox_tiktok_returns_payload, check_ongkir_with_failover, check_tracking_with_failover,
    shopee_sandbox_partner_key, sign_shopee_v2, sign_tiktok_v2, tiktok_sandbox_app_secret, verify_shopee_v2_sign,
    verify_tiktok_v2_sign,
};
use crate::services::sanitize;

const SHIPPING_CHECK_MAX_PER_MIN: u32 = 20;

#[laravel::query]
pub struct ShopeeEscrowQuery {
    #[default]
    pub partner_id: String,
    #[default]
    pub timestamp: i64,
    #[default]
    pub access_token: String,
    #[default]
    pub shop_id: String,
    #[default]
    pub order_sn: String,
    #[default]
    pub sign: String,
}

#[laravel::query]
pub struct TiktokFinanceQuery {
    #[default]
    pub app_key: String,
    #[default]
    pub timestamp: String,
    #[default]
    pub shop_cipher: String,
    #[default]
    pub sign: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct CheckOngkirInput {
    #[validate(required, max_length(64))]
    pub origin_id: String,
    #[validate(required, max_length(64))]
    pub destination_id: String,
    pub weight_grams: i32,
    #[validate(required, max_length(24))]
    pub courier: String,
    pub origin_postal_code: Option<String>,
    pub destination_postal_code: Option<String>,
    pub binderbyte_origin: Option<String>,
    pub binderbyte_destination: Option<String>,
    #[serde(default)]
    pub bypass_cache: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TestContractInput {
    #[validate(required, max_length(32))]
    pub provider: String,
    pub order_code: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct CheckTrackingInput {
    #[validate(required, max_length(64))]
    pub waybill_id: String,
    #[validate(required, max_length(24))]
    pub courier: String,
}

/// Signature-gated mock mimicking `open.shopee.com` `v2.payment.get_escrow_detail`.
pub async fn mock_shopee_escrow(Query(q): Query<ShopeeEscrowQuery>) -> laravel::Result<Json<Value>> {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let key = shopee_sandbox_partner_key(cfg);
    let valid = !q.sign.trim().is_empty()
        && verify_shopee_v2_sign(
            &q.partner_id,
            &key,
            SHOPEE_ESCROW_PATH,
            q.timestamp,
            &q.access_token,
            &q.shop_id,
            &q.sign,
        );

    if !valid {
        return Err(laravel::abort_with(
            401,
            "error_sign: Wrong sign for Shopee v2 sandbox contract.",
        ));
    }

    let order_sn = if q.order_sn.trim().is_empty() {
        "SHP-SANDBOX-261201"
    } else {
        q.order_sn.trim()
    };
    Ok(Json(build_sandbox_shopee_escrow_payload(order_sn, q.timestamp)))
}

/// Signature-gated mock mimicking TikTok Shop / Tokopedia unified Finance 202501 endpoint.
pub async fn mock_tiktok_finance(
    Params(statement_id): Params<String>,
    Query(q): Query<TiktokFinanceQuery>,
) -> laravel::Result<Json<Value>> {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let secret = tiktok_sandbox_app_secret(cfg);
    let path = format!("/finance/202501/statements/{statement_id}/statement_transactions");
    let query_pairs = [
        ("app_key", q.app_key.as_str()),
        ("shop_cipher", q.shop_cipher.as_str()),
        ("timestamp", q.timestamp.as_str()),
    ];
    let valid = !q.sign.trim().is_empty() && verify_tiktok_v2_sign(&secret, &path, &query_pairs, "", &q.sign);

    if !valid {
        return Err(laravel::abort_with(
            401,
            "36009004: Invalid signature or missing credentials for TikTok Shop sandbox contract.",
        ));
    }

    let ts = q
        .timestamp
        .parse::<i64>()
        .unwrap_or_else(|_| laravel::now().timestamp().as_second());
    Ok(Json(build_sandbox_tiktok_finance_payload(&statement_id, ts)))
}

/// Signature-gated mock mimicking TikTok Shop / Tokopedia unified Return & Refund search endpoint.
pub async fn mock_tiktok_returns(Query(q): Query<TiktokFinanceQuery>) -> laravel::Result<Json<Value>> {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let secret = tiktok_sandbox_app_secret(cfg);
    let query_pairs = [
        ("app_key", q.app_key.as_str()),
        ("shop_cipher", q.shop_cipher.as_str()),
        ("timestamp", q.timestamp.as_str()),
    ];
    let valid =
        !q.sign.trim().is_empty() && verify_tiktok_v2_sign(&secret, TIKTOK_RETURNS_PATH, &query_pairs, "", &q.sign);

    if !valid {
        return Err(laravel::abort_with(
            401,
            "36009004: Invalid signature or missing credentials for TikTok Shop returns sandbox.",
        ));
    }

    let ts = q
        .timestamp
        .parse::<i64>()
        .unwrap_or_else(|_| laravel::now().timestamp().as_second());
    Ok(Json(build_sandbox_tiktok_returns_payload(ts)))
}

pub async fn check_ongkir(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<CheckOngkirInput>,
) -> laravel::Result<Json<Value>> {
    if !user.can_view_financials() {
        return Err(laravel::abort_with(
            403,
            "Admin Gudang tidak memiliki akses pengecekan tarif ongkir keuangan.",
        ));
    }

    let rl_key = format!("nw_rl_ship_{}", user.owner_id());
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SHIPPING_CHECK_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan cek ongkir. Tunggu {wait_secs} detik."),
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let result = check_ongkir_with_failover(
        cfg,
        &OngkirQuery {
            origin_id: input.origin_id,
            destination_id: input.destination_id,
            weight_grams: input.weight_grams,
            courier: input.courier,
            origin_postal_code: input.origin_postal_code,
            destination_postal_code: input.destination_postal_code,
            binderbyte_origin: input.binderbyte_origin,
            binderbyte_destination: input.binderbyte_destination,
            bypass_cache: input.bypass_cache,
        },
    )
    .await;
    Ok(Json(result))
}

pub async fn check_tracking(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<CheckTrackingInput>,
) -> laravel::Result<Json<Value>> {
    if !user.can_upload_evidence() && !user.can_view_financials() {
        return Err(laravel::abort_with(403, "Peran Anda tidak diizinkan melacak resi."));
    }

    let rl_key = format!("nw_rl_track_{}", user.owner_id());
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SHIPPING_CHECK_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan lacak resi. Tunggu {wait_secs} detik."),
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let result = check_tracking_with_failover(cfg, &input.waybill_id, &input.courier).await;
    Ok(Json(result))
}

/// Runs a real HMAC-SHA256 sign + verify roundtrip against the exact official contract schema.
pub async fn test_contract(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<TestContractInput>,
) -> laravel::Result<Json<Value>> {
    if !user.can_view_financials() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko, Admin Keuangan, atau Akuntan yang dapat menguji kontrak API.",
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let ts = laravel::now().timestamp().as_second();
    let order_code = input
        .order_code
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("SHP-SANDBOX-261201");

    match input.provider.trim().to_ascii_lowercase().as_str() {
        "shopee_v2" | "shopee" => {
            let partner_id = cfg
                .shopee_partner_id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(SANDBOX_SHOPEE_PARTNER_ID);
            let partner_key = shopee_sandbox_partner_key(cfg);
            let sign = sign_shopee_v2(
                partner_id,
                &partner_key,
                SHOPEE_ESCROW_PATH,
                ts,
                "sandbox_token",
                "100200",
            );
            let verified = verify_shopee_v2_sign(
                partner_id,
                &partner_key,
                SHOPEE_ESCROW_PATH,
                ts,
                "sandbox_token",
                "100200",
                &sign,
            );
            Ok(Json(json!({
                "provider": "shopee_v2",
                "endpoint": "GET /api/sandbox/shopee/v2/payment/get_escrow_detail",
                "signature_algorithm": "HMAC-SHA256",
                "signature_preview": format!("{}...{}", &sign[..8], &sign[sign.len() - 8..]),
                "signature_verified": verified,
                "timestamp": ts,
                "payload": build_sandbox_shopee_escrow_payload(order_code, ts),
            })))
        }
        "tiktok_shop_v2" | "tiktok" | "tokopedia" => {
            let app_key = cfg
                .tiktok_shop_app_key
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(SANDBOX_TIKTOK_APP_KEY);
            let app_secret = tiktok_sandbox_app_secret(cfg);
            let ts_str = ts.to_string();
            let query_pairs = [
                ("app_key", app_key),
                ("shop_cipher", "SANDBOX_CIPHER_ID"),
                ("timestamp", ts_str.as_str()),
            ];
            let sign = sign_tiktok_v2(&app_secret, TIKTOK_FINANCE_PATH, &query_pairs, "");
            let verified = verify_tiktok_v2_sign(&app_secret, TIKTOK_FINANCE_PATH, &query_pairs, "", &sign);
            Ok(Json(json!({
                "provider": "tiktok_shop_v2",
                "endpoint": format!("GET /api/sandbox/tiktok{TIKTOK_FINANCE_PATH}"),
                "signature_algorithm": "HMAC-SHA256",
                "signature_preview": format!("{}...{}", &sign[..8], &sign[sign.len() - 8..]),
                "signature_verified": verified,
                "timestamp": ts,
                "payload": build_sandbox_tiktok_finance_payload("0", ts),
            })))
        }
        _ => Err(laravel::abort_with(
            422,
            "Provider kontrak tidak dikenal. Pilih shopee_v2 atau tiktok_shop_v2.",
        )),
    }
}
