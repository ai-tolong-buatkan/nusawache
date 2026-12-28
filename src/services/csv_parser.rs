use std::collections::HashMap;

use serde::Serialize;

use crate::models::{TaxBupotRow, User};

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
