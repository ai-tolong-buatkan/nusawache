use std::collections::HashMap;
use std::io::Cursor;

use calamine::{Data, Reader, Xlsx};
use serde::Serialize;

use crate::models::{TaxBupotRow, User};

const MAX_XLSX_ENTRIES: usize = 256;
const MAX_XLSX_ENTRY_BYTES: u64 = 32 * 1024 * 1024;
const MAX_XLSX_TOTAL_BYTES: u64 = 48 * 1024 * 1024;
const MAX_XLSX_RATIO: u64 = 100;
const MAX_XLSX_ROWS: usize = 50_000;
const MAX_XLSX_COLS: usize = 256;

#[derive(Debug, Clone, Serialize)]
pub struct SchemaMappingItem {
    pub source: String,
    pub target: String,
    pub accuracy: String,
}

#[derive(Debug, Clone)]
pub struct NormalizedRow {
    pub platform: String,
    pub order_code: String,
    pub sku_code: String,
    pub quantity: i32,
    pub order_status: String,
    pub payment_method: String,
    pub shipping_region: String,
    pub period_month: String,
    pub gross_amount_idr: i64,
    pub seller_voucher_idr: i64,
    pub platform_voucher_idr: i64,
    pub admin_fee_idr: i64,
    pub service_fee_idr: i64,
    pub affiliate_fee_idr: i64,
    pub ad_cost_idr: i64,
    pub cod_return_fee_idr: i64,
    pub pph22_withheld_idr: i64,
    pub actual_payout_idr: i64,
}

#[derive(Debug, Clone)]
pub struct ParsedSettlementCsv {
    pub detected_platform: String,
    pub mappings: Vec<SchemaMappingItem>,
    pub rows: Vec<NormalizedRow>,
    pub skipped_rows: usize,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct NormalizedBupotRow {
    pub platform: String,
    pub period_month: String,
    pub bupot_number: String,
    pub order_code: String,
    pub reported_dpp_idr: i64,
    pub valid_dpp_idr: i64,
    pub pph22_reported_idr: i64,
    pub issue_note: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ParsedBupotCsv {
    pub detected_platform: String,
    pub rows: Vec<NormalizedBupotRow>,
    pub skipped_rows: usize,
    pub errors: Vec<String>,
}

pub fn parse_settlement_csv(raw: &str, hint_platform: Option<&str>) -> ParsedSettlementCsv {
    parse_settlement_csv_with_overrides(raw, hint_platform, None)
}

pub fn parse_settlement_csv_with_overrides(
    raw: &str,
    hint_platform: Option<&str>,
    overrides: Option<&HashMap<String, String>>,
) -> ParsedSettlementCsv {
    let content = raw.strip_prefix('\u{feff}').unwrap_or(raw);
    let delimiter = detect_delimiter(content);
    let records = parse_rfc4180(content, delimiter);

    if records.is_empty() {
        return ParsedSettlementCsv {
            detected_platform: hint_platform.unwrap_or("shopee").to_string(),
            mappings: Vec::new(),
            rows: Vec::new(),
            skipped_rows: 0,
            errors: vec!["File CSV kosong atau tidak memiliki baris judul kolom.".into()],
        };
    }

    let headers: Vec<String> = records[0].iter().map(|h| normalize_header(h)).collect();
    let header_index: HashMap<String, usize> = headers
        .iter()
        .enumerate()
        .map(|(idx, name)| (name.clone(), idx))
        .collect();

    let detected_platform = detect_platform(&headers, hint_platform);
    let mut mappings = Vec::new();

    let col_order = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "order_sn",
            "order_id",
            "order_code",
            "no_pesanan",
            "invoice",
            "nomor_invoice",
        ],
        "order_code",
        &mut mappings,
    );
    let col_sku = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["sku_code", "sku", "seller_sku", "kode_sku", "produk"],
        "sku_code",
        &mut mappings,
    );
    let col_qty = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["quantity", "qty", "jumlah"],
        "quantity",
        &mut mappings,
    );
    let col_status = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["order_status", "status", "status_pesanan"],
        "order_status",
        &mut mappings,
    );
    let col_payment = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["payment_method", "metode_pembayaran", "cod"],
        "payment_method",
        &mut mappings,
    );
    let col_region = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["shipping_region", "region", "provinsi", "province", "kota"],
        "shipping_region",
        &mut mappings,
    );
    let col_period = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["period_month", "periode", "bulan"],
        "period_month",
        &mut mappings,
    );
    let col_gross = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "gross_amount_idr",
            "gross_amount",
            "harga_bruto",
            "total_penjualan",
            "subtotal",
            "order_amount",
        ],
        "gross_amount_idr",
        &mut mappings,
    );
    let col_seller_voucher = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "seller_voucher_idr",
            "seller_voucher",
            "voucher_toko",
            "seller_discount",
            "diskon_penjual",
        ],
        "seller_voucher_idr",
        &mut mappings,
    );
    let col_platform_voucher = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "platform_voucher_idr",
            "platform_voucher",
            "voucher_platform",
            "platform_subsidy",
            "subsidi_ongkir_idr",
        ],
        "platform_voucher_idr",
        &mut mappings,
    );
    let col_admin = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "admin_fee_idr",
            "admin_fee",
            "biaya_admin",
            "commission_fee",
            "platform_fee_idr",
        ],
        "admin_fee_idr",
        &mut mappings,
    );
    let col_service = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["service_fee_idr", "service_fee", "biaya_layanan", "service_&_admin_fee"],
        "service_fee_idr",
        &mut mappings,
    );
    let col_affiliate = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["affiliate_fee_idr", "affiliate_fee", "komisi_afiliasi"],
        "affiliate_fee_idr",
        &mut mappings,
    );
    let col_ad = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["ad_cost_idr", "ad_cost", "biaya_iklan"],
        "ad_cost_idr",
        &mut mappings,
    );
    let col_cod_fee = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "cod_return_fee_idr",
            "cod_return_fee",
            "ongkir_retur",
            "return_shipping_fee",
        ],
        "cod_return_fee_idr",
        &mut mappings,
    );
    let col_pph22 = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &["pph22_withheld_idr", "pph22_withheld", "pph22", "pph_22", "pajak_pph22"],
        "pph22_withheld_idr",
        &mut mappings,
    );
    let col_payout = find_col_with_override(
        &header_index,
        &records[0],
        overrides,
        &[
            "actual_payout_idr",
            "net_payout_idr",
            "total_settlement_idr",
            "total_settlement_amount",
            "dana_cair",
            "payout",
            "settlement",
        ],
        "actual_payout_idr",
        &mut mappings,
    );

    let mut rows = Vec::new();
    let mut skipped_rows = 0usize;
    let mut errors = Vec::new();

    for (line_idx, record) in records.iter().enumerate().skip(1) {
        if record.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let Some(order_code) = col_order
            .and_then(|i| record.get(i))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
        else {
            skipped_rows += 1;
            if errors.len() < 10 {
                errors.push(format!("Baris {} dilewati: kolom order_code kosong.", line_idx + 1));
            }
            continue;
        };

        let gross = get_i64(record, col_gross);
        let seller_voucher = get_i64(record, col_seller_voucher).abs();
        let platform_voucher = get_i64(record, col_platform_voucher).abs();
        let admin_fee = get_i64(record, col_admin).abs();
        let service_fee = get_i64(record, col_service).abs();
        let affiliate_fee = get_i64(record, col_affiliate).abs();
        let ad_cost = get_i64(record, col_ad).abs();
        let cod_return_fee = get_i64(record, col_cod_fee).abs();
        let pph22 = get_i64(record, col_pph22).abs();
        let actual_payout = if col_payout.is_some() {
            get_i64(record, col_payout)
        } else {
            gross - seller_voucher - admin_fee - service_fee - affiliate_fee - cod_return_fee - pph22
        };

        let raw_status = get_str(record, col_status).to_lowercase();
        let order_status = if raw_status.contains("lost") || raw_status.contains("hilang") {
            "lost_parcel"
        } else if raw_status.contains("cancel") || raw_status.contains("batal") {
            "canceled"
        } else if raw_status.contains("return") || raw_status.contains("retur") || raw_status.contains("rts") {
            "returned_cod"
        } else {
            "completed"
        };

        let raw_payment = get_str(record, col_payment).to_lowercase();
        let payment_method = if raw_payment.contains("cod") || order_status == "returned_cod" {
            "cod"
        } else {
            "non_cod"
        };

        let sku_code = {
            let v = get_str(record, col_sku);
            if v.is_empty() { "Kamis-Batik-M".to_string() } else { v }
        };

        let shipping_region = {
            let v = get_str(record, col_region);
            if v.is_empty() { "Jawa Barat".to_string() } else { v }
        };

        let period_month = {
            let v = get_str(record, col_period);
            if v.len() >= 7 {
                v[..7].to_string()
            } else {
                "2026-12".to_string()
            }
        };

        let quantity = get_i64(record, col_qty).max(1) as i32;

        rows.push(NormalizedRow {
            platform: detected_platform.clone(),
            order_code,
            sku_code,
            quantity,
            order_status: order_status.to_string(),
            payment_method: payment_method.to_string(),
            shipping_region,
            period_month,
            gross_amount_idr: gross,
            seller_voucher_idr: seller_voucher,
            platform_voucher_idr: platform_voucher,
            admin_fee_idr: admin_fee,
            service_fee_idr: service_fee,
            affiliate_fee_idr: affiliate_fee,
            ad_cost_idr: ad_cost,
            cod_return_fee_idr: cod_return_fee,
            pph22_withheld_idr: pph22,
            actual_payout_idr: actual_payout,
        });
    }

    ParsedSettlementCsv {
        detected_platform,
        mappings,
        rows,
        skipped_rows,
        errors,
    }
}

pub fn build_coretax_csv(rows: &[TaxBupotRow], user: &User) -> String {
    let mut out = String::from("\u{feff}");
    out.push_str("NPWP_16,Nama_Entitas,Status_Pajak,No_Bukti_Potong,Platform,Periode,No_Order,DPP_Dilaporkan_Platform,DPP_Valid_PMK37,PPh22_Dipotong_0.5%,PPh22_Seharusnya_0.5%,Selisih_Lebih_Potong,Catatan_Rekonsiliasi\r\n");

    for row in rows {
        let fields = [
            csv_escape(&user.npwp16),
            csv_escape(&user.entity_name),
            csv_escape(&user.tax_status),
            csv_escape(&row.bupot_number),
            csv_escape(&row.platform),
            csv_escape(&row.period_month),
            csv_escape(&row.order_code),
            row.reported_dpp_idr.to_string(),
            row.valid_dpp_idr.to_string(),
            row.pph22_reported_idr.to_string(),
            row.pph22_expected_idr.to_string(),
            row.pph22_diff_idr.to_string(),
            csv_escape(row.issue_note.as_deref().unwrap_or("Sesuai")),
        ];
        out.push_str(&fields.join(","));
        out.push_str("\r\n");
    }

    out
}

pub fn parse_bupot_csv(raw: &str, hint_platform: Option<&str>) -> ParsedBupotCsv {
    let content = raw.strip_prefix('\u{feff}').unwrap_or(raw);
    let delimiter = detect_delimiter(content);
    let records = parse_rfc4180(content, delimiter);

    if records.is_empty() {
        return ParsedBupotCsv {
            detected_platform: hint_platform.unwrap_or("shopee").to_string(),
            rows: Vec::new(),
            skipped_rows: 0,
            errors: vec!["File CSV e-Bupot kosong atau tidak memiliki baris judul kolom.".into()],
        };
    }

    let headers: Vec<String> = records[0].iter().map(|h| normalize_header(h)).collect();
    let header_index: HashMap<String, usize> = headers
        .iter()
        .enumerate()
        .map(|(idx, name)| (name.clone(), idx))
        .collect();

    let detected_platform = detect_platform(&headers, hint_platform);
    let mut dummy = Vec::new();

    let col_bupot = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &["no_bukti_potong", "bupot_number", "nomor_bupot", "no_bupot", "id_bupot"],
        "bupot_number",
        &mut dummy,
    );
    let col_order = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &[
            "no_order",
            "order_code",
            "order_sn",
            "order_id",
            "no_pesanan",
            "invoice",
        ],
        "order_code",
        &mut dummy,
    );
    let col_platform = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &["platform", "kanal", "marketplace"],
        "platform",
        &mut dummy,
    );
    let col_period = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &["periode", "period_month", "masa_pajak", "bulan"],
        "period_month",
        &mut dummy,
    );
    let col_reported_dpp = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &[
            "dpp_dilaporkan_platform",
            "reported_dpp_idr",
            "reported_dpp",
            "dpp_platform",
            "dpp_bupot",
            "dpp",
        ],
        "reported_dpp_idr",
        &mut dummy,
    );
    let col_valid_dpp = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &[
            "dpp_valid_pmk37",
            "valid_dpp_idr",
            "valid_dpp",
            "dpp_valid",
            "dpp_seharusnya",
        ],
        "valid_dpp_idr",
        &mut dummy,
    );
    let col_pph22 = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &[
            "pph22_dipotong_05%",
            "pph22_dipotong",
            "pph22_reported_idr",
            "pph22",
            "pph_22",
            "nilai_pph22",
        ],
        "pph22_reported_idr",
        &mut dummy,
    );
    let col_note = find_col_with_override(
        &header_index,
        &records[0],
        None,
        &["catatan_rekonsiliasi", "issue_note", "catatan", "keterangan"],
        "issue_note",
        &mut dummy,
    );

    let mut rows = Vec::new();
    let mut skipped_rows = 0usize;
    let mut errors = Vec::new();

    for (line_idx, record) in records.iter().enumerate().skip(1) {
        if record.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let order_code = get_str(record, col_order);
        let bupot_number = {
            let b = get_str(record, col_bupot);
            if b.is_empty() && !order_code.is_empty() {
                let prefix = "BP22-CSV-";
                let suffix: String = order_code.chars().take(80 - prefix.len()).collect();
                format!("{prefix}{suffix}")
            } else {
                b
            }
        };
        if order_code.is_empty() && bupot_number.is_empty() {
            skipped_rows += 1;
            if errors.len() < 10 {
                errors.push(format!(
                    "Baris {} dilewati: nomor order dan bukti potong kosong.",
                    line_idx + 1
                ));
            }
            continue;
        }

        let reported_dpp = get_i64(record, col_reported_dpp).abs();
        let valid_dpp = if col_valid_dpp.is_some() {
            get_i64(record, col_valid_dpp).abs()
        } else {
            reported_dpp
        };
        let pph22_reported = if col_pph22.is_some() {
            get_i64(record, col_pph22).abs()
        } else {
            (reported_dpp * 5) / 1_000
        };
        let row_platform = {
            let p = get_str(record, col_platform).to_lowercase();
            if p.is_empty() { detected_platform.clone() } else { p }
        };
        let period_month = {
            let v = get_str(record, col_period);
            if v.len() >= 7 {
                v[..7].to_string()
            } else {
                "2026-12".to_string()
            }
        };
        let note = {
            let v = get_str(record, col_note);
            if v.is_empty() { None } else { Some(v) }
        };

        rows.push(NormalizedBupotRow {
            platform: row_platform,
            period_month,
            bupot_number,
            order_code: if order_code.is_empty() {
                format!("#CSV-{}", line_idx)
            } else {
                order_code
            },
            reported_dpp_idr: reported_dpp,
            valid_dpp_idr: valid_dpp,
            pph22_reported_idr: pph22_reported,
            issue_note: note,
        });
    }

    ParsedBupotCsv {
        detected_platform,
        rows,
        skipped_rows,
        errors,
    }
}

pub fn build_sample_settlement_csv() -> &'static str {
    "\u{feff}Order SN,SKU,Jumlah,Status Pesanan,Metode Pembayaran,Provinsi,Periode,Harga Bruto,Voucher Toko,Biaya Admin,Biaya Layanan,Ongkir Retur,PPh22,Dana Cair\r\n\
#SHP-2612-9901,Kamis-Batik-M,2,Selesai,COD,Jawa Barat,2026-12,258000,25000,15480,14000,0,1290,192230\r\n\
#SHP-2612-9902,Tunik-Linen-Cream,1,Retur COD,COD,Sumatera Utara,2026-12,158000,0,0,0,36000,790,-36790\r\n\
#SHP-2612-9903,Outer-Tenun-Sage,1,Selesai,Non COD,Jabodetabek,2026-12,215000,0,12900,5375,0,0,196725\r\n"
}

pub fn build_sample_bupot_csv() -> &'static str {
    "\u{feff}No_Bukti_Potong,Platform,Periode,No_Order,DPP_Dilaporkan_Platform,DPP_Valid_PMK37,PPh22_Dipotong_0.5%,Catatan_Rekonsiliasi\r\n\
BP22-SHP-901,shopee,2026-12,#SHP-2612-9901,258000,233000,1290,Voucher toko ikut dihitung ke DPP PPh 22\r\n\
BP22-SHP-902,shopee,2026-12,#SHP-2612-9902,158000,0,790,Potongan PPh 22 pesanan retur COD belum dikembalikan\r\n"
}

fn csv_escape(value: &str) -> String {
    // Neutralize spreadsheet formula/script injection (=, +, -, @, tab, CR) on text fields.
    let neutralized = if value
        .chars()
        .next()
        .is_some_and(|ch| matches!(ch, '=' | '+' | '-' | '@' | '\t' | '\r'))
    {
        format!("'{value}")
    } else {
        value.to_string()
    };

    if neutralized.contains(',')
        || neutralized.contains('"')
        || neutralized.contains('\n')
        || neutralized.contains('\r')
    {
        format!("\"{}\"", neutralized.replace('"', "\"\""))
    } else {
        neutralized
    }
}

fn detect_delimiter(content: &str) -> char {
    let first_line = content.lines().next().unwrap_or("");
    let commas = first_line.matches(',').count();
    let semis = first_line.matches(';').count();
    if semis > commas { ';' } else { ',' }
}

fn detect_platform(headers: &[String], hint: Option<&str>) -> String {
    if let Some(p) = hint.filter(|s| !s.trim().is_empty()) {
        return p.to_lowercase();
    }
    let joined = headers.join(" ");
    if joined.contains("tiktok") || joined.contains("settlement_amount") {
        "tiktok".into()
    } else if joined.contains("invoice") || joined.contains("dana_cair") {
        "tokopedia".into()
    } else {
        "shopee".into()
    }
}

fn normalize_header(raw: &str) -> String {
    raw.trim()
        .to_lowercase()
        .replace(['(', ')', '.', '-', '/'], "")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join("_")
}

fn find_col_with_override(
    index: &HashMap<String, usize>,
    original_headers: &[String],
    overrides: Option<&HashMap<String, String>>,
    candidates: &[&str],
    target: &str,
    mappings: &mut Vec<SchemaMappingItem>,
) -> Option<usize> {
    if let Some(custom_source) = overrides.and_then(|m| m.get(target)).filter(|s| !s.trim().is_empty()) {
        let custom_key = normalize_header(custom_source);
        if let Some(&pos) = index.get(&custom_key) {
            let source = original_headers.get(pos).cloned().unwrap_or_default();
            mappings.push(SchemaMappingItem {
                source: source.trim().to_string(),
                target: target.to_string(),
                accuracy: "Manual".into(),
            });
            return Some(pos);
        }
    }

    for candidate in candidates {
        let key = normalize_header(candidate);
        if let Some(&pos) = index.get(&key) {
            let source = original_headers.get(pos).cloned().unwrap_or_default();
            mappings.push(SchemaMappingItem {
                source: source.trim().to_string(),
                target: target.to_string(),
                accuracy: "100%".into(),
            });
            return Some(pos);
        }
    }
    None
}

fn get_str(record: &[String], col: Option<usize>) -> String {
    col.and_then(|i| record.get(i))
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

fn get_i64(record: &[String], col: Option<usize>) -> i64 {
    let raw = get_str(record, col);
    if raw.is_empty() {
        return 0;
    }
    let cleaned: String = raw
        .replace("Rp", "")
        .replace("rp", "")
        .replace([' ', '_'], "")
        .chars()
        .collect();
    if let Ok(v) = cleaned.parse::<i64>() {
        return v;
    }
    let normalized = if cleaned.contains(',') && cleaned.contains('.') {
        cleaned.replace('.', "").replace(',', ".")
    } else if cleaned.contains('.') && cleaned.matches('.').count() > 1 {
        cleaned.replace('.', "")
    } else {
        cleaned.replace(',', "")
    };
    normalized.parse::<f64>().map(|v| v.round() as i64).unwrap_or(0)
}

fn parse_rfc4180(input: &str, delimiter: char) -> Vec<Vec<String>> {
    let mut records = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(ch);
            }
        } else if ch == '"' && field.is_empty() {
            in_quotes = true;
        } else if ch == delimiter {
            row.push(std::mem::take(&mut field));
        } else if ch == '\r' {
            if chars.peek() == Some(&'\n') {
                chars.next();
            }
            row.push(std::mem::take(&mut field));
            records.push(std::mem::take(&mut row));
        } else if ch == '\n' {
            row.push(std::mem::take(&mut field));
            records.push(std::mem::take(&mut row));
        } else {
            field.push(ch);
        }
    }

    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        records.push(row);
    }

    records
}

fn rfc4180_quote(value: &str) -> String {
    if value.contains([',', '"', '\r', '\n']) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

fn read_u16_le(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset + 2)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_u32_le(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

/// Pre-validates a ZIP/XLSX central directory before calamine decompresses XML to block zip bombs and macros.
fn validate_xlsx_container(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < 22 || !bytes.starts_with(b"PK\x03\x04") {
        return Err("File .xlsx tidak valid atau bukan arsip Excel (.xlsx).".into());
    }

    let search_start = bytes.len().saturating_sub(65_557);
    let eocd_pos = (search_start..=bytes.len() - 22)
        .rev()
        .find(|&i| &bytes[i..i + 4] == b"PK\x05\x06")
        .ok_or_else(|| "Struktur arsip .xlsx tidak lengkap.".to_string())?;

    let entry_count = read_u16_le(bytes, eocd_pos + 10).unwrap_or(0) as usize;
    let cd_size = read_u32_le(bytes, eocd_pos + 12).unwrap_or(0) as usize;
    let cd_offset = read_u32_le(bytes, eocd_pos + 16).unwrap_or(0) as usize;

    if entry_count == 0 || entry_count > MAX_XLSX_ENTRIES {
        return Err("Arsip .xlsx tidak valid atau melebihi batas jumlah entri internal.".into());
    }
    let cd_end = cd_offset
        .checked_add(cd_size)
        .filter(|&end| end <= eocd_pos && cd_offset <= bytes.len())
        .ok_or_else(|| "Direktori arsip .xlsx tidak valid.".to_string())?;

    let mut pos = cd_offset;
    let mut total_uncompressed: u64 = 0;

    for _ in 0..entry_count {
        if pos + 46 > cd_end || &bytes[pos..pos + 4] != b"PK\x01\x02" {
            return Err("Header entri .xlsx tidak valid.".into());
        }
        let flags = read_u16_le(bytes, pos + 8).unwrap_or(0);
        if (flags & 1) != 0 {
            return Err("File .xlsx terenkripsi tidak didukung. Buka kunci password terlebih dahulu.".into());
        }
        let compressed = u64::from(read_u32_le(bytes, pos + 20).unwrap_or(0));
        let uncompressed = u64::from(read_u32_le(bytes, pos + 24).unwrap_or(0));
        let name_len = read_u16_le(bytes, pos + 28).unwrap_or(0) as usize;
        let extra_len = read_u16_le(bytes, pos + 30).unwrap_or(0) as usize;
        let comment_len = read_u16_le(bytes, pos + 32).unwrap_or(0) as usize;

        let name_end = pos + 46 + name_len;
        let next_pos = name_end + extra_len + comment_len;
        if next_pos > cd_end {
            return Err("Metadata entri .xlsx terpotong atau korup.".into());
        }
        let name = String::from_utf8_lossy(&bytes[pos + 46..name_end]).to_ascii_lowercase();
        if name.ends_with("vbaproject.bin") {
            return Err("File Excel bermakro tidak diizinkan. Simpan sebagai .xlsx tanpa makro.".into());
        }
        if uncompressed > MAX_XLSX_ENTRY_BYTES {
            return Err("Ukuran data internal .xlsx melebihi batas aman.".into());
        }
        if uncompressed > 65_536
            && (compressed == 0 || uncompressed > compressed.saturating_mul(MAX_XLSX_RATIO))
        {
            return Err("Rasio kompresi .xlsx mencurigakan dan ditolak demi keamanan.".into());
        }
        total_uncompressed = total_uncompressed
            .checked_add(uncompressed)
            .filter(|&sum| sum <= MAX_XLSX_TOTAL_BYTES)
            .ok_or_else(|| "Total ukuran hasil ekstrak .xlsx melebihi batas aman.".to_string())?;
        pos = next_pos;
    }

    Ok(())
}

fn format_xlsx_cell(cell: &Data) -> String {
    match cell {
        Data::Empty => String::new(),
        Data::String(s) => s.trim().to_string(),
        Data::Float(v) => {
            if v.is_finite() && v.fract() == 0.0 && v.abs() < 1e15 {
                format!("{:.0}", v)
            } else {
                v.to_string()
            }
        }
        Data::Int(v) => v.to_string(),
        Data::Bool(b) => if *b { "true" } else { "false" }.to_string(),
        Data::DateTime(dt) => dt.to_string(),
        Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
        Data::Error(_) => String::new(),
    }
}

/// Converts the first worksheet of a validated .xlsx workbook into RFC-4180 CSV text.
pub fn xlsx_bytes_to_csv(bytes: &[u8]) -> Result<String, String> {
    validate_xlsx_container(bytes)?;

    let mut workbook: Xlsx<_> =
        Xlsx::new(Cursor::new(bytes)).map_err(|_| "Gagal membuka file Excel .xlsx. Pastikan formatnya valid.".to_string())?;
    let first_sheet = workbook
        .sheet_names()
        .first()
        .cloned()
        .ok_or_else(|| "File .xlsx tidak memiliki lembar kerja (sheet).".to_string())?;
    let range = workbook
        .worksheet_range(&first_sheet)
        .map_err(|_| "Gagal membaca isi sheet pertama dari file .xlsx.".to_string())?;

    if range.height() > MAX_XLSX_ROWS || range.width() > MAX_XLSX_COLS {
        return Err(format!(
            "Jumlah baris atau kolom .xlsx melebihi batas ({MAX_XLSX_ROWS} baris / {MAX_XLSX_COLS} kolom)."
        ));
    }

    let mut out = String::new();
    for row in range.rows() {
        let mut line = Vec::with_capacity(row.len());
        let mut has_value = false;
        for cell in row {
            let formatted = format_xlsx_cell(cell);
            if !formatted.is_empty() {
                has_value = true;
            }
            line.push(rfc4180_quote(&formatted));
        }
        if has_value {
            out.push_str(&line.join(","));
            out.push_str("\r\n");
        }
    }

    if out.is_empty() {
        return Err("Sheet pertama pada file .xlsx kosong.".into());
    }

    Ok(out)
}

#[cfg(test)]
mod xlsx_tests {
    use super::*;

    #[test]
    fn rejects_non_zip_payload_disguised_as_xlsx() {
        let err = xlsx_bytes_to_csv(b"<html>not excel</html>").unwrap_err();
        assert!(err.contains("tidak valid"));
    }

    #[test]
    fn rejects_fake_zip_without_central_directory() {
        let mut fake = b"PK\x03\x04".to_vec();
        fake.extend_from_slice(&[0u8; 40]);
        assert!(xlsx_bytes_to_csv(&fake).is_err());
    }

    #[test]
    fn formats_whole_floats_without_decimal_suffix() {
        assert_eq!(format_xlsx_cell(&Data::Float(258000.0)), "258000");
        assert_eq!(format_xlsx_cell(&Data::Float(-5000.0)), "-5000");
        assert_eq!(format_xlsx_cell(&Data::Float(12.5)), "12.5");
        assert_eq!(rfc4180_quote("Batik, M"), "\"Batik, M\"");
        assert_eq!(rfc4180_quote("-5000"), "-5000");
    }

    #[test]
    fn rejects_zip_bomb_declared_uncompressed_ratio() {
        let mut buf = Vec::new();
        buf.extend_from_slice(b"PK\x03\x04");
        buf.extend_from_slice(&[0u8; 26]);
        let cd_offset = buf.len() as u32;
        let name = b"xl/worksheets/sheet1.xml";
        buf.extend_from_slice(b"PK\x01\x02");
        buf.extend_from_slice(&0u16.to_le_bytes()); // version made by
        buf.extend_from_slice(&0u16.to_le_bytes()); // version needed
        buf.extend_from_slice(&0u16.to_le_bytes()); // flags
        buf.extend_from_slice(&8u16.to_le_bytes()); // method deflate
        buf.extend_from_slice(&0u32.to_le_bytes()); // mod time/date
        buf.extend_from_slice(&0u32.to_le_bytes()); // crc
        buf.extend_from_slice(&2048u32.to_le_bytes()); // compressed 2 KB
        buf.extend_from_slice(&(10u32 * 1024 * 1024).to_le_bytes()); // uncompressed 10 MB (>100x)
        buf.extend_from_slice(&(name.len() as u16).to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes()); // extra
        buf.extend_from_slice(&0u16.to_le_bytes()); // comment
        buf.extend_from_slice(&0u16.to_le_bytes()); // disk
        buf.extend_from_slice(&0u16.to_le_bytes()); // int attr
        buf.extend_from_slice(&0u32.to_le_bytes()); // ext attr
        buf.extend_from_slice(&0u32.to_le_bytes()); // rel offset
        buf.extend_from_slice(name);
        let cd_size = (buf.len() as u32) - cd_offset;
        buf.extend_from_slice(b"PK\x05\x06");
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&cd_size.to_le_bytes());
        buf.extend_from_slice(&cd_offset.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());

        let err = validate_xlsx_container(&buf).unwrap_err();
        assert!(err.contains("kompresi"));
    }

    #[test]
    fn rejects_macro_vba_project_entry() {
        let mut buf = Vec::new();
        buf.extend_from_slice(b"PK\x03\x04");
        buf.extend_from_slice(&[0u8; 26]);
        let cd_offset = buf.len() as u32;
        let name = b"xl/vbaProject.bin";
        buf.extend_from_slice(b"PK\x01\x02");
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&128u32.to_le_bytes());
        buf.extend_from_slice(&128u32.to_le_bytes());
        buf.extend_from_slice(&(name.len() as u16).to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(name);
        let cd_size = (buf.len() as u32) - cd_offset;
        buf.extend_from_slice(b"PK\x05\x06");
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&cd_size.to_le_bytes());
        buf.extend_from_slice(&cd_offset.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());

        let err = validate_xlsx_container(&buf).unwrap_err();
        assert!(err.contains("makro"));
    }

    #[test]
    fn rejects_zero_compressed_oversized_entry() {
        let mut buf = Vec::new();
        buf.extend_from_slice(b"PK\x03\x04");
        buf.extend_from_slice(&[0u8; 26]);
        let cd_offset = buf.len() as u32;
        let name = b"xl/worksheets/sheet1.xml";
        buf.extend_from_slice(b"PK\x01\x02");
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&8u16.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes()); // compressed 0
        buf.extend_from_slice(&(128u32 * 1024).to_le_bytes()); // uncompressed 128 KB
        buf.extend_from_slice(&(name.len() as u16).to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());
        buf.extend_from_slice(name);
        let cd_size = (buf.len() as u32) - cd_offset;
        buf.extend_from_slice(b"PK\x05\x06");
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&cd_size.to_le_bytes());
        buf.extend_from_slice(&cd_offset.to_le_bytes());
        buf.extend_from_slice(&0u16.to_le_bytes());

        let err = validate_xlsx_container(&buf).unwrap_err();
        assert!(err.contains("kompresi"));
    }

    fn crc32(data: &[u8]) -> u32 {
        let mut crc = 0xFFFF_FFFFu32;
        for &byte in data {
            crc ^= u32::from(byte);
            for _ in 0..8 {
                let mask = (crc & 1).wrapping_neg();
                crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
            }
        }
        !crc
    }

    fn build_minimal_xlsx(sheet_xml: &str) -> Vec<u8> {
        let content_types = r#"<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>"#;
        let root_rels = r#"<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#;
        let workbook = r#"<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>"#;
        let wb_rels = r#"<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>"#;

        let files: [(&str, &[u8]); 5] = [
            ("[Content_Types].xml", content_types.as_bytes()),
            ("_rels/.rels", root_rels.as_bytes()),
            ("xl/workbook.xml", workbook.as_bytes()),
            ("xl/_rels/workbook.xml.rels", wb_rels.as_bytes()),
            ("xl/worksheets/sheet1.xml", sheet_xml.as_bytes()),
        ];

        let mut zip = Vec::new();
        let mut cd = Vec::new();
        for (name, data) in files {
            let local_offset = zip.len() as u32;
            let name_bytes = name.as_bytes();
            let size = data.len() as u32;
            let checksum = crc32(data);

            zip.extend_from_slice(b"PK\x03\x04");
            zip.extend_from_slice(&20u16.to_le_bytes());
            zip.extend_from_slice(&0u16.to_le_bytes());
            zip.extend_from_slice(&0u16.to_le_bytes()); // stored
            zip.extend_from_slice(&0u32.to_le_bytes());
            zip.extend_from_slice(&checksum.to_le_bytes());
            zip.extend_from_slice(&size.to_le_bytes());
            zip.extend_from_slice(&size.to_le_bytes());
            zip.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
            zip.extend_from_slice(&0u16.to_le_bytes());
            zip.extend_from_slice(name_bytes);
            zip.extend_from_slice(data);

            cd.extend_from_slice(b"PK\x01\x02");
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&checksum.to_le_bytes());
            cd.extend_from_slice(&size.to_le_bytes());
            cd.extend_from_slice(&size.to_le_bytes());
            cd.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&local_offset.to_le_bytes());
            cd.extend_from_slice(name_bytes);
        }

        let cd_offset = zip.len() as u32;
        let cd_size = cd.len() as u32;
        zip.extend_from_slice(&cd);
        zip.extend_from_slice(b"PK\x05\x06");
        zip.extend_from_slice(&0u16.to_le_bytes());
        zip.extend_from_slice(&0u16.to_le_bytes());
        zip.extend_from_slice(&(files.len() as u16).to_le_bytes());
        zip.extend_from_slice(&(files.len() as u16).to_le_bytes());
        zip.extend_from_slice(&cd_size.to_le_bytes());
        zip.extend_from_slice(&cd_offset.to_le_bytes());
        zip.extend_from_slice(&0u16.to_le_bytes());
        zip
    }

    #[test]
    fn parses_real_minimal_xlsx_for_settlement_and_bupot() {
        let settlement_sheet = r#"<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>order_sn</t></is></c><c r="B1" t="inlineStr"><is><t>sku_code</t></is></c><c r="C1" t="inlineStr"><is><t>gross_amount_idr</t></is></c><c r="D1" t="inlineStr"><is><t>actual_payout_idr</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>SHP-XLSX-01</t></is></c><c r="B2" t="inlineStr"><is><t>Batik, M</t></is></c><c r="C2"><v>258000.0</v></c><c r="D2"><v>-5000.0</v></c></row></sheetData></worksheet>"#;
        let xlsx = build_minimal_xlsx(settlement_sheet);
        let csv = xlsx_bytes_to_csv(&xlsx).expect("valid xlsx should convert to csv");
        let parsed = parse_settlement_csv(&csv, Some("shopee"));
        assert_eq!(parsed.rows.len(), 1);
        assert_eq!(parsed.rows[0].order_code, "SHP-XLSX-01");
        assert_eq!(parsed.rows[0].sku_code, "Batik, M");
        assert_eq!(parsed.rows[0].gross_amount_idr, 258000);
        assert_eq!(parsed.rows[0].actual_payout_idr, -5000);

        let bupot_sheet = r#"<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>no_bukti_potong</t></is></c><c r="B1" t="inlineStr"><is><t>no_order</t></is></c><c r="C1" t="inlineStr"><is><t>dpp_dilaporkan_platform</t></is></c><c r="D1" t="inlineStr"><is><t>pph22_dipotong</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>BP22-XLSX-1</t></is></c><c r="B2" t="inlineStr"><is><t>SHP-XLSX-01</t></is></c><c r="C2"><v>258000</v></c><c r="D2"><v>1290</v></c></row></sheetData></worksheet>"#;
        let bupot_xlsx = build_minimal_xlsx(bupot_sheet);
        let bupot_csv = xlsx_bytes_to_csv(&bupot_xlsx).expect("valid bupot xlsx should convert");
        let bupot_parsed = parse_bupot_csv(&bupot_csv, Some("shopee"));
        assert_eq!(bupot_parsed.rows.len(), 1);
        assert_eq!(bupot_parsed.rows[0].bupot_number, "BP22-XLSX-1");
        assert_eq!(bupot_parsed.rows[0].reported_dpp_idr, 258000);
        assert_eq!(bupot_parsed.rows[0].pph22_reported_idr, 1290);
    }
}
