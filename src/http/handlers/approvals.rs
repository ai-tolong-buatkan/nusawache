use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::agent_orchestrator::{self, GateDecisionInput};
use crate::models::{ApprovalGate, DisputePack, User};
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
    if !user.can_view_financials() {
        return Ok(inertia::render(
            "Approvals/Index",
            props! {
                gates => Vec::<Value>::new(),
                packs => Vec::<Value>::new(),
                taxSummary => Value::Null,
                userRole => user.role,
                canViewFinancials => false,
            },
        ));
    }

    let mut gates = Vec::new();
    for code in ["GATE_A", "GATE_B", "GATE_C"] {
        if let Some(g) = ApprovalGate::query()
            .filter(ApprovalGate::user_id.eq(user.id) & ApprovalGate::gate_code.eq(code))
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
            let allowed = user.can_approve_gate(&g.gate_code, 0.0);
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
                "can_decide": allowed.is_ok(),
                "permission_message": allowed.err(),
            })
        })
        .collect();

    let packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(user.id))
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
            taxSummary => tax_summary,
            userRole => user.role,
            canViewFinancials => true,
        },
    ))
}

pub async fn decide(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<DecideGateInput>,
) -> laravel::Result<Redirect> {
    let gate = ApprovalGate::query()
        .filter(ApprovalGate::id.eq(id) & ApprovalGate::user_id.eq(user.id))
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
                "Usulan {} ditolak dan dihitung ulang sesuai catatan Anda.",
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
