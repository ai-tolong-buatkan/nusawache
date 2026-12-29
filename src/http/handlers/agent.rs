use std::collections::BTreeSet;

use laravel::auth::Authenticated;
use laravel::http::Streamed;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::json;

use crate::actions::agent_orchestrator;
use crate::config::services::NusawacheIntegrations;
use crate::models::{AgentRun, AgentStep, CodReturnInspection, OperatingExpense, SettlementRow, User};
use crate::services::crypto::{format_idr, short_hash};
use crate::services::forensics;
use crate::services::sanitize;

const AGENT_RUN_MAX_PER_MIN: u32 = 10;

#[laravel::input]
#[validate(authenticated)]
pub struct RunAgentInput {
    #[validate(required, min_length(5), max_length(1000))]
    pub goal: String,
    #[serde(default = "default_true")]
    pub lock_ledger_only: bool,
    pub platform: Option<String>,
    pub period_month: Option<String>,
}

fn default_true() -> bool {
    true
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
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
            "Agent/Index",
            props! {
                latestRun => Option::<serde_json::Value>::None,
                steps => Vec::<serde_json::Value>::new(),
                findingsCards => Vec::<serde_json::Value>::new(),
                availablePeriods => Vec::<String>::new(),
                aiEngineMode => cfg.engine_mode(),
                canRunAgent => false,
                canViewFinancials => false,
            },
        ));
    }

    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner_id))
        .get()
        .await?;
    let mut period_set = BTreeSet::new();
    for row in &rows {
        if !row.period_month.trim().is_empty() {
            period_set.insert(row.period_month.clone());
        }
    }
    let available_periods: Vec<String> = period_set.into_iter().rev().collect();

    let payout = forensics::run_payout_forensics(&user, false).await?;
    let tax = forensics::audit_pmk37_tax(&user).await?;
    let skus = forensics::detect_bleeding_skus(&user).await?;
    let pending_returns = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner_id) & CodReturnInspection::review_status.eq("pending_owner"))
        .count()
        .await?;
    let pending_expenses = OperatingExpense::query()
        .filter(OperatingExpense::user_id.eq(owner_id) & OperatingExpense::status.eq("pending"))
        .count()
        .await?;

    let findings_cards = vec![
        json!({
            "id": "finding-payout",
            "badge": if payout.urgent_count > 0 { "Prioritas Klaim" } else { "Terkendali" },
            "tone": if payout.anomaly_count > 0 { "urgent" } else { "healthy" },
            "title": format!("{} pesanan selisih dana cair", payout.anomaly_count),
            "metric": format_idr(payout.total_claim_idr),
            "summary": format!(
                "{} pesanan memiliki bukti foto timbangan atau cek retur, {} di antaranya sisa waktu komplain di bawah 48 jam.",
                payout.evidence_linked_count, payout.urgent_count
            ),
            "ctaLabel": "Tinjau Berkas Klaim",
            "href": "/approvals",
        }),
        json!({
            "id": "finding-sku",
            "badge": if skus.bleeding_count > 0 { "Margin Bocor" } else { "Margin Sehat" },
            "tone": if skus.bleeding_count > 0 { "warning" } else { "healthy" },
            "title": format!("{} SKU rugi · {} SKU margin tipis", skus.bleeding_count, skus.thin_count),
            "metric": format!("{}/bln", format_idr(skus.potential_monthly_recovery_idr)),
            "summary": "Potensi pemulihan margin bulanan bila harga jual disesuaikan dengan biaya admin kanal terbaru dan cadangan retur COD.",
            "ctaLabel": "Simulasi Harga & Promo",
            "href": "/analytics",
        }),
        json!({
            "id": "finding-tax",
            "badge": format!("Kuota {:.1}%", tax.utilization_pct).replace('.', ","),
            "tone": if tax.over_deducted_diff_idr > 0 { "warning" } else { "healthy" },
            "title": format!("{} bukti potong PPh 22 perlu koreksi", tax.affected_orders),
            "metric": format_idr(tax.over_deducted_diff_idr),
            "summary": format!(
                "Sisa kuota omzet bebas pajak Rp 500 juta sebesar {}. Ditemukan potongan pajak atas voucher toko dan retur COD.",
                format_idr(tax.remaining_quota_idr)
            ),
            "ctaLabel": "Tinjau Kertas Kerja Pajak",
            "href": "/approvals",
        }),
        json!({
            "id": "finding-ops",
            "badge": "Operasional Tim",
            "tone": if pending_returns + pending_expenses > 0 { "info" } else { "healthy" },
            "title": format!("{pending_returns} retur fisik · {pending_expenses} biaya luar"),
            "metric": format!("{} antrean", pending_returns + pending_expenses),
            "summary": "Temuan cek fisik paket retur dari gudang dan pencatatan nota biaya operasional luar marketplace yang menunggu keputusan.",
            "ctaLabel": "Buka Data & Bukti",
            "href": "/ingest",
        }),
    ];

    let latest_run = AgentRun::query()
        .filter(AgentRun::user_id.eq(owner_id))
        .order_by(AgentRun::id.desc())
        .first()
        .await?;

    let (run_prop, steps_prop) = if let Some(run) = latest_run {
        let steps = AgentStep::query()
            .filter(AgentStep::agent_run_id.eq(run.id))
            .order_by(AgentStep::step_order.asc())
            .get()
            .await?;
        let step_items: Vec<_> = steps
            .iter()
            .map(|s| {
                json!({
                    "id": s.id,
                    "step_order": s.step_order,
                    "tool_name": s.tool_name,
                    "status": s.status,
                    "summary": s.summary,
                    "input_json": s.input_json,
                    "output_json": s.output_json,
                    "latency_ms": s.latency_ms,
                    "time": s.created_at.to_string().chars().skip(11).take(8).collect::<String>(),
                })
            })
            .collect();
        let run_json = json!({
            "id": run.id,
            "run_code": run.run_code,
            "goal_prompt": run.goal_prompt,
            "engine_mode": run.engine_mode,
            "status": run.status,
            "orders_audited": run.orders_audited,
            "summary_json": run.summary_json,
            "trace_sha256": run.trace_sha256,
            "short_hash": short_hash(&run.trace_sha256),
        });
        (Some(run_json), step_items)
    } else {
        (None, Vec::new())
    };

    Ok(inertia::render(
        "Agent/Index",
        props! {
            latestRun => run_prop,
            steps => steps_prop,
            findingsCards => findings_cards,
            availablePeriods => available_periods,
            aiEngineMode => cfg.engine_mode(),
            canRunAgent => perms.iter().any(|p| p == "agent.run"),
            canViewFinancials => true,
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<RunAgentInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "agent.run", "Cek Toko Otomatis").await?;

    let rl_key = format!("nw_rl_agent_{}", user.owner_id());
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, AGENT_RUN_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak pemindaian dijalankan. Tunggu {wait_secs} detik."),
        ));
    }

    let safe_goal = sanitize::clean_single_line(&input.goal, 1000);
    let platform_clean = input
        .platform
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"));
    let period_clean = input
        .period_month
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"));

    let run =
        agent_orchestrator::execute_audit_run_with_scope(&user, &safe_goal, true, platform_clean, period_clean).await?;
    inertia::flash(
        "toast",
        format!(
            "Pemeriksaan {} selesai memindai {} pesanan. Usulan siap ditinjau di Kotak Persetujuan.",
            run.run_code, run.orders_audited
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn stream(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<Streamed> {
    crate::models::ensure_user_permission(&user, "agent.run", "Stream Jejak Audit Otomatis").await?;

    let owner_id = user.owner_id();
    let run = AgentRun::query()
        .filter(AgentRun::id.eq(id) & AgentRun::user_id.eq(owner_id))
        .first_or_fail()
        .await?;
    let steps = AgentStep::query()
        .filter(AgentStep::agent_run_id.eq(run.id))
        .order_by(AgentStep::step_order.asc())
        .get()
        .await?;

    Ok(Streamed::channel(async move |sender| {
        for step in steps {
            let payload = json!({
                "event": "step",
                "id": step.id,
                "step_order": step.step_order,
                "tool_name": step.tool_name,
                "status": step.status,
                "summary": step.summary,
                "input_json": step.input_json,
                "output_json": step.output_json,
                "latency_ms": step.latency_ms,
                "time": step.created_at.to_string().chars().skip(11).take(8).collect::<String>(),
            });
            sender.send(format!("data: {payload}\n\n")).await?;
        }
        sender
            .send(format!(
                "data: {}\n\n",
                json!({ "event": "done", "status": run.status, "trace_sha256": run.trace_sha256 })
            ))
            .await?;
        Ok(())
    })
    .content_type("text/event-stream"))
}
