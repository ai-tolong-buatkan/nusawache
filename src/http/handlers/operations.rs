use std::path::PathBuf;

use laravel::auth::Authenticated;
use laravel::http::UploadedFile;
use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::models::{
    CodReturnInspection, CodRiskReview, EvidenceItem, ModelHasPermission, ModelHasRole, OperatingExpense,
    PromoProposal, ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_WAREHOUSE_ADMIN, SettlementRow, SkuCost, StoreRule, User,
    sync_user_role_pivot,
};
use crate::services::audit;
use crate::services::crypto::{format_idr, sha256_hex};
use crate::services::forensics;
use crate::services::ocr::{self, OcrExtractionResult};
use crate::services::sanitize;

const OCR_SCAN_MAX_PER_MIN: u32 = 20;

const ALLOWED_RETURN_CONDITIONS: &[&str] = &["good_restock", "damaged_or_swapped", "lost_in_transit"];
const ALLOWED_EXPENSE_CATEGORIES: &[&str] = &["packaging", "payroll", "external_ads", "utilities", "other"];
const ALLOWED_TEAM_ROLES: &[&str] = &[ROLE_FINANCE_ADMIN, ROLE_WAREHOUSE_ADMIN, ROLE_ACCOUNTANT];

#[laravel::input]
#[validate(authenticated)]
pub struct OcrScanInput {
    pub mode: Option<String>,
    #[validate(required, max_kilobytes(5120))]
    pub image: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct OcrVerifyTextInput {
    #[validate(required, max_length(8000))]
    pub raw_text: String,
    pub mode: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreReturnInspectionInput {
    #[validate(required, max_length(80))]
    pub order_code: String,
    #[validate(required, max_length(32))]
    pub platform: String,
    pub sku_code: Option<String>,
    pub awb_number: Option<String>,
    #[validate(required, max_length(32))]
    pub physical_condition: String,
    #[serde(default)]
    pub weight_grams: i32,
    #[serde(default)]
    pub claim_amount_idr: i64,
    #[validate(required, max_length(500))]
    pub notes: String,
    pub ocr_raw_text: Option<String>,
    #[validate(max_kilobytes(5120))]
    pub image: Option<UploadedFile>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct DecideItemInput {
    #[validate(required, max_length(32))]
    pub action: String,
    pub note: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreOperatingExpenseInput {
    #[validate(required, max_length(16))]
    pub period_month: String,
    #[validate(required, max_length(32))]
    pub category: String,
    #[validate(required, max_length(160))]
    pub title: String,
    pub vendor_name: Option<String>,
    pub amount_idr: i64,
    pub ocr_extracted_json: Option<String>,
    #[validate(max_kilobytes(5120))]
    pub receipt: Option<UploadedFile>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StorePromoProposalInput {
    #[validate(required, max_length(160))]
    pub bundle_name: String,
    #[validate(required, max_length(32))]
    pub platform: String,
    #[validate(required, max_length(80))]
    pub primary_sku: String,
    pub primary_qty: i32,
    pub secondary_sku: Option<String>,
    #[serde(default)]
    pub secondary_qty: i32,
    pub bundle_price_idr: i64,
    #[serde(default)]
    pub campaign_subsidy_idr: i64,
    pub fee_pct: f64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreRuleInput {
    #[validate(required, max_length(40))]
    pub rule_type: String,
    pub target_key: Option<String>,
    #[validate(required, max_length(120))]
    pub value_text: String,
    #[validate(required, max_length(300))]
    pub reason: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreCodRiskInput {
    #[validate(required, max_length(80))]
    pub order_code: String,
    #[validate(required, max_length(32))]
    pub platform: String,
    #[validate(required, max_length(120))]
    pub buyer_name: String,
    pub buyer_phone: Option<String>,
    #[validate(required, max_length(80))]
    pub shipping_region: String,
    #[validate(required, max_length(80))]
    pub sku_code: String,
    pub quantity: i32,
    pub cod_total_idr: i64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreTeamMemberInput {
    #[validate(required, min_length(2), max_length(120))]
    pub name: String,
    #[validate(required, email, max_length(180))]
    pub email: String,
    #[validate(required, max_length(32))]
    pub role: String,
    #[validate(required, min_length(8), max_length(100))]
    pub password: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateTeamRoleInput {
    #[validate(required, max_length(32))]
    pub role: String,
}

pub async fn scan_ocr(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<OcrScanInput>,
) -> laravel::Result<Json<OcrExtractionResult>> {
    crate::models::ensure_user_permission(&user, "ocr.scan", "Pemindai OCR").await?;

    let mode = match input.mode.as_deref() {
        Some("receipt") => "receipt",
        _ => "evidence",
    };
    if mode == "receipt"
        && !crate::models::user_has_permission(&user, "ops.manage").await?
        && !crate::models::user_has_permission(&user, "sales.ingest").await?
    {
        return Err(laravel::abort_with(
            403,
            "Pemindaian nota biaya operasional memerlukan izin Spatie `ops.manage` atau `sales.ingest`.",
        ));
    }

    let rl_key = format!("nw_rl_ocr_{}", user.owner_id());
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, OCR_SCAN_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak pemindaian OCR dalam satu menit. Tunggu {wait_secs} detik."),
        ));
    }

    let bytes = input.image.bytes().await?;
    let raw_mime = input.image.content_type().unwrap_or("").to_string();
    let is_svg =
        raw_mime.to_ascii_lowercase().contains("svg") || bytes.starts_with(b"<svg") || bytes.starts_with(b"<?xml");
    let mime = if is_svg {
        "image/svg+xml"
    } else {
        let Some((_, detected_mime)) = sanitize::detect_safe_receipt_upload(&bytes) else {
            return Err(laravel::abort_with(
                422,
                "Format dokumen OCR harus berupa gambar asli (PNG, JPG, GIF, WebP), PDF, atau SVG resi.",
            ));
        };
        detected_mime
    };

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let result = ocr::scan_document_image(cfg, user.owner_id(), user.can_view_financials(), &bytes, mime, mode).await?;
    Ok(Json(result))
}

pub async fn verify_ocr_text(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<OcrVerifyTextInput>,
) -> laravel::Result<Json<OcrExtractionResult>> {
    crate::models::ensure_user_permission(&user, "ocr.scan", "Verifikasi Teks OCR").await?;

    let mode = match input.mode.as_deref() {
        Some("receipt") => "receipt",
        _ => "evidence",
    };
    let mut parsed = ocr::parse_indonesian_ocr_text(&input.raw_text, mode);
    parsed.ledger_check = ocr::verify_against_ledger(
        user.owner_id(),
        parsed.order_code.as_deref(),
        user.can_view_financials(),
    )
    .await?;
    Ok(Json(parsed))
}

pub async fn store_return_inspection(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreReturnInspectionInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "vault.upload", "Cek Fisik Retur COD").await?;

    let cond = input.physical_condition.trim().to_ascii_lowercase();
    if !ALLOWED_RETURN_CONDITIONS.contains(&cond.as_str()) {
        return Err(laravel::abort_with(422, "Kondisi fisik paket retur tidak dikenali."));
    }
    if !(0..=500_000_000).contains(&input.claim_amount_idr) {
        return Err(laravel::abort_with(
            422,
            "Nominal klaim retur harus antara Rp 0 dan Rp 500.000.000.",
        ));
    }

    let owner_id = user.owner_id();
    let order_code = input.order_code.trim().to_string();
    let platform = input.platform.trim().to_ascii_lowercase();

    // Match against SettlementRow to derive SKU & default claim amount if not explicitly filled
    let bare = order_code.trim_start_matches('#').to_uppercase();
    let with_hash = format!("#{bare}");
    let matched_row = SettlementRow::query()
        .filter(
            SettlementRow::user_id.eq(owner_id)
                & (SettlementRow::order_code.eq(with_hash) | SettlementRow::order_code.eq(bare)),
        )
        .first()
        .await?;

    let sku_code = input
        .sku_code
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| matched_row.as_ref().map(|r| r.sku_code.clone()))
        .unwrap_or_else(|| "-".into());

    let auto_claim_idr = if cond == "good_restock" {
        0
    } else if input.claim_amount_idr > 0 {
        input.claim_amount_idr
    } else if let Some(ref r) = matched_row {
        if r.discrepancy_idr > 0 {
            r.discrepancy_idr
        } else {
            (r.gross_amount_idr - r.seller_voucher_idr - r.admin_fee_idr + r.cod_return_fee_idr).max(25_000)
        }
    } else {
        125_000
    };

    let mut evidence_item_id: Option<u64> = None;
    if let Some(file) = input.image {
        let bytes = file.bytes().await?;
        if !bytes.is_empty() {
            let Some((ext, mime)) = sanitize::detect_safe_image_upload(&bytes) else {
                return Err(laravel::abort_with(
                    422,
                    "Foto bukti retur harus berupa gambar asli PNG, JPG, GIF, atau WebP.",
                ));
            };
            let digest = sha256_hex(&bytes);
            let dir = PathBuf::from("storage/app/nusawache/evidence");
            let _ = tokio::fs::create_dir_all(&dir).await;
            let file_name = format!("ret-{}.{}", str::uuid7(), ext);
            let rel_path = format!("storage/app/nusawache/evidence/{file_name}");
            tokio::fs::write(&rel_path, &bytes).await?;

            let ev = create!(EvidenceItem {
                user_id: owner_id,
                order_code: sanitize::clean_single_line(&order_code, 80),
                platform: sanitize::normalize_platform(&platform),
                weight_grams: input.weight_grams.max(0),
                description: sanitize::clean_single_line(
                    &format!("Bukti cek fisik retur COD: {}", input.notes.trim()),
                    200
                ),
                file_path: rel_path,
                mime_type: mime,
                sha256_hash: digest,
                uploaded_by: format!("{} · {}", user.role_label(), user.name),
            })
            .await?;
            evidence_item_id = Some(ev.id);
        }
    }

    let review_status = if cond == "good_restock" {
        "restocked"
    } else {
        "pending_owner"
    };

    let created = create!(CodReturnInspection {
        user_id: owner_id,
        order_code: &order_code,
        platform: &platform,
        sku_code: &sku_code,
        awb_number: input
            .awb_number
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string),
        physical_condition: &cond,
        weight_grams: input.weight_grams.max(0),
        claim_amount_idr: auto_claim_idr,
        notes: input.notes.trim(),
        evidence_item_id,
        ocr_raw_text: input.ocr_raw_text.filter(|s| !s.trim().is_empty()),
        inspected_by: format!("{} · {}", user.role_label(), user.name),
        review_status,
    })
    .await?;

    let status_text = if review_status == "restocked" {
        "Masuk stok"
    } else {
        "Menunggu pemilik"
    };

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "claim",
        &format!("Cek fisik retur COD {order_code} ({cond})"),
        &order_code,
        &json!({
            "inspection_id": created.id,
            "condition": cond,
            "review_status": review_status,
            "claim_amount_idr": auto_claim_idr,
        }),
        status_text,
    )
    .await?;

    let msg = if review_status == "restocked" {
        format!("Paket retur {order_code} dicatat utuh dan kembali ke stok gudang.")
    } else {
        format!("Temuan retur bermasalah {order_code} diteruskan ke antrean persetujuan Pemilik & Keuangan.")
    };
    inertia::flash("toast", msg)?;
    Ok(Redirect::back())
}

pub async fn decide_return_inspection(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideItemInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "ops.manage", "Verifikasi Klaim Retur COD").await?;

    let owner_id = user.owner_id();
    let mut item = CodReturnInspection::query()
        .filter(CodReturnInspection::id.eq(id) & CodReturnInspection::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let approve = input.action.trim().eq_ignore_ascii_case("approve");
    let next_status = if approve { "approved_claim" } else { "dismissed" };
    let note = input
        .note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    update!(item {
        review_status: next_status.to_string(),
        reviewed_by: Some(format!("{} · {}", user.role_label(), user.name)),
        review_note: note.clone(),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "{} klaim fisik retur COD {} ({})",
            if approve { "Setujui" } else { "Abaikan" },
            item.order_code,
            format_idr(item.claim_amount_idr)
        ),
        &item.order_code,
        &json!({ "inspection_id": item.id, "status": next_status, "note": note }),
        if approve { "Siap diklaim" } else { "Ditutup" },
    )
    .await?;

    inertia::flash(
        "toast",
        if approve {
            format!(
                "Retur COD {} disetujui masuk daftar klaim banding ({}).",
                item.order_code,
                format_idr(item.claim_amount_idr)
            )
        } else {
            format!("Temuan retur COD {} ditutup tanpa klaim.", item.order_code)
        },
    )?;
    Ok(Redirect::back())
}

pub async fn store_operating_expense(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreOperatingExpenseInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "ops.manage", "Catat Biaya Operasional Luar").await?;

    let category = input.category.trim().to_ascii_lowercase();
    if !ALLOWED_EXPENSE_CATEGORIES.contains(&category.as_str()) {
        return Err(laravel::abort_with(422, "Kategori biaya operasional tidak dikenali."));
    }
    if input.amount_idr <= 0 || input.amount_idr > 10_000_000_000 {
        return Err(laravel::abort_with(
            422,
            "Nominal biaya operasional harus antara Rp 1 dan Rp 10.000.000.000.",
        ));
    }

    let owner_id = user.owner_id();
    let mut receipt_path: Option<String> = None;
    let mut receipt_sha256: Option<String> = None;

    if let Some(file) = input.receipt {
        let bytes = file.bytes().await?;
        if !bytes.is_empty() {
            let Some((ext, _mime)) = sanitize::detect_safe_receipt_upload(&bytes) else {
                return Err(laravel::abort_with(
                    422,
                    "Lampiran nota harus berupa gambar asli (PNG, JPG, GIF, WebP) atau berkas PDF.",
                ));
            };
            let digest = sha256_hex(&bytes);
            let dir = PathBuf::from("storage/app/nusawache/receipts");
            let _ = tokio::fs::create_dir_all(&dir).await;
            let rel = format!("storage/app/nusawache/receipts/{}.{}", str::uuid7(), ext);
            tokio::fs::write(&rel, &bytes).await?;
            receipt_path = Some(rel);
            receipt_sha256 = Some(digest);
        }
    }

    // Finance Admin entries wait for Owner HITL approval; Owner entries approve immediately.
    let status = if user.is_owner() { "approved" } else { "pending" };
    let reviewed_by = user
        .is_owner()
        .then(|| format!("{} · {}", user.role_label(), user.name));

    let exp = create!(OperatingExpense {
        user_id: owner_id,
        period_month: input.period_month.trim(),
        category: &category,
        title: input.title.trim(),
        vendor_name: input
            .vendor_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string),
        amount_idr: input.amount_idr,
        receipt_path,
        receipt_sha256,
        ocr_extracted_json: input.ocr_extracted_json.filter(|s| !s.trim().is_empty()),
        status,
        submitted_by: format!("{} · {}", user.role_label(), user.name),
        reviewed_by,
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "pricing",
        &format!(
            "Catat biaya operasional '{}' ({}) · {}",
            exp.title,
            format_idr(exp.amount_idr),
            if status == "approved" {
                "Disetujui"
            } else {
                "Menunggu Pemilik"
            }
        ),
        &exp.category,
        &json!({ "expense_id": exp.id, "amount_idr": exp.amount_idr, "status": status }),
        if status == "approved" {
            "Disetujui"
        } else {
            "Menunggu izin"
        },
    )
    .await?;

    inertia::flash(
        "toast",
        if status == "approved" {
            format!(
                "Biaya operasional '{}' ({}) disimpan dan langsung masuk perhitungan Laba Bersih.",
                exp.title,
                format_idr(exp.amount_idr)
            )
        } else {
            format!(
                "Draft biaya '{}' ({}) dikirim ke antrean persetujuan Pemilik Toko.",
                exp.title,
                format_idr(exp.amount_idr)
            )
        },
    )?;
    Ok(Redirect::back())
}

pub async fn decide_operating_expense(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideItemInput>,
) -> laravel::Result<Redirect> {
    if !user.is_owner() {
        return Err(laravel::abort_with(
            403,
            "Persetujuan pengeluaran biaya operasional khusus Pemilik Toko.",
        ));
    }

    let owner_id = user.owner_id();
    let mut exp = OperatingExpense::query()
        .filter(OperatingExpense::id.eq(id) & OperatingExpense::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let approve = input.action.trim().eq_ignore_ascii_case("approve");
    let next_status = if approve { "approved" } else { "rejected" };
    let note = input
        .note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    update!(exp {
        status: next_status.to_string(),
        reviewed_by: Some(format!("{} · {}", user.role_label(), user.name)),
        review_note: note.clone(),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "{} biaya operasional '{}' ({})",
            if approve { "Setujui" } else { "Tolak" },
            exp.title,
            format_idr(exp.amount_idr)
        ),
        &exp.category,
        &json!({ "expense_id": exp.id, "status": next_status, "note": note }),
        if approve { "Disetujui" } else { "Ditolak" },
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Biaya operasional '{}' telah {}.",
            exp.title,
            if approve { "disetujui" } else { "ditolak" }
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn store_promo_proposal(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StorePromoProposalInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "ops.manage", "Pengajuan Paket Promo Bundling").await?;
    if !(1_000..=500_000_000).contains(&input.bundle_price_idr) {
        return Err(laravel::abort_with(
            422,
            "Harga paket bundling harus antara Rp 1.000 dan Rp 500.000.000.",
        ));
    }
    if !(0..=500_000_000).contains(&input.campaign_subsidy_idr) {
        return Err(laravel::abort_with(
            422,
            "Subsidi kampanye harus antara Rp 0 dan Rp 500.000.000.",
        ));
    }

    let owner_id = user.owner_id();
    let skus = SkuCost::query().filter(SkuCost::user_id.eq(owner_id)).get().await?;
    let p_qty = input.primary_qty.clamp(1, 50);
    let primary = skus
        .iter()
        .find(|s| s.sku_code.eq_ignore_ascii_case(input.primary_sku.trim()))
        .ok_or_else(|| laravel::abort_with(422, "SKU utama tidak ditemukan di katalog toko."))?;

    let mut normal_price = primary.current_price_idr * i64::from(p_qty);
    let mut cogs_idr = (primary.hpp_idr + primary.packaging_cost_idr) * i64::from(p_qty);
    let mut items_vec = vec![json!({
        "sku_code": primary.sku_code,
        "sku_name": primary.sku_name,
        "qty": p_qty,
    })];

    if let Some(sec_code) = input.secondary_sku.as_deref().map(str::trim).filter(|s| !s.is_empty())
        && input.secondary_qty > 0
        && let Some(sec) = skus.iter().find(|s| s.sku_code.eq_ignore_ascii_case(sec_code))
    {
        let s_qty = input.secondary_qty.clamp(1, 50);
        normal_price += sec.current_price_idr * i64::from(s_qty);
        cogs_idr += (sec.hpp_idr + sec.packaging_cost_idr) * i64::from(s_qty);
        items_vec.push(json!({
            "sku_code": sec.sku_code,
            "sku_name": sec.sku_name,
            "qty": s_qty,
        }));
    }

    let fee_pct = input.fee_pct.clamp(0.0, 45.0);
    let estimated_fee_idr = ((input.bundle_price_idr as f64) * (fee_pct / 100.0)).round() as i64;
    let subsidy = input.campaign_subsidy_idr.max(0);
    let net_profit_idr = input.bundle_price_idr - estimated_fee_idr - subsidy - cogs_idr;
    let net_margin_bps = if input.bundle_price_idr > 0 {
        ((net_profit_idr as f64 / input.bundle_price_idr as f64) * 10_000.0).round() as i32
    } else {
        0
    };

    let created = create!(PromoProposal {
        user_id: owner_id,
        bundle_name: input.bundle_name.trim(),
        platform: input.platform.trim().to_ascii_lowercase(),
        items_json: serde_json::to_string(&items_vec).unwrap_or_else(|_| "[]".into()),
        normal_price_idr: normal_price,
        bundle_price_idr: input.bundle_price_idr,
        campaign_subsidy_idr: subsidy,
        estimated_fee_idr,
        cogs_idr,
        net_profit_idr,
        net_margin_bps,
        status: "pending",
        created_by: format!("{} · {}", user.role_label(), user.name),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "pricing",
        &format!(
            "Ajukan simulasi promo '{}' (harga {}, laba bersih {})",
            created.bundle_name,
            format_idr(created.bundle_price_idr),
            format_idr(created.net_profit_idr)
        ),
        &created.platform,
        &json!({ "promo_id": created.id, "net_profit_idr": net_profit_idr, "net_margin_bps": net_margin_bps }),
        "Menunggu izin",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Pengajuan paket promo '{}' dikirim ke Approval Inbox untuk ditinjau Pemilik Toko.",
            created.bundle_name
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn decide_promo_proposal(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideItemInput>,
) -> laravel::Result<Redirect> {
    let owner_id = user.owner_id();
    let mut promo = PromoProposal::query()
        .filter(PromoProposal::id.eq(id) & PromoProposal::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    crate::models::ensure_user_permission(&user, "ops.manage", "Persetujuan Paket Promo Bundling").await?;

    // Thin or negative margin (< 5% = 500 bps) strictly requires the Store Owner unless explicitly overridden by Super Admin.
    let has_explicit_ops_allow = crate::models::user_has_explicit_allow(user.id, "ops.manage").await?;
    if !user.is_owner() && !has_explicit_ops_allow {
        if user.role != ROLE_FINANCE_ADMIN {
            return Err(laravel::abort_with(
                403,
                "Peran Anda tidak punya izin memproses pengajuan paket promo.",
            ));
        }
        if promo.net_margin_bps < 500 {
            return Err(laravel::abort_with(
                403,
                "Paket promo dengan margin di bawah 5% wajib disetujui langsung oleh Pemilik Toko.",
            ));
        }
    }

    let approve = input.action.trim().eq_ignore_ascii_case("approve");
    let next_status = if approve { "approved" } else { "rejected" };
    let note = input
        .note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    update!(promo {
        status: next_status.to_string(),
        reviewed_by: Some(format!("{} · {}", user.role_label(), user.name)),
        review_note: note.clone(),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "{} paket promo '{}' ({})",
            if approve { "Setujui" } else { "Tolak" },
            promo.bundle_name,
            format_idr(promo.bundle_price_idr)
        ),
        &promo.platform,
        &json!({ "promo_id": promo.id, "status": next_status, "note": note }),
        if approve { "Disetujui" } else { "Ditolak" },
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Paket promo '{}' telah {}.",
            promo.bundle_name,
            if approve { "disetujui tayang" } else { "ditolak" }
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn store_rule(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreRuleInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "ops.manage", "Aturan Batasan Toko").await?;
    if !user.is_owner() && !crate::models::user_has_explicit_allow(user.id, "ops.manage").await? {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko yang dapat menambah atau mengubah aturan batasan toko.",
        ));
    }

    let rule_type = input.rule_type.trim().to_ascii_lowercase();
    if !matches!(
        rule_type.as_str(),
        "max_price_increase_pct" | "sku_price_lock" | "min_claim_amount_idr" | "owner_replan_note"
    ) {
        return Err(laravel::abort_with(422, "Jenis aturan toko tidak dikenali."));
    }

    let owner_id = user.owner_id();
    let target = input
        .target_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("ALL")
        .to_string();

    let created = create!(StoreRule {
        user_id: owner_id,
        rule_type: &rule_type,
        target_key: &target,
        value_text: input.value_text.trim(),
        reason: input.reason.trim(),
        active: true,
        created_by: format!("{} · {}", user.role_label(), user.name),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!("Simpan aturan toko {rule_type} ({target} = {})", created.value_text),
        &target,
        &json!({ "rule_id": created.id, "rule_type": rule_type, "value": created.value_text }),
        "Aktif",
    )
    .await?;

    inertia::flash(
        "toast",
        "Aturan batasan toko berhasil disimpan dan akan dipatuhi pada pemeriksaan berikutnya.",
    )?;
    Ok(Redirect::back())
}

pub async fn toggle_rule(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "ops.manage", "Status Aturan Toko").await?;
    if !user.is_owner() && !crate::models::user_has_explicit_allow(user.id, "ops.manage").await? {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko yang dapat mengaktifkan atau menonaktifkan aturan toko.",
        ));
    }

    let owner_id = user.owner_id();
    let mut rule = StoreRule::query()
        .filter(StoreRule::id.eq(id) & StoreRule::user_id.eq(owner_id))
        .first_or_fail()
        .await?;
    let next_active = !rule.active;
    update!(rule { active: next_active }).await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "{} aturan toko {} ({})",
            if next_active { "Aktifkan" } else { "Nonaktifkan" },
            rule.rule_type,
            rule.target_key
        ),
        &rule.target_key,
        &json!({ "rule_id": rule.id, "active": next_active }),
        if next_active { "Aktif" } else { "Nonaktif" },
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Aturan toko {} sekarang {}.",
            rule.target_key,
            if next_active { "aktif" } else { "nonaktif" }
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn store_cod_risk_review(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreCodRiskInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "cod.screen", "Saring Pesanan COD").await?;

    if input.quantity < 1 {
        return Err(laravel::abort_with(422, "Jumlah pesanan COD minimal 1 unit."));
    }
    if !(1_000..=500_000_000).contains(&input.cod_total_idr) {
        return Err(laravel::abort_with(
            422,
            "Total pesanan COD harus antara Rp 1.000 dan Rp 500.000.000.",
        ));
    }
    let owner_id = user.owner_id();
    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .get()
        .await?;
    let heatmap = forensics::compute_cod_heatmap(&rows);
    let region_trimmed = input.shipping_region.trim();
    let rts_pct = heatmap
        .iter()
        .find(|h| h.province.eq_ignore_ascii_case(region_trimmed))
        .map(|h| h.rts_rate_pct)
        .unwrap_or(4.0);
    let rts_bps = (rts_pct * 100.0).round() as i32;
    let total = input.cod_total_idr;

    let (risk_level, risk_reason) = if (rts_pct >= 9.0 && total >= 200_000) || total >= 450_000 {
        (
            "high",
            format!(
                "Nilai COD {} ke {} (rasio retur {:.1}%) berisiko tinggi gagal kirim; wajib konfirmasi WhatsApp.",
                format_idr(total),
                region_trimmed,
                rts_pct
            ),
        )
    } else if rts_pct >= 6.0 || total >= 250_000 {
        (
            "medium",
            format!(
                "Wilayah {} punya rasio retur {:.1}%; disarankan konfirmasi alamat penerima.",
                region_trimmed, rts_pct
            ),
        )
    } else {
        (
            "low",
            format!(
                "Wilayah {} memiliki riwayat retur rendah ({:.1}%).",
                region_trimmed, rts_pct
            ),
        )
    };

    let created = create!(CodRiskReview {
        user_id: owner_id,
        order_code: sanitize::clean_single_line(&input.order_code, 80),
        platform: sanitize::normalize_platform(&input.platform),
        buyer_name: sanitize::clean_single_line(&input.buyer_name, 120),
        buyer_phone: input
            .buyer_phone
            .as_deref()
            .map(|p| sanitize::digits_only(p, 20))
            .filter(|s| !s.is_empty()),
        shipping_region: sanitize::clean_single_line(region_trimmed, 80),
        sku_code: sanitize::clean_single_line(&input.sku_code, 80),
        quantity: input.quantity.clamp(1, 100),
        cod_total_idr: total,
        region_rts_bps: rts_bps,
        risk_level,
        risk_reason: &risk_reason,
        status: "pending",
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "Saring pesanan COD {} ({}, risiko {})",
            created.order_code,
            format_idr(created.cod_total_idr),
            created.risk_level
        ),
        &created.order_code,
        &json!({ "cod_review_id": created.id, "risk_level": risk_level, "rts_pct": rts_pct }),
        "Menunggu konfirmasi",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Pesanan COD {} disaring sebagai risiko {} (rasio wilayah {:.1}%).",
            created.order_code,
            if risk_level == "high" {
                "tinggi"
            } else if risk_level == "medium" {
                "sedang"
            } else {
                "rendah"
            },
            rts_pct
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn decide_cod_risk_review(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideItemInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "cod.screen", "Keputusan Pengiriman COD").await?;

    let action = input.action.trim().to_ascii_lowercase();
    if !matches!(
        action.as_str(),
        "wa_confirmed" | "ship_approved" | "converted_non_cod" | "canceled"
    ) {
        return Err(laravel::abort_with(422, "Keputusan verifikasi COD tidak dikenali."));
    }

    let owner_id = user.owner_id();
    let mut item = CodRiskReview::query()
        .filter(CodRiskReview::id.eq(id) & CodRiskReview::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    update!(item {
        status: action.clone(),
        decided_by: Some(format!("{} · {}", user.role_label(), user.name)),
    })
    .await?;

    let human_status = match action.as_str() {
        "wa_confirmed" => "WA Terkonfirmasi (Kirim)",
        "ship_approved" => "Disetujui Kirim",
        "converted_non_cod" => "Dialihkan Non-COD",
        _ => "Dibatalkan",
    };

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!("Keputusan pesanan COD {}: {human_status}", item.order_code),
        &item.order_code,
        &json!({ "cod_review_id": item.id, "status": action }),
        human_status,
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Status pesanan COD {} diperbarui: {human_status}.", item.order_code),
    )?;
    Ok(Redirect::back())
}

pub async fn store_team_member(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreTeamMemberInput>,
) -> laravel::Result<Redirect> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko utama yang dapat menambahkan anggota tim baru.",
        ));
    }
    crate::models::ensure_user_permission(&user, "team.manage", "Manajemen Anggota Tim").await?;

    let role = input.role.trim().to_ascii_lowercase();
    if !ALLOWED_TEAM_ROLES.contains(&role.as_str()) {
        return Err(laravel::abort_with(
            422,
            "Pilih peran tim: Admin Keuangan, Admin Gudang, atau Akuntan Eksternal.",
        ));
    }

    let email = input.email.trim().to_lowercase();
    let member_name = input.name.trim().to_string();
    let password = input.password.clone();
    let owner_snapshot = user.clone();
    let role_for_tx = role.clone();
    let email_for_tx = email.clone();

    let member = laravel::db::transaction(async move |_tx| {
        let locked_owner = User::query()
            .filter(User::id.eq(owner_snapshot.id))
            .lock_for_update()
            .first()
            .await?
            .unwrap_or_else(|| owner_snapshot.clone());

        let ws_tier = crate::models::resolve_workspace_plan_tier(&locked_owner).await?;
        let raw_max_staff = crate::models::max_staff_for_tier(ws_tier);
        let has_override = crate::models::user_has_explicit_allow(locked_owner.id, "team.manage").await?;
        let max_staff = if raw_max_staff == 0 && has_override {
            3
        } else {
            raw_max_staff
        };
        let current_staff = User::query()
            .filter(User::team_owner_id.eq(locked_owner.id))
            .count()
            .await? as usize;
        if current_staff >= max_staff {
            return Err(laravel::abort_with(
                403,
                format!(
                    "Paket {} mendukung maksimal {} akun staf tambahan. Upgrade paket di menu Paket & Tagihan untuk menambah tim.",
                    User::plan_tier_label(ws_tier),
                    max_staff
                ),
            ));
        }

        if User::query()
            .filter(User::email.eq(email_for_tx.clone()))
            .first()
            .await?
            .is_some()
        {
            return Err(laravel::abort_with(
                422,
                "Email tersebut sudah terdaftar. Gunakan alamat email staf yang berbeda.",
            ));
        }

        let created = create!(User {
            name: member_name.as_str(),
            email: &email_for_tx,
            email_verified_at: laravel::now(),
            password: password.as_str(),
            role: &role_for_tx,
            plan_tier: &locked_owner.plan_tier,
            entity_name: &locked_owner.entity_name,
            npwp16: &locked_owner.npwp16,
            tax_status: &locked_owner.tax_status,
            has_exemption_letter: locked_owner.has_exemption_letter,
            is_sandbox: false,
            is_active: true,
            failed_login_attempts: 0,
            team_owner_id: Some(locked_owner.id),
        })
        .await?;

        sync_user_role_pivot(created.id, &role_for_tx).await?;
        Ok(created)
    })
    .await?;

    audit::record(
        user.id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!(
            "Tambah anggota tim {} ({}) sebagai {}",
            member.name,
            member.email,
            member.role_label()
        ),
        &member.email,
        &json!({ "member_id": member.id, "role": role }),
        "Aktif",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Akun {} ({}) berhasil dibuat sebagai {}. Staf dapat langsung masuk melalui halaman Login.",
            member.name,
            member.email,
            member.role_label()
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn update_team_member_role(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UpdateTeamRoleInput>,
) -> laravel::Result<Redirect> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko utama yang dapat mengubah wewenang anggota tim.",
        ));
    }

    let role = input.role.trim().to_ascii_lowercase();
    if !ALLOWED_TEAM_ROLES.contains(&role.as_str()) {
        return Err(laravel::abort_with(422, "Peran anggota tim tidak valid."));
    }

    let mut member = User::query()
        .filter(User::id.eq(id) & User::team_owner_id.eq(user.id))
        .first_or_fail()
        .await?;
    update!(member { role: role.clone() }).await?;
    sync_user_role_pivot(member.id, &role).await?;

    audit::record(
        user.id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!("Ubah peran {} menjadi {}", member.email, member.role_label()),
        &member.email,
        &json!({ "member_id": member.id, "role": role }),
        "Diperbarui",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Wewenang {} diubah menjadi {}.", member.name, member.role_label()),
    )?;
    Ok(Redirect::back())
}

pub async fn remove_team_member(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko utama yang dapat mencabut akses anggota tim.",
        ));
    }

    let member = User::query()
        .filter(User::id.eq(id) & User::team_owner_id.eq(user.id))
        .first_or_fail()
        .await?;
    let email = member.email.clone();
    let name = member.name.clone();

    crate::http::handlers::security::revoke_user_sessions(member.id).await;
    ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(member.id))
        .delete()
        .await?;
    ModelHasPermission::query()
        .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(member.id))
        .delete()
        .await?;

    User::query()
        .filter(User::id.eq(member.id) & User::team_owner_id.eq(user.id))
        .delete()
        .await?;

    audit::record(
        user.id,
        "HUMAN",
        &user.name,
        "hitl",
        &format!("Cabut akses anggota tim {name} ({email})"),
        &email,
        &json!({ "removed_member_id": id }),
        "Dicabut",
    )
    .await?;

    inertia::flash("toast", format!("Akses anggota tim {name} ({email}) telah dicabut."))?;
    Ok(Redirect::back())
}
