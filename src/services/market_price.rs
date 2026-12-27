use laravel::cache;
use laravel::http::client;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::config::services::NusawacheIntegrations;
use crate::services::crypto::sha256_hex;
use crate::services::sanitize;

pub const MARKET_PRICE_CACHE_TTL_HOURS: i64 = 24;
const MAX_LISTINGS: usize = 8;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketListing {
    pub title: String,
    pub source: String,
    pub price_idr: i64,
    pub link: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketPriceSummary {
    pub count: usize,
    pub min_price_idr: i64,
    pub median_price_idr: i64,
    pub avg_price_idr: i64,
    pub max_price_idr: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketPriceReport {
    pub configured: bool,
    pub mode: String,
    pub provider: String,
    pub query: String,
    pub sku_code: Option<String>,
    pub cache_hit: bool,
    pub cache_ttl_hours: i64,
    pub message: String,
    pub summary: Option<MarketPriceSummary>,
    pub current_position: Option<String>,
    pub recommended_position: Option<String>,
    pub listings: Vec<MarketListing>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CachedSerpPayload {
    listings: Vec<MarketListing>,
    summary: Option<MarketPriceSummary>,
}

fn cache_key(query: &str) -> String {
    let normalized = query.trim().to_ascii_lowercase();
    format!("nw:mkt:v1:{}", sha256_hex(normalized.as_bytes()))
}

fn parse_price_idr(item: &Value) -> Option<i64> {
    if let Some(num) = item["extracted_price"].as_f64()
        && num.is_finite()
        && (100.0..=500_000_000.0).contains(&num)
    {
        return Some(num.round() as i64);
    }
    if let Some(num) = item["extracted_price"].as_i64()
        && (100..=500_000_000).contains(&num)
    {
        return Some(num);
    }

    let raw = item["price"].as_str()?;
    let lower = raw.to_ascii_lowercase();
    let cleaned = lower
        .replace("rp", "")
        .replace("idr", "")
        .replace([' ', '\u{00a0}'], "");
    let stripped = if cleaned.len() > 3 && (cleaned.ends_with(",00") || cleaned.ends_with(".00")) {
        &cleaned[..cleaned.len() - 3]
    } else {
        cleaned.as_str()
    };
    let digits: String = stripped.chars().filter(char::is_ascii_digit).collect();
    let val = digits.parse::<i64>().ok()?;
    (100..=500_000_000).contains(&val).then_some(val)
}

pub fn parse_shopping_listings(payload: &Value) -> Vec<MarketListing> {
    let Some(items) = payload["shopping_results"].as_array() else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for item in items {
        let Some(price_idr) = parse_price_idr(item) else {
            continue;
        };
        let title = item["title"]
            .as_str()
            .map(|s| sanitize::clean_single_line(s, 140))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Produk serupa".into());
        let source = item["source"]
            .as_str()
            .or_else(|| item["merchant"].as_str())
            .map(|s| sanitize::clean_single_line(s, 64))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Google Shopping".into());
        let link = item["product_link"]
            .as_str()
            .or_else(|| item["link"].as_str())
            .filter(|url| sanitize::is_safe_https_url(url))
            .map(str::to_string);

        out.push(MarketListing {
            title,
            source,
            price_idr,
            link,
        });
        if out.len() >= MAX_LISTINGS {
            break;
        }
    }
    out
}

pub fn compute_summary(listings: &[MarketListing]) -> Option<MarketPriceSummary> {
    if listings.is_empty() {
        return None;
    }
    let mut prices: Vec<i64> = listings.iter().map(|l| l.price_idr).collect();
    prices.sort_unstable();
    let count = prices.len();
    let min_price_idr = prices[0];
    let max_price_idr = prices[count - 1];
    let sum: i128 = prices.iter().map(|p| i128::from(*p)).sum();
    let avg_price_idr = (sum / count as i128) as i64;
    let median_price_idr = if count % 2 == 1 {
        prices[count / 2]
    } else {
        ((i128::from(prices[count / 2 - 1]) + i128::from(prices[count / 2])) / 2) as i64
    };

    Some(MarketPriceSummary {
        count,
        min_price_idr,
        median_price_idr,
        avg_price_idr,
        max_price_idr,
    })
}

pub fn classify_price_position(price_idr: Option<i64>, median_idr: Option<i64>) -> Option<String> {
    let price = price_idr.filter(|&p| p > 0)?;
    let median = median_idr.filter(|&m| m > 0)?;
    let ratio = price as f64 / median as f64;
    if ratio < 0.92 {
        Some("below_market".into())
    } else if ratio <= 1.08 {
        Some("competitive".into())
    } else {
        Some("above_market".into())
    }
}

/// Checks competitor pricing via SerpApi Google Shopping (`gl=id&hl=id`) with 24h caching.
/// Never invents prices when unconfigured or when SerpApi returns an error/empty result.
pub async fn check_competitor_prices(
    cfg: &NusawacheIntegrations,
    raw_query: &str,
    sku_code: Option<&str>,
    current_price_idr: Option<i64>,
    recommended_price_idr: Option<i64>,
) -> MarketPriceReport {
    let query = sanitize::clean_single_line(raw_query, 120);
    let clean_sku = sku_code
        .map(|s| sanitize::clean_single_line(s, 80))
        .filter(|s| !s.is_empty());

    let Some(api_key) = cfg.serpapi_api_key.as_deref().map(str::trim).filter(|v| !v.is_empty()) else {
        return MarketPriceReport {
            configured: false,
            mode: "not_configured".into(),
            provider: "serpapi".into(),
            query,
            sku_code: clean_sku,
            cache_hit: false,
            cache_ttl_hours: MARKET_PRICE_CACHE_TTL_HOURS,
            message: "SERPAPI_API_KEY belum diisi di .env. Pembanding harga pasar bersifat opsional.".into(),
            summary: None,
            current_position: None,
            recommended_position: None,
            listings: Vec::new(),
        };
    };

    let ckey = cache_key(&query);
    if let Ok(Some(cached)) = cache::get::<CachedSerpPayload>(&ckey).await {
        let median = cached.summary.as_ref().map(|s| s.median_price_idr);
        let msg = if let Some(ref s) = cached.summary {
            format!(
                "Menampilkan {} pembanding harga pasar (cache 24 jam, hemat kredit).",
                s.count
            )
        } else {
            "Tidak ditemukan listing harga pasar yang cocok (cache 24 jam).".into()
        };
        return MarketPriceReport {
            configured: true,
            mode: if cached.summary.is_some() { "live" } else { "empty" }.into(),
            provider: "serpapi".into(),
            query,
            sku_code: clean_sku,
            cache_hit: true,
            cache_ttl_hours: MARKET_PRICE_CACHE_TTL_HOURS,
            message: msg,
            summary: cached.summary,
            current_position: classify_price_position(current_price_idr, median),
            recommended_position: classify_price_position(recommended_price_idr, median),
            listings: cached.listings,
        };
    }

    let encoded_q = percent_encode_query(&query);
    let url = format!(
        "https://serpapi.com/search.json?engine=google_shopping&gl=id&hl=id&num=10&q={encoded_q}&api_key={api_key}"
    );

    match client::get(&url).redact_url().timeout(12.seconds()).await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let parsed: Value = resp.json().unwrap_or_else(|_| Value::Null);
            if !(200..300).contains(&status) {
                let err_hint = if status == 401 || status == 403 {
                    "Kunci SerpApi ditolak atau kredit habis."
                } else if status == 429 {
                    "Batas permintaan SerpApi sedang penuh. Coba beberapa saat lagi."
                } else {
                    "SerpApi mengembalikan respons tidak berhasil."
                };
                return MarketPriceReport {
                    configured: true,
                    mode: "error".into(),
                    provider: "serpapi".into(),
                    query,
                    sku_code: clean_sku,
                    cache_hit: false,
                    cache_ttl_hours: MARKET_PRICE_CACHE_TTL_HOURS,
                    message: format!("{err_hint} (HTTP {status})"),
                    summary: None,
                    current_position: None,
                    recommended_position: None,
                    listings: Vec::new(),
                };
            }

            let listings = parse_shopping_listings(&parsed);
            let summary = compute_summary(&listings);
            let payload = CachedSerpPayload {
                listings: listings.clone(),
                summary: summary.clone(),
            };
            let _ = cache::put(&ckey, &payload, MARKET_PRICE_CACHE_TTL_HOURS.hours()).await;

            let median = summary.as_ref().map(|s| s.median_price_idr);
            let message = if let Some(ref s) = summary {
                format!(
                    "Berhasil memuat {} listing harga pasar dari Google Shopping (disimpan di cache 24 jam).",
                    s.count
                )
            } else {
                "Belum ditemukan listing harga Rupiah yang cocok untuk kata kunci ini.".into()
            };

            MarketPriceReport {
                configured: true,
                mode: if summary.is_some() { "live" } else { "empty" }.into(),
                provider: "serpapi".into(),
                query,
                sku_code: clean_sku,
                cache_hit: false,
                cache_ttl_hours: MARKET_PRICE_CACHE_TTL_HOURS,
                message,
                summary,
                current_position: classify_price_position(current_price_idr, median),
                recommended_position: classify_price_position(recommended_price_idr, median),
                listings,
            }
        }
        Err(_) => MarketPriceReport {
            configured: true,
            mode: "error".into(),
            provider: "serpapi".into(),
            query,
            sku_code: clean_sku,
            cache_hit: false,
            cache_ttl_hours: MARKET_PRICE_CACHE_TTL_HOURS,
            message: "Gagal menghubungi server SerpApi. Periksa koneksi jaringan Anda.".into(),
            summary: None,
            current_position: None,
            recommended_position: None,
            listings: Vec::new(),
        },
    }
}

fn percent_encode_query(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push('+');
        } else {
            out.push('%');
            out.push_str(&format!("{byte:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_prices_strips_unsafe_links_and_computes_stats() {
        let payload = json!({
            "shopping_results": [
                {
                    "title": "Gamis Batik M\r\nPromo",
                    "source": "Tokopedia",
                    "extracted_price": 145000,
                    "product_link": "https://www.tokopedia.com/contoh/gamis-batik"
                },
                {
                    "title": "Tunik Batik",
                    "source": "Shopee",
                    "price": "Rp 165.000,00",
                    "product_link": "javascript:alert(1)"
                },
                {
                    "title": "Kamis Batik",
                    "source": "Blibli",
                    "extracted_price": 125000,
                    "link": "https://www.blibli.com/p/kamis-batik"
                }
            ]
        });

        let listings = parse_shopping_listings(&payload);
        assert_eq!(listings.len(), 3);
        assert_eq!(listings[0].title, "Gamis Batik MPromo");
        assert!(listings[0].link.is_some());
        assert_eq!(listings[1].price_idr, 165_000);
        assert!(listings[1].link.is_none());

        let summary = compute_summary(&listings).expect("summary");
        assert_eq!(summary.min_price_idr, 125_000);
        assert_eq!(summary.median_price_idr, 145_000);
        assert_eq!(summary.max_price_idr, 165_000);
        assert_eq!(
            classify_price_position(Some(129_000), Some(145_000)).as_deref(),
            Some("below_market")
        );
        assert_eq!(
            classify_price_position(Some(149_000), Some(145_000)).as_deref(),
            Some("competitive")
        );
        assert_eq!(
            classify_price_position(Some(170_000), Some(145_000)).as_deref(),
            Some("above_market")
        );
    }
}
