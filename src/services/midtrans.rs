use laravel::http::client;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha512};

use crate::config::services::MidtransConfig;
use crate::models::{PLAN_FREE, PLAN_PLUS, PLAN_PRO};
use crate::services::totp::{constant_time_eq, random_bytes};

pub const CYCLE_MONTHLY: &str = "monthly";
pub const CYCLE_YEARLY: &str = "yearly";
pub const SNAP_PAYMENT_TTL_MINUTES: i64 = 60;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaasPlanSpec {
    pub tier: &'static str,
    pub name: &'static str,
    pub tagline: &'static str,
    pub monthly_price_idr: i64,
    pub yearly_price_idr: i64,
    pub max_stores_label: &'static str,
    pub features: &'static [&'static str],
}

pub const SAAS_PLAN_CATALOG: [SaasPlanSpec; 3] = [
    SaasPlanSpec {
        tier: PLAN_FREE,
        name: "Free",
        tagline: "Audit pencairan dasar & bukti foto SHA-256 untuk toko baru.",
        monthly_price_idr: 0,
        yearly_price_idr: 0,
        max_stores_label: "1 toko · 1 akun pemilik",
        features: &[
            "Impor CSV mutasi & Brankas Bukti Foto SHA-256",
            "Cek Toko Otomatis & Gerbang A (Banding Klaim PDF)",
            "Simulasi margin promo per SKU & Peta Wilayah COD",
            "Jejak audit permanen ber-hash SHA-256",
        ],
    },
    SaasPlanSpec {
        tier: PLAN_PLUS,
        name: "Plus",
        tagline: "Kontrol margin SKU, skrining COD WhatsApp, dan kolaborasi tim.",
        monthly_price_idr: 149_000,
        yearly_price_idr: 1_490_000,
        max_stores_label: "Hingga 3 toko · +3 akun staf",
        features: &[
            "Semua fitur Free tanpa batas klaim Gerbang A",
            "Gerbang B: Koreksi harga SKU merugi & jeda COD wilayah",
            "Skrining COD pra-kirim + draf konfirmasi WhatsApp",
            "Catat biaya operasional luar + scan nota OCR",
            "Simulasi paket promo bundling & akses tim (Gudang, Keuangan, Akuntan)",
        ],
    },
    SaasPlanSpec {
        tier: PLAN_PRO,
        name: "Pro",
        tagline: "Kepatuhan penuh PPh 22 PMK 37/2025, Coretax DJP, & intelijen harga pasar.",
        monthly_price_idr: 349_000,
        yearly_price_idr: 3_490_000,
        max_stores_label: "Multi-toko · Tim penuh & Akuntan",
        features: &[
            "Semua fitur Plus untuk seluruh toko marketplace",
            "Gerbang C: Kertas kerja pajak PMK 37/2025 & kunci kuota Rp 500 juta",
            "Ekspor resmi CSV Coretax DJP & surat rekonsiliasi e-Bupot PPh 22",
            "Pembanding harga pasar kompetitor (Google Shopping)",
            "Peringatan dini SLA klaim <48 jam via Telegram, Email & Webhook",
        ],
    },
];

pub fn find_plan_spec(tier: &str) -> Option<&'static SaasPlanSpec> {
    let clean = tier.trim().to_ascii_lowercase();
    SAAS_PLAN_CATALOG.iter().find(|spec| spec.tier == clean)
}

pub fn price_for_plan(tier: &str, cycle: &str) -> Option<(i64, &'static str, String)> {
    let spec = find_plan_spec(tier)?;
    let normalized_cycle = if cycle.trim().eq_ignore_ascii_case(CYCLE_YEARLY) {
        CYCLE_YEARLY
    } else {
        CYCLE_MONTHLY
    };
    let amount = if normalized_cycle == CYCLE_YEARLY {
        spec.yearly_price_idr
    } else {
        spec.monthly_price_idr
    };
    let cycle_label = if normalized_cycle == CYCLE_YEARLY {
        "Tahunan"
    } else {
        "Bulanan"
    };
    let item_name = format!("Nusawache Paket {} ({cycle_label})", spec.name);
    Some((amount, normalized_cycle, item_name))
}

pub fn duration_days_for_cycle(cycle: &str) -> i64 {
    if cycle.trim().eq_ignore_ascii_case(CYCLE_YEARLY) {
        365
    } else {
        30
    }
}

pub fn generate_order_code(plan_tier: &str, user_id: u64) -> laravel::Result<String> {
    let rand_suffix = hex::encode(random_bytes::<4>()?).to_ascii_uppercase();
    let tier_tag = plan_tier.trim().to_ascii_uppercase();
    let ts = laravel::now().timestamp().as_second();
    Ok(format!("NW-{tier_tag}-U{user_id}-{ts}-{rand_suffix}"))
}

pub fn sha512_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha512::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Official Midtrans notification signature check:
/// `SHA512(order_id + status_code + gross_amount + ServerKey)`
pub fn compute_midtrans_signature(order_id: &str, status_code: &str, gross_amount: &str, server_key: &str) -> String {
    let payload = format!("{order_id}{status_code}{gross_amount}{server_key}");
    sha512_hex(payload.as_bytes())
}

pub fn verify_midtrans_signature(
    order_id: &str,
    status_code: &str,
    gross_amount: &str,
    server_key: &str,
    candidate_signature: &str,
) -> bool {
    let expected = compute_midtrans_signature(order_id, status_code, gross_amount, server_key);
    let normalized_candidate = candidate_signature.trim().to_ascii_lowercase();
    constant_time_eq(expected.as_bytes(), normalized_candidate.as_bytes())
}

pub fn parse_midtrans_gross_amount_idr(raw: &str) -> Option<i64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed = match trimmed.split_once('.') {
        Some((whole, frac)) => {
            if frac.is_empty() || !frac.chars().all(|c| c == '0') {
                return None;
            }
            whole.parse::<i64>().ok()?
        }
        None => trimmed.parse::<i64>().ok()?,
    };
    (parsed >= 0).then_some(parsed)
}

pub fn map_midtrans_status(transaction_status: &str, fraud_status: Option<&str>) -> &'static str {
    let fraud = fraud_status.map(str::trim).unwrap_or("");
    if fraud.eq_ignore_ascii_case("deny") {
        return "failed";
    }

    match transaction_status.trim().to_ascii_lowercase().as_str() {
        "settlement" | "capture" => {
            if fraud.eq_ignore_ascii_case("challenge") {
                "pending"
            } else {
                "paid"
            }
        }
        "pending" | "authorize" => "pending",
        "expire" => "expired",
        "cancel" => "canceled",
        "refund" | "partial_refund" | "chargeback" => "refunded",
        "deny" | "failure" => "failed",
        _ => "pending",
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapTokenResponse {
    pub token: String,
    pub redirect_url: String,
    pub raw_json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MidtransRemoteStatus {
    pub mapped_status: &'static str,
    pub transaction_status: String,
    pub fraud_status: Option<String>,
    pub payment_type: Option<String>,
    pub transaction_id: Option<String>,
    pub status_code: Option<String>,
    pub gross_amount: Option<String>,
    pub raw_json: String,
}

pub struct SnapCheckout<'a> {
    pub order_code: &'a str,
    pub plan_tier: &'a str,
    pub billing_cycle: &'a str,
    pub gross_amount_idr: i64,
    pub item_name: &'a str,
    pub customer_name: &'a str,
    pub customer_email: &'a str,
}

pub async fn create_snap_transaction(
    cfg: &MidtransConfig,
    checkout: &SnapCheckout<'_>,
) -> Result<SnapTokenResponse, String> {
    let Some(server_key) = cfg.trimmed_server_key() else {
        return Err("MIDTRANS_SERVER_KEY belum dikonfigurasi pada server.".into());
    };

    let clean_name: String = checkout.customer_name.trim().chars().take(60).collect();
    let payload = json!({
        "transaction_details": {
            "order_id": checkout.order_code,
            "gross_amount": checkout.gross_amount_idr,
        },
        "item_details": [
            {
                "id": format!("nw_{}_{}", checkout.plan_tier, checkout.billing_cycle),
                "price": checkout.gross_amount_idr,
                "quantity": 1,
                "name": checkout.item_name,
            }
        ],
        "customer_details": {
            "first_name": if clean_name.is_empty() { "Owner UMKM" } else { clean_name.as_str() },
            "email": checkout.customer_email.trim(),
        },
        "credit_card": {
            "secure": true,
        },
        "expiry": {
            "unit": "minute",
            "duration": SNAP_PAYMENT_TTL_MINUTES,
        },
        "page_expiry": {
            "duration": SNAP_PAYMENT_TTL_MINUTES,
            "unit": "minute",
        },
    });

    let resp = client::post(cfg.snap_api_url())
        .basic_auth(server_key, "")
        .accept_json()
        .timeout(15.seconds())
        .json(&payload)
        .await
        .map_err(|_| "Gagal menghubungi server Midtrans Snap. Periksa koneksi internet.".to_string())?;

    let status = resp.status().as_u16();
    let raw_text = resp.text().into_owned();
    let body: Value = serde_json::from_str(&raw_text).unwrap_or(Value::Null);

    if !(200..300).contains(&status) {
        let api_msg = body["error_messages"]
            .as_array()
            .and_then(|arr| arr.first())
            .and_then(Value::as_str)
            .or_else(|| body["status_message"].as_str())
            .unwrap_or("Midtrans menolak pembuatan transaksi Snap.");
        return Err(format!("{api_msg} (HTTP {status})"));
    }

    let token = body["token"]
        .as_str()
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| "Respons Midtrans Snap tidak menyertakan token.".to_string())?
        .to_string();
    let redirect_url = body["redirect_url"].as_str().map(str::trim).unwrap_or("").to_string();

    Ok(SnapTokenResponse {
        token,
        redirect_url,
        raw_json: raw_text,
    })
}

pub async fn fetch_transaction_status(cfg: &MidtransConfig, order_code: &str) -> Result<MidtransRemoteStatus, String> {
    let Some(server_key) = cfg.trimmed_server_key() else {
        return Err("MIDTRANS_SERVER_KEY belum dikonfigurasi pada server.".into());
    };

    let order_code = order_code.trim();
    if order_code.is_empty()
        || order_code.len() > 64
        || !order_code
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Kode transaksi tidak valid.".into());
    }

    let url = cfg.core_status_url(order_code);
    let resp = client::get(&url)
        .basic_auth(server_key, "")
        .accept_json()
        .timeout(12.seconds())
        .await
        .map_err(|_| "Gagal memeriksa status pembayaran ke Midtrans.".to_string())?;

    let status = resp.status().as_u16();
    let raw_text = resp.text().into_owned();
    let body: Value = serde_json::from_str(&raw_text).unwrap_or(Value::Null);

    if !(200..300).contains(&status) {
        let msg = body["status_message"]
            .as_str()
            .unwrap_or("Transaksi belum tercatat di Midtrans.");
        return Err(format!("{msg} (HTTP {status})"));
    }

    let tx_status = body["transaction_status"].as_str().unwrap_or("pending").to_string();
    let fraud_status = body["fraud_status"].as_str().map(str::to_string);
    let mapped = map_midtrans_status(&tx_status, fraud_status.as_deref());

    Ok(MidtransRemoteStatus {
        mapped_status: mapped,
        transaction_status: tx_status,
        fraud_status,
        payment_type: body["payment_type"].as_str().map(str::to_string),
        transaction_id: body["transaction_id"].as_str().map(str::to_string),
        status_code: body["status_code"].as_str().map(str::to_string),
        gross_amount: body["gross_amount"].as_str().map(str::to_string),
        raw_json: raw_text,
    })
}

/// Cancels an active pending VA/QRIS transaction on Midtrans Core API so older tokens cannot be paid twice.
pub async fn cancel_transaction(cfg: &MidtransConfig, order_code: &str) -> Result<bool, String> {
    let Some(server_key) = cfg.trimmed_server_key() else {
        return Ok(false);
    };

    let url = cfg.core_cancel_url(order_code);
    let resp = client::post(&url)
        .basic_auth(server_key, "")
        .accept_json()
        .timeout(12.seconds())
        .await
        .map_err(|_| "Gagal membatalkan transaksi di server Midtrans.".to_string())?;

    let status = resp.status().as_u16();
    let raw_text = resp.text().into_owned();
    let body: Value = serde_json::from_str(&raw_text).unwrap_or(Value::Null);

    if (200..300).contains(&status) {
        return Ok(true);
    }

    // Midtrans returns 404 when Snap token has not selected a payment method yet, or 412 when already expired/canceled.
    if matches!(status, 404 | 412) {
        return Ok(false);
    }

    let msg = body["status_message"]
        .as_str()
        .unwrap_or("Midtrans menolak pembatalan transaksi.");
    Err(format!("{msg} (HTTP {status})"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_midtrans_sha512_signature_and_maps_statuses() {
        let order_id = "NW-PLUS-U12-1735300000-ABCD1234";
        let status_code = "200";
        let gross_amount = "149000.00";
        let server_key = "SB-Mid-server-test-secret";

        let sig = compute_midtrans_signature(order_id, status_code, gross_amount, server_key);
        assert_eq!(sig.len(), 128);
        assert!(verify_midtrans_signature(
            order_id,
            status_code,
            gross_amount,
            server_key,
            &sig.to_uppercase()
        ));
        assert!(!verify_midtrans_signature(
            order_id,
            "201",
            gross_amount,
            server_key,
            &sig
        ));

        assert_eq!(map_midtrans_status("settlement", None), "paid");
        assert_eq!(map_midtrans_status("capture", Some("accept")), "paid");
        assert_eq!(map_midtrans_status("capture", Some("challenge")), "pending");
        assert_eq!(map_midtrans_status("capture", Some("deny")), "failed");
        assert_eq!(map_midtrans_status("settlement", Some("deny")), "failed");
        assert_eq!(map_midtrans_status("expire", None), "expired");
        assert_eq!(map_midtrans_status("cancel", None), "canceled");
        assert_eq!(map_midtrans_status("refund", None), "refunded");
        assert_eq!(map_midtrans_status("partial_refund", None), "refunded");
        assert_eq!(map_midtrans_status("chargeback", None), "refunded");
        assert_eq!(map_midtrans_status("deny", None), "failed");
        assert_eq!(SNAP_PAYMENT_TTL_MINUTES, 60);
    }

    #[test]
    fn resolves_plan_catalog_prices() {
        let (plus_m, cyc_m, _) = price_for_plan("plus", "monthly").expect("plus monthly");
        assert_eq!(plus_m, 149_000);
        assert_eq!(cyc_m, "monthly");

        let (pro_y, cyc_y, _) = price_for_plan("pro", "yearly").expect("pro yearly");
        assert_eq!(pro_y, 3_490_000);
        assert_eq!(cyc_y, "yearly");

        assert_eq!(parse_midtrans_gross_amount_idr("149000.00"), Some(149_000));
        assert_eq!(parse_midtrans_gross_amount_idr("3490000"), Some(3_490_000));
        assert_eq!(parse_midtrans_gross_amount_idr("149000.50"), None);
        assert_eq!(parse_midtrans_gross_amount_idr(""), None);
    }
}
