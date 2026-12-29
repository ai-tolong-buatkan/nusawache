use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use laravel::auth::Authenticated;
use laravel::http::{File, UploadedFile};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str;
use laravel::time::ToSpan;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::models::{CodReturnInspection, EvidenceItem, SettlementRow, SkuCost, Store, TaxBupotRow, User};
use crate::services::audit;
use crate::services::connectors;
use crate::services::crypto::{sha256_hex, short_hash};
use crate::services::csv_parser::{
    build_sample_bupot_csv, build_sample_settlement_csv, parse_bupot_csv, parse_settlement_csv_with_overrides,
    xlsx_bytes_to_csv,
};
use crate::services::forensics::expected_pph22_idr;
use crate::services::sanitize;

#[laravel::input]
#[validate(authenticated)]
pub struct UploadCsvInput {
    pub platform: Option<String>,
    pub column_map_json: Option<String>,
    #[validate(required, extensions("csv", "xlsx"), max_kilobytes(51200))]
    pub file: UploadedFile,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadBupotInput {
    pub platform: Option<String>,
    #[validate(required, extensions("csv", "xlsx"), max_kilobytes(51200))]
    pub file: UploadedFile,
}

async fn load_tabular_text(bytes: Vec<u8>, file_name: &str) -> laravel::Result<(String, &'static str)> {
    let is_xlsx = file_name.trim().to_ascii_lowercase().ends_with(".xlsx");
    if is_xlsx {
        let converted = tokio::task::spawn_blocking(move || xlsx_bytes_to_csv(&bytes))
            .await
            .map_err(|_| laravel::abort_with(500, "Gagal memproses file Excel .xlsx."))?
            .map_err(|err| laravel::abort_with(422, err))?;
        Ok((converted, "XLSX"))
    } else {
        Ok((String::from_utf8_lossy(&bytes).into_owned(), "CSV"))
    }
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpsertSkuInput {
    #[validate(required, max_length(80))]
    pub sku_code: String,
    #[validate(required, max_length(160))]
    pub sku_name: String,
    pub category: Option<String>,
    pub current_price_idr: i64,
    pub hpp_idr: i64,
    pub packaging_cost_idr: i64,
    pub target_margin_pct: f64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UploadEvidenceInput {
    #[validate(required, max_length(80))]
    pub order_code: String,
    #[validate(required, max_length(32))]
    pub platform: String,
    #[serde(default)]
    pub weight_grams: i32,
    #[validate(required, max_length(200))]
    pub description: String,
    #[validate(required, max_kilobytes(51200))]
    pub image: UploadedFile,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let total_orders = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .count()
        .await?;
    let evidences = EvidenceItem::query()
        .filter(EvidenceItem::user_id.eq(owner_id))
        .order_by(EvidenceItem::id.desc())
        .get()
        .await?;
    let stores = Store::query().filter(Store::user_id.eq(owner_id)).get().await?;

    let latest_row = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .order_by(SettlementRow::id.desc())
        .first()
        .await?;

    let evidence_props: Vec<_> = evidences
        .iter()
        .map(|ev| {
            let image_url = if ev.file_path.starts_with("/images/") {
                ev.file_path.clone()
            } else {
                format!("/ingest/evidence/{}/file", ev.id)
            };
            json!({
                "id": ev.id,
                "orderCode": ev.order_code,
                "platform": ev.platform,
                "weight": format!("{:.2} kg", ev.weight_grams as f64 / 1000.0).replace('.', ","),
                "description": ev.description,
                "hash": format!("SHA-256: {}", short_hash(&ev.sha256_hash)),
                "fullHash": ev.sha256_hash,
                "imageUrl": image_url,
                "uploadedBy": ev.uploaded_by,
            })
        })
        .collect();

    let latest_hash = latest_row
        .as_ref()
        .and_then(|r| r.import_batch_hash.as_deref())
        .map(short_hash)
        .unwrap_or_else(|| "Belum ada".into());

    let perms = crate::models::user_permissions(&user).await?;
    let can_view_fin = user.can_view_financials()
        || perms.iter().any(|perm| {
            matches!(
                perm.as_str(),
                "sales.ingest" | "agent.run" | "tax.export" | "tax.coretax"
            )
        });

    let inspections = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner_id))
        .order_by(CodReturnInspection::id.desc())
        .limit(200)
        .get()
        .await?;
    let inspected_codes: HashSet<String> = inspections
        .iter()
        .map(|r| r.order_code.trim_start_matches('#').to_uppercase())
        .collect();

    let return_inspections: Vec<_> = inspections
        .into_iter()
        .map(|r| {
            json!({
                "id": r.id,
                "orderCode": r.order_code,
                "platform": r.platform,
                "skuCode": r.sku_code,
                "awbNumber": r.awb_number,
                "physicalCondition": r.physical_condition,
                "weightGrams": r.weight_grams,
                "claimAmountIdr": can_view_fin.then_some(r.claim_amount_idr),
                "notes": r.notes,
                "inspectedBy": r.inspected_by,
                "reviewStatus": r.review_status,
                "reviewNote": r.review_note,
                "evidenceUrl": r.evidence_item_id.map(|eid| format!("/ingest/evidence/{eid}/file")),
            })
        })
        .collect();

    let candidate_returns = SettlementRow::query()
        .filter(
            SettlementRow::user_id.eq(owner_id)
                & (SettlementRow::order_status.eq("returned_cod") | SettlementRow::order_status.eq("lost_parcel")),
        )
        .order_by(SettlementRow::id.desc())
        .limit(50)
        .get()
        .await?;

    let uninspected_returns: Vec<_> = candidate_returns
        .into_iter()
        .filter(|r| !inspected_codes.contains(&r.order_code.trim_start_matches('#').to_uppercase()))
        .take(25)
        .map(|r| {
            let est_claim = (r.gross_amount_idr - r.seller_voucher_idr - r.admin_fee_idr + r.cod_return_fee_idr).max(0);
            json!({
                "orderCode": r.order_code,
                "platform": r.platform,
                "skuCode": r.sku_code,
                "quantity": r.quantity,
                "orderStatus": r.order_status,
                "shippingRegion": r.shipping_region,
                "periodMonth": r.period_month,
                "estimatedClaimIdr": can_view_fin.then_some(est_claim),
            })
        })
        .collect();

    let sku_props = if can_view_fin {
        let skus = SkuCost::query()
            .filter(SkuCost::user_id.eq(owner_id))
            .order_by(SkuCost::sku_code.asc())
            .get()
            .await?;
        skus.into_iter()
            .map(|s| {
                json!({
                    "id": s.id,
                    "skuCode": s.sku_code,
                    "skuName": s.sku_name,
                    "category": s.category,
                    "currentPriceIdr": s.current_price_idr,
                    "hppIdr": s.hpp_idr,
                    "packagingCostIdr": s.packaging_cost_idr,
                    "targetMarginPct": (f64::from(s.target_margin_bps) / 100.0),
                })
            })
            .collect::<Vec<_>>()
    } else {
        Vec::new()
    };

    let (bupot_count, bupot_props) = if can_view_fin {
        let total = TaxBupotRow::query()
            .filter(TaxBupotRow::user_id.eq(owner_id))
            .count()
            .await?;
        let rows = TaxBupotRow::query()
            .filter(TaxBupotRow::user_id.eq(owner_id))
            .order_by(TaxBupotRow::id.desc())
            .limit(500)
            .get()
            .await?;
        let items = rows
            .into_iter()
            .map(|b| {
                json!({
                    "id": b.id,
                    "bupotNumber": b.bupot_number,
                    "platform": b.platform,
                    "periodMonth": b.period_month,
                    "orderCode": b.order_code,
                    "reportedDppIdr": b.reported_dpp_idr,
                    "validDppIdr": b.valid_dpp_idr,
                    "pph22ReportedIdr": b.pph22_reported_idr,
                    "pph22DiffIdr": b.pph22_diff_idr,
                    "issueNote": b.issue_note.unwrap_or_else(|| "Sesuai".into()),
                })
            })
            .collect::<Vec<_>>();
        (total, items)
    } else {
        (0, Vec::new())
    };

    let mappings = json!([
        { "source": "Order SN / Order ID / Invoice", "target": "order_code", "accuracy": "100%" },
        { "source": "Total Settlement (IDR) / Dana Cair", "target": "actual_payout_idr", "accuracy": "100%" },
        { "source": "Service & Admin Fee / Komisi", "target": "admin_fee_idr", "accuracy": "99,8%" },
        { "source": "Seller Discount / Voucher Toko", "target": "seller_voucher_idr", "accuracy": "99,6%" },
        { "source": "Ongkir Retur / Return Shipping Fee", "target": "cod_return_fee_idr", "accuracy": "100%" },
        { "source": "PPh 22 / Pajak Dipotong", "target": "pph22_withheld_idr", "accuracy": "100%" },
    ]);

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let connector_list = if can_view_fin {
        connectors::connector_statuses(cfg)
    } else {
        Vec::new()
    };

    let ws_tier = crate::models::resolve_workspace_plan_tier(&user).await?;
    let raw_max_stores = crate::models::max_stores_for_tier(ws_tier);
    let mut stores_props = Vec::with_capacity(stores.len());
    let mut active_stores_count = 0usize;
    for store in &stores {
        if store.active {
            active_stores_count += 1;
        }
        let order_count = SettlementRow::query()
            .filter(SettlementRow::store_id.eq(store.id))
            .count()
            .await?;
        stores_props.push(json!({
            "id": store.id,
            "name": store.name,
            "platform": store.platform,
            "shopCode": store.shop_code,
            "contractFeeBps": store.contract_fee_bps,
            "active": store.active,
            "orderCount": order_count,
        }));
    }

    Ok(inertia::render(
        "Ingest/Index",
        props! {
            totalOrders => if can_view_fin { total_orders } else { 0 },
            storeCount => active_stores_count,
            stores => stores_props,
            maxStores => (raw_max_stores < usize::MAX).then_some(raw_max_stores),
            currentPlan => ws_tier,
            latestBatchHash => latest_hash,
            schemaMappings => mappings,
            evidenceItems => evidence_props,
            returnInspections => return_inspections,
            uninspectedReturns => uninspected_returns,
            skus => sku_props,
            bupotCount => bupot_count,
            bupotRows => bupot_props,
            connectors => connector_list,
            userRole => user.role.clone(),
            canViewFinancials => can_view_fin,
            canIngestCsv => perms.iter().any(|p| p == "sales.ingest"),
            canUploadEvidence => perms.iter().any(|p| p == "vault.upload"),
        },
    ))
}

async fn resolve_or_create_store_locked(owner_id: u64, user: &User, platform: &str) -> laravel::Result<Store> {
    let locked_owner = User::query()
        .filter(User::id.eq(owner_id))
        .lock_for_update()
        .first()
        .await?;
    if let Some(existing) = Store::query()
        .filter(Store::user_id.eq(owner_id) & Store::platform.eq(platform))
        .first()
        .await?
    {
        if !existing.active {
            return Err(laravel::abort_with(
                403,
                format!(
                    "Toko {} sedang dinonaktifkan. Aktifkan kembali di menu Kelola Toko atau upgrade paket terlebih dahulu.",
                    existing.name
                ),
            ));
        }
        return Ok(existing);
    }

    let active_stores = Store::query()
        .filter(Store::user_id.eq(owner_id) & Store::active.eq(true))
        .count()
        .await? as usize;
    let tier_user = locked_owner.as_ref().unwrap_or(user);
    let ws_tier = crate::models::resolve_workspace_plan_tier(tier_user).await?;
    let max_stores = crate::models::max_stores_for_tier(ws_tier);
    if active_stores >= max_stores {
        return Err(laravel::abort_with(
            403,
            format!(
                "Paket {} dibatasi maksimal {} toko marketplace aktif. Upgrade paket di menu Paket & Tagihan untuk menambah kanal toko baru.",
                User::plan_tier_label(ws_tier),
                max_stores
            ),
        ));
    }

    create!(Store {
        user_id: owner_id,
        name: format!("{} · {}", user.entity_name, platform.to_uppercase()),
        platform,
        shop_code: format!("{}-{}", platform.to_uppercase(), owner_id),
        contract_fee_bps: 600,
        active: true,
    })
    .await
}

pub async fn store_csv(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UploadCsvInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "sales.ingest", "Unggah Mutasi CSV").await?;

    let site_cfg = crate::actions::platform_settings::get_site_server_settings().await;
    let owner_id = user.owner_id();
    let file_name = input.file.client_name().to_string();
    let bytes = input.file.bytes().await?;
    if bytes.len() > site_cfg.max_upload_bytes() {
        return Err(laravel::abort_with(
            422,
            format!("Ukuran file melebihi batas server ({} MB).", site_cfg.max_upload_mb),
        ));
    }
    let batch_hash = sha256_hex(&bytes);
    let batch_hash_for_tx = batch_hash.clone();
    let (raw_text, format_label) = load_tabular_text(bytes.to_vec(), &file_name).await?;
    let custom_map: Option<HashMap<String, String>> = input
        .column_map_json
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .and_then(|s| serde_json::from_str(s).ok());
    let parsed = parse_settlement_csv_with_overrides(&raw_text, input.platform.as_deref(), custom_map.as_ref());

    if parsed.rows.is_empty() {
        return Err(laravel::abort_with(
            422,
            parsed
                .errors
                .first()
                .cloned()
                .unwrap_or_else(|| format!("Tidak ada baris transaksi valid pada berkas {format_label}.")),
        ));
    }

    let now = laravel::now();
    let user_for_tx = user.clone();
    let platform_for_tx = parsed.detected_platform.clone();
    let rows_for_tx = parsed.rows.clone();
    let (inserted, duplicates) = laravel::db::transaction(async move |_tx| {
        let store = resolve_or_create_store_locked(owner_id, &user_for_tx, &platform_for_tx).await?;
        let mut existing_orders = HashSet::new();
        for chunk in rows_for_tx.chunks(500) {
            let codes: Vec<String> = chunk.iter().map(|r| r.order_code.clone()).collect();
            let found = SettlementRow::query()
                .filter(SettlementRow::store_id.eq(store.id) & SettlementRow::order_code.is_in(codes))
                .get()
                .await?;
            for item in found {
                existing_orders.insert(item.order_code);
            }
        }

        let mut inserted = 0usize;
        let mut duplicates = 0usize;

        for row in &rows_for_tx {
            if !existing_orders.insert(row.order_code.clone()) {
                duplicates += 1;
                continue;
            }
            create!(SettlementRow {
                user_id: owner_id,
                store_id: store.id,
                platform: &row.platform,
                order_code: &row.order_code,
                sku_code: &row.sku_code,
                quantity: row.quantity,
                order_status: &row.order_status,
                payment_method: &row.payment_method,
                shipping_region: &row.shipping_region,
                period_month: &row.period_month,
                gross_amount_idr: row.gross_amount_idr,
                seller_voucher_idr: row.seller_voucher_idr,
                platform_voucher_idr: row.platform_voucher_idr,
                admin_fee_idr: row.admin_fee_idr,
                service_fee_idr: row.service_fee_idr,
                affiliate_fee_idr: row.affiliate_fee_idr,
                ad_cost_idr: row.ad_cost_idr,
                cod_return_fee_idr: row.cod_return_fee_idr,
                pph22_withheld_idr: row.pph22_withheld_idr,
                actual_payout_idr: row.actual_payout_idr,
                expected_payout_idr: row.actual_payout_idr,
                discrepancy_idr: 0,
                discrepancy_reason: None::<String>,
                sla_deadline_at: Some(now.clone() + 48.hours()),
                settled_at: now.clone(),
                import_batch_hash: Some(batch_hash_for_tx.clone()),
            })
            .await?;
            inserted += 1;

            if row.pph22_withheld_idr > 0 {
                let is_return_or_cancel = matches!(row.order_status.as_str(), "returned_cod" | "canceled");
                let valid_dpp = if is_return_or_cancel {
                    0
                } else {
                    (row.gross_amount_idr - row.seller_voucher_idr).max(0)
                };
                let expected_pph = expected_pph22_idr(valid_dpp, &row.order_status, &user_for_tx);
                let diff = (row.pph22_withheld_idr - expected_pph).max(0);
                let note = if is_return_or_cancel {
                    Some("Potongan PPh 22 pesanan retur atau batal belum dikembalikan".to_string())
                } else if row.seller_voucher_idr > 0 && diff > 0 {
                    Some("Voucher toko ikut dihitung ke dasar pajak PPh 22 0,5%".to_string())
                } else {
                    Some("Sesuai".to_string())
                };
                let prefix = format!("BP22-{}-{}-", store.id, &batch_hash_for_tx[..8]);
                let max_ord = 80usize.saturating_sub(prefix.len());
                let bupot_number = format!("{prefix}{}", row.order_code.chars().take(max_ord).collect::<String>());
                create!(TaxBupotRow {
                    user_id: owner_id,
                    store_id: store.id,
                    platform: &row.platform,
                    period_month: &row.period_month,
                    bupot_number,
                    order_code: &row.order_code,
                    reported_dpp_idr: row.gross_amount_idr,
                    valid_dpp_idr: valid_dpp,
                    pph22_reported_idr: row.pph22_withheld_idr,
                    pph22_expected_idr: expected_pph,
                    pph22_diff_idr: diff,
                    issue_note: note,
                })
                .await?;
            }
        }

        Ok((inserted, duplicates))
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "ingest",
        &format!("Impor {format_label} {file_name}: {inserted} pesanan baru disimpan ({duplicates} duplikat dilewati)"),
        &parsed.detected_platform,
        &json!({
            "file_name": file_name,
            "format": format_label,
            "batch_hash": batch_hash,
            "inserted": inserted,
            "duplicates": duplicates,
            "skipped": parsed.skipped_rows,
        }),
        "Siap diaudit",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "File {format_label} {file_name} selesai dibaca: {inserted} pesanan baru disimpan, {duplicates} duplikat dilewati, {} baris tidak lengkap.",
            parsed.skipped_rows
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn store_bupot(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UploadBupotInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "tax.coretax", "Unggah Rekap e-Bupot PPh 22").await?;

    let site_cfg = crate::actions::platform_settings::get_site_server_settings().await;
    let owner_id = user.owner_id();
    let file_name = input.file.client_name().to_string();
    let bytes = input.file.bytes().await?;
    if bytes.len() > site_cfg.max_upload_bytes() {
        return Err(laravel::abort_with(
            422,
            format!("Ukuran file melebihi batas server ({} MB).", site_cfg.max_upload_mb),
        ));
    }
    let batch_hash = sha256_hex(&bytes);
    let (raw_text, format_label) = load_tabular_text(bytes.to_vec(), &file_name).await?;
    let parsed = parse_bupot_csv(&raw_text, input.platform.as_deref());

    if parsed.rows.is_empty() {
        return Err(laravel::abort_with(
            422,
            parsed
                .errors
                .first()
                .cloned()
                .unwrap_or_else(|| format!("Tidak ada baris bukti potong valid pada file {format_label} e-Bupot.")),
        ));
    }

    let user_for_tx = user.clone();
    let platform_for_tx = parsed.detected_platform.clone();
    let rows_for_tx = parsed.rows.clone();
    let (inserted, duplicates) = laravel::db::transaction(async move |_tx| {
        let store = resolve_or_create_store_locked(owner_id, &user_for_tx, &platform_for_tx).await?;
        let mut existing_keys = HashSet::new();
        for chunk in rows_for_tx.chunks(500) {
            let codes: Vec<String> = chunk.iter().map(|r| r.order_code.clone()).collect();
            let found = TaxBupotRow::query()
                .filter(TaxBupotRow::user_id.eq(owner_id) & TaxBupotRow::order_code.is_in(codes))
                .get()
                .await?;
            for item in found {
                existing_keys.insert((item.bupot_number, item.order_code));
            }
        }

        let mut inserted = 0usize;
        let mut duplicates = 0usize;

        for row in &rows_for_tx {
            if !existing_keys.insert((row.bupot_number.clone(), row.order_code.clone())) {
                duplicates += 1;
                continue;
            }

            let expected = if row.valid_dpp_idr == 0 {
                0
            } else {
                expected_pph22_idr(row.valid_dpp_idr, "completed", &user_for_tx)
            };
            let diff = (row.pph22_reported_idr - expected).max(0);
            let note = row.issue_note.clone().or_else(|| {
                if row.valid_dpp_idr == 0 && row.pph22_reported_idr > 0 {
                    Some("Potongan PPh 22 pesanan retur atau batal belum dikembalikan".into())
                } else if diff > 0 {
                    Some("Selisih dasar pajak e-Bupot terhadap aturan PMK 37/2025".into())
                } else {
                    Some("Sesuai".into())
                }
            });

            create!(TaxBupotRow {
                user_id: owner_id,
                store_id: store.id,
                platform: &row.platform,
                period_month: &row.period_month,
                bupot_number: &row.bupot_number,
                order_code: &row.order_code,
                reported_dpp_idr: row.reported_dpp_idr,
                valid_dpp_idr: row.valid_dpp_idr,
                pph22_reported_idr: row.pph22_reported_idr,
                pph22_expected_idr: expected,
                pph22_diff_idr: diff,
                issue_note: note,
            })
            .await?;
            inserted += 1;
        }

        Ok((inserted, duplicates))
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "tax",
        &format!(
            "Impor e-Bupot {format_label} {file_name}: {inserted} baris bukti potong disimpan ({duplicates} duplikat dilewati)"
        ),
        &parsed.detected_platform,
        &json!({
            "file_name": file_name,
            "format": format_label,
            "batch_hash": batch_hash,
            "inserted": inserted,
            "duplicates": duplicates,
        }),
        "Siap rekonsiliasi",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Rekap e-Bupot {format_label} {file_name} berhasil dimuat: {inserted} baris baru disimpan ({duplicates} duplikat dilewati)."
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn store_sku(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpsertSkuInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "sales.ingest", "Simpan Master HPP SKU").await?;

    let owner_id = user.owner_id();
    let code = input.sku_code.trim().to_string();
    let name = input.sku_name.trim().to_string();
    let cat = input
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Katalog Utama")
        .to_string();
    if !(1_000..=500_000_000).contains(&input.current_price_idr) {
        return Err(laravel::abort_with(
            422,
            "Harga jual SKU harus antara Rp 1.000 dan Rp 500.000.000.",
        ));
    }
    if !(0..=500_000_000).contains(&input.hpp_idr) {
        return Err(laravel::abort_with(
            422,
            "HPP SKU harus antara Rp 0 dan Rp 500.000.000.",
        ));
    }
    if !(0..=100_000_000).contains(&input.packaging_cost_idr) {
        return Err(laravel::abort_with(
            422,
            "Biaya kemasan SKU harus antara Rp 0 dan Rp 100.000.000.",
        ));
    }
    let price = input.current_price_idr;
    let hpp = input.hpp_idr;
    let pkg = input.packaging_cost_idr;
    let target_bps = ((input.target_margin_pct.clamp(1.0, 60.0)) * 100.0).round() as i32;

    if let Some(mut existing) = SkuCost::query()
        .filter(SkuCost::user_id.eq(owner_id) & SkuCost::sku_code.eq(code.clone()))
        .first()
        .await?
    {
        update!(existing {
            sku_name: name.clone(),
            category: cat,
            current_price_idr: price,
            hpp_idr: hpp,
            packaging_cost_idr: pkg,
            target_margin_bps: target_bps,
        })
        .await?;
    } else {
        create!(SkuCost {
            user_id: owner_id,
            sku_code: &code,
            sku_name: &name,
            category: &cat,
            current_price_idr: price,
            hpp_idr: hpp,
            packaging_cost_idr: pkg,
            target_margin_bps: target_bps,
            cod_paused_regions_json: "[]",
        })
        .await?;
    }

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "pricing",
        &format!("Simpan master HPP SKU {code} (HPP Rp {hpp}, harga jual Rp {price})"),
        &code,
        &json!({ "sku_code": code, "price_idr": price, "hpp_idr": hpp, "packaging_idr": pkg, "target_bps": target_bps }),
        "Tersimpan",
    )
    .await?;

    inertia::flash("toast", format!("Data master HPP untuk SKU {code} berhasil disimpan."))?;
    Ok(Redirect::back())
}

pub async fn download_sample(
    Authenticated(_user): Authenticated<User>,
    Params(kind): Params<String>,
) -> laravel::Result<File> {
    let (file_name, content) = match kind.trim().to_ascii_lowercase().as_str() {
        "bupot" => ("Contoh_Rekap_eBupot_PMK37_Nusawache.csv", build_sample_bupot_csv()),
        "settlement" => ("Contoh_Mutasi_Settlement_Nusawache.csv", build_sample_settlement_csv()),
        _ => return Err(laravel::abort_with(422, "Jenis contoh CSV tidak dikenal.")),
    };

    let dir = PathBuf::from("storage/app/nusawache/samples");
    let _ = tokio::fs::create_dir_all(&dir).await;
    let rel_path = format!("storage/app/nusawache/samples/{file_name}");
    tokio::fs::write(&rel_path, content.as_bytes()).await?;

    Ok(File::download(&rel_path).name(file_name))
}

pub async fn store_evidence(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UploadEvidenceInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "vault.upload", "Unggah Foto Bukti Packing").await?;

    let site_cfg = crate::actions::platform_settings::get_site_server_settings().await;
    let owner_id = user.owner_id();
    let bytes = input.image.bytes().await?;
    if bytes.len() > site_cfg.max_upload_bytes() {
        return Err(laravel::abort_with(
            422,
            format!(
                "Ukuran foto bukti melebihi batas server ({} MB).",
                site_cfg.max_upload_mb
            ),
        ));
    }
    let Some((ext, mime)) = sanitize::detect_safe_image_upload(&bytes) else {
        return Err(laravel::abort_with(
            422,
            "Format berkas bukti harus berupa gambar asli PNG, JPG, GIF, atau WebP.",
        ));
    };

    let digest = sha256_hex(&bytes);
    let safe_order_code = sanitize::clean_single_line(&input.order_code, 80);
    let safe_platform = sanitize::normalize_platform(&input.platform);
    let safe_description = sanitize::clean_single_line(&input.description, 200);
    if safe_order_code.is_empty() || safe_description.is_empty() {
        return Err(laravel::abort_with(
            422,
            "Nomor pesanan dan keterangan bukti wajib diisi.",
        ));
    }

    let dir = PathBuf::from("storage/app/nusawache/evidence");
    let _ = tokio::fs::create_dir_all(&dir).await;
    let file_name = format!("{}.{}", str::uuid7(), ext);
    let rel_path = format!("storage/app/nusawache/evidence/{file_name}");
    tokio::fs::write(&rel_path, &bytes).await?;

    let ev = create!(EvidenceItem {
        user_id: owner_id,
        order_code: &safe_order_code,
        platform: safe_platform,
        weight_grams: input.weight_grams.max(0),
        description: &safe_description,
        file_path: rel_path,
        mime_type: mime,
        sha256_hash: digest.clone(),
        uploaded_by: format!("{} · {}", user.role_label(), user.name),
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "claim",
        &format!("Unggah bukti packing {} ({} gram)", ev.order_code, ev.weight_grams),
        &ev.order_code,
        &json!({ "evidence_id": ev.id, "sha256": digest }),
        "Terverifikasi",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Foto bukti packing {} berhasil disimpan dengan tanda SHA-256 ({}).",
            ev.order_code,
            short_hash(&digest)
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn show_evidence_file(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<File> {
    let owner_id = user.owner_id();
    let item = EvidenceItem::query()
        .filter(EvidenceItem::id.eq(id) & EvidenceItem::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let path = if item.file_path.starts_with("/images/") {
        format!("public{}", item.file_path)
    } else {
        item.file_path.clone()
    };

    if !sanitize::is_safe_storage_path(&path, &["storage/app/nusawache/evidence/", "public/images/evidence/"]) {
        return Err(laravel::abort_with(403, "Jalur berkas bukti tidak valid."));
    }

    // Never serve user-uploaded SVGs/unknown types inline on the app origin (prevents Stored XSS).
    let is_static_seeded = path.starts_with("public/images/evidence/");
    let safe_mime = match item.mime_type.as_str() {
        "image/png" | "image/jpeg" | "image/gif" | "image/webp" => item.mime_type.as_str(),
        "image/svg+xml" if is_static_seeded => "image/svg+xml",
        _ => return Ok(File::download(&path).name("bukti-packing.bin")),
    };

    Ok(File::new(path).content_type(safe_mime))
}
