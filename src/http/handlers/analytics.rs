use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::models::{CodRiskReview, OperatingExpense, PromoProposal, SettlementRow, SkuCost, User};
use crate::services::crypto::format_idr;
use crate::services::forensics;

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let perms = crate::models::user_permissions(&user).await?;
    let can_view_fin = user.can_view_financials()
        || perms.iter().any(|perm| {
            matches!(
                perm.as_str(),
                "sales.ingest" | "agent.run" | "tax.export" | "tax.coretax"
            )
        });
    if !can_view_fin {
        return Ok(inertia::render(
            "Analytics/Index",
            props! {
                skus => Vec::<forensics::SkuUnitEconomics>::new(),
                codHeatmap => Vec::<forensics::CodRegionStat>::new(),
                tariffAlerts => Vec::<forensics::TariffDriftAlert>::new(),
                channelPnl => Vec::<forensics::ChannelProfitRow>::new(),
                operatingExpenses => Vec::<Value>::new(),
                approvedExpensesTotalIdr => 0i64,
                pendingExpensesTotalIdr => 0i64,
                promoProposals => Vec::<Value>::new(),
                codRiskReviews => Vec::<Value>::new(),
                entityName => user.entity_name,
                isTaxExempt => false,
                isOwner => false,
                canManageFin => false,
                canScreenCod => false,
                canViewFinancials => false,
                serpapiConfigured => false,
            },
        ));
    }

    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .get()
        .await?;
    let sku_costs = SkuCost::query().filter(SkuCost::user_id.eq(owner_id)).get().await?;

    let sku_report = forensics::detect_bleeding_skus_from_rows(&user, &rows, &sku_costs).await?;
    let cod_heatmap = forensics::compute_cod_heatmap(&rows);
    let tariff_alerts = forensics::detect_tariff_drift(&rows);
    let channel_pnl = forensics::compute_channel_pnl(&rows, &sku_costs);
    let is_exempt = user.tax_status == "under_500m" && user.has_exemption_letter;

    let expenses = OperatingExpense::query()
        .filter(OperatingExpense::user_id.eq(owner_id))
        .order_by(OperatingExpense::id.desc())
        .limit(50)
        .get()
        .await?;
    let approved_expenses_total_idr: i64 = expenses
        .iter()
        .filter(|e| e.status == "approved")
        .map(|e| e.amount_idr)
        .fold(0i64, i64::saturating_add);
    let pending_expenses_total_idr: i64 = expenses
        .iter()
        .filter(|e| e.status == "pending")
        .map(|e| e.amount_idr)
        .fold(0i64, i64::saturating_add);

    let operating_expenses: Vec<Value> = expenses
        .into_iter()
        .map(|e| {
            json!({
                "id": e.id,
                "periodMonth": e.period_month,
                "category": e.category,
                "title": e.title,
                "vendorName": e.vendor_name,
                "amountIdr": e.amount_idr,
                "amountFormatted": format_idr(e.amount_idr),
                "status": e.status,
                "submittedBy": e.submitted_by,
                "reviewedBy": e.reviewed_by,
                "reviewNote": e.review_note,
                "hasReceipt": e.receipt_path.is_some(),
            })
        })
        .collect();

    let promos = PromoProposal::query()
        .filter(PromoProposal::user_id.eq(owner_id))
        .order_by(PromoProposal::id.desc())
        .limit(30)
        .get()
        .await?;
    let promo_proposals: Vec<Value> = promos
        .into_iter()
        .map(|p| {
            let items: Value = serde_json::from_str(&p.items_json).unwrap_or_else(|_| json!([]));
            json!({
                "id": p.id,
                "bundleName": p.bundle_name,
                "platform": p.platform,
                "items": items,
                "normalPriceIdr": p.normal_price_idr,
                "bundlePriceIdr": p.bundle_price_idr,
                "campaignSubsidyIdr": p.campaign_subsidy_idr,
                "estimatedFeeIdr": p.estimated_fee_idr,
                "cogsIdr": p.cogs_idr,
                "netProfitIdr": p.net_profit_idr,
                "netMarginPct": f64::from(p.net_margin_bps) / 100.0,
                "requiresOwnerOnly": p.net_margin_bps < 500,
                "status": p.status,
                "createdBy": p.created_by,
                "reviewedBy": p.reviewed_by,
                "reviewNote": p.review_note,
            })
        })
        .collect();

    let cod_rows = CodRiskReview::query()
        .filter(CodRiskReview::user_id.eq(owner_id))
        .order_by(CodRiskReview::id.desc())
        .limit(30)
        .get()
        .await?;
    let entity_name = user.entity_name.clone();
    let cod_risk_reviews: Vec<Value> = cod_rows
        .into_iter()
        .map(|c| {
            let draft = format!(
                "Halo Kak {}, kami dari {} mengonfirmasi pesanan {} ({} x{}) melalui {} dengan pembayaran COD sebesar {} ke {}. Mohon balas YA bila alamat dan nominal sudah sesuai agar paket segera kami kirim hari ini. Terima kasih.",
                c.buyer_name,
                entity_name,
                c.order_code,
                c.sku_code,
                c.quantity,
                c.platform.to_uppercase(),
                format_idr(c.cod_total_idr),
                c.shipping_region
            );
            let wa_phone = c.buyer_phone.as_deref().map(|raw| {
                let digits: String = raw.chars().filter(char::is_ascii_digit).collect();
                if let Some(rest) = digits.strip_prefix('0') {
                    format!("62{rest}")
                } else {
                    digits
                }
            });
            json!({
                "id": c.id,
                "orderCode": c.order_code,
                "platform": c.platform,
                "buyerName": c.buyer_name,
                "buyerPhone": wa_phone,
                "shippingRegion": c.shipping_region,
                "skuCode": c.sku_code,
                "quantity": c.quantity,
                "codTotalIdr": c.cod_total_idr,
                "regionRtsPct": f64::from(c.region_rts_bps) / 100.0,
                "riskLevel": c.risk_level,
                "riskReason": c.risk_reason,
                "status": c.status,
                "decidedBy": c.decided_by,
                "whatsappDraft": draft,
            })
        })
        .collect();

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();

    Ok(inertia::render(
        "Analytics/Index",
        props! {
            skus => sku_report.skus,
            codHeatmap => cod_heatmap,
            tariffAlerts => tariff_alerts,
            channelPnl => channel_pnl,
            operatingExpenses => operating_expenses,
            approvedExpensesTotalIdr => approved_expenses_total_idr,
            pendingExpensesTotalIdr => pending_expenses_total_idr,
            promoProposals => promo_proposals,
            codRiskReviews => cod_risk_reviews,
            entityName => entity_name,
            isTaxExempt => is_exempt,
            isOwner => user.is_owner(),
            canManageFin => perms.iter().any(|p| p == "ops.manage" || p == "sales.ingest"),
            canScreenCod => perms.iter().any(|p| p == "cod.screen"),
            canViewFinancials => true,
            serpapiConfigured => cfg.has_serpapi(),
        },
    ))
}
