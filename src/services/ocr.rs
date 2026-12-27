use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use laravel::http::client;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::models::SettlementRow;
use crate::services::crypto::format_idr;

const B64_CHARS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const VISION_COOLDOWN_SECS: u64 = 300;

static VISION_COOLDOWNS: OnceLock<Mutex<HashMap<(usize, String), Instant>>> = OnceLock::new();

fn cooldowns() -> &'static Mutex<HashMap<(usize, String), Instant>> {
    VISION_COOLDOWNS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn is_in_cooldown(key_idx: usize, model: &str) -> bool {
    let Ok(mut map) = cooldowns().lock() else {
        return false;
    };
    let k = (key_idx, model.to_string());
    if let Some(until) = map.get(&k).copied() {
        if Instant::now() < until {
            return true;
        }
        map.remove(&k);
    }
    false
}

fn mark_cooldown(key_idx: usize, model: &str, secs: u64) {
    if let Ok(mut map) = cooldowns().lock() {
        map.insert((key_idx, model.to_string()), Instant::now() + Duration::from_secs(secs));
    }
}

pub fn encode_base64(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0];
        let b1 = if chunk.len() > 1 { chunk[1] } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] } else { 0 };

        out.push(B64_CHARS[(b0 >> 2) as usize] as char);
        out.push(B64_CHARS[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if chunk.len() > 1 {
            out.push(B64_CHARS[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(B64_CHARS[(b2 & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerCrossCheck {
    pub matched: bool,
    pub order_code: Option<String>,
    pub platform: Option<String>,
    pub sku_code: Option<String>,
    pub order_status: Option<String>,
    pub shipping_region: Option<String>,
    pub gross_amount_idr: Option<i64>,
    pub discrepancy_idr: Option<i64>,
    pub recommended_claim_idr: Option<i64>,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OcrExtractionResult {
    pub engine: String,
    pub fallback_local_ocr: bool,
    pub mode: String,
    pub raw_text: String,
    pub order_code: Option<String>,
    pub awb_number: Option<String>,
    pub platform: Option<String>,
    pub courier: Option<String>,
    pub weight_grams: Option<i32>,
    pub physical_condition: Option<String>,
    pub vendor_name: Option<String>,
    pub period_month: Option<String>,
    pub amount_idr: Option<i64>,
    pub category: Option<String>,
    pub title: Option<String>,
    pub notes: Option<String>,
    pub ledger_check: Option<LedgerCrossCheck>,
}

/// Extracts `<text>` nodes if a user uploads an SVG label/receipt.
pub fn extract_svg_text(svg: &str) -> String {
    let mut parts = Vec::new();
    let mut rest = svg;
    while let Some(open_idx) = rest.find("<text") {
        let after_open = &rest[open_idx..];
        let Some(gt_idx) = after_open.find('>') else {
            break;
        };
        let content_start = &after_open[gt_idx + 1..];
        let Some(close_idx) = content_start.find("</text>") else {
            break;
        };
        let inner = strip_xml_tags(&content_start[..close_idx]);
        let trimmed = inner.trim();
        if !trimmed.is_empty() {
            parts.push(trimmed.to_string());
        }
        rest = &content_start[close_idx + 7..];
    }
    parts.join("\n")
}

fn strip_xml_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        if ch == '<' {
            in_tag = true;
        } else if ch == '>' {
            in_tag = false;
            out.push(' ');
        } else if !in_tag {
            out.push(ch);
        }
    }
    out
}

/// Deterministic parser for Indonesian shipping labels, digital scales, and store expense receipts.
pub fn parse_indonesian_ocr_text(raw_text: &str, mode: &str) -> OcrExtractionResult {
    let cleaned = raw_text.trim().to_string();
    let upper = cleaned.to_uppercase();
    let lower = cleaned.to_lowercase();

    let order_code = detect_order_code(&upper);
    let awb_number = detect_awb_number(&upper);
    let platform = detect_platform(&lower, order_code.as_deref());
    let courier = detect_courier(&lower, awb_number.as_deref());
    let weight_grams = detect_weight_grams(&lower);
    let physical_condition = detect_condition(&lower);
    let amount_idr = detect_rupiah_amount(&cleaned);
    let period_month = detect_period_month(&cleaned);
    let (category, default_title) = detect_expense_category(&lower);
    let vendor_name = detect_vendor_name(&cleaned);

    let title = if mode == "receipt" {
        Some(match vendor_name.as_deref() {
            Some(v) => format!("{default_title} · {v}"),
            None => default_title.to_string(),
        })
    } else {
        None
    };

    let notes = if cleaned.is_empty() {
        None
    } else {
        let single_line = cleaned
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .collect::<Vec<_>>()
            .join(" | ");
        Some(single_line.chars().take(200).collect())
    };

    OcrExtractionResult {
        engine: "deterministic_parser".into(),
        fallback_local_ocr: false,
        mode: mode.to_string(),
        raw_text: cleaned,
        order_code,
        awb_number,
        platform,
        courier,
        weight_grams,
        physical_condition,
        vendor_name,
        period_month,
        amount_idr,
        category: if mode == "receipt" { Some(category.into()) } else { None },
        title,
        notes,
        ledger_check: None,
    }
}

fn detect_order_code(upper: &str) -> Option<String> {
    for token in upper.split(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | ':' | '(' | ')' | '[' | ']' | '"'))
    {
        let t = token.trim_matches(|c: char| matches!(c, '.' | '/'));
        let bare = t.strip_prefix('#').unwrap_or(t);
        if (bare.starts_with("SHP-")
            || bare.starts_with("TIK-")
            || bare.starts_with("TTS-")
            || bare.starts_with("TKP-"))
            && bare.len() >= 8
        {
            return Some(format!("#{bare}"));
        }
        // Real Shopee 14-char alphanumeric Order SN starting with YYMMDD
        if bare.len() == 14
            && bare[..6].chars().all(|c| c.is_ascii_digit())
            && bare.chars().all(|c| c.is_ascii_alphanumeric())
            && (bare.starts_with("25") || bare.starts_with("26") || bare.starts_with("27"))
        {
            return Some(bare.to_string());
        }
        // Real TikTok Shop 18-digit Order ID starting with 57/58
        if bare.len() == 18
            && bare.chars().all(|c| c.is_ascii_digit())
            && (bare.starts_with("57") || bare.starts_with("58"))
        {
            return Some(bare.to_string());
        }
    }
    None
}

fn detect_awb_number(upper: &str) -> Option<String> {
    for token in upper.split(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | ':' | '(' | ')')) {
        let t = token.trim_matches(|c: char| !c.is_ascii_alphanumeric());
        if (t.starts_with("JP") || t.starts_with("JX") || t.starts_with("JD"))
            && t.len() >= 10
            && t.len() <= 16
            && t[2..].chars().all(|c| c.is_ascii_digit())
        {
            return Some(t.to_string());
        }
        if (t.starts_with("SPXID") || t.starts_with("IDS") || t.starts_with("TKP"))
            && t.len() >= 11
            && t.len() <= 20
            && t.chars().all(|c| c.is_ascii_alphanumeric())
        {
            return Some(t.to_string());
        }
        if t.starts_with("00") && t.len() >= 12 && t.len() <= 16 && t.chars().all(|c| c.is_ascii_digit()) {
            return Some(t.to_string());
        }
    }
    None
}

fn detect_platform(lower: &str, order_code: Option<&str>) -> Option<String> {
    if let Some(code) = order_code {
        let c = code.to_uppercase();
        if c.contains("SHP") {
            return Some("shopee".into());
        }
        if c.contains("TIK") || c.contains("TTS") {
            return Some("tiktok".into());
        }
        if c.contains("TKP") {
            return Some("tokopedia".into());
        }
    }
    if lower.contains("shopee") || lower.contains("spx") {
        Some("shopee".into())
    } else if lower.contains("tokopedia") {
        Some("tokopedia".into())
    } else if lower.contains("tiktok") {
        Some("tiktok".into())
    } else {
        None
    }
}

fn detect_courier(lower: &str, awb: Option<&str>) -> Option<String> {
    if let Some(a) = awb {
        if a.starts_with("JP") || a.starts_with("JX") || a.starts_with("JD") {
            return Some("jnt".into());
        }
        if a.starts_with("00") {
            return Some("sicepat".into());
        }
    }
    for (needle, code) in [
        ("j&t", "jnt"),
        ("jnt", "jnt"),
        ("sicepat", "sicepat"),
        ("jne", "jne"),
        ("pos indonesia", "pos"),
        ("anteraja", "anteraja"),
    ] {
        if lower.contains(needle) {
            return Some(code.into());
        }
    }
    None
}

fn detect_weight_grams(lower: &str) -> Option<i32> {
    let tokens: Vec<&str> = lower.split_whitespace().collect();
    for (idx, raw) in tokens.iter().enumerate() {
        let clean = raw.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != ',');
        if let Some(num_part) = clean.strip_suffix("kg")
            && let Some(g) = parse_decimal_to_grams(num_part, 1000.0)
        {
            return Some(g);
        }
        for suffix in ["gram", "gr", "g"] {
            if let Some(num_part) = clean.strip_suffix(suffix)
                && !num_part.is_empty()
                && num_part.chars().all(|c| c.is_ascii_digit() || c == '.' || c == ',')
                && let Some(g) = parse_decimal_to_grams(num_part, 1.0)
            {
                return Some(g);
            }
        }
        if idx + 1 < tokens.len() {
            let next = tokens[idx + 1].trim_matches(|c: char| !c.is_ascii_alphabetic());
            if matches!(next, "kg" | "kilogram")
                && let Some(g) = parse_decimal_to_grams(clean, 1000.0)
            {
                return Some(g);
            }
            if matches!(next, "g" | "gr" | "gram")
                && let Some(g) = parse_decimal_to_grams(clean, 1.0)
            {
                return Some(g);
            }
        }
    }
    None
}

fn parse_decimal_to_grams(raw: &str, multiplier: f64) -> Option<i32> {
    let trimmed = raw.trim();
    let normalized = if (multiplier - 1.0).abs() < f64::EPSILON
        && let Some((head, tail)) = trimmed.split_once('.')
        && !head.is_empty()
        && head.chars().all(|c| c.is_ascii_digit())
        && tail.len() == 3
        && tail.chars().all(|c| c.is_ascii_digit())
    {
        format!("{head}{tail}")
    } else {
        trimmed.replace(',', ".")
    };
    let val = normalized.parse::<f64>().ok()?;
    if !val.is_finite() || val <= 0.0 {
        return None;
    }
    let grams = (val * multiplier).round() as i32;
    (10..=100_000).contains(&grams).then_some(grams)
}

fn detect_condition(lower: &str) -> Option<String> {
    if lower.contains("rusak")
        || lower.contains("robek")
        || lower.contains("kosong")
        || lower.contains("ditukar")
        || lower.contains("pecah")
    {
        Some("damaged_or_swapped".into())
    } else if lower.contains("hilang") || lower.contains("lost") {
        Some("lost_in_transit".into())
    } else if lower.contains("utuh") || lower.contains("bagus") || lower.contains("lengkap") {
        Some("good_restock".into())
    } else {
        None
    }
}

fn detect_rupiah_amount(text: &str) -> Option<i64> {
    let mut prioritized = Vec::new();
    let mut general = Vec::new();

    for line in text.lines() {
        let lower = line.to_lowercase();
        let is_total_line = lower.contains("total")
            || lower.contains("jumlah")
            || lower.contains("tagihan")
            || lower.contains("bayar")
            || lower.contains("tunai");

        for val in extract_numbers_from_line(line, lower.contains("rp") || is_total_line) {
            if is_total_line {
                prioritized.push(val);
            } else {
                general.push(val);
            }
        }
    }

    prioritized.into_iter().max().or_else(|| general.into_iter().max())
}

fn extract_numbers_from_line(line: &str, allow_plain_thousands: bool) -> Vec<i64> {
    let mut out = Vec::new();
    let lower = line.to_lowercase();
    let has_rp = lower.contains("rp") || lower.contains("idr");
    if !has_rp && !allow_plain_thousands {
        return out;
    }

    for raw_tok in line.split(|c: char| c.is_whitespace() || matches!(c, ':' | '=' | ';' | '(' | ')' | '|')) {
        let t = raw_tok
            .trim_matches(|c: char| !c.is_ascii_digit())
            .trim_start_matches("Rp")
            .trim_start_matches("rp");
        if t.is_empty() {
            continue;
        }
        // Strip `,00` or `.00` trailing decimals if preceded by thousand separators
        let stripped = if t.len() > 3
            && (t.ends_with(",00") || t.ends_with(".00"))
            && (t[..t.len() - 3].contains('.') || t[..t.len() - 3].contains(','))
        {
            &t[..t.len() - 3]
        } else {
            t
        };
        let digits: String = stripped.chars().filter(char::is_ascii_digit).collect();
        if let Ok(val) = digits.parse::<i64>()
            && (1_000..=500_000_000).contains(&val)
            && !(2020..=2035).contains(&val)
        {
            out.push(val);
        }
    }
    out
}

fn detect_period_month(text: &str) -> Option<String> {
    // Match YYYY-MM or DD/MM/YYYY or DD-MM-YYYY
    for tok in text.split(|c: char| c.is_whitespace() || c == ',' || c == ';') {
        let clean = tok.trim_matches(|c: char| !c.is_ascii_digit() && c != '-' && c != '/');
        let parts: Vec<&str> = clean.split(['-', '/']).collect();
        if parts.len() >= 2 {
            if parts[0].len() == 4
                && let (Ok(y), Ok(m)) = (parts[0].parse::<i32>(), parts[1].parse::<u32>())
                && (2024..=2030).contains(&y)
                && (1..=12).contains(&m)
            {
                return Some(format!("{y:04}-{m:02}"));
            }
            if parts.len() == 3
                && parts[2].len() == 4
                && let (Ok(m), Ok(y)) = (parts[1].parse::<u32>(), parts[2].parse::<i32>())
                && (2024..=2030).contains(&y)
                && (1..=12).contains(&m)
            {
                return Some(format!("{y:04}-{m:02}"));
            }
        }
    }
    None
}

fn detect_expense_category(lower: &str) -> (&'static str, &'static str) {
    if lower.contains("lakban")
        || lower.contains("kardus")
        || lower.contains("karton")
        || lower.contains("bubble")
        || lower.contains("polymailer")
        || lower.contains("plastik")
        || lower.contains("thermal")
    {
        ("packaging", "Belanja Kemasan & Perlengkapan Packing")
    } else if lower.contains("meta")
        || lower.contains("facebook")
        || lower.contains("iklan")
        || lower.contains("ads")
        || lower.contains("kampanye")
    {
        ("external_ads", "Biaya Iklan Luar Marketplace")
    } else if lower.contains("gaji") || lower.contains("upah") || lower.contains("lembur") || lower.contains("admin") {
        ("payroll", "Upah & Operasional Tim Packing")
    } else if lower.contains("pln")
        || lower.contains("listrik")
        || lower.contains("token")
        || lower.contains("internet")
        || lower.contains("wifi")
        || lower.contains("indihome")
    {
        ("utilities", "Listrik & Internet Gudang")
    } else {
        ("other", "Pengeluaran Operasional Toko")
    }
}

fn detect_vendor_name(text: &str) -> Option<String> {
    for line in text.lines().map(str::trim).filter(|l| l.len() >= 3) {
        let lower = line.to_lowercase();
        if lower.starts_with("tanggal")
            || lower.starts_with("no")
            || lower.starts_with("struk")
            || lower.starts_with("nota")
            || lower.contains("total")
            || line.chars().all(|c| c.is_ascii_digit() || c.is_ascii_punctuation())
        {
            continue;
        }
        return Some(line.chars().take(60).collect());
    }
    None
}

/// Cross-checks extracted `order_code` against the owner's `settlement_rows` table in MySQL.
pub async fn verify_against_ledger(
    owner_id: u64,
    order_code: Option<&str>,
    can_view_financials: bool,
) -> laravel::Result<Option<LedgerCrossCheck>> {
    let Some(raw_code) = order_code.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };

    let bare = raw_code.trim_start_matches('#').to_uppercase();
    let with_hash = format!("#{bare}");

    let found = SettlementRow::query()
        .filter(
            SettlementRow::user_id.eq(owner_id)
                & (SettlementRow::order_code.eq(with_hash.clone()) | SettlementRow::order_code.eq(bare.clone())),
        )
        .first()
        .await?;

    let Some(row) = found else {
        return Ok(Some(LedgerCrossCheck {
            matched: false,
            order_code: Some(raw_code.to_string()),
            platform: None,
            sku_code: None,
            order_status: None,
            shipping_region: None,
            gross_amount_idr: None,
            discrepancy_idr: None,
            recommended_claim_idr: None,
            summary: format!("Nomor pesanan {raw_code} belum ditemukan di mutasi CSV toko."),
        }));
    };

    let recommended_claim = if row.discrepancy_idr > 0 {
        row.discrepancy_idr
    } else if row.order_status == "returned_cod" || row.order_status == "lost_parcel" {
        (row.gross_amount_idr - row.seller_voucher_idr - row.admin_fee_idr + row.cod_return_fee_idr).max(0)
    } else {
        0
    };

    let summary = if can_view_financials {
        if row.discrepancy_idr > 0 {
            format!(
                "Cocok dengan pesanan {} ({}, SKU {}) · Terdeteksi selisih {}",
                row.order_code,
                row.platform.to_uppercase(),
                row.sku_code,
                format_idr(row.discrepancy_idr)
            )
        } else {
            format!(
                "Cocok dengan pesanan {} ({}, SKU {}, status: {}) · Nilai bruto {}",
                row.order_code,
                row.platform.to_uppercase(),
                row.sku_code,
                row.order_status,
                format_idr(row.gross_amount_idr)
            )
        }
    } else {
        format!(
            "Cocok dengan pesanan {} ({}, SKU {}, status: {})",
            row.order_code,
            row.platform.to_uppercase(),
            row.sku_code,
            row.order_status
        )
    };

    Ok(Some(LedgerCrossCheck {
        matched: true,
        order_code: Some(row.order_code),
        platform: Some(row.platform),
        sku_code: Some(row.sku_code),
        order_status: Some(row.order_status),
        shipping_region: Some(row.shipping_region),
        gross_amount_idr: can_view_financials.then_some(row.gross_amount_idr),
        discrepancy_idr: can_view_financials.then_some(row.discrepancy_idr),
        recommended_claim_idr: can_view_financials.then_some(recommended_claim),
        summary,
    }))
}

/// Scans an image using SVG direct read -> Gemini Vision 5-key pool -> honest browser Tesseract fallback flag.
pub async fn scan_document_image(
    cfg: &NusawacheIntegrations,
    owner_id: u64,
    can_view_financials: bool,
    bytes: &[u8],
    mime_type: &str,
    mode: &str,
) -> laravel::Result<OcrExtractionResult> {
    // Fast-path 1: SVG evidence/receipt labels can be read directly without burning Vision API quota.
    if mime_type.contains("svg") || bytes.starts_with(b"<svg") || bytes.starts_with(b"<?xml") {
        let raw_svg = String::from_utf8_lossy(bytes);
        let extracted = extract_svg_text(&raw_svg);
        let mut parsed = parse_indonesian_ocr_text(&extracted, mode);
        parsed.engine = "svg_direct_ocr".into();
        parsed.ledger_check =
            verify_against_ledger(owner_id, parsed.order_code.as_deref(), can_view_financials).await?;
        return Ok(parsed);
    }

    let key_pool = cfg.gemini_key_pool();
    if key_pool.is_empty() {
        return Ok(OcrExtractionResult {
            engine: "local_fallback_needed".into(),
            fallback_local_ocr: true,
            mode: mode.to_string(),
            raw_text: String::new(),
            order_code: None,
            awb_number: None,
            platform: None,
            courier: None,
            weight_grams: None,
            physical_condition: None,
            vendor_name: None,
            period_month: None,
            amount_idr: None,
            category: None,
            title: None,
            notes: Some("Kunci Gemini belum tersedia, beralih ke OCR lokal browser.".into()),
            ledger_check: None,
        });
    }

    let prompt = if mode == "receipt" {
        "Baca teks struk atau nota pengeluaran Indonesia pada gambar ini secara teliti. Jangan pernah mengarang angka yang tidak tertulis. Kembalikan JSON murni dengan field: raw_text (string seluruh teks terbaca), vendor_name (string atau null), period_month (format YYYY-MM atau null), amount_idr (integer total pembayaran Rupiah tanpa titik/koma atau null), category (pilih satu: packaging, payroll, external_ads, utilities, other), title (ringkasan singkat pengeluaran Bahasa Indonesia), notes (rincian item singkat)."
    } else {
        "Baca teks label resi pengiriman, layar timbangan digital, atau paket retur e-commerce Indonesia pada gambar ini secara teliti. Jangan pernah mengarang data yang tidak terlihat. Kembalikan JSON murni dengan field: raw_text (string seluruh teks terbaca), order_code (nomor pesanan misal #SHP-... atau Order SN atau null), awb_number (nomor resi kurir atau null), platform (shopee, tiktok, tokopedia, atau null), courier (jne, jnt, sicepat, pos, anteraja, atau null), weight_grams (integer berat dalam gram, konversi kg ke gram bila tertulis kg, atau null), physical_condition (good_restock, damaged_or_swapped, atau null), notes (ringkasan kondisi/label Bahasa Indonesia)."
    };

    let b64 = encode_base64(bytes);
    let body = json!({
        "contents": [{
            "parts": [
                { "text": prompt },
                {
                    "inline_data": {
                        "mime_type": mime_type,
                        "data": b64
                    }
                }
            ]
        }],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 500,
            "responseMimeType": "application/json"
        }
    });

    let mut invalid_keys = std::collections::HashSet::new();
    for model in cfg.fallback_models() {
        for (key_idx, api_key) in key_pool.iter().enumerate() {
            if invalid_keys.contains(&key_idx) || is_in_cooldown(key_idx, &model) {
                continue;
            }
            let url = format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            );
            let Ok(resp) = client::post(&url)
                .redact_url()
                .timeout(18.seconds())
                .json(body.clone())
                .await
            else {
                continue;
            };
            let status = resp.status().as_u16();
            if status == 429 {
                mark_cooldown(key_idx, &model, VISION_COOLDOWN_SECS);
                continue;
            }
            if status == 401 || status == 403 {
                invalid_keys.insert(key_idx);
                continue;
            }
            if !(200..300).contains(&status) {
                continue;
            }

            let Ok(payload) = resp.json::<Value>() else {
                continue;
            };
            let Some(text_out) = payload["candidates"][0]["content"]["parts"][0]["text"].as_str() else {
                continue;
            };

            let clean_json = text_out
                .trim()
                .trim_start_matches("```json")
                .trim_start_matches("```")
                .trim_end_matches("```")
                .trim();

            if let Ok(val) = serde_json::from_str::<Value>(clean_json) {
                let raw_text = val["raw_text"].as_str().unwrap_or("").to_string();
                let mut fallback_parsed = parse_indonesian_ocr_text(&raw_text, mode);
                fallback_parsed.engine = format!("gemini_vision:{model}");
                fallback_parsed.fallback_local_ocr = false;

                if let Some(v) = val["order_code"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.order_code = Some(v.trim().to_string());
                }
                if let Some(v) = val["awb_number"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.awb_number = Some(v.trim().to_string());
                }
                if let Some(v) = val["platform"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.platform = Some(v.trim().to_lowercase());
                }
                if let Some(v) = val["courier"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.courier = Some(v.trim().to_lowercase());
                }
                if let Some(v) = val["weight_grams"].as_i64().filter(|&n| n > 0) {
                    fallback_parsed.weight_grams = Some(v as i32);
                }
                if let Some(v) = val["physical_condition"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.physical_condition = Some(v.trim().to_string());
                }
                if let Some(v) = val["vendor_name"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.vendor_name = Some(v.trim().to_string());
                }
                if let Some(v) = val["period_month"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.period_month = Some(v.trim().to_string());
                }
                if let Some(v) = val["amount_idr"].as_i64().filter(|&n| n > 0) {
                    fallback_parsed.amount_idr = Some(v);
                }
                if let Some(v) = val["category"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.category = Some(v.trim().to_lowercase());
                }
                if let Some(v) = val["title"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.title = Some(v.trim().to_string());
                }
                if let Some(v) = val["notes"].as_str().filter(|s| !s.trim().is_empty()) {
                    fallback_parsed.notes = Some(v.trim().to_string());
                }

                fallback_parsed.ledger_check =
                    verify_against_ledger(owner_id, fallback_parsed.order_code.as_deref(), can_view_financials).await?;
                return Ok(fallback_parsed);
            }
        }
    }

    Ok(OcrExtractionResult {
        engine: "local_fallback_needed".into(),
        fallback_local_ocr: true,
        mode: mode.to_string(),
        raw_text: String::new(),
        order_code: None,
        awb_number: None,
        platform: None,
        courier: None,
        weight_grams: None,
        physical_condition: None,
        vendor_name: None,
        period_month: None,
        amount_idr: None,
        category: None,
        title: None,
        notes: Some("Kuota Vision penuh sementara, menjalankan OCR lokal browser.".into()),
        ledger_check: None,
    })
}
