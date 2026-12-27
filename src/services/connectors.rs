use laravel::cache;
use laravel::http::client;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::services::crypto::{hmac_sha256_hex, sha256_hex, verify_hmac_sha256_hex};

pub const SANDBOX_SHOPEE_PARTNER_ID: &str = "900001";
pub const SANDBOX_SHOPEE_PARTNER_KEY: &str = "nw-sandbox-shopee-key";
pub const SANDBOX_TIKTOK_APP_KEY: &str = "nw-sandbox-tts-app";
pub const SANDBOX_TIKTOK_APP_SECRET: &str = "nw-sandbox-tts-secret";

pub const SHOPEE_ESCROW_PATH: &str = "/api/v2/payment/get_escrow_detail";
pub const TIKTOK_FINANCE_PATH: &str = "/finance/202501/statements/0/statement_transactions";
pub const TIKTOK_RETURNS_PATH: &str = "/return_refund/202309/returns/search";

pub const ONGKIR_CACHE_TTL_HOURS: i64 = 24;
pub const TRACKING_CACHE_TTL_MINUTES: i64 = 15;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectorStatus {
    pub id: String,
    pub name: String,
    pub category: String,
    pub mode: String,
    pub configured: bool,
    pub env_keys: Vec<String>,
    pub endpoint_preview: String,
    pub summary: String,
    pub pricing_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomesticCostOption {
    pub courier: String,
    pub service: String,
    pub description: String,
    pub cost_idr: i64,
    pub etd: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderAttempt {
    pub provider: String,
    pub status: String,
    pub http_status: Option<u16>,
    pub message: String,
}

#[derive(Debug, Clone)]
pub struct OngkirQuery {
    pub origin_id: String,
    pub destination_id: String,
    pub weight_grams: i32,
    pub courier: String,
    pub origin_postal_code: Option<String>,
    pub destination_postal_code: Option<String>,
    pub binderbyte_origin: Option<String>,
    pub binderbyte_destination: Option<String>,
    pub bypass_cache: bool,
}

pub fn connector_statuses(cfg: &NusawacheIntegrations) -> Vec<ConnectorStatus> {
    vec![
        ConnectorStatus {
            id: "rajaongkir".into(),
            name: "RajaOngkir by Komerce".into(),
            category: "Cek Ongkir Utama (Prioritas 1)".into(),
            mode: if cfg.has_rajaongkir() {
                "live_ready".into()
            } else {
                "not_configured".into()
            },
            configured: cfg.has_rajaongkir(),
            env_keys: vec!["RAJAONGKIR_API_KEY".into()],
            endpoint_preview: "POST /api/v1/calculate/domestic-cost".into(),
            summary: if cfg.has_rajaongkir() {
                "Prioritas 1 cek ongkir domestik (hasil di-cache 24 jam untuk hemat kuota).".into()
            } else {
                "Belum ada API key. Isi RAJAONGKIR_API_KEY di .env untuk cek ongkir real-time.".into()
            },
            pricing_note: "Starter Rp 0 selamanya, kuota 100 hit/hari (17 ekspedisi domestik).".into(),
        },
        ConnectorStatus {
            id: "binderbyte".into(),
            name: "BinderByte (BinderHub)".into(),
            category: "Backup Ongkir (2) & Resi (2)".into(),
            mode: if cfg.has_binderbyte() {
                "live_ready".into()
            } else {
                "not_configured".into()
            },
            configured: cfg.has_binderbyte(),
            env_keys: vec!["BINDERBYTE_API_KEY".into()],
            endpoint_preview: "POST /v1/cost · GET /v1/track".into(),
            summary: if cfg.has_binderbyte() {
                "Failover otomatis saat RajaOngkir gagal/limit (ongkir) atau Biteship gagal (resi).".into()
            } else {
                "Belum ada API key. Isi BINDERBYTE_API_KEY di .env sebagai cadangan cek resi & ongkir.".into()
            },
            pricing_note: "Saldo kredit awal 0 (perlu kuota/top-up untuk hit produksi).".into(),
        },
        ConnectorStatus {
            id: "biteship".into(),
            name: "Biteship Sandbox".into(),
            category: "Resi Utama (1) & Backup Ongkir (3)".into(),
            mode: if cfg.has_biteship() {
                "live_ready".into()
            } else {
                "not_configured".into()
            },
            configured: cfg.has_biteship(),
            env_keys: vec!["BITESHIP_API_KEY".into()],
            endpoint_preview: "GET /v1/trackings · POST /v1/rates/couriers".into(),
            summary: if cfg.has_biteship() {
                "Prioritas 1 lacak resi dan failover ke-3 cek ongkir (pakai kode pos 5 digit).".into()
            } else {
                "Belum ada API key. Gunakan key biteship_test. dari mode Testing Biteship.".into()
            },
            pricing_note: "Order & webhook sandbox Rp 0; cek tarif Rp 5/hit, public tracking Rp 10/hit.".into(),
        },
        ConnectorStatus {
            id: "shopee_v2".into(),
            name: "Shopee Open Platform v2".into(),
            category: "Kontrak Marketplace".into(),
            mode: if cfg.has_shopee_live() {
                "live_ready".into()
            } else {
                "sandbox_contract".into()
            },
            configured: cfg.has_shopee_live(),
            env_keys: vec!["SHOPEE_PARTNER_ID".into(), "SHOPEE_PARTNER_KEY".into()],
            endpoint_preview: format!("GET {SHOPEE_ESCROW_PATH}"),
            summary: if cfg.has_shopee_live() {
                "Kredensial Shopee v2 terpasang dengan tanda tangan HMAC-SHA256.".into()
            } else {
                "Menunggu syarat toko aktif (>=30 net order). Simulator lokal HMAC-SHA256 aktif.".into()
            },
            pricing_note: "Mencakup field withholding_tax (DJP Indonesia) sesuai skema v2 resmi.".into(),
        },
        ConnectorStatus {
            id: "tiktok_shop_v2".into(),
            name: "TikTok Shop & Tokopedia".into(),
            category: "Kontrak Marketplace".into(),
            mode: if cfg.has_tiktok_live() {
                "live_ready".into()
            } else {
                "sandbox_contract".into()
            },
            configured: cfg.has_tiktok_live(),
            env_keys: vec!["TIKTOK_SHOP_APP_KEY".into(), "TIKTOK_SHOP_APP_SECRET".into()],
            endpoint_preview: format!("GET {TIKTOK_FINANCE_PATH}"),
            summary: if cfg.has_tiktok_live() {
                "Kredensial TikTok Shop terpadu (TikTok + Tokopedia) terpasang.".into()
            } else {
                "Butuh Individual KYC / Development Shop. Simulator lokal HMAC-SHA256 aktif.".into()
            },
            pricing_note: "API Tokopedia lama (fs.tokopedia.net) tutup 30 Sep 2025; pakai endpoint terpadu.".into(),
        },
    ]
}

/// Shopee Open Platform v2 HMAC-SHA256 signature.
/// Base string: `{partner_id}{path}{timestamp}{access_token}{shop_id}`
pub fn sign_shopee_v2(
    partner_id: &str,
    partner_key: &str,
    path: &str,
    timestamp: i64,
    access_token: &str,
    shop_id: &str,
) -> String {
    let base = format!("{partner_id}{path}{timestamp}{access_token}{shop_id}");
    hmac_sha256_hex(partner_key.as_bytes(), base.as_bytes())
}

pub fn verify_shopee_v2_sign(
    partner_id: &str,
    partner_key: &str,
    path: &str,
    timestamp: i64,
    access_token: &str,
    shop_id: &str,
    sign: &str,
) -> bool {
    let base = format!("{partner_id}{path}{timestamp}{access_token}{shop_id}");
    verify_hmac_sha256_hex(partner_key.as_bytes(), base.as_bytes(), sign)
}

/// TikTok Shop Partner Center v2 HMAC-SHA256 signature.
/// Base string: `{app_secret}{path}{sorted k+v excluding sign/access_token}{body}{app_secret}`
pub fn sign_tiktok_v2(app_secret: &str, path: &str, query_pairs: &[(&str, &str)], body: &str) -> String {
    let mut filtered: Vec<(&str, &str)> = query_pairs
        .iter()
        .copied()
        .filter(|(k, _)| *k != "sign" && *k != "access_token")
        .collect();
    filtered.sort_by_key(|(k, _)| *k);

    let mut base = String::new();
    base.push_str(app_secret);
    base.push_str(path);
    for (k, v) in filtered {
        base.push_str(k);
        base.push_str(v);
    }
    base.push_str(body);
    base.push_str(app_secret);
    hmac_sha256_hex(app_secret.as_bytes(), base.as_bytes())
}

pub fn verify_tiktok_v2_sign(
    app_secret: &str,
    path: &str,
    query_pairs: &[(&str, &str)],
    body: &str,
    sign: &str,
) -> bool {
    let expected = sign_tiktok_v2(app_secret, path, query_pairs, body);
    let actual = sign.trim().to_ascii_lowercase();
    if actual.len() != expected.len() {
        return false;
    }
    actual
        .bytes()
        .zip(expected.bytes())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}

pub fn shopee_sandbox_partner_key(cfg: &NusawacheIntegrations) -> String {
    cfg.shopee_partner_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(SANDBOX_SHOPEE_PARTNER_KEY)
        .to_string()
}

pub fn tiktok_sandbox_app_secret(cfg: &NusawacheIntegrations) -> String {
    cfg.tiktok_shop_app_secret
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(SANDBOX_TIKTOK_APP_SECRET)
        .to_string()
}

/// Static synthetic payload mirroring Shopee v2 `get_escrow_detail` contract (explicitly labeled as mock).
pub fn build_sandbox_shopee_escrow_payload(order_sn: &str, timestamp: i64) -> Value {
    json!({
        "sandbox_mock": true,
        "data_source": "synthetic_contract_sandbox",
        "notice": "Contoh skema resmi Shopee Open Platform v2 untuk uji integrasi developer, bukan data pencairan toko asli.",
        "error": "",
        "message": "",
        "request_id": format!("nw-sandbox-{timestamp}"),
        "response": {
            "order_sn": order_sn,
            "buyer_user_name": "pembeli_sandbox",
            "order_income": {
                "escrow_amount": 118500,
                "buyer_total_amount": 149000,
                "original_price": 149000,
                "seller_discount": 15000,
                "shopee_discount": 0,
                "voucher_from_seller": 0,
                "commission_fee": 9685,
                "service_fee": 5145,
                "withholding_tax": 670,
                "actual_shipping_fee": 14000,
                "buyer_paid_shipping_fee": 14000,
                "reverse_shipping_fee": 0,
                "items": [{
                    "item_name": "Produk Contoh Sandbox",
                    "model_sku": "Kamis-Batik-M",
                    "quantity_purchased": 1,
                    "original_price": 149000,
                    "seller_discount": 15000
                }]
            }
        }
    })
}

/// Static synthetic payload mirroring TikTok Shop / Tokopedia unified Finance 202501 contract.
pub fn build_sandbox_tiktok_finance_payload(statement_id: &str, timestamp: i64) -> Value {
    json!({
        "sandbox_mock": true,
        "data_source": "synthetic_contract_sandbox",
        "notice": "Contoh skema resmi TikTok Shop Partner Center (gabung Tokopedia) untuk uji integrasi developer, bukan transaksi asli.",
        "code": 0,
        "message": "Success",
        "request_id": format!("nw-tts-{timestamp}"),
        "data": {
            "statement_id": statement_id,
            "currency": "IDR",
            "transactions": [{
                "id": "TX-SANDBOX-202612-01",
                "type": "ORDER",
                "order_id": "TTS-SANDBOX-88101",
                "settlement_amount": "124200",
                "revenue_amount": "159000",
                "fee_tax_amount": "-22800",
                "shipping_cost_amount": "-12000",
                "withholding_tax_amount": "-795",
                "platform_channel": "tokopedia_unified"
            }]
        }
    })
}

/// Static synthetic payload mirroring TikTok Shop / Tokopedia Return & Refund search contract.
pub fn build_sandbox_tiktok_returns_payload(timestamp: i64) -> Value {
    json!({
        "sandbox_mock": true,
        "data_source": "synthetic_contract_sandbox",
        "notice": "Contoh skema resmi Return & Refund TikTok Shop / Tokopedia untuk uji alur klaim retur.",
        "code": 0,
        "message": "Success",
        "request_id": format!("nw-tts-ret-{timestamp}"),
        "data": {
            "total_count": 1,
            "return_orders": [{
                "return_id": "RET-SANDBOX-4091",
                "order_id": "TTS-SANDBOX-88104",
                "return_type": "RETURN_AND_REFUND",
                "return_status": "RETURN_OR_REFUND_REQUEST_COMPLETE",
                "return_reason": "COD_FAILED_DELIVERY",
                "refund_amount": {
                    "currency": "IDR",
                    "refund_total": "149000"
                }
            }]
        }
    })
}

fn ongkir_cache_key(query: &OngkirQuery) -> String {
    let material = format!(
        "v1|{}|{}|{}|{}|{}|{}|{}|{}",
        query.origin_id.trim(),
        query.destination_id.trim(),
        query.weight_grams.max(100),
        query.courier.trim().to_ascii_lowercase(),
        query.origin_postal_code.as_deref().unwrap_or("").trim(),
        query.destination_postal_code.as_deref().unwrap_or("").trim(),
        query.binderbyte_origin.as_deref().unwrap_or("").trim(),
        query.binderbyte_destination.as_deref().unwrap_or("").trim(),
    );
    format!("nw:ongkir:{}", sha256_hex(material.as_bytes()))
}

fn looks_like_postal_code(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed.len() == 5 && trimmed.chars().all(|c| c.is_ascii_digit())
}

fn looks_like_binderbyte_location(value: &str) -> bool {
    let lower = value.trim().to_ascii_lowercase();
    lower.starts_with("village_")
        || lower.starts_with("district_")
        || lower.starts_with("city_")
        || lower.starts_with("province_")
}

fn resolve_binderbyte_pair(query: &OngkirQuery) -> Option<(String, String)> {
    let origin = query
        .binderbyte_origin
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .or_else(|| looks_like_binderbyte_location(&query.origin_id).then_some(query.origin_id.trim()))?;
    let dest = query
        .binderbyte_destination
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .or_else(|| looks_like_binderbyte_location(&query.destination_id).then_some(query.destination_id.trim()))?;
    Some((origin.to_string(), dest.to_string()))
}

fn resolve_postal_pair(query: &OngkirQuery) -> Option<(i64, i64)> {
    let origin_str = query
        .origin_postal_code
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .or_else(|| looks_like_postal_code(&query.origin_id).then_some(query.origin_id.trim()))?;
    let dest_str = query
        .destination_postal_code
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .or_else(|| looks_like_postal_code(&query.destination_id).then_some(query.destination_id.trim()))?;
    let origin = origin_str.parse::<i64>().ok()?;
    let dest = dest_str.parse::<i64>().ok()?;
    Some((origin, dest))
}

fn format_weight_kg(weight_grams: i32) -> String {
    let kg = f64::from(weight_grams.max(100)) / 1000.0;
    let formatted = format!("{kg:.3}");
    formatted.trim_end_matches('0').trim_end_matches('.').to_string()
}

fn parse_binderbyte_costs(parsed: &Value, default_courier: &str) -> Vec<DomesticCostOption> {
    let mut out = Vec::new();
    let Some(data) = parsed["data"].as_array() else {
        return out;
    };
    for group in data {
        let code = group["code"]
            .as_str()
            .or_else(|| group["name"].as_str())
            .unwrap_or(default_courier);
        let Some(costs) = group["costs"].as_array() else {
            continue;
        };
        for item in costs {
            let cost_idr = item["price"]
                .as_i64()
                .or_else(|| item["cost"].as_i64())
                .or_else(|| item["cost"].as_str().and_then(|s| s.parse::<i64>().ok()))
                .unwrap_or(0);
            if cost_idr <= 0 {
                continue;
            }
            out.push(DomesticCostOption {
                courier: code.to_string(),
                service: item["service"].as_str().unwrap_or("-").to_string(),
                description: item["description"].as_str().unwrap_or("").to_string(),
                cost_idr,
                etd: item["etd"]
                    .as_str()
                    .or_else(|| item["estimated"].as_str())
                    .unwrap_or("-")
                    .to_string(),
            });
        }
    }
    out
}

fn parse_biteship_pricing(parsed: &Value, default_courier: &str) -> Vec<DomesticCostOption> {
    let Some(pricing) = parsed["pricing"].as_array() else {
        return Vec::new();
    };
    pricing
        .iter()
        .filter_map(|item| {
            let cost_idr = item["price"].as_i64().unwrap_or(0);
            if cost_idr <= 0 {
                return None;
            }
            Some(DomesticCostOption {
                courier: item["courier_code"].as_str().unwrap_or(default_courier).to_string(),
                service: item["courier_service_code"]
                    .as_str()
                    .or_else(|| item["courier_service_name"].as_str())
                    .unwrap_or("-")
                    .to_string(),
                description: item["description"].as_str().unwrap_or("").to_string(),
                cost_idr,
                etd: item["duration"].as_str().unwrap_or("-").to_string(),
            })
        })
        .collect()
}

async fn try_rajaongkir_cost(
    cfg: &NusawacheIntegrations,
    origin_id: &str,
    destination_id: &str,
    weight_grams: i32,
    courier: &str,
) -> (Result<Vec<DomesticCostOption>, String>, ProviderAttempt) {
    let Some(api_key) = cfg
        .rajaongkir_api_key
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    else {
        let msg = "RAJAONGKIR_API_KEY belum diisi di .env.".to_string();
        return (
            Err(msg.clone()),
            ProviderAttempt {
                provider: "rajaongkir".into(),
                status: "skipped_unconfigured".into(),
                http_status: None,
                message: msg,
            },
        );
    };

    let form_body = [
        ("origin", origin_id),
        ("destination", destination_id),
        ("weight", &weight_grams.max(100).to_string()),
        ("courier", courier),
    ];

    match client::post("https://rajaongkir.komerce.id/api/v1/calculate/domestic-cost")
        .header("key", api_key)
        .timeout(12.seconds())
        .form(form_body)
        .await
    {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let parsed: Value = resp.json().unwrap_or_else(|_| json!({}));
            if (200..300).contains(&status) {
                let options: Vec<DomesticCostOption> = parsed["data"]
                    .as_array()
                    .map(|arr| {
                        arr.iter()
                            .map(|item| DomesticCostOption {
                                courier: item["code"]
                                    .as_str()
                                    .or_else(|| item["name"].as_str())
                                    .unwrap_or(courier)
                                    .to_string(),
                                service: item["service"].as_str().unwrap_or("-").to_string(),
                                description: item["description"].as_str().unwrap_or("").to_string(),
                                cost_idr: item["cost"].as_i64().unwrap_or(0),
                                etd: item["etd"].as_str().unwrap_or("-").to_string(),
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                if options.is_empty() {
                    let msg = "Respons sukses tetapi daftar tarif kosong.".to_string();
                    (
                        Err(msg.clone()),
                        ProviderAttempt {
                            provider: "rajaongkir".into(),
                            status: "empty".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                } else {
                    let msg = format!("Berhasil memuat {} layanan tarif resmi kurir.", options.len());
                    (
                        Ok(options),
                        ProviderAttempt {
                            provider: "rajaongkir".into(),
                            status: "ok".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                }
            } else {
                let err_msg = parsed["meta"]["message"]
                    .as_str()
                    .or_else(|| parsed["message"].as_str())
                    .unwrap_or("Permintaan ke RajaOngkir ditolak.")
                    .to_string();
                (
                    Err(err_msg.clone()),
                    ProviderAttempt {
                        provider: "rajaongkir".into(),
                        status: "http_error".into(),
                        http_status: Some(status),
                        message: err_msg,
                    },
                )
            }
        }
        Err(_) => {
            let msg = "Gagal menghubungi server RajaOngkir.".to_string();
            (
                Err(msg.clone()),
                ProviderAttempt {
                    provider: "rajaongkir".into(),
                    status: "network_error".into(),
                    http_status: None,
                    message: msg,
                },
            )
        }
    }
}

async fn try_binderbyte_cost(
    cfg: &NusawacheIntegrations,
    query: &OngkirQuery,
) -> (Result<Vec<DomesticCostOption>, String>, ProviderAttempt) {
    let Some(api_key) = cfg
        .binderbyte_api_key
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    else {
        let msg = "BINDERBYTE_API_KEY belum diisi di .env.".to_string();
        return (
            Err(msg.clone()),
            ProviderAttempt {
                provider: "binderbyte".into(),
                status: "skipped_unconfigured".into(),
                http_status: None,
                message: msg,
            },
        );
    };

    let Some((origin, destination)) = resolve_binderbyte_pair(query) else {
        let msg = "Dilewati: BinderByte memerlukan ID lokasi format village_/district_/city_.".to_string();
        return (
            Err(msg.clone()),
            ProviderAttempt {
                provider: "binderbyte".into(),
                status: "skipped_format".into(),
                http_status: None,
                message: msg,
            },
        );
    };

    let weight_kg = format_weight_kg(query.weight_grams);
    let courier = query.courier.trim().to_ascii_lowercase();
    let form_body = [
        ("api_key", api_key),
        ("origin", origin.as_str()),
        ("destination", destination.as_str()),
        ("weight", weight_kg.as_str()),
        ("courier", courier.as_str()),
    ];

    match client::post("https://api.binderbyte.com/v1/cost")
        .timeout(12.seconds())
        .form(form_body)
        .await
    {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let parsed: Value = resp.json().unwrap_or_else(|_| json!({}));
            if (200..300).contains(&status) {
                let options = parse_binderbyte_costs(&parsed, &courier);
                if options.is_empty() {
                    let msg = parsed["message"]
                        .as_str()
                        .unwrap_or("Respons BinderByte tidak memuat tarif.")
                        .to_string();
                    (
                        Err(msg.clone()),
                        ProviderAttempt {
                            provider: "binderbyte".into(),
                            status: "empty".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                } else {
                    let msg = format!("Berhasil memuat {} layanan tarif dari BinderByte.", options.len());
                    (
                        Ok(options),
                        ProviderAttempt {
                            provider: "binderbyte".into(),
                            status: "ok".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                }
            } else {
                let err_msg = parsed["message"]
                    .as_str()
                    .unwrap_or("Permintaan ke BinderByte ditolak.")
                    .to_string();
                (
                    Err(err_msg.clone()),
                    ProviderAttempt {
                        provider: "binderbyte".into(),
                        status: "http_error".into(),
                        http_status: Some(status),
                        message: err_msg,
                    },
                )
            }
        }
        Err(_) => {
            let msg = "Gagal menghubungi server BinderByte.".to_string();
            (
                Err(msg.clone()),
                ProviderAttempt {
                    provider: "binderbyte".into(),
                    status: "network_error".into(),
                    http_status: None,
                    message: msg,
                },
            )
        }
    }
}

async fn try_biteship_cost(
    cfg: &NusawacheIntegrations,
    query: &OngkirQuery,
) -> (Result<Vec<DomesticCostOption>, String>, ProviderAttempt) {
    let Some(api_key) = cfg.biteship_api_key.as_deref().map(str::trim).filter(|v| !v.is_empty()) else {
        let msg = "BITESHIP_API_KEY belum diisi di .env.".to_string();
        return (
            Err(msg.clone()),
            ProviderAttempt {
                provider: "biteship".into(),
                status: "skipped_unconfigured".into(),
                http_status: None,
                message: msg,
            },
        );
    };

    let Some((origin_postal, destination_postal)) = resolve_postal_pair(query) else {
        let msg = "Dilewati: Biteship memerlukan kode pos 5 digit (asal & tujuan).".to_string();
        return (
            Err(msg.clone()),
            ProviderAttempt {
                provider: "biteship".into(),
                status: "skipped_format".into(),
                http_status: None,
                message: msg,
            },
        );
    };

    let courier = query.courier.trim().to_ascii_lowercase();
    let payload = json!({
        "origin_postal_code": origin_postal,
        "destination_postal_code": destination_postal,
        "couriers": courier,
        "items": [{
            "name": "Paket Audit Nusawache",
            "value": 100000,
            "length": 20,
            "width": 15,
            "height": 10,
            "weight": query.weight_grams.max(100),
            "quantity": 1
        }]
    });

    match client::post("https://api.biteship.com/v1/rates/couriers")
        .token(api_key)
        .timeout(12.seconds())
        .json(payload)
        .await
    {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let parsed: Value = resp.json().unwrap_or_else(|_| json!({}));
            if (200..300).contains(&status) {
                let options = parse_biteship_pricing(&parsed, &courier);
                if options.is_empty() {
                    let msg = parsed["error"]
                        .as_str()
                        .unwrap_or("Respons Biteship tidak memuat tarif.")
                        .to_string();
                    (
                        Err(msg.clone()),
                        ProviderAttempt {
                            provider: "biteship".into(),
                            status: "empty".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                } else {
                    let msg = format!("Berhasil memuat {} layanan tarif dari Biteship.", options.len());
                    (
                        Ok(options),
                        ProviderAttempt {
                            provider: "biteship".into(),
                            status: "ok".into(),
                            http_status: Some(status),
                            message: msg,
                        },
                    )
                }
            } else {
                let err_msg = parsed["error"]
                    .as_str()
                    .or_else(|| parsed["message"].as_str())
                    .unwrap_or("Permintaan ke Biteship ditolak.")
                    .to_string();
                (
                    Err(err_msg.clone()),
                    ProviderAttempt {
                        provider: "biteship".into(),
                        status: "http_error".into(),
                        http_status: Some(status),
                        message: err_msg,
                    },
                )
            }
        }
        Err(_) => {
            let msg = "Gagal menghubungi server Biteship.".to_string();
            (
                Err(msg.clone()),
                ProviderAttempt {
                    provider: "biteship".into(),
                    status: "network_error".into(),
                    http_status: None,
                    message: msg,
                },
            )
        }
    }
}

/// Checks domestic shipping costs with 24h cache and automatic failover:
/// RajaOngkir (Starter) -> BinderByte -> Biteship. Never invents rates.
pub async fn check_ongkir_with_failover(cfg: &NusawacheIntegrations, query: &OngkirQuery) -> Value {
    let cache_key = ongkir_cache_key(query);
    if !query.bypass_cache
        && let Ok(Some(mut cached)) = cache::get::<Value>(&cache_key).await
    {
        if let Some(obj) = cached.as_object_mut() {
            obj.insert("cache_hit".into(), Value::Bool(true));
            obj.insert("cache_ttl_hours".into(), json!(ONGKIR_CACHE_TTL_HOURS));
            if let Some(orig) = obj.get("message").and_then(Value::as_str).map(str::to_string) {
                obj.insert("message".into(), json!(format!("{orig} (Cache 24 jam, hemat kuota)")));
            }
        }
        return cached;
    }

    let any_configured = cfg.has_rajaongkir() || cfg.has_binderbyte() || cfg.has_biteship();
    if !any_configured {
        return json!({
            "configured": false,
            "provider": "none",
            "mode": "not_configured",
            "cache_hit": false,
            "cache_ttl_hours": ONGKIR_CACHE_TTL_HOURS,
            "message": "Belum ada API key ongkir di .env (RAJAONGKIR_API_KEY, BINDERBYTE_API_KEY, atau BITESHIP_API_KEY).",
            "options": [],
            "attempts": [],
        });
    }

    let mut attempts = Vec::new();
    let courier = query.courier.trim().to_ascii_lowercase();

    let (ro_res, ro_attempt) = try_rajaongkir_cost(
        cfg,
        query.origin_id.trim(),
        query.destination_id.trim(),
        query.weight_grams,
        &courier,
    )
    .await;
    attempts.push(ro_attempt);
    if let Ok(options) = ro_res {
        let result = json!({
            "configured": true,
            "provider": "rajaongkir",
            "mode": "live",
            "cache_hit": false,
            "cache_ttl_hours": ONGKIR_CACHE_TTL_HOURS,
            "failover_used": false,
            "message": format!("Berhasil memuat {} layanan tarif resmi kurir (RajaOngkir).", options.len()),
            "options": options,
            "attempts": attempts,
        });
        let _ = cache::put(&cache_key, &result, ONGKIR_CACHE_TTL_HOURS.hours()).await;
        return result;
    }

    let (bb_res, bb_attempt) = try_binderbyte_cost(cfg, query).await;
    attempts.push(bb_attempt);
    if let Ok(options) = bb_res {
        let result = json!({
            "configured": true,
            "provider": "binderbyte",
            "mode": "live",
            "cache_hit": false,
            "cache_ttl_hours": ONGKIR_CACHE_TTL_HOURS,
            "failover_used": true,
            "message": format!("Dialihkan ke cadangan BinderByte: {} layanan tarif dimuat.", options.len()),
            "options": options,
            "attempts": attempts,
        });
        let _ = cache::put(&cache_key, &result, ONGKIR_CACHE_TTL_HOURS.hours()).await;
        return result;
    }

    let (bs_res, bs_attempt) = try_biteship_cost(cfg, query).await;
    attempts.push(bs_attempt);
    if let Ok(options) = bs_res {
        let result = json!({
            "configured": true,
            "provider": "biteship",
            "mode": "live",
            "cache_hit": false,
            "cache_ttl_hours": ONGKIR_CACHE_TTL_HOURS,
            "failover_used": true,
            "message": format!("Dialihkan ke cadangan Biteship: {} layanan tarif dimuat.", options.len()),
            "options": options,
            "attempts": attempts,
        });
        let _ = cache::put(&cache_key, &result, ONGKIR_CACHE_TTL_HOURS.hours()).await;
        return result;
    }

    json!({
        "configured": true,
        "provider": "none",
        "mode": "error",
        "cache_hit": false,
        "cache_ttl_hours": ONGKIR_CACHE_TTL_HOURS,
        "failover_used": true,
        "message": "Semua penyedia cek ongkir yang tersedia gagal merespons. Periksa detail percobaan di bawah.",
        "options": [],
        "attempts": attempts,
    })
}

/// Checks AWB tracking with 15-minute cache and automatic failover:
/// Biteship -> BinderByte. Never invents tracking history.
pub async fn check_tracking_with_failover(cfg: &NusawacheIntegrations, waybill_id: &str, courier_code: &str) -> Value {
    let clean_waybill = waybill_id.trim();
    let clean_courier = courier_code.trim().to_ascii_lowercase();
    let cache_key = format!(
        "nw:track:{}",
        sha256_hex(format!("v1|{clean_courier}|{clean_waybill}").as_bytes())
    );
    if let Ok(Some(mut cached)) = cache::get::<Value>(&cache_key).await {
        if let Some(obj) = cached.as_object_mut() {
            obj.insert("cache_hit".into(), Value::Bool(true));
            obj.insert("cache_ttl_minutes".into(), json!(TRACKING_CACHE_TTL_MINUTES));
        }
        return cached;
    }

    if !cfg.has_biteship() && !cfg.has_binderbyte() {
        return json!({
            "configured": false,
            "provider": "none",
            "mode": "not_configured",
            "cache_hit": false,
            "message": "Belum ada API key pelacakan resi (BITESHIP_API_KEY atau BINDERBYTE_API_KEY) di .env.",
            "attempts": [],
        });
    }

    let mut attempts = Vec::new();

    if let Some(api_key) = cfg.biteship_api_key.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
        let url = format!("https://api.biteship.com/v1/trackings/{clean_waybill}/couriers/{clean_courier}");
        match client::get(&url).token(api_key).timeout(12.seconds()).await {
            Ok(resp) => {
                let status = resp.status().as_u16();
                let parsed: Value = resp.json().unwrap_or_else(|_| json!({}));
                if (200..300).contains(&status) {
                    attempts.push(ProviderAttempt {
                        provider: "biteship".into(),
                        status: "ok".into(),
                        http_status: Some(status),
                        message: "Berhasil melacak resi melalui Biteship.".into(),
                    });
                    let result = json!({
                        "configured": true,
                        "provider": "biteship",
                        "mode": "live",
                        "cache_hit": false,
                        "cache_ttl_minutes": TRACKING_CACHE_TTL_MINUTES,
                        "http_status": status,
                        "payload": parsed,
                        "attempts": attempts,
                    });
                    let _ = cache::put(&cache_key, &result, TRACKING_CACHE_TTL_MINUTES.minutes()).await;
                    return result;
                }
                attempts.push(ProviderAttempt {
                    provider: "biteship".into(),
                    status: "http_error".into(),
                    http_status: Some(status),
                    message: parsed["error"]
                        .as_str()
                        .unwrap_or("Biteship menolak permintaan.")
                        .to_string(),
                });
            }
            Err(_) => {
                attempts.push(ProviderAttempt {
                    provider: "biteship".into(),
                    status: "network_error".into(),
                    http_status: None,
                    message: "Gagal menghubungi server Biteship.".into(),
                });
            }
        }
    }

    if let Some(api_key) = cfg
        .binderbyte_api_key
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        let url = format!(
            "https://api.binderbyte.com/v1/track?api_key={api_key}&courier={clean_courier}&awb={clean_waybill}"
        );
        match client::get(&url).redact_url().timeout(12.seconds()).await {
            Ok(resp) => {
                let status = resp.status().as_u16();
                let parsed: Value = resp.json().unwrap_or_else(|_| json!({}));
                if (200..300).contains(&status) && parsed["status"].as_i64().unwrap_or(status.into()) == 200 {
                    attempts.push(ProviderAttempt {
                        provider: "binderbyte".into(),
                        status: "ok".into(),
                        http_status: Some(status),
                        message: "Berhasil melacak resi melalui BinderByte.".into(),
                    });
                    let result = json!({
                        "configured": true,
                        "provider": "binderbyte",
                        "mode": "live",
                        "cache_hit": false,
                        "cache_ttl_minutes": TRACKING_CACHE_TTL_MINUTES,
                        "http_status": status,
                        "payload": parsed,
                        "attempts": attempts,
                    });
                    let _ = cache::put(&cache_key, &result, TRACKING_CACHE_TTL_MINUTES.minutes()).await;
                    return result;
                }
                attempts.push(ProviderAttempt {
                    provider: "binderbyte".into(),
                    status: "http_error".into(),
                    http_status: Some(status),
                    message: parsed["message"]
                        .as_str()
                        .unwrap_or("BinderByte menolak permintaan.")
                        .to_string(),
                });
            }
            Err(_) => {
                attempts.push(ProviderAttempt {
                    provider: "binderbyte".into(),
                    status: "network_error".into(),
                    http_status: None,
                    message: "Gagal menghubungi server BinderByte.".into(),
                });
            }
        }
    }

    json!({
        "configured": true,
        "provider": "none",
        "mode": "error",
        "cache_hit": false,
        "message": "Semua penyedia pelacakan resi gagal merespons.",
        "attempts": attempts,
    })
}
