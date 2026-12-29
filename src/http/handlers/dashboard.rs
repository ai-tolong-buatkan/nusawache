use std::collections::HashSet;

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use serde_json::json;

use crate::models::{
    ApprovalGate, CodReturnInspection, CodRiskReview, DisputePack, EvidenceItem, OperatingExpense, PromoProposal,
    SettlementRow, SkuCost, User,
};
use crate::services::crypto::format_idr;
use crate::services::forensics;

#[laravel::auth::page(home)]
pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let perms = crate::models::user_permissions(&user).await?;
    let can_view_financials = user.can_view_financials()
        || perms.iter().any(|perm| {
            matches!(
                perm.as_str(),
                "sales.ingest" | "agent.run" | "tax.export" | "tax.coretax"
            )
        });
    let evidence_count = EvidenceItem::query()
        .filter(EvidenceItem::user_id.eq(owner_id))
        .count()
        .await?;

    let return_inspections = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner_id))
        .get()
        .await?;
    let inspected_codes: HashSet<String> = return_inspections
        .iter()
        .map(|r| r.order_code.trim_start_matches('#').to_uppercase())
        .collect();

    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .order_by(SettlementRow::settled_at.asc())
        .get()
        .await?;

    let uninspected_return_count = rows
        .iter()
        .filter(|r| {
            matches!(r.order_status.as_str(), "returned_cod" | "lost_parcel")
                && !inspected_codes.contains(&r.order_code.trim_start_matches('#').to_uppercase())
        })
        .count();

    let pending_cod_risks = CodRiskReview::query()
        .filter(CodRiskReview::user_id.eq(owner_id) & CodRiskReview::status.eq("pending"))
        .count()
        .await?;

    if !can_view_financials {
        let mut wh_actions = Vec::new();
        if uninspected_return_count > 0 {
            wh_actions.push(json!({
                "id": "wh-returns",
                "priority": "urgent",
                "badge": "Cek Gudang",
                "title": format!("{uninspected_return_count} paket retur COD belum dicek fisik"),
                "detail": "Catat kondisi unboxing dan pindai label resi dengan OCR agar barang rusak atau tertukar bisa segera diklaim.",
                "ctaLabel": "Cek Fisik Retur",
                "href": "/ingest",
            }));
        }
        if evidence_count == 0 {
            wh_actions.push(json!({
                "id": "wh-evidence",
                "priority": "info",
                "badge": "Brankas Bukti",
                "title": "Unggah foto timbangan dan resi pengiriman",
                "detail": "Simpan foto paket sebelum diserahkan ke kurir untuk memperkuat bukti klaim selisih ongkir.",
                "ctaLabel": "Unggah Foto Packing",
                "href": "/ingest",
            }));
        }

        return Ok(inertia::render(
            "Dashboard",
            props! {
                kpis => json!([]),
                chartPaths => json!({ "all": "", "shopee": "", "tiktok": "", "tokopedia": "" }),
                hitlQueue => json!([]),
                actionCenter => wh_actions,
                taxProgress => serde_json::Value::Null,
                totalOrders => 0usize,
                decemberOrders => 0usize,
                anomalyCount => 0usize,
                canViewFinancials => false,
                evidenceCount => evidence_count,
            },
        ));
    }

    let payout_report = forensics::run_payout_forensics_from_rows(&user, false, None, None, &rows).await?;
    let tax_report = forensics::audit_pmk37_tax_from_rows(&user, &rows).await?;
    let sku_costs = SkuCost::query().filter(SkuCost::user_id.eq(owner_id)).get().await?;
    let sku_report = forensics::detect_bleeding_skus_from_rows(&user, &rows, &sku_costs).await?;

    let all_packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner_id))
        .get()
        .await?;
    let recovered_packs: Vec<_> = all_packs.iter().filter(|p| p.claim_status == "recovered").collect();
    let actual_recovered_idr: i64 = recovered_packs
        .iter()
        .map(|p| {
            if p.recovered_amount_idr > 0 {
                p.recovered_amount_idr
            } else {
                p.total_amount_idr
            }
        })
        .fold(0i64, i64::saturating_add);
    let in_progress_packs: Vec<_> = all_packs
        .iter()
        .filter(|p| matches!(p.claim_status.as_str(), "draft" | "submitted" | "in_review"))
        .collect();
    let in_progress_idr: i64 = in_progress_packs
        .iter()
        .map(|p| p.total_amount_idr)
        .fold(0i64, i64::saturating_add);

    let chart_paths = json!({
        "all": build_series_path(&rows, None),
        "shopee": build_series_path(&rows, Some("shopee")),
        "tiktok": build_series_path(&rows, Some("tiktok")),
        "tokopedia": build_series_path(&rows, Some("tokopedia")),
    });

    let pending_gates = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner_id) & ApprovalGate::status.eq("pending"))
        .order_by(ApprovalGate::gate_code.asc())
        .get()
        .await?;

    let now = laravel::now();
    let hitl_queue: Vec<_> = pending_gates
        .iter()
        .map(|g| {
            let sla_hours = g
                .sla_deadline_at
                .map(|d| (d.as_second() - now.timestamp().as_second()) / 3600)
                .unwrap_or(24)
                .max(1);
            json!({
                "id": g.id,
                "gate_code": g.gate_code,
                "title": g.title,
                "detail": format!("Nilai {}", format_idr(g.impact_idr)),
                "sla": format!("{sla_hours}j lagi"),
            })
        })
        .collect();

    let pending_owner_returns: Vec<_> = return_inspections
        .iter()
        .filter(|r| r.review_status == "pending_owner")
        .collect();
    let pending_expenses_count = OperatingExpense::query()
        .filter(OperatingExpense::user_id.eq(owner_id) & OperatingExpense::status.eq("pending"))
        .count()
        .await?;
    let pending_promos_count = PromoProposal::query()
        .filter(PromoProposal::user_id.eq(owner_id) & PromoProposal::status.eq("pending"))
        .count()
        .await?;

    let mut action_center = Vec::new();
    if payout_report.urgent_count > 0 {
        action_center.push(json!({
            "id": "urgent-payout",
            "priority": "urgent",
            "badge": "Batas < 48 Jam",
            "title": format!(
                "{} klaim selisih pencairan mendesak ({})",
                payout_report.urgent_count,
                format_idr(payout_report.total_claim_idr)
            ),
            "detail": "Tinjau dan terbitkan berkas banding sebelum batas waktu komplain marketplace berakhir.",
            "ctaLabel": "Proses Klaim",
            "href": "/approvals",
        }));
    }
    if !pending_owner_returns.is_empty() {
        let ret_sum: i64 = pending_owner_returns
            .iter()
            .map(|r| r.claim_amount_idr)
            .fold(0i64, i64::saturating_add);
        action_center.push(json!({
            "id": "pending-return-claims",
            "priority": "urgent",
            "badge": "Retur COD",
            "title": format!(
                "{} paket retur rusak atau tertukar menunggu izin klaim ({})",
                pending_owner_returns.len(),
                format_idr(ret_sum)
            ),
            "detail": "Tim gudang sudah memeriksa fisik barang retur. Setujui agar nominalnya masuk ke berkas banding.",
            "ctaLabel": "Verifikasi Retur",
            "href": "/approvals",
        }));
    }
    if uninspected_return_count > 0 {
        action_center.push(json!({
            "id": "uninspected-returns",
            "priority": "warning",
            "badge": "Fisik Gudang",
            "title": format!("{uninspected_return_count} pesanan retur atau hilang belum dicek fisik"),
            "detail": "Pindai foto resi dengan OCR dan catat kondisi barang saat tiba kembali di gudang.",
            "ctaLabel": "Cek Fisik Retur",
            "href": "/ingest",
        }));
    }
    if pending_cod_risks > 0 {
        action_center.push(json!({
            "id": "cod-risk-reviews",
            "priority": "warning",
            "badge": "Pra-Kirim COD",
            "title": format!("{pending_cod_risks} pesanan COD berisiko menunggu konfirmasi WhatsApp"),
            "detail": "Kirim pesan konfirmasi alamat ke pembeli sebelum paket diserahkan ke kurir.",
            "ctaLabel": "Konfirmasi COD",
            "href": "/analytics",
        }));
    }
    if pending_expenses_count > 0 || pending_promos_count > 0 {
        action_center.push(json!({
            "id": "store-fin-approvals",
            "priority": "warning",
            "badge": "Persetujuan Toko",
            "title": format!(
                "{pending_expenses_count} nota biaya luar & {pending_promos_count} paket promo menunggu keputusan"
            ),
            "detail": "Periksa pengajuan pengeluaran operasional dan simulasi paket bundling dari tim keuangan.",
            "ctaLabel": "Tinjau Pengajuan",
            "href": "/approvals",
        }));
    }
    if tax_report.utilization_pct >= 80.0 || tax_report.over_deducted_diff_idr > 0 {
        action_center.push(json!({
            "id": "tax-pmk37",
            "priority": if tax_report.utilization_pct >= 90.0 { "urgent" } else { "info" },
            "badge": "PMK 37/2025",
            "title": format!(
                "Kuota bebas pajak terpakai {} · Lebih potong {}",
                format!("{:.1}%", tax_report.utilization_pct).replace('.', ","),
                format_idr(tax_report.over_deducted_diff_idr)
            ),
            "detail": "Periksa selisih dasar pemotongan PPh 22 0,5% pada voucher toko dan pesanan retur.",
            "ctaLabel": "Tinjau Pajak",
            "href": "/approvals",
        }));
    }
    if sku_report.bleeding_count > 0 {
        action_center.push(json!({
            "id": "bleeding-sku",
            "priority": "warning",
            "badge": "Margin SKU",
            "title": format!("{} SKU merugi bersih setelah biaya kanal dan retur", sku_report.bleeding_count),
            "detail": format!(
                "Sesuaikan harga jual atau batasi COD wilayah rawan untuk memulihkan sekitar {}/bulan.",
                format_idr(sku_report.potential_monthly_recovery_idr)
            ),
            "ctaLabel": "Buka Lab Margin",
            "href": "/analytics",
        }));
    }

    let kpi1_subtitle = if actual_recovered_idr > 0 && in_progress_idr > 0 {
        format!(
            "{} berkas sudah cair · {} masih diproses",
            recovered_packs.len(),
            format_idr(in_progress_idr)
        )
    } else if actual_recovered_idr > 0 {
        format!("{} berkas klaim sudah masuk rekening toko", recovered_packs.len())
    } else if in_progress_idr > 0 {
        format!(
            "{} sedang diajukan ({} berkas) di marketplace",
            format_idr(in_progress_idr),
            in_progress_packs.len()
        )
    } else {
        format!(
            "Belum ada klaim cair · Potensi {} dari {} pesanan",
            format_idr(payout_report.total_claim_idr),
            payout_report.anomaly_count
        )
    };

    let kpis = json!([
        {
            "label": "Kas Terpulihkan",
            "badge": if actual_recovered_idr > 0 {
                "Dana sudah cair"
            } else if in_progress_idr > 0 {
                "Sedang diajukan"
            } else {
                "Siap diajukan"
            },
            "badgeTone": if actual_recovered_idr > 0 { "healthy" } else { "warning" },
            "value": format_idr(actual_recovered_idr),
            "subtitle": kpi1_subtitle,
        },
        {
            "label": "Payout Tertahan",
            "badge": format!("{} pesanan", payout_report.anomaly_count),
            "badgeTone": if payout_report.anomaly_count > 0 { "urgent" } else { "healthy" },
            "value": format_idr(payout_report.total_claim_idr),
            "subtitle": format!("{} pesanan mendesak sisa waktu di bawah 48 jam", payout_report.urgent_count),
        },
        {
            "label": "Kuota PMK 37/2025",
            "badge": match tax_report.quota_status.as_str() {
                "kritis" => "Hampir penuh",
                "waspada" => "Hampir batas",
                _ => "Aman",
            },
            "badgeTone": match tax_report.quota_status.as_str() {
                "kritis" => "urgent",
                "waspada" => "warning",
                _ => "healthy",
            },
            "value": format!("{:.1}%", tax_report.utilization_pct).replace('.', ","),
            "subtitle": format!("{} dari batas bebas Rp 500 juta", format_idr(tax_report.ytd_gross_idr)),
        },
        {
            "label": "SKU Merugi",
            "badge": if sku_report.bleeding_count > 0 { "Perlu dicek" } else { "Sehat" },
            "badgeTone": if sku_report.bleeding_count > 0 { "urgent" } else { "healthy" },
            "value": format!("{} SKU", sku_report.bleeding_count),
            "subtitle": format!("Potensi penghematan {}/bulan", format_idr(sku_report.potential_monthly_recovery_idr)),
        },
    ]);

    let tax_progress = json!({
        "ytdGrossFormatted": format_idr(tax_report.ytd_gross_idr),
        "remainingFormatted": format_idr(tax_report.remaining_quota_idr),
        "utilizationPct": tax_report.utilization_pct,
        "quotaStatus": tax_report.quota_status,
        "affectedOrders": tax_report.affected_orders,
        "wrongDppOrders": tax_report.wrong_dpp_orders,
        "unreversedReturnOrders": tax_report.unreversed_return_orders,
        "overDeductedFormatted": format_idr(tax_report.over_deducted_diff_idr),
        "stores": tax_report.store_shares.iter().map(|s| json!({
            "storeName": s.store_name,
            "platform": s.platform,
            "grossFormatted": format_idr(s.gross_idr),
            "sharePct": s.share_of_threshold_pct,
        })).collect::<Vec<_>>(),
    });

    let dec_count = rows.iter().filter(|r| r.period_month == "2026-12").count();
    let total_orders = rows.len();

    Ok(inertia::render(
        "Dashboard",
        props! {
            kpis,
            chartPaths => chart_paths,
            hitlQueue => hitl_queue,
            actionCenter => action_center,
            taxProgress => tax_progress,
            totalOrders => total_orders,
            decemberOrders => dec_count,
            anomalyCount => payout_report.anomaly_count,
            canViewFinancials => true,
            evidenceCount => evidence_count,
        },
    ))
}

fn build_series_path(rows: &[SettlementRow], channel: Option<&str>) -> String {
    let mut buckets = [0i64; 14];
    let now_sec = laravel::now().timestamp().as_second();

    for row in rows {
        if let Some(ch) = channel
            && row.platform != ch
        {
            continue;
        }
        let days_ago = ((now_sec - row.settled_at.as_second()) / 86_400).clamp(0, 13) as usize;
        let idx = 13 - days_ago;
        buckets[idx] += row.actual_payout_idr.max(0);
    }

    let max_val = buckets.iter().copied().max().unwrap_or(1).max(1) as f64;
    let step_x = 700.0 / 13.0;
    let mut d = String::new();

    for (idx, val) in buckets.iter().enumerate() {
        let x = 10.0 + (idx as f64) * step_x;
        let y = 165.0 - ((*val as f64 / max_val) * 140.0);
        if idx == 0 {
            d.push_str(&format!("M {x:.1} {y:.1}"));
        } else {
            let prev_x = 10.0 + ((idx - 1) as f64) * step_x;
            let mid_x = (prev_x + x) / 2.0;
            let prev_y = 165.0 - ((buckets[idx - 1] as f64 / max_val) * 140.0);
            d.push_str(&format!(" C {mid_x:.1} {prev_y:.1}, {mid_x:.1} {y:.1}, {x:.1} {y:.1}"));
        }
    }

    d
}
