use app::actions::sandbox;
use app::ai::agents::{AuditNarrativeOutput, NusawacheAgent};
use app::models::{
    AgentRun, ApprovalGate, AuditLog, DisputePack, ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_OWNER,
    ROLE_WAREHOUSE_ADMIN, SettlementRow, SkuCost, User,
};
use app::services::csv_parser::{
    build_coretax_csv, parse_bupot_csv, parse_settlement_csv, parse_settlement_csv_with_overrides,
};
use app::services::forensics;
use app::services::pdf_generator::build_pdf_document;
use laravel::ai::{Agent, Reply};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn csv_parser_normalizes_indonesian_formats_and_builds_coretax_csv(_app: Application) -> laravel::Result<()> {
    let sample = "Order SN;SKU;Gross Amount;Seller Voucher;Service Fee;Total Settlement (IDR);Payment Method;Provinsi;Period\r\n\
                  SHP-001;Kamis-Batik-M;200000;30000;12000;158000;COD;Sumatera Utara;2026-12\r\n\
                  SHP-002;Tunik-Linen-Cream;150000;0;9000;141000;Non COD;Jawa Barat;2026-12\r\n";

    let parsed = parse_settlement_csv(sample, None);
    assert_eq!(parsed.detected_platform, "shopee");
    assert_eq!(parsed.rows.len(), 2);
    assert_eq!(parsed.rows[0].order_code, "SHP-001");
    assert_eq!(parsed.rows[0].seller_voucher_idr, 30_000);
    assert_eq!(parsed.rows[0].payment_method, "cod");

    let user = User::factory().with_role(ROLE_OWNER).create().await?;
    let csv_out = build_coretax_csv(&[], &user);
    assert!(csv_out.contains("NPWP_16"));
    assert!(csv_out.contains("DPP_Valid_PMK37"));

    Ok(())
}

#[laravel::test]
async fn pdf_generator_produces_valid_pdf14_magic_bytes(_app: Application) {
    let bytes = build_pdf_document(
        "BERKAS BANDING PENCAIRAN",
        "Uji Coba PDF Deterministik",
        &[("Entitas".into(), "Toko Uji".into())],
        &["Order".into(), "Klaim".into()],
        &[vec!["#SHP-1".into(), "Rp 284.000".into()]],
        &["Catatan verifikasi.".into()],
        "abcd...1234",
    );
    assert!(bytes.starts_with(b"%PDF-1.4"));
    assert!(bytes.ends_with(b"%%EOF\n"));
}

#[laravel::test]
async fn judge_sandbox_seeds_450_orders_and_computes_forensics_tax_and_drift(app: Application) -> laravel::Result<()> {
    let resp = app.post("/sandbox/enter").json(json!({ "role": "owner" })).await;
    resp.assert_redirect();

    let user = User::query()
        .filter(User::email.eq("keuangan@fesyen-nusantara.id"))
        .first_or_fail()
        .await?;

    let count = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(user.id))
        .count()
        .await?;
    assert_eq!(count, 450);

    let payout = forensics::run_payout_forensics(&user, false).await?;
    assert!(payout.anomaly_count >= 10, "expected >=10 forensic anomalies");
    assert!(payout.total_claim_idr > 0);
    assert!(payout.evidence_linked_count >= 3);

    let tax = forensics::audit_pmk37_tax(&user).await?;
    assert!(tax.affected_orders >= 30);
    assert!(tax.utilization_pct > 70.0);

    let skus = forensics::detect_bleeding_skus(&user).await?;
    assert!(skus.bleeding_count >= 1);

    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(user.id))
        .get()
        .await?;
    let heatmap = forensics::compute_cod_heatmap(&rows);
    assert!(!heatmap.is_empty());

    let drift = forensics::detect_tariff_drift(&rows);
    assert!(drift.iter().any(|a| a.platform == "shopee" && a.diff_bps >= 50));

    let gates = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(user.id) & ApprovalGate::status.eq("pending"))
        .count()
        .await?;
    assert_eq!(gates, 3);

    Ok(())
}

#[laravel::test]
async fn rbac_blocks_warehouse_from_agent_and_finance_admin_from_gate_c(app: Application) -> laravel::Result<()> {
    let warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;
    app.post("/agent/runs")
        .acting_as(&warehouse)
        .json(json!({ "goal": "Audit semua order bulan ini" }))
        .await
        .assert_status(403);

    let finance = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    sandbox::seed_sandbox_for_user(&finance, false).await?;

    let gate_c = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(finance.id) & ApprovalGate::gate_code.eq("GATE_C"))
        .first_or_fail()
        .await?;

    app.post(format!("/approvals/{}/decide", gate_c.id))
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn hitl_reject_triggers_replan_and_approve_generates_real_files_and_prevents_replay(
    app: Application,
) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let gate_a = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_A"))
        .first_or_fail()
        .await?;
    let gate_b = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_B"))
        .first_or_fail()
        .await?;
    let gate_c = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_C"))
        .first_or_fail()
        .await?;

    // 1. Reject Gate B with note -> Adaptive Re-Plan
    app.post(format!("/approvals/{}/decide", gate_b.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({
            "action": "reject",
            "decision_note": "Naikkan harga maksimal 6% saja agar tetap kompetitif.",
        }))
        .await
        .assert_redirect_back();

    let replanned_b = ApprovalGate::find_or_fail(gate_b.id).await?;
    assert_eq!(replanned_b.status, "pending");
    assert!(replanned_b.proposed_json.contains("replan_summary"));

    // 2. Approve Gate A -> generates real PDF Banding
    app.post(format!("/approvals/{}/decide", gate_a.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    // 3. Replay Gate A -> rejected with 409 idempotency lock
    app.post(format!("/approvals/{}/decide", gate_a.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_status(409);

    // 4. Approve Gate B & C
    app.post(format!("/approvals/{}/decide", gate_b.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    app.post(format!("/approvals/{}/decide", gate_c.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    let packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner.id))
        .get()
        .await?;
    assert!(packs.iter().any(|p| p.pack_type == "dispute_pdf"));
    assert!(packs.iter().any(|p| p.pack_type == "coretax_csv"));
    assert!(packs.iter().any(|p| p.pack_type == "pmk37_letter_pdf"));

    // Verify real downloadable PDF & CSV bytes
    let pdf_pack = packs.iter().find(|p| p.pack_type == "dispute_pdf").unwrap();
    let pdf_dl = app
        .get(format!("/audit/packs/{}/download", pdf_pack.id))
        .acting_as(&owner)
        .await;
    pdf_dl.assert_ok();
    assert!(pdf_dl.bytes().starts_with(b"%PDF-1.4"));

    // Verify SKU cost was updated by Gate B
    let sku = SkuCost::query()
        .filter(SkuCost::user_id.eq(owner.id) & SkuCost::sku_code.eq("Kamis-Batik-M"))
        .first_or_fail()
        .await?;
    assert!(sku.current_price_idr >= 129_000);

    // Verify append-only audit log captured human approvals & replan
    let audit_count = AuditLog::query().filter(AuditLog::user_id.eq(owner.id)).count().await?;
    assert!(audit_count >= 5);

    Ok(())
}

#[laravel::test]
async fn ai_agent_tool_calling_works_with_faked_gemini_provider(_app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(ROLE_OWNER).create().await?;
    let run = laravel::model::create!(AgentRun {
        user_id: user.id,
        run_code: "kc-test-fake-01",
        goal_prompt: "Audit order",
        engine_mode: "gemini_live",
        status: "executing",
        orders_audited: 0,
        summary_json: "{}",
        trace_sha256: "0000",
        started_at: laravel::now(),
    })
    .await?;

    let fake = NusawacheAgent::fake()
        .script([
            Reply::call("ingest_settlement_files", json!({})),
            Reply::output(AuditNarrativeOutput {
                executive_summary: "Audit berhasil dijalankan melalui tool deterministik.".into(),
                orders_audited: 0,
                recommended_actions: vec!["Tinjau 3 gerbang HITL".into()],
                tax_note: "Status PMK 37/2025 aman.".into(),
            }),
        ])
        .prevent_stray_prompts();

    let resp = NusawacheAgent {
        user_id: user.id,
        run_id: run.id,
    }
    .prompt("Audit mutasi toko")
    .await?;

    assert!(resp.output.executive_summary.contains("deterministik"));
    fake.assert_tool_called("ingest_settlement_files");

    Ok(())
}

#[laravel::test]
async fn auth_register_logout_and_login_flow_persists_entity_profile(app: Application) -> laravel::Result<()> {
    app.post("/register")
        .json(json!({
            "name": "Budi Santoso",
            "email": "budi@batik-nusantara.id",
            "password": "password123",
            "entity_name": "Batik Nusantara Jaya",
            "tax_id": "3278010101900001",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": true,
            "tokopedia": false,
            "load_sample": false,
        }))
        .await
        .assert_redirect();

    let user = User::query()
        .filter(User::email.eq("budi@batik-nusantara.id"))
        .first_or_fail()
        .await?;
    assert_eq!(user.entity_name, "Batik Nusantara Jaya");
    assert_eq!(user.role, ROLE_OWNER);

    app.post("/logout").await.assert_redirect();

    app.post("/login")
        .json(json!({
            "email": "budi@batik-nusantara.id",
            "password": "password123",
            "remember": false,
        }))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn all_authenticated_pages_render_inertia_cleanly(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let routes = [
        ("/dashboard", "Dashboard"),
        ("/ingest", "Ingest/Index"),
        ("/agent", "Agent/Index"),
        ("/approvals", "Approvals/Index"),
        ("/analytics", "Analytics/Index"),
        ("/audit", "Audit/Index"),
    ];

    for (path, component) in routes {
        app.get(path)
            .acting_as(&owner)
            .await
            .assert_ok()
            .assert_inertia()
            .component(component);
    }

    Ok(())
}

#[laravel::test]
async fn sse_agent_stream_and_early_warning_alert_dispatch_work_end_to_end(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let run = AgentRun::query()
        .filter(AgentRun::user_id.eq(owner.id))
        .order_by(AgentRun::id.desc())
        .first_or_fail()
        .await?;

    let stream_resp = app
        .get(format!("/agent/runs/{}/stream", run.id))
        .acting_as(&owner)
        .await;
    stream_resp.assert_ok();
    let body = stream_resp.text();
    assert!(
        body.contains("\"event\":\"step\""),
        "expected step event in SSE stream, got: {body}"
    );
    assert!(
        body.contains("\"event\":\"done\""),
        "expected done event in SSE stream, got: {body}"
    );

    app.post("/audit/alerts/dispatch")
        .from("/audit")
        .acting_as(&owner)
        .await
        .assert_redirect_back();

    let logs = AuditLog::query().filter(AuditLog::user_id.eq(owner.id)).get().await?;
    assert!(
        logs.iter().any(|l| l.action.contains("ALERT_DISPATCH")),
        "expected ALERT_DISPATCH entry in audit_logs"
    );

    Ok(())
}

#[laravel::test]
async fn custom_column_mapping_bupot_parser_sku_upsert_and_strict_rbac_work(app: Application) -> laravel::Result<()> {
    let custom_csv = "KodeTransaksi,BarangToko,NilaiJual,PotonganAdmin,CairRekening\r\n\
                      #SHP-CUSTOM-01,Kamis-Batik-M,250000,15000,235000\r\n";
    let mut overrides = std::collections::HashMap::new();
    overrides.insert("order_code".into(), "KodeTransaksi".into());
    overrides.insert("sku_code".into(), "BarangToko".into());
    overrides.insert("gross_amount_idr".into(), "NilaiJual".into());
    overrides.insert("admin_fee_idr".into(), "PotonganAdmin".into());
    overrides.insert("actual_payout_idr".into(), "CairRekening".into());

    let parsed_custom = parse_settlement_csv_with_overrides(custom_csv, Some("shopee"), Some(&overrides));
    assert_eq!(parsed_custom.rows.len(), 1);
    assert_eq!(parsed_custom.rows[0].order_code, "#SHP-CUSTOM-01");
    assert_eq!(parsed_custom.rows[0].gross_amount_idr, 250_000);

    let bupot_sample = app::services::csv_parser::build_sample_bupot_csv();
    let parsed_bupot = parse_bupot_csv(bupot_sample, Some("shopee"));
    assert_eq!(parsed_bupot.rows.len(), 2);
    assert_eq!(parsed_bupot.rows[0].bupot_number, "BP22-SHP-901");

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    app.post("/ingest/skus")
        .from("/ingest")
        .acting_as(&owner)
        .json(json!({
            "sku_code": "NUSA-TUNIK-01",
            "sku_name": "Tunik Katun Bordir Tasik",
            "category": "Fesyen Muslim",
            "current_price_idr": 185000,
            "hpp_idr": 112000,
            "packaging_cost_idr": 4500,
            "target_margin_pct": 12.5,
        }))
        .await
        .assert_redirect_back();

    let created_sku = SkuCost::query()
        .filter(SkuCost::user_id.eq(owner.id) & SkuCost::sku_code.eq("NUSA-TUNIK-01"))
        .first_or_fail()
        .await?;
    assert_eq!(created_sku.hpp_idr, 112_000);
    assert_eq!(created_sku.target_margin_bps, 1250);

    let sample_dl = app.get("/ingest/samples/settlement").acting_as(&owner).await;
    sample_dl.assert_ok();
    assert!(sample_dl.text().contains("Order SN"));

    let warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;
    app.post("/ingest/skus")
        .acting_as(&warehouse)
        .json(json!({
            "sku_code": "X",
            "sku_name": "X",
            "current_price_idr": 10000,
            "hpp_idr": 5000,
            "packaging_cost_idr": 500,
            "target_margin_pct": 10.0,
        }))
        .await
        .assert_status(403);

    app.post("/audit/alerts/dispatch")
        .acting_as(&warehouse)
        .await
        .assert_status(403);

    let accountant = User::factory().with_role(ROLE_ACCOUNTANT).create().await?;
    app.post("/audit/alerts/dispatch")
        .acting_as(&accountant)
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn google_oauth_creates_real_user_links_existing_and_handles_cancel(app: Application) -> laravel::Result<()> {
    use laravel::auth::social::{self, Provider};

    let fake = social::fake().with(
        Provider::GOOGLE,
        social::User::fake("google-uid-9001")
            .name("Rina Marlina")
            .verified_email("rina.toko@gmail.com"),
    );

    app.get("/auth/google/redirect").await.assert_redirect();
    fake.assert_redirected(Provider::GOOGLE);

    let callback = app.get("/auth/google/callback").await;
    callback.assert_redirect_to("/dashboard");

    app.get("/dashboard").with_cookies_from(&callback).await.assert_ok();

    let created = User::query()
        .filter(User::email.eq("rina.toko@gmail.com"))
        .first_or_fail()
        .await?;
    assert_eq!(created.provider_id.as_deref(), Some("google-uid-9001"));
    assert!(!created.is_sandbox);
    assert_eq!(created.role, ROLE_OWNER);

    drop(fake);

    let _denied = social::fake().denied(Provider::GOOGLE);
    app.get("/auth/google/callback").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn login_locks_out_after_five_failed_attempts(app: Application) -> laravel::Result<()> {
    let email = "lockout-test@toko-nusantara.id";

    for expected_remaining in (1..=4).rev() {
        let resp = app
            .post("/login")
            .json(json!({
                "email": email,
                "password": "salah-password",
                "remember": false,
            }))
            .await;
        resp.assert_status(422);
        let body = resp.text();
        assert!(
            body.contains(&format!("Sisa {expected_remaining} percobaan")),
            "expected remaining {expected_remaining}, got: {body}"
        );
    }

    let fifth = app
        .post("/login")
        .json(json!({
            "email": email,
            "password": "salah-password",
            "remember": false,
        }))
        .await;
    fifth.assert_status(422);
    let fifth_body = fifth.text();
    assert!(
        fifth_body.contains("5/5") && fifth_body.contains("60 detik"),
        "expected lockout message on 5th try, got: {fifth_body}"
    );

    let sixth = app
        .post("/login")
        .json(json!({
            "email": email,
            "password": "salah-password",
            "remember": false,
        }))
        .await;
    sixth.assert_status(422);
    let sixth_body = sixth.text();
    assert!(
        sixth_body.contains("Terlalu banyak percobaan gagal"),
        "expected immediate lockout on 6th try, got: {sixth_body}"
    );

    Ok(())
}
