use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::agent_orchestrator::{self, GateDecisionInput};
use crate::models::{ApprovalGate, CodReturnInspection, DisputePack, OperatingExpense, PromoProposal, StoreRule, User};
use crate::services::crypto::format_idr;
use crate::services::forensics;

#[laravel::input]
#[validate(authenticated)]
pub struct DecideGateInput {
    #[validate(required)]
    pub action: String,
    pub edited_json: Option<String>,
    pub decision_note: Option<String>,
    pub idempotency_key: Option<String>,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let is_owner = user.is_owner();
    let perm_profile = crate::models::user_permission_profile(&user).await?;
    let user_perms = perm_profile.effective;
    let user_denied = perm_profile.user_denied;
    let can_view_fin = user.can_view_financials()
        || user_perms.iter().any(|perm| {
            matches!(
                perm.as_str(),
                "sales.ingest" | "agent.run" | "tax.export" | "tax.coretax"
            )
        });
    let can_decide_returns = user_perms.iter().any(|p| p == "ops.manage");

    if !can_view_fin {
        return Ok(inertia::render(
            "Approvals/Index",
            props! {
                gates => Vec::<Value>::new(),
                packs => Vec::<Value>::new(),
                returnReviews => Vec::<Value>::new(),
                pendingExpenses => Vec::<Value>::new(),
                promoProposals => Vec::<Value>::new(),
                storeRules => Vec::<Value>::new(),
                taxSummary => Value::Null,
                userRole => user.role,
                isOwner => false,
                canDecideReturns => false,
                canViewFinancials => false,
            },
        ));
    }

    let mut gates = Vec::new();
    for code in ["GATE_A", "GATE_B", "GATE_C"] {
        if let Some(g) = ApprovalGate::query()
            .filter(ApprovalGate::user_id.eq(owner_id) & ApprovalGate::gate_code.eq(code))
            .order_by(ApprovalGate::id.desc())
            .first()
            .await?
        {
            gates.push(g);
        }
    }

    let now = laravel::now();
    let gate_props: Vec<Value> = gates
        .into_iter()
        .map(|g| {
            let sla_hours = g
                .sla_deadline_at
                .map(|d| (d.as_second() - now.timestamp().as_second()) / 3600)
                .unwrap_or(12)
                .max(1);
            let proposed: Value = serde_json::from_str(&g.proposed_json).unwrap_or_else(|_| json!({}));
            let edited: Option<Value> = g.edited_json.as_deref().and_then(|s| serde_json::from_str(s).ok());
            let gate_perm = match g.gate_code.as_str() {
                "GATE_A" => "gate.approve_low",
                "GATE_B" => "gate.approve_b",
                "GATE_C" => "gate.approve_c",
                _ => "gate.approve_low",
            };
            let has_spatie = user_perms.iter().any(|perm| perm == gate_perm);
            let is_denied_admin = user_denied.iter().any(|perm| perm == gate_perm);
            let has_explicit_allow = perm_profile.user_allowed.iter().any(|perm| perm == gate_perm);
            let allowed = if user.is_super_admin() {
                Err("Super Admin mengelola pemeliharaan website dan platform; keputusan finansial & pajak tetap menjadi wewenang Owner UMKM.")
            } else if has_explicit_allow {
                Ok(())
            } else {
                user.can_approve_gate(&g.gate_code, 0.0)
            };
            let can_decide = has_spatie && allowed.is_ok();
            let permission_message = if is_denied_admin {
                Some(format!(
                    "Izin Spatie `{gate_perm}` dinonaktifkan oleh Super Admin untuk akun Anda."
                ))
            } else if !has_spatie {
                Some(format!(
                    "Izin Spatie `{gate_perm}` belum aktif pada paket atau peran Anda. Upgrade paket di menu Paket & Tagihan."
                ))
            } else {
                allowed.err().map(str::to_string)
            };
            json!({
                "id": g.id,
                "gate_code": g.gate_code,
                "title": g.title,
                "status": g.status,
                "impact_idr": g.impact_idr,
                "sla_text": format!("{sla_hours}j lagi"),
                "proposed": edited.unwrap_or(proposed),
                "decision_note": g.decision_note,
                "approver_name": g.approver_name,
                "decided_at": g.decided_at.map(|d| d.to_string()),
                "can_decide": can_decide,
                "permission_message": permission_message,
            })
        })
        .collect();

    let packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner_id))
        .order_by(DisputePack::id.desc())
        .limit(10)
        .get()
        .await?;

    let pack_props: Vec<Value> = packs
        .into_iter()
        .map(|p| {
            json!({
                "id": p.id,
                "approval_gate_id": p.approval_gate_id,
                "pack_type": p.pack_type,
                "title": p.title,
                "file_name": p.file_name,
                "webhook_status": p.webhook_status,
                "download_url": format!("/audit/packs/{}/download", p.id),
            })
        })
        .collect();

    let return_rows = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner_id))
        .order_by(CodReturnInspection::id.desc())
        .limit(30)
        .get()
        .await?;
    let return_reviews: Vec<Value> = return_rows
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
                "claimAmountIdr": r.claim_amount_idr,
                "claimAmountFormatted": format_idr(r.claim_amount_idr),
                "notes": r.notes,
                "inspectedBy": r.inspected_by,
                "reviewStatus": r.review_status,
                "reviewedBy": r.reviewed_by,
                "reviewNote": r.review_note,
                "evidenceUrl": r.evidence_item_id.map(|eid| format!("/ingest/evidence/{eid}/file")),
            })
        })
        .collect();

    let expense_rows = OperatingExpense::query()
        .filter(OperatingExpense::user_id.eq(owner_id))
        .order_by(OperatingExpense::id.desc())
        .limit(30)
        .get()
        .await?;
    let pending_expenses: Vec<Value> = expense_rows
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

    let promo_rows = PromoProposal::query()
        .filter(PromoProposal::user_id.eq(owner_id))
        .order_by(PromoProposal::id.desc())
        .limit(30)
        .get()
        .await?;
    let promo_proposals: Vec<Value> = promo_rows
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

    let rule_rows = StoreRule::query()
        .filter(StoreRule::user_id.eq(owner_id))
        .order_by(StoreRule::id.desc())
        .get()
        .await?;
    let store_rules: Vec<Value> = rule_rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.id,
                "ruleType": r.rule_type,
                "targetKey": r.target_key,
                "valueText": r.value_text,
                "reason": r.reason,
                "active": r.active,
                "createdBy": r.created_by,
            })
        })
        .collect();

    let tax_report = forensics::audit_pmk37_tax(&user).await?;
    let tax_summary = json!({
        "ytdGrossIdr": tax_report.ytd_gross_idr,
        "thresholdIdr": tax_report.threshold_idr,
        "utilizationPct": tax_report.utilization_pct,
        "remainingQuotaIdr": tax_report.remaining_quota_idr,
        "quotaStatus": tax_report.quota_status,
        "wrongDppOrders": tax_report.wrong_dpp_orders,
        "unreversedReturnOrders": tax_report.unreversed_return_orders,
        "reportedPph22Idr": tax_report.pph22_reported_total_idr,
        "expectedPph22Idr": tax_report.pph22_expected_total_idr,
        "overDeductedDiffIdr": tax_report.over_deducted_diff_idr,
    });

    Ok(inertia::render(
        "Approvals/Index",
        props! {
            gates => gate_props,
            packs => pack_props,
            returnReviews => return_reviews,
            pendingExpenses => pending_expenses,
            promoProposals => promo_proposals,
            storeRules => store_rules,
            taxSummary => tax_summary,
            userRole => user.role,
            isOwner => is_owner,
            canDecideReturns => can_decide_returns,
            canViewFinancials => true,
        },
    ))
}

pub async fn decide(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideGateInput>,
) -> laravel::Result<Redirect> {
    let owner_id = user.owner_id();
    let gate = ApprovalGate::query()
        .filter(ApprovalGate::id.eq(id) & ApprovalGate::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let action_label = input.action.clone();
    let (updated, packs) = agent_orchestrator::decide_approval_gate(
        &user,
        gate,
        GateDecisionInput {
            action: input.action,
            edited_json: input.edited_json,
            decision_note: input.decision_note,
            idempotency_key: input.idempotency_key,
        },
    )
    .await?;

    if action_label.eq_ignore_ascii_case("reject") {
        inertia::flash(
            "toast",
            format!(
                "Usulan {} ditolak dan aturan batasan toko telah disimpan untuk perhitungan ulang.",
                updated.gate_code
            ),
        )?;
    } else {
        inertia::flash(
            "toast",
            format!(
                "{} disetujui. {} dokumen telah dibuat dan tercatat di Riwayat Audit.",
                updated.gate_code,
                packs.len()
            ),
        )?;
    }

    Ok(Redirect::back())
}
