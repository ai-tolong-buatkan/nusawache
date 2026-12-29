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
    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_register" })),
    );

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

    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_oauth" })),
    );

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

#[laravel::test]
async fn hmac_sha256_matches_rfc4231_and_sandbox_contracts_enforce_signature(app: Application) -> laravel::Result<()> {
    use app::services::connectors::{
        SANDBOX_SHOPEE_PARTNER_ID, SANDBOX_TIKTOK_APP_KEY, SHOPEE_ESCROW_PATH, TIKTOK_FINANCE_PATH,
        TIKTOK_RETURNS_PATH, sign_shopee_v2, sign_tiktok_v2,
    };
    use app::services::crypto::hmac_sha256_hex;

    // RFC 4231 Test Case 2
    let digest = hmac_sha256_hex(b"Jefe", b"what do ya want for nothing?");
    assert_eq!(
        digest,
        "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
    );

    let ts = 1_766_800_000i64;
    // Bad signature -> 401
    app.get(format!(
        "/api/sandbox/shopee/v2/payment/get_escrow_detail?partner_id={SANDBOX_SHOPEE_PARTNER_ID}&timestamp={ts}&access_token=tok&shop_id=100200&order_sn=SHP-1&sign=deadbeef"
    ))
    .await
    .assert_status(401);

    // Valid Shopee v2 HMAC-SHA256 -> 200 with withholding_tax and sandbox_mock: true
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<app::config::services::NusawacheIntegrations>();
    let shp_key = app::services::connectors::shopee_sandbox_partner_key(cfg);
    let shp_sign = sign_shopee_v2(
        SANDBOX_SHOPEE_PARTNER_ID,
        &shp_key,
        SHOPEE_ESCROW_PATH,
        ts,
        "tok",
        "100200",
    );
    let shp_resp = app
        .get(format!(
            "/api/sandbox/shopee/v2/payment/get_escrow_detail?partner_id={SANDBOX_SHOPEE_PARTNER_ID}&timestamp={ts}&access_token=tok&shop_id=100200&order_sn=SHP-TEST-99&sign={shp_sign}"
        ))
        .await;
    shp_resp.assert_ok();
    let shp_text = shp_resp.text();
    assert!(shp_text.contains("\"sandbox_mock\":true"));
    assert!(shp_text.contains("\"withholding_tax\":670"));
    assert!(shp_text.contains("SHP-TEST-99"));

    // Valid TikTok Shop / Tokopedia Finance 202501 signature -> 200
    let ts_str = ts.to_string();
    let tts_pairs = [
        ("app_key", SANDBOX_TIKTOK_APP_KEY),
        ("shop_cipher", "CIPHER1"),
        ("timestamp", ts_str.as_str()),
    ];
    let tts_secret = app::services::connectors::tiktok_sandbox_app_secret(cfg);
    let tts_sign = sign_tiktok_v2(&tts_secret, TIKTOK_FINANCE_PATH, &tts_pairs, "");
    let tts_resp = app
        .get(format!(
            "/api/sandbox/tiktok/finance/202501/statements/0/statement_transactions?app_key={SANDBOX_TIKTOK_APP_KEY}&shop_cipher=CIPHER1&timestamp={ts}&sign={tts_sign}"
        ))
        .await;
    tts_resp.assert_ok();
    assert!(tts_resp.text().contains("tokopedia_unified"));

    // Valid TikTok Shop Returns POST signature -> 200
    let ret_sign = sign_tiktok_v2(&tts_secret, TIKTOK_RETURNS_PATH, &tts_pairs, "");
    let ret_resp = app
        .post(format!(
            "/api/sandbox/tiktok/return_refund/202309/returns/search?app_key={SANDBOX_TIKTOK_APP_KEY}&shop_cipher=CIPHER1&timestamp={ts}&sign={ret_sign}"
        ))
        .await;
    ret_resp.assert_ok();
    assert!(ret_resp.text().contains("COD_FAILED_DELIVERY"));

    // Ongkir endpoint stays honest when RAJAONGKIR_API_KEY is unset
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    let ongkir_resp = app
        .post("/ingest/connectors/check-ongkir")
        .acting_as(&owner)
        .json(json!({
            "origin_id": "501",
            "destination_id": "114",
            "weight_grams": 1000,
            "courier": "jne",
        }))
        .await;
    ongkir_resp.assert_ok();
    let ongkir_text = ongkir_resp.text();
    assert!(ongkir_text.contains("\"configured\":false") || ongkir_text.contains("\"provider\":\"rajaongkir\""));

    Ok(())
}

#[laravel::test]
async fn claim_status_tracker_updates_pack_and_enforces_rbac(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let gate_a = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_A"))
        .first_or_fail()
        .await?;
    app.post(format!("/approvals/{}/decide", gate_a.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    let pack = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner.id) & DisputePack::pack_type.eq("dispute_pdf"))
        .first_or_fail()
        .await?;
    assert_eq!(pack.claim_status, "draft");

    app.patch(format!("/audit/packs/{}/status", pack.id))
        .from("/audit")
        .acting_as(&owner)
        .json(json!({
            "claim_status": "submitted",
            "marketplace_ticket_no": "CS-SHP-2026-9912",
        }))
        .await
        .assert_redirect_back();

    let updated = DisputePack::find_or_fail(pack.id).await?;
    assert_eq!(updated.claim_status, "submitted");
    assert_eq!(updated.marketplace_ticket_no.as_deref(), Some("CS-SHP-2026-9912"));

    let logs = AuditLog::query().filter(AuditLog::user_id.eq(owner.id)).get().await?;
    assert!(logs.iter().any(|l| l.action.contains("CS-SHP-2026-9912")));

    let accountant = User::factory().with_role(ROLE_ACCOUNTANT).create().await?;
    app.patch(format!("/audit/packs/{}/status", pack.id))
        .acting_as(&accountant)
        .json(json!({ "claim_status": "recovered" }))
        .await
        .assert_status(403);

    // Channel P&L computes real values from seeded settlement rows
    let rows = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner.id))
        .get()
        .await?;
    let sku_costs = SkuCost::query().filter(SkuCost::user_id.eq(owner.id)).get().await?;
    let pnl = forensics::compute_channel_pnl(&rows, &sku_costs);
    assert!(pnl.len() >= 2, "expected multiple channels in P&L");

    Ok(())
}

#[laravel::test]
async fn shipping_failover_chain_and_24h_cache_work_end_to_end(_app: Application) -> laravel::Result<()> {
    use app::config::services::NusawacheIntegrations;
    use app::services::connectors::{OngkirQuery, check_ongkir_with_failover};
    use laravel::http::client;

    let cfg = NusawacheIntegrations {
        gemini_api_key: None,
        gemini_api_keys: None,
        brevo_api_key: None,
        plunk_api_key: None,
        zoho_cpaas_api_key: None,
        gemini_model: None,
        gemini_cheapest_model: None,
        gemini_smartest_model: None,
        telegram_bot_token: None,
        telegram_chat_id: None,
        resend_api_key: None,
        alert_email: None,
        mail_from_address: None,
        webhook_url: None,
        google_client_id: None,
        google_client_secret: None,
        google_redirect_uri: None,
        rajaongkir_api_key: Some("ro-test-key".into()),
        biteship_api_key: Some("biteship_test.dummy".into()),
        binderbyte_api_key: Some("bb-test-key".into()),
        shopee_partner_id: None,
        shopee_partner_key: None,
        shopee_api_base_url: None,
        tiktok_shop_app_key: None,
        tiktok_shop_app_secret: None,
        tiktok_shop_api_base_url: None,
        serpapi_api_key: None,
    };

    // Case 1: RajaOngkir 429 -> falls over to BinderByte, then second call hits 24h cache.
    let http = client::fake()
        .with(
            "rajaongkir.komerce.id/*",
            client::response()
                .status(429)
                .json(json!({ "meta": { "message": "Rate limit exceeded" } })),
        )
        .with(
            "api.binderbyte.com/*",
            client::response().status(200).json(json!({
                "status": 200,
                "message": "OK",
                "data": [{
                    "code": "jne",
                    "costs": [{ "service": "REG", "description": "Reguler", "price": 22000, "estimated": "2-3 hari" }]
                }]
            })),
        )
        .prevent_stray_requests();

    let q1 = OngkirQuery {
        origin_id: "501".into(),
        destination_id: "114".into(),
        weight_grams: 1200,
        courier: "jne".into(),
        origin_postal_code: Some("12440".into()),
        destination_postal_code: Some("12430".into()),
        binderbyte_origin: Some("village_17602".into()),
        binderbyte_destination: Some("village_49443".into()),
        bypass_cache: false,
    };

    let first = check_ongkir_with_failover(&cfg, &q1).await;
    assert_eq!(first["provider"], "binderbyte");
    assert_eq!(first["failover_used"], true);
    assert_eq!(first["cache_hit"], false);
    assert_eq!(first["options"][0]["cost_idr"], 22000);
    assert_eq!(first["attempts"].as_array().unwrap().len(), 2);

    let second = check_ongkir_with_failover(&cfg, &q1).await;
    assert_eq!(second["provider"], "binderbyte");
    assert_eq!(second["cache_hit"], true);
    assert_eq!(http.sent().len(), 2);
    drop(http);

    // Case 2: RajaOngkir 500 + BinderByte 402 -> falls over to Biteship using postal codes.
    let _http2 = client::fake()
        .with(
            "rajaongkir.komerce.id/*",
            client::response()
                .status(500)
                .json(json!({ "meta": { "message": "Server error" } })),
        )
        .with(
            "api.binderbyte.com/*",
            client::response()
                .status(402)
                .json(json!({ "status": 402, "message": "Quota exhausted" })),
        )
        .with(
            "api.biteship.com/*",
            client::response().status(200).json(json!({
                "success": true,
                "pricing": [{
                    "courier_code": "jne",
                    "courier_service_code": "reg",
                    "description": "Layanan Reguler",
                    "price": 19000,
                    "duration": "1 - 2 hari"
                }]
            })),
        )
        .prevent_stray_requests();

    let q2 = OngkirQuery {
        origin_id: "502".into(),
        destination_id: "115".into(),
        weight_grams: 1000,
        courier: "jne".into(),
        origin_postal_code: Some("12440".into()),
        destination_postal_code: Some("12430".into()),
        binderbyte_origin: Some("village_17602".into()),
        binderbyte_destination: Some("village_49443".into()),
        bypass_cache: false,
    };

    let third = check_ongkir_with_failover(&cfg, &q2).await;
    assert_eq!(third["provider"], "biteship");
    assert_eq!(third["failover_used"], true);
    assert_eq!(third["options"][0]["cost_idr"], 19000);
    assert_eq!(third["attempts"].as_array().unwrap().len(), 3);

    Ok(())
}

#[laravel::test]
async fn ocr_dual_engine_extracts_svg_and_text_verifies_ledger_and_redacts_warehouse_financials(
    app: Application,
) -> laravel::Result<()> {
    use app::config::services::NusawacheIntegrations;
    use app::services::ocr;

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let sample_row = SettlementRow::query()
        .filter(SettlementRow::user_id.eq(owner.id))
        .first_or_fail()
        .await?;
    let code = sample_row.order_code.clone();

    let svg_label = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\"><text>SHOPEE EXPRESS</text><text>No. Pesanan: {code}</text><text>No. Resi: SPXID049281722</text><text>Berat: 1.350 gram</text><text>Kondisi paket rusak sobek</text></svg>"
    );
    let empty_cfg = NusawacheIntegrations::default();
    let svg_res = ocr::scan_document_image(
        &empty_cfg,
        owner.id,
        true,
        svg_label.as_bytes(),
        "image/svg+xml",
        "evidence",
    )
    .await?;
    assert_eq!(svg_res.engine, "svg_direct_ocr");
    assert!(!svg_res.fallback_local_ocr);
    assert_eq!(svg_res.awb_number.as_deref(), Some("SPXID049281722"));
    assert_eq!(svg_res.weight_grams, Some(1350));
    assert_eq!(svg_res.physical_condition.as_deref(), Some("damaged_or_swapped"));
    let lc = svg_res.ledger_check.expect("expected ledger cross-check");
    assert!(lc.matched);
    assert!(lc.gross_amount_idr.is_some());

    // When binary PNG is uploaded without Gemini Vision keys, server instructs client to run local Tesseract fallback
    let png_stub = b"\x89PNG\r\n\x1a\nstub";
    let fallback_res = ocr::scan_document_image(&empty_cfg, owner.id, true, png_stub, "image/png", "evidence").await?;
    assert!(fallback_res.fallback_local_ocr);

    // Create invited Warehouse staff sharing Owner's workspace and verify financial redaction on OCR verify-text
    app.post("/audit/team")
        .from("/audit")
        .acting_as(&owner)
        .json(json!({
            "name": "Dedi Gudang",
            "email": "dedi.gudang@toko-uji.id",
            "role": "warehouse_admin",
            "password": "password123",
        }))
        .await
        .assert_redirect_back();

    let wh_staff = User::query()
        .filter(User::email.eq("dedi.gudang@toko-uji.id"))
        .first_or_fail()
        .await?;
    assert_eq!(wh_staff.owner_id(), owner.id);

    let wh_verify = app
        .post("/ingest/ocr/verify-text")
        .acting_as(&wh_staff)
        .json(json!({
            "raw_text": format!("Order SN: {code}\nJ&T Express JP1122334455\nBerat: 950 gr"),
            "mode": "evidence",
        }))
        .await;
    wh_verify.assert_ok();
    let wh_json: ocr::OcrExtractionResult = serde_json::from_str(&wh_verify.text()).unwrap();
    let wh_lc = wh_json.ledger_check.unwrap();
    assert!(wh_lc.matched);
    assert!(wh_lc.gross_amount_idr.is_none(), "warehouse must not see gross Rupiah");
    assert!(wh_lc.recommended_claim_idr.is_none());

    // Receipt OCR parsing extracts Indonesian Rupiah total, period, and packaging category
    let rec_verify = app
        .post("/ingest/ocr/verify-text")
        .acting_as(&owner)
        .json(json!({
            "raw_text": "TOKO KEMASAN JAYA\nTanggal: 2026-12-19\nLakban Cokelat & Bubble Wrap Kardus\nGrand Total: Rp 475.000",
            "mode": "receipt",
        }))
        .await;
    rec_verify.assert_ok();
    let rec_json: ocr::OcrExtractionResult = serde_json::from_str(&rec_verify.text()).unwrap();
    assert_eq!(rec_json.amount_idr, Some(475_000));
    assert_eq!(rec_json.category.as_deref(), Some("packaging"));
    assert_eq!(rec_json.period_month.as_deref(), Some("2026-12"));

    Ok(())
}

#[laravel::test]
async fn cod_return_inspection_hitl_and_team_workspace_work_end_to_end(app: Application) -> laravel::Result<()> {
    use app::models::CodReturnInspection;

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    // Owner creates Warehouse staff and Finance staff
    app.post("/audit/team")
        .from("/audit")
        .acting_as(&owner)
        .json(json!({
            "name": "Riko Gudang",
            "email": "riko.wh@fesyen-uji.id",
            "role": "warehouse_admin",
            "password": "password123",
        }))
        .await
        .assert_redirect_back();

    let warehouse = User::query()
        .filter(User::email.eq("riko.wh@fesyen-uji.id"))
        .first_or_fail()
        .await?;

    // Staff submits damaged COD return inspection -> lands in Owner workspace as pending_owner
    app.post("/ingest/returns")
        .from("/ingest")
        .acting_as(&warehouse)
        .json(json!({
            "order_code": "#SHP-RET-7788",
            "platform": "shopee",
            "sku_code": "Kamis-Batik-M",
            "awb_number": "SPXID99887766",
            "physical_condition": "damaged_or_swapped",
            "weight_grams": 420,
            "claim_amount_idr": 139000,
            "notes": "Plastik paket sobek dan isi diganti kain perca.",
        }))
        .await
        .assert_redirect_back();

    let inspection = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner.id) & CodReturnInspection::order_code.eq("#SHP-RET-7788"))
        .first_or_fail()
        .await?;
    assert_eq!(inspection.review_status, "pending_owner");

    // Warehouse cannot self-approve the claim
    app.post(format!("/approvals/returns/{}/decide", inspection.id))
        .acting_as(&warehouse)
        .json(json!({ "action": "approve" }))
        .await
        .assert_status(403);

    // Owner approves -> status becomes approved_claim and feeds directly into run_payout_forensics
    app.post(format!("/approvals/returns/{}/decide", inspection.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    let updated = CodReturnInspection::find_or_fail(inspection.id).await?;
    assert_eq!(updated.review_status, "approved_claim");

    let forensics_after = forensics::run_payout_forensics(&owner, false).await?;
    assert!(
        forensics_after.items.iter().any(|i| i.order_code == "#SHP-RET-7788"),
        "approved COD return claim must feed into payout forensics"
    );

    // Good condition return goes straight to restocked
    app.post("/ingest/returns")
        .from("/ingest")
        .acting_as(&warehouse)
        .json(json!({
            "order_code": "#TTS-RET-1100",
            "platform": "tiktok",
            "physical_condition": "good_restock",
            "weight_grams": 1100,
            "notes": "Segel utuh, layak masuk stok kembali.",
        }))
        .await
        .assert_redirect_back();

    let good = CodReturnInspection::query()
        .filter(CodReturnInspection::user_id.eq(owner.id) & CodReturnInspection::order_code.eq("#TTS-RET-1100"))
        .first_or_fail()
        .await?;
    assert_eq!(good.review_status, "restocked");
    assert_eq!(good.claim_amount_idr, 0);

    // Owner can change staff role and revoke access
    app.patch(format!("/audit/team/{}/role", warehouse.id))
        .from("/audit")
        .acting_as(&owner)
        .json(json!({ "role": "accountant" }))
        .await
        .assert_redirect_back();
    let promoted = User::find_or_fail(warehouse.id).await?;
    assert_eq!(promoted.role, ROLE_ACCOUNTANT);

    app.delete(format!("/audit/team/{}", warehouse.id))
        .from("/audit")
        .acting_as(&owner)
        .await
        .assert_redirect_back();
    assert!(User::find(warehouse.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn expenses_promo_bundling_store_rules_cod_screening_and_recovered_cash_work_end_to_end(
    app: Application,
) -> laravel::Result<()> {
    use app::models::{CodRiskReview, OperatingExpense, PromoProposal, StoreRule};

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    app.post("/audit/team")
        .from("/audit")
        .acting_as(&owner)
        .json(json!({
            "name": "Maya Keuangan",
            "email": "maya.fin@fesyen-uji.id",
            "role": "finance_admin",
            "password": "password123",
        }))
        .await
        .assert_redirect_back();
    let finance = User::query()
        .filter(User::email.eq("maya.fin@fesyen-uji.id"))
        .first_or_fail()
        .await?;

    // 1. Finance submits operating expense -> pending -> blocked from self-approve -> Owner approves
    app.post("/analytics/expenses")
        .from("/analytics")
        .acting_as(&finance)
        .json(json!({
            "period_month": "2026-12",
            "category": "packaging",
            "title": "Kardus Die-Cut 500 Pcs",
            "vendor_name": "Pabrik Karton Bandung",
            "amount_idr": 650000,
        }))
        .await
        .assert_redirect_back();

    let exp = OperatingExpense::query()
        .filter(OperatingExpense::user_id.eq(owner.id) & OperatingExpense::title.eq("Kardus Die-Cut 500 Pcs"))
        .first_or_fail()
        .await?;
    assert_eq!(exp.status, "pending");

    app.post(format!("/approvals/expenses/{}/decide", exp.id))
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_status(403);

    app.post(format!("/approvals/expenses/{}/decide", exp.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();
    assert_eq!(OperatingExpense::find_or_fail(exp.id).await?.status, "approved");

    // 2. Thin-margin (< 5%) promo bundling proposal requires Owner approval
    app.post("/analytics/promos")
        .from("/analytics")
        .acting_as(&finance)
        .json(json!({
            "bundle_name": "Flash Bundling Cuci Gudang",
            "platform": "shopee",
            "primary_sku": "Kamis-Batik-M",
            "primary_qty": 1,
            "bundle_price_idr": 115000,
            "campaign_subsidy_idr": 5000,
            "fee_pct": 12.0,
        }))
        .await
        .assert_redirect_back();

    let promo = PromoProposal::query()
        .filter(PromoProposal::user_id.eq(owner.id) & PromoProposal::bundle_name.eq("Flash Bundling Cuci Gudang"))
        .first_or_fail()
        .await?;
    assert!(promo.net_margin_bps < 500);

    app.post(format!("/approvals/promos/{}/decide", promo.id))
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_status(403);

    app.post(format!("/approvals/promos/{}/decide", promo.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();
    assert_eq!(PromoProposal::find_or_fail(promo.id).await?.status, "approved");

    // 3. Persistent StoreRule caps detect_bleeding_skus price increase at 4%
    app.post("/approvals/rules")
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({
            "rule_type": "max_price_increase_pct",
            "target_key": "ALL",
            "value_text": "4",
            "reason": "Maksimal naik 4% selama kampanye akhir tahun",
        }))
        .await
        .assert_redirect_back();

    let rule = StoreRule::query()
        .filter(StoreRule::user_id.eq(owner.id) & StoreRule::value_text.eq("4"))
        .first_or_fail()
        .await?;
    let sku_rep = forensics::detect_bleeding_skus(&owner).await?;
    for s in &sku_rep.skus {
        let max_allowed = ((s.current_price_idr as f64 * 1.04) / 1000.0).ceil() as i64 * 1000;
        assert!(
            s.recommended_price_idr <= max_allowed.max(s.current_price_idr),
            "SKU {} recommended {} exceeded 4% cap {}",
            s.sku_code,
            s.recommended_price_idr,
            max_allowed
        );
    }

    app.post(format!("/approvals/rules/{}/toggle", rule.id))
        .from("/approvals")
        .acting_as(&owner)
        .await
        .assert_redirect_back();
    assert!(!StoreRule::find_or_fail(rule.id).await?.active);

    // 4. Pre-shipment COD Risk Screening & WhatsApp Confirmation decision
    app.post("/analytics/cod-reviews")
        .from("/analytics")
        .acting_as(&finance)
        .json(json!({
            "order_code": "#SHP-COD-9901",
            "platform": "shopee",
            "buyer_name": "Andi Saputra",
            "buyer_phone": "081377889900",
            "shipping_region": "Sumatera Utara",
            "sku_code": "Kamis-Batik-M",
            "quantity": 3,
            "cod_total_idr": 485000,
        }))
        .await
        .assert_redirect_back();

    let cod_rev = CodRiskReview::query()
        .filter(CodRiskReview::user_id.eq(owner.id) & CodRiskReview::order_code.eq("#SHP-COD-9901"))
        .first_or_fail()
        .await?;
    assert_eq!(cod_rev.risk_level, "high");

    app.post(format!("/analytics/cod-reviews/{}/decide", cod_rev.id))
        .from("/analytics")
        .acting_as(&finance)
        .json(json!({ "action": "wa_confirmed" }))
        .await
        .assert_redirect_back();
    assert_eq!(CodRiskReview::find_or_fail(cod_rev.id).await?.status, "wa_confirmed");

    // 5. Scoped audit run + Gate A approve + partial recovered_amount_idr & claim_note
    app.post("/agent/runs")
        .from("/agent")
        .acting_as(&finance)
        .json(json!({
            "goal": "Periksa pesanan Shopee bulan Desember 2026",
            "platform": "shopee",
            "period_month": "2026-12",
        }))
        .await
        .assert_redirect_back();

    let gate_a = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_A"))
        .order_by(ApprovalGate::id.desc())
        .first_or_fail()
        .await?;
    app.post(format!("/approvals/{}/decide", gate_a.id))
        .from("/approvals")
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    let pack = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner.id) & DisputePack::pack_type.eq("dispute_pdf"))
        .order_by(DisputePack::id.desc())
        .first_or_fail()
        .await?;

    app.patch(format!("/audit/packs/{}/status", pack.id))
        .from("/audit")
        .acting_as(&finance)
        .json(json!({
            "claim_status": "recovered",
            "marketplace_ticket_no": "CS-SHP-88771",
            "recovered_amount_idr": 175000,
            "claim_note": "Cair sebagian sesuai berita acara ekspedisi",
        }))
        .await
        .assert_redirect_back();

    let updated_pack = DisputePack::find_or_fail(pack.id).await?;
    assert_eq!(updated_pack.claim_status, "recovered");
    assert_eq!(updated_pack.recovered_amount_idr, 175_000);
    assert_eq!(
        updated_pack.claim_note.as_deref(),
        Some("Cair sebagian sesuai berita acara ekspedisi")
    );

    // Dashboard renders cleanly with actual recovered cash separated
    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard");

    Ok(())
}

#[laravel::test]
async fn security_headers_are_applied_to_web_and_api_without_hsts_on_http(app: Application) -> laravel::Result<()> {
    for path in ["/", "/api/system-status"] {
        let resp = app.get(path).await;
        resp.assert_ok();
        resp.assert_header("x-frame-options", "SAMEORIGIN");
        resp.assert_header("x-content-type-options", "nosniff");
        resp.assert_header("referrer-policy", "strict-origin-when-cross-origin");
        resp.assert_header("cross-origin-opener-policy", "same-origin-allow-popups");
        resp.assert_header_contains("permissions-policy", "camera=()");
        resp.assert_header_contains("content-security-policy", "default-src 'self'");
        resp.assert_header_contains("content-security-policy", "form-action 'self'");
        resp.assert_header_missing("strict-transport-security");
    }

    Ok(())
}

#[laravel::test]
async fn email_verification_token_flow_is_hashed_expiring_and_single_use(app: Application) -> laravel::Result<()> {
    use app::models::EmailVerificationToken;
    use app::services::crypto::sha256_hex;
    use laravel::model::create;
    use laravel::time::ToSpan;

    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_verify" })),
    );

    let reg = app
        .post("/register")
        .json(json!({
            "name": "Sari Dewi",
            "email": "sari.verify@nusawache-test.id",
            "password": "password123",
            "entity_name": "Sari Kriya Nusantara",
            "tax_id": "3278010101900099",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": false,
            "tokopedia": false,
            "load_sample": false,
        }))
        .await;
    reg.assert_redirect();

    let user = User::query()
        .filter(User::email.eq("sari.verify@nusawache-test.id"))
        .first_or_fail()
        .await?;
    assert!(user.email_verified_at.is_none());

    let issued = EmailVerificationToken::query()
        .filter(EmailVerificationToken::user_id.eq(user.id))
        .first_or_fail()
        .await?;
    assert_eq!(issued.token_hash.len(), 64);

    // Invalid token must leave user unverified
    let bad = app.get(format!("/email/verify/{}", "a".repeat(64))).await;
    bad.assert_redirect();
    assert!(User::find_or_fail(user.id).await?.email_verified_at.is_none());

    // Expired token must be rejected and removed
    let expired_raw = "b".repeat(64);
    let expired_hash = sha256_hex(expired_raw.as_bytes());
    let past_ts: laravel::time::Timestamp = (laravel::now() - 120.seconds()).into();
    create!(EmailVerificationToken {
        user_id: user.id,
        token_hash: expired_hash.clone(),
        expires_at: past_ts,
    })
    .await?;
    app.get(format!("/email/verify/{expired_raw}")).await.assert_redirect();
    assert!(User::find_or_fail(user.id).await?.email_verified_at.is_none());
    assert!(
        EmailVerificationToken::first_where(EmailVerificationToken::token_hash.eq(&expired_hash))
            .await?
            .is_none()
    );

    // Valid token verifies email once and deletes token (single-use)
    let valid_raw = "c".repeat(64);
    let valid_hash = sha256_hex(valid_raw.as_bytes());
    let future_ts: laravel::time::Timestamp = (laravel::now() + 3600.seconds()).into();
    create!(EmailVerificationToken {
        user_id: user.id,
        token_hash: valid_hash.clone(),
        expires_at: future_ts,
    })
    .await?;
    app.get(format!("/email/verify/{valid_raw}")).await.assert_redirect();

    let verified = User::find_or_fail(user.id).await?;
    assert!(verified.email_verified_at.is_some());
    assert!(
        EmailVerificationToken::first_where(EmailVerificationToken::token_hash.eq(&valid_hash))
            .await?
            .is_none()
    );

    // Replaying the same token stays handled without error
    app.get(format!("/email/verify/{valid_raw}")).await.assert_redirect();

    // Resend on already-verified user redirects cleanly back
    app.post("/security/email/resend")
        .from("/security")
        .acting_as(&verified)
        .await
        .assert_redirect_back();

    Ok(())
}

#[laravel::test]
async fn two_factor_totp_encrypts_secret_guards_login_prevents_replay_and_supports_recovery_codes(
    app: Application,
) -> laravel::Result<()> {
    use app::services::totp::{TOTP_PERIOD_SECS, base32_decode, hash_recovery_code, hotp_code};
    use laravel::crypt;
    use laravel::model::update;

    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_2fa" })),
    );

    app.post("/register")
        .json(json!({
            "name": "Hendra Wijaya",
            "email": "hendra.2fa@nusawache-test.id",
            "password": "password123",
            "entity_name": "Hendra Elektronik",
            "tax_id": "3278010101900088",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": false,
            "tokopedia": false,
            "load_sample": false,
        }))
        .await
        .assert_redirect();

    let user = User::query()
        .filter(User::email.eq("hendra.2fa@nusawache-test.id"))
        .first_or_fail()
        .await?;

    // Security page renders cleanly
    app.get("/security")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Security/Index");

    // Begin 2FA -> secret is stored encrypted (not plaintext Base32)
    app.post("/security/2fa/enable")
        .from("/security")
        .acting_as(&user)
        .await
        .assert_redirect_back();

    let pending_user = User::find_or_fail(user.id).await?;
    let encrypted_secret = pending_user
        .two_factor_secret
        .as_deref()
        .expect("encrypted secret stored");
    let secret_b32 = crypt::decrypt_string(encrypted_secret).expect("decryptable with APP_KEY");
    assert_ne!(encrypted_secret, secret_b32);
    assert!(pending_user.two_factor_confirmed_at.is_none());
    let secret_bytes = base32_decode(&secret_b32).expect("valid base32 secret");

    // Wrong 6-digit code fails confirmation
    app.post("/security/2fa/confirm")
        .from("/security")
        .acting_as(&pending_user)
        .json(json!({ "code": "000000" }))
        .await
        .assert_status(422);

    // Valid RFC 6238 code enables 2FA and stores 8 hashed recovery codes
    let now_sec = laravel::now().timestamp().as_second();
    let step = now_sec.div_euclid(TOTP_PERIOD_SECS);
    let valid_code = hotp_code(&secret_bytes, step as u64, 6);

    app.post("/security/2fa/confirm")
        .from("/security")
        .acting_as(&pending_user)
        .json(json!({ "code": valid_code }))
        .await
        .assert_redirect_back();

    let mut enabled_user = User::find_or_fail(user.id).await?;
    assert!(enabled_user.has_two_factor());
    let stored_hashes: Vec<String> =
        serde_json::from_str(enabled_user.two_factor_recovery_codes.as_deref().unwrap()).unwrap();
    assert_eq!(stored_hashes.len(), 8);
    assert!(stored_hashes.iter().all(|h| h.len() == 64));

    // Password login MUST stop at /two-factor-challenge without authenticating session
    let login_step1 = app
        .post("/login")
        .json(json!({
            "email": "hendra.2fa@nusawache-test.id",
            "password": "password123",
            "remember": false,
        }))
        .await;
    login_step1.assert_redirect_to("/two-factor-challenge");

    app.get("/dashboard")
        .with_cookies_from(&login_step1)
        .await
        .assert_redirect_to("/login");

    app.get("/two-factor-challenge")
        .with_cookies_from(&login_step1)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/TwoFactorChallenge");

    // Replaying the exact same TOTP code used at confirmation must be rejected
    app.post("/two-factor-challenge")
        .with_cookies_from(&login_step1)
        .json(json!({ "code": valid_code, "mode": "totp" }))
        .await
        .assert_status(422);

    // Simulate next 30-second step by rewinding last_step by 1 -> challenge succeeds
    update!(enabled_user {
        two_factor_last_step: Some(step - 1),
    })
    .await?;
    let challenge_ok = app
        .post("/two-factor-challenge")
        .with_cookies_from(&login_step1)
        .json(json!({ "code": valid_code, "mode": "totp" }))
        .await;
    challenge_ok.assert_redirect_to("/dashboard");
    app.get("/dashboard").with_cookies_from(&challenge_ok).await.assert_ok();

    // Known recovery code works exactly once, then is consumed and rejected on replay
    let known_recovery = "AB23-CD45";
    let mut user_for_recovery = User::find_or_fail(user.id).await?;
    update!(user_for_recovery {
        two_factor_recovery_codes: Some(serde_json::to_string(&vec![hash_recovery_code(known_recovery)]).unwrap()),
    })
    .await?;

    let login_step_rec = app
        .post("/login")
        .json(json!({
            "email": "hendra.2fa@nusawache-test.id",
            "password": "password123",
            "remember": false,
        }))
        .await;
    login_step_rec.assert_redirect_to("/two-factor-challenge");

    let rec_ok = app
        .post("/two-factor-challenge")
        .with_cookies_from(&login_step_rec)
        .json(json!({ "code": known_recovery, "mode": "recovery" }))
        .await;
    rec_ok.assert_redirect_to("/dashboard");

    let after_rec = User::find_or_fail(user.id).await?;
    assert_eq!(after_rec.two_factor_recovery_codes.as_deref(), Some("[]"));

    let login_step_rec2 = app
        .post("/login")
        .json(json!({
            "email": "hendra.2fa@nusawache-test.id",
            "password": "password123",
            "remember": false,
        }))
        .await;
    app.post("/two-factor-challenge")
        .with_cookies_from(&login_step_rec2)
        .json(json!({ "code": known_recovery, "mode": "recovery" }))
        .await
        .assert_status(422);

    // 5-fail lockout on /two-factor-challenge (1 failed recovery above + 3 below = 4; 5th locks and clears session)
    for _ in 0..3 {
        app.post("/two-factor-challenge")
            .with_cookies_from(&login_step_rec2)
            .json(json!({ "code": "999999", "mode": "totp" }))
            .await
            .assert_status(422);
    }
    let locked_resp = app
        .post("/two-factor-challenge")
        .with_cookies_from(&login_step_rec2)
        .json(json!({ "code": "999999", "mode": "totp" }))
        .await;
    locked_resp.assert_status(422);
    assert!(locked_resp.text().contains("5/5"));

    // 6th attempt must redirect back to /login because the pending 2FA challenge was invalidated
    app.post("/two-factor-challenge")
        .with_cookies_from(&login_step_rec2)
        .json(json!({ "code": "999999", "mode": "totp" }))
        .await
        .assert_redirect_to("/login");

    // Disable 2FA rejects wrong password and succeeds with valid password
    app.post("/security/2fa/disable")
        .from("/security")
        .acting_as(&after_rec)
        .json(json!({ "password": "wrong-password" }))
        .await
        .assert_status(422);

    app.post("/security/2fa/disable")
        .from("/security")
        .acting_as(&after_rec)
        .json(json!({ "password": "password123" }))
        .await
        .assert_redirect_back();

    let disabled = User::find_or_fail(user.id).await?;
    assert!(!disabled.has_two_factor());
    assert!(disabled.two_factor_secret.is_none());
    assert!(disabled.two_factor_recovery_codes.is_none());

    Ok(())
}

#[laravel::test]
async fn global_ip_login_throttle_and_register_throttle_protect_endpoints(app: Application) -> laravel::Result<()> {
    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_throttle" })),
    );

    // 15 failed logins across DIFFERENT emails trigger global per-IP lockout
    for idx in 0..15 {
        app.post("/login")
            .json(json!({
                "email": format!("stuff-{idx}@example-store.id"),
                "password": "bad-password",
                "remember": false,
            }))
            .await
            .assert_status(422);
    }
    let ip_locked = app
        .post("/login")
        .json(json!({
            "email": "brand-new-target@example-store.id",
            "password": "bad-password",
            "remember": false,
        }))
        .await;
    ip_locked.assert_status(422);
    assert!(
        ip_locked.text().contains("jaringan ini"),
        "expected global IP lockout message, got: {}",
        ip_locked.text()
    );

    // 6th registration from same IP is rejected
    for idx in 0..5 {
        app.post("/register")
            .json(json!({
                "name": format!("Seller {idx}"),
                "email": format!("reg-limit-{idx}@example-store.id"),
                "password": "password123",
                "entity_name": format!("Toko Limit {idx}"),
                "tax_id": format!("32780101019000{idx:02}"),
                "tax_status": "under_500m",
                "shopee": true,
                "tiktok": false,
                "tokopedia": false,
                "load_sample": false,
            }))
            .await
            .assert_redirect();
    }
    let reg_blocked = app
        .post("/register")
        .json(json!({
            "name": "Seller 6",
            "email": "reg-limit-6@example-store.id",
            "password": "password123",
            "entity_name": "Toko Limit 6",
            "tax_id": "3278010101900066",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": false,
            "tokopedia": false,
            "load_sample": false,
        }))
        .await;
    reg_blocked.assert_status(422);
    assert!(
        reg_blocked.text().contains("Batas pendaftaran"),
        "expected register IP throttle message, got: {}",
        reg_blocked.text()
    );

    Ok(())
}

#[laravel::test]
async fn password_reset_token_flow_is_neutral_hashed_expiring_and_single_use(app: Application) -> laravel::Result<()> {
    use app::models::PasswordResetToken;
    use app::services::crypto::sha256_hex;
    use laravel::model::create;
    use laravel::time::ToSpan;

    let http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_reset" })),
    );

    app.get("/forgot-password")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/ForgotPassword");

    // Unknown email returns same redirect cleanly (no enumeration) and sends zero reset emails
    app.post("/forgot-password")
        .from("/forgot-password")
        .json(json!({ "email": "tidak-terdaftar@nusawache-test.id" }))
        .await
        .assert_redirect_back();
    assert_eq!(http.sent().len(), 0);

    let owner = User::factory().create().await?;
    let email = owner.email.clone();

    app.post("/forgot-password")
        .from("/forgot-password")
        .json(json!({ "email": email }))
        .await
        .assert_redirect_back();

    let issued = PasswordResetToken::query()
        .filter(PasswordResetToken::user_id.eq(owner.id))
        .first_or_fail()
        .await?;
    assert_eq!(issued.token_hash.len(), 64);
    assert!(!http.sent().is_empty());

    // Expired token shows invalid state on GET and rejects POST
    let expired_raw = "d".repeat(64);
    let expired_hash = sha256_hex(expired_raw.as_bytes());
    let past_ts: laravel::time::Timestamp = (laravel::now() - 120.seconds()).into();
    create!(PasswordResetToken {
        user_id: owner.id,
        token_hash: expired_hash.clone(),
        expires_at: past_ts,
    })
    .await?;
    app.post("/reset-password")
        .json(json!({
            "token": expired_raw,
            "password": "newpassword123",
            "password_confirmation": "newpassword123",
        }))
        .await
        .assert_status(422);
    assert!(
        PasswordResetToken::first_where(PasswordResetToken::token_hash.eq(&expired_hash))
            .await?
            .is_none()
    );

    // Valid token updates password, deletes all tokens (single-use), and allows login with new password
    let valid_raw = "e".repeat(64);
    let valid_hash = sha256_hex(valid_raw.as_bytes());
    let future_ts: laravel::time::Timestamp = (laravel::now() + 1800.seconds()).into();
    create!(PasswordResetToken {
        user_id: owner.id,
        token_hash: valid_hash.clone(),
        expires_at: future_ts,
    })
    .await?;

    app.get(format!("/reset-password/{valid_raw}"))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/ResetPassword");

    // Mismatched confirmation rejected
    app.post("/reset-password")
        .json(json!({
            "token": valid_raw,
            "password": "newpassword123",
            "password_confirmation": "berbeda123",
        }))
        .await
        .assert_status(422);

    // Matching password succeeds
    app.post("/reset-password")
        .json(json!({
            "token": valid_raw,
            "password": "newpassword123",
            "password_confirmation": "newpassword123",
        }))
        .await
        .assert_redirect_to("/login");

    // Token deleted (cannot replay)
    assert!(
        PasswordResetToken::query()
            .filter(PasswordResetToken::user_id.eq(owner.id))
            .count()
            .await?
            == 0
    );

    // Old password rejected; new password succeeds and triggers NEW_LOGIN_ALERT
    app.post("/login")
        .json(json!({
            "email": email,
            "password": "password",
            "remember": false,
        }))
        .await
        .assert_status(422);

    app.post("/login")
        .json(json!({
            "email": email,
            "password": "newpassword123",
            "remember": false,
        }))
        .await
        .assert_redirect_to("/dashboard");

    let logs = AuditLog::query().filter(AuditLog::user_id.eq(owner.id)).get().await?;
    assert!(logs.iter().any(|l| l.action.contains("PASSWORD_RESET_COMPLETED")));
    assert!(logs.iter().any(|l| l.action.contains("NEW_LOGIN_ALERT")));

    Ok(())
}

#[laravel::test]
async fn two_factor_reauth_locks_out_after_five_failures_and_logs_event(app: Application) -> laravel::Result<()> {
    use app::services::totp::{TOTP_PERIOD_SECS, base32_decode, hotp_code};
    use laravel::crypt;

    let _http = laravel::http::client::fake().with(
        "api.resend.com/*",
        laravel::http::client::response()
            .status(200)
            .json(json!({ "id": "re_test_reauth" })),
    );

    let owner = User::factory().create().await?;

    app.post("/security/2fa/enable")
        .from("/security")
        .acting_as(&owner)
        .await
        .assert_redirect_back();

    let pending = User::find_or_fail(owner.id).await?;
    let secret_b32 = crypt::decrypt_string(pending.two_factor_secret.as_deref().unwrap()).unwrap();
    let secret_bytes = base32_decode(&secret_b32).unwrap();
    let step = laravel::now().timestamp().as_second().div_euclid(TOTP_PERIOD_SECS);
    let valid_code = hotp_code(&secret_bytes, step as u64, 6);

    app.post("/security/2fa/confirm")
        .from("/security")
        .acting_as(&pending)
        .json(json!({ "code": valid_code }))
        .await
        .assert_redirect_back();

    let enabled = User::find_or_fail(owner.id).await?;

    for _ in 0..4 {
        app.post("/security/2fa/disable")
            .from("/security")
            .acting_as(&enabled)
            .json(json!({ "password": "wrong-password" }))
            .await
            .assert_status(422);
    }

    let fifth = app
        .post("/security/2fa/disable")
        .from("/security")
        .acting_as(&enabled)
        .json(json!({ "password": "wrong-password" }))
        .await;
    fifth.assert_status(422);
    assert!(fifth.text().contains("5/5"));

    // Even valid password must be blocked while re-auth lockout is active
    let blocked = app
        .post("/security/2fa/recovery-codes")
        .from("/security")
        .acting_as(&enabled)
        .json(json!({ "password": "password" }))
        .await;
    blocked.assert_status(422);
    assert!(blocked.text().contains("5/5"));

    let logs = AuditLog::query().filter(AuditLog::user_id.eq(owner.id)).get().await?;
    assert!(logs.iter().any(|l| l.action.contains("2FA_REAUTH_LOCKED")));

    Ok(())
}

#[laravel::test]
async fn sandbox_role_switch_and_reset_block_non_sandbox_users(app: Application) -> laravel::Result<()> {
    let real_staff = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;

    // Real non-sandbox staff must NOT escalate to owner or wipe workspace via sandbox endpoints.
    app.patch("/sandbox/role")
        .acting_as(&real_staff)
        .json(json!({ "role": "owner" }))
        .await
        .assert_status(403);
    app.post("/sandbox/reset")
        .acting_as(&real_staff)
        .await
        .assert_status(403);

    let reloaded = User::find_or_fail(real_staff.id).await?;
    assert_eq!(reloaded.role, ROLE_WAREHOUSE_ADMIN);

    // Sandbox account can still switch roles and reset cleanly.
    let sandbox_user = User::factory().with_role(ROLE_OWNER).sandbox().create().await?;
    app.patch("/sandbox/role")
        .from("/dashboard")
        .acting_as(&sandbox_user)
        .json(json!({ "role": "finance_admin" }))
        .await
        .assert_redirect_back();

    let updated = User::find_or_fail(sandbox_user.id).await?;
    assert_eq!(updated.role, ROLE_FINANCE_ADMIN);

    Ok(())
}

#[laravel::test]
async fn csv_export_neutralizes_formula_injection_and_contact_rate_limits(app: Application) -> laravel::Result<()> {
    use app::models::{Store, TaxBupotRow};
    use laravel::model::create;

    let mut user = User::factory().with_role(ROLE_OWNER).create().await?;
    user.entity_name = "=CMD|' /C calc'!A0".into();
    let store = create!(Store {
        user_id: user.id,
        name: "Toko Formula Uji",
        platform: "shopee",
        shop_code: "SHP-FORM-1",
        contract_fee_bps: 600,
        active: true,
    })
    .await?;
    let row = create!(TaxBupotRow {
        user_id: user.id,
        store_id: store.id,
        platform: "shopee",
        period_month: "2026-12",
        bupot_number: "+BP-1",
        order_code: "@ORD-1",
        reported_dpp_idr: 100_000,
        valid_dpp_idr: 100_000,
        pph22_reported_idr: 500,
        pph22_expected_idr: 500,
        pph22_diff_idr: 0,
        issue_note: Some("-formula".to_string()),
    })
    .await?;
    let csv = build_coretax_csv(&[row], &user);
    assert!(csv.contains("'=CMD|' /C calc'!A0"));
    assert!(csv.contains("'+BP-1"));
    assert!(csv.contains("'@ORD-1"));
    assert!(csv.contains("'-formula"));

    // Public contact endpoint rate-limits after 5 submissions per window.
    for idx in 0..5 {
        app.post("/contact")
            .from("/contact")
            .json(json!({
                "first_name": format!("User{idx}"),
                "last_name": "Uji",
                "email": "uji@toko.id",
                "message": "Pesan uji rate limit form kontak publik Nusawache.",
                "agreed": true,
            }))
            .await
            .assert_redirect_back();
    }
    let sixth = app
        .post("/contact")
        .from("/contact")
        .json(json!({
            "first_name": "Spammer",
            "last_name": "Bot",
            "email": "spam@toko.id",
            "message": "Pesan keenam seharusnya tertahan oleh rate limit.",
            "agreed": true,
        }))
        .await;
    sixth.assert_status(422);
    assert!(sixth.text().contains("Terlalu banyak pesan"));

    Ok(())
}

#[laravel::test]
async fn evidence_upload_rejects_script_payloads_and_unknown_sample_kind(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    // Reject arbitrary sample download kind.
    app.get("/ingest/samples/../../.env")
        .acting_as(&owner)
        .await
        .assert_status(404);
    app.get("/ingest/samples/invalid_kind")
        .acting_as(&owner)
        .await
        .assert_status(422);

    // Reject HTML/SVG script disguised as evidence image upload using raw multipart payload.
    let boundary = "----nwtestboundary";
    let body = format!(
        "--{b}\r\nContent-Disposition: form-data; name=\"order_code\"\r\n\r\n#SHP-XSS-1\r\n\
         --{b}\r\nContent-Disposition: form-data; name=\"platform\"\r\n\r\nshopee\r\n\
         --{b}\r\nContent-Disposition: form-data; name=\"weight_grams\"\r\n\r\n500\r\n\
         --{b}\r\nContent-Disposition: form-data; name=\"description\"\r\n\r\nPercobaan upload XSS\r\n\
         --{b}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"evil.svg\"\r\nContent-Type: image/svg+xml\r\n\r\n<svg><script>alert(1)</script></svg>\r\n\
         --{b}--\r\n",
        b = boundary
    );
    app.post("/ingest/evidence")
        .acting_as(&owner)
        .header("content-type", format!("multipart/form-data; boundary={boundary}"))
        .body(body)
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn market_price_check_parses_serpapi_caches_24h_and_enforces_rbac(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    let warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;

    // Warehouse admin cannot query competitor market pricing.
    app.post("/analytics/market-price")
        .acting_as(&warehouse)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_status(403);

    // Without SERPAPI_API_KEY configured, returns honest not_configured mode without calling external HTTP.
    let app_cfg = laravel::config();
    let empty_cfg = app_cfg.section::<app::config::services::NusawacheIntegrations>();
    let mut cfg_no_key = empty_cfg.clone();
    cfg_no_key.serpapi_api_key = None;
    let offline_report = app::services::market_price::check_competitor_prices(
        &cfg_no_key,
        "Kamis Batik Modern",
        Some("Kamis-Batik-M"),
        Some(129_000),
        Some(149_000),
    )
    .await;
    assert!(!offline_report.configured);
    assert_eq!(offline_report.mode, "not_configured");
    assert!(offline_report.listings.is_empty());

    // With fake SerpApi key & HTTP fake, parses shopping results, strips unsafe links, and caches 24h.
    let http = laravel::http::client::fake().with(
        "serpapi.com/*",
        laravel::http::client::response().status(200).json(json!({
            "shopping_results": [
                {
                    "title": "Kamis Batik Modern A",
                    "source": "Tokopedia",
                    "extracted_price": 135000,
                    "product_link": "https://www.tokopedia.com/demo/a"
                },
                {
                    "title": "Kamis Batik Modern B",
                    "source": "Shopee",
                    "price": "Rp 155.000",
                    "product_link": "javascript:alert(1)"
                },
                {
                    "title": "Kamis Batik Modern C",
                    "source": "Blibli",
                    "extracted_price": 145000,
                    "link": "https://www.blibli.com/demo/c"
                }
            ]
        })),
    );

    let mut cfg_live = empty_cfg.clone();
    cfg_live.serpapi_api_key = Some("fake-serp-key".into());
    let first = app::services::market_price::check_competitor_prices(
        &cfg_live,
        "Kamis Batik Modern Uji Cache",
        Some("Kamis-Batik-M"),
        Some(129_000),
        Some(145_000),
    )
    .await;
    assert!(first.configured);
    assert_eq!(first.mode, "live");
    assert!(!first.cache_hit);
    assert_eq!(first.listings.len(), 3);
    assert!(first.listings[1].link.is_none());
    let summary = first.summary.expect("summary");
    assert_eq!(summary.min_price_idr, 135_000);
    assert_eq!(summary.median_price_idr, 145_000);
    assert_eq!(summary.max_price_idr, 155_000);
    assert_eq!(first.current_position.as_deref(), Some("below_market"));
    assert_eq!(first.recommended_position.as_deref(), Some("competitive"));

    let sent_after_first = http.sent().len();
    assert_eq!(sent_after_first, 1);

    let second = app::services::market_price::check_competitor_prices(
        &cfg_live,
        "Kamis Batik Modern Uji Cache",
        Some("Kamis-Batik-M"),
        Some(129_000),
        Some(145_000),
    )
    .await;
    assert!(second.cache_hit);
    assert_eq!(http.sent().len(), sent_after_first);

    // Owner request through HTTP endpoint succeeds cleanly.
    app.post("/analytics/market-price")
        .acting_as(&owner)
        .json(json!({
            "query": "Kamis Batik Modern Uji Cache",
            "sku_code": "Kamis-Batik-M",
            "current_price_idr": 129000,
            "recommended_price_idr": 145000
        }))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn idle_timeout_logs_out_after_one_hour_and_blocks_remember_auto_relogin(
    app: Application,
) -> laravel::Result<()> {
    use app::http::middleware::LAST_ACTIVITY_SESSION_KEY;
    use app::models::ROLE_SUPER_ADMIN;

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    let login = app
        .post("/login")
        .json(json!({
            "email": owner.email,
            "password": "password",
            "remember": true,
        }))
        .await;
    login.assert_redirect();

    let remember_cookie = login
        .cookie("remember_web")
        .expect("remember login should issue remember_web cookie");
    let token_before = User::find_or_fail(owner.id)
        .await?
        .remember_token
        .map(|t| t.as_str().to_owned());
    assert!(token_before.is_some());

    // Active within 1 hour stays logged in
    let now_sec = laravel::now().timestamp().as_second();
    app.get("/dashboard")
        .with_cookies_from(&login)
        .with_session(json!({ LAST_ACTIVITY_SESSION_KEY: now_sec - 3599 }))
        .await
        .assert_ok();

    // Idle >= 1 hour on HTML request logs out and redirects to /login
    app.get("/dashboard")
        .with_cookies_from(&login)
        .with_session(json!({ LAST_ACTIVITY_SESSION_KEY: now_sec - 3600 }))
        .await
        .assert_redirect_to("/login");

    // Idle >= 1 hour on JSON request returns 401
    let login_json = app
        .post("/login")
        .json(json!({
            "email": owner.email,
            "password": "password",
            "remember": false,
        }))
        .await;
    app.get("/dashboard")
        .with_cookies_from(&login_json)
        .with_session(json!({ LAST_ACTIVITY_SESSION_KEY: now_sec - 3601 }))
        .header("accept", "application/json")
        .await
        .assert_status(401);

    // Dropping session cookie while keeping remember_web (simulating expired DB session) logs out on /dashboard
    let login_rem = app
        .post("/login")
        .json(json!({
            "email": owner.email,
            "password": "password",
            "remember": true,
        }))
        .await;
    let rem_cookie_2 = login_rem.cookie("remember_web").expect("remember_web cookie");
    let token_before_2 = User::find_or_fail(owner.id)
        .await?
        .remember_token
        .map(|t| t.as_str().to_owned());
    let expired_rem_resp = app.get("/dashboard").cookie("remember_web", &rem_cookie_2).await;
    expired_rem_resp.assert_redirect_to("/login");
    let token_after_2 = User::find_or_fail(owner.id)
        .await?
        .remember_token
        .map(|t| t.as_str().to_owned());
    assert_ne!(token_before_2, token_after_2);

    // Public route (/) with expired session + remember_web must not resurrect a session
    let login_rem_home = app
        .post("/login")
        .json(json!({
            "email": owner.email,
            "password": "password",
            "remember": true,
        }))
        .await;
    let rem_cookie_3 = login_rem_home.cookie("remember_web").expect("remember_web cookie");
    let home_resp = app.get("/").cookie("remember_web", &rem_cookie_3).await;
    home_resp.assert_ok();
    app.get("/dashboard")
        .with_cookies_from(&home_resp)
        .await
        .assert_redirect_to("/login");

    // Idle >= 1 hour on /admin redirects Super Admin to /admin/login
    let admin = User::factory().with_role(ROLE_SUPER_ADMIN).create().await?;
    let admin_login = app
        .post("/admin/login")
        .json(json!({
            "email": admin.email,
            "password": "password",
            "remember": false,
        }))
        .await;
    admin_login.assert_redirect();
    app.get("/admin")
        .with_cookies_from(&admin_login)
        .with_session(json!({ LAST_ACTIVITY_SESSION_KEY: now_sec - 3600 }))
        .await
        .assert_redirect_to("/admin/login");

    assert!(!remember_cookie.is_empty());

    Ok(())
}

#[laravel::test]
async fn tts_validates_rotates_on_429_caches_wav_and_shares_cooldown_cache(app: Application) -> laravel::Result<()> {
    use app::http::handlers::tts::synthesize_to_cache;
    use app::services::ocr::encode_base64;
    use laravel::cache;
    use laravel::http::client;

    // HTTP validation rejects empty or >600-char payloads.
    app.post("/api/tts")
        .json(json!({ "text": "", "lang": "id", "voice": "Kore" }))
        .await
        .assert_status(422);
    app.post("/api/tts")
        .json(json!({ "text": "a".repeat(601), "lang": "id", "voice": "Kore" }))
        .await
        .assert_status(422);

    let pcm_b64 = encode_base64(&[0u8; 96]);
    let http = client::fake()
        .with(
            "*tts-test-primary*",
            client::response()
                .status(429)
                .json(json!({ "error": { "details": [{ "retryDelay": "120s" }] } })),
        )
        .with(
            "*tts-test-backup*",
            client::response().status(200).json(json!({
                "candidates": [{
                    "content": {
                        "parts": [{
                            "inlineData": {
                                "mimeType": "audio/L16;rate=24000",
                                "data": pcm_b64,
                            }
                        }]
                    }
                }]
            })),
        )
        .prevent_stray_requests();

    let keys = vec!["tts-test-primary".to_string(), "tts-test-backup".to_string()];
    let sample_text = format!("Uji TTS rotasi dan cache {}", laravel::str::uuid7());
    let wav_path = synthesize_to_cache(&sample_text, Some("id"), Some("Kore"), &keys).await?;
    assert!(tokio::fs::metadata(&wav_path).await?.len() > 44);
    assert_eq!(http.sent().len(), 2);

    let cooled: Option<bool> = cache::get("nw_tts_cd_0_gemini-3.8-flash-lite-tts").await?;
    assert_eq!(cooled, Some(true));

    // Second call with identical text (even with a different `lang`) serves directly from disk cache without hitting upstream.
    let cached_path = synthesize_to_cache(&sample_text, Some("en"), Some("Kore"), &keys).await?;
    assert_eq!(cached_path, wav_path);
    assert_eq!(http.sent().len(), 2);

    // Concurrent identical misses collapse behind the per-hash lock and hit upstream only once.
    let race_text = format!("Uji TTS singleflight {}", laravel::str::uuid7());
    let race_keys = vec!["tts-test-backup".to_string()];
    let (r1, r2) = tokio::join!(
        synthesize_to_cache(&race_text, Some("id"), Some("Kore"), &race_keys),
        synthesize_to_cache(&race_text, Some("en"), Some("Kore"), &race_keys),
    );
    let race_path = r1?;
    assert_eq!(r2?, race_path);
    assert_eq!(http.sent().len(), 3);
    let _ = tokio::fs::remove_file(&race_path).await;

    // Empty key pool returns 503 for uncached text.
    let empty_err = synthesize_to_cache("Teks belum di-cache untuk uji 503", Some("id"), Some("Kore"), &[])
        .await
        .expect_err("empty key pool must fail");
    assert_eq!(empty_err.status().as_u16(), 503);

    // 401/403 cools down the key across all TTS models; 404 cools down that model slot.
    let _cooldown_http = client::fake()
        .with(
            "*tts-test-unauth*",
            client::response().status(401).json(json!({ "error": "unauthorized" })),
        )
        .with(
            "*tts-test-notfound*",
            client::response().status(404).json(json!({ "error": "not found" })),
        )
        .prevent_stray_requests();
    let cd_text = format!("Uji cooldown 401 dan 404 {}", laravel::str::uuid7());
    let cd_keys = vec!["tts-test-unauth".to_string(), "tts-test-notfound".to_string()];
    assert!(
        synthesize_to_cache(&cd_text, Some("id"), Some("Kore"), &cd_keys)
            .await
            .is_err()
    );
    let key_cd_first: Option<bool> = cache::get("nw_tts_cd_0_gemini-3.8-flash-lite-tts").await?;
    let key_cd_last: Option<bool> = cache::get("nw_tts_cd_0_gemini-2.5-flash-preview-tts").await?;
    let model_404_cd: Option<bool> = cache::get("nw_tts_cd_1_gemini-3.8-flash-lite-tts").await?;
    assert_eq!(key_cd_first, Some(true));
    assert_eq!(key_cd_last, Some(true));
    assert_eq!(model_404_cd, Some(true));

    let _ = tokio::fs::remove_file(&wav_path).await;
    Ok(())
}

#[laravel::test]
async fn tracking_failover_falls_back_from_biteship_to_binderbyte_and_caches(_app: Application) -> laravel::Result<()> {
    use app::config::services::NusawacheIntegrations;
    use app::services::connectors::check_tracking_with_failover;
    use laravel::http::client;

    let cfg = NusawacheIntegrations {
        gemini_api_key: None,
        gemini_api_keys: None,
        brevo_api_key: None,
        plunk_api_key: None,
        zoho_cpaas_api_key: None,
        gemini_model: None,
        gemini_cheapest_model: None,
        gemini_smartest_model: None,
        telegram_bot_token: None,
        telegram_chat_id: None,
        resend_api_key: None,
        alert_email: None,
        mail_from_address: None,
        webhook_url: None,
        google_client_id: None,
        google_client_secret: None,
        google_redirect_uri: None,
        rajaongkir_api_key: None,
        biteship_api_key: Some("biteship_test.dummy".into()),
        binderbyte_api_key: Some("bb-test-key".into()),
        shopee_partner_id: None,
        shopee_partner_key: None,
        shopee_api_base_url: None,
        tiktok_shop_app_key: None,
        tiktok_shop_app_secret: None,
        tiktok_shop_api_base_url: None,
        serpapi_api_key: None,
    };

    let http = client::fake()
        .with(
            "api.biteship.com/*",
            client::response()
                .status(500)
                .json(json!({ "error": "upstream error" })),
        )
        .with(
            "api.binderbyte.com/*",
            client::response().status(200).json(json!({
                "status": 200,
                "message": "Successfully tracked package",
                "data": { "summary": { "status": "DELIVERED" } }
            })),
        )
        .prevent_stray_requests();

    let awb = format!("JNE-{}", &laravel::str::uuid7().to_string()[..12]);
    let first = check_tracking_with_failover(&cfg, &awb, "jne").await;
    assert_eq!(first["provider"], "binderbyte");
    assert_eq!(first["cache_hit"], false);
    assert_eq!(first["attempts"].as_array().unwrap().len(), 2);
    assert_eq!(http.sent().len(), 2);

    let second = check_tracking_with_failover(&cfg, &awb, "jne").await;
    assert_eq!(second["provider"], "binderbyte");
    assert_eq!(second["cache_hit"], true);
    assert_eq!(http.sent().len(), 2);

    Ok(())
}

#[laravel::test]
async fn csv_imports_do_not_collide_bupot_numbers_across_uploads(app: Application) -> laravel::Result<()> {
    use app::models::TaxBupotRow;

    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    let csv_one = "order_id,sku,status,payment_method,region,month,gross,seller_voucher,platform_voucher,admin_fee,service_fee,affiliate_fee,ad_cost,cod_return_fee,pph22,actual_payout\n\
ORD-BUPOT-A1,SKU-1,completed,non_cod,Jawa Barat,2026-12,200000,10000,0,10000,0,0,0,0,1000,179000\n";
    let csv_two = "order_id,sku,status,payment_method,region,month,gross,seller_voucher,platform_voucher,admin_fee,service_fee,affiliate_fee,ad_cost,cod_return_fee,pph22,actual_payout\n\
ORD-BUPOT-B1,SKU-1,completed,non_cod,Jawa Barat,2026-12,300000,15000,0,15000,0,0,0,0,1500,268500\n";

    for (filename, content) in [("batch1.csv", csv_one), ("batch2.csv", csv_two)] {
        let boundary = "----nwcsvboundary";
        let body = format!(
            "--{b}\r\nContent-Disposition: form-data; name=\"platform\"\r\n\r\nshopee\r\n\
             --{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: text/csv\r\n\r\n{content}\r\n\
             --{b}--\r\n",
            b = boundary
        );
        app.post("/ingest/csv")
            .acting_as(&owner)
            .from("/ingest")
            .header("content-type", format!("multipart/form-data; boundary={boundary}"))
            .body(body)
            .await
            .assert_redirect_back();
    }

    let bupots = TaxBupotRow::query()
        .filter(TaxBupotRow::user_id.eq(owner.id))
        .get()
        .await?;
    assert_eq!(bupots.len(), 2);
    assert_ne!(bupots[0].bupot_number, bupots[1].bupot_number);

    Ok(())
}

#[laravel::test]
async fn email_failover_rotates_resend_to_brevo_to_plunk(_app: Application) -> laravel::Result<()> {
    use app::config::services::NusawacheIntegrations;
    use app::services::email::send_email_with_config;
    use laravel::http::client;

    let mut cfg = NusawacheIntegrations {
        gemini_api_key: None,
        gemini_api_keys: None,
        gemini_model: None,
        gemini_cheapest_model: None,
        gemini_smartest_model: None,
        telegram_bot_token: None,
        telegram_chat_id: None,
        resend_api_key: None,
        brevo_api_key: None,
        plunk_api_key: None,
        zoho_cpaas_api_key: None,
        alert_email: None,
        mail_from_address: None,
        webhook_url: None,
        google_client_id: None,
        google_client_secret: None,
        google_redirect_uri: None,
        rajaongkir_api_key: None,
        biteship_api_key: None,
        binderbyte_api_key: None,
        shopee_partner_id: None,
        shopee_partner_key: None,
        shopee_api_base_url: None,
        tiktok_shop_app_key: None,
        tiktok_shop_app_secret: None,
        tiktok_shop_api_base_url: None,
        serpapi_api_key: None,
    };

    assert_eq!(
        send_email_with_config(
            &cfg,
            "noreply@nusawache.web.id",
            "user@example.com",
            "Uji Kosong",
            "<p>Halo</p>",
            "Halo",
            "test",
        )
        .await,
        "logged_local"
    );

    cfg.resend_api_key = Some("re_test".into());
    cfg.brevo_api_key = Some("xkeysib_test".into());
    cfg.plunk_api_key = Some("sk_plunk_test".into());
    cfg.zoho_cpaas_api_key = Some("zoho_test".into());

    let http = client::fake()
        .with(
            "api.resend.com/*",
            client::response()
                .status(429)
                .json(json!({ "message": "daily_quota_exceeded" })),
        )
        .with(
            "api.brevo.com/*",
            client::response()
                .status(500)
                .json(json!({ "message": "upstream error" })),
        )
        .with(
            "next-api.useplunk.com/*",
            client::response().status(503).json(json!({ "error": "unavailable" })),
        )
        .with(
            "cpaas.zoho.com/*",
            client::response().status(200).json(json!({ "message": "OK" })),
        )
        .prevent_stray_requests();

    let status = send_email_with_config(
        &cfg,
        "noreply@nusawache.web.id",
        "user@example.com",
        "Uji Failover",
        "<p>Halo</p>",
        "Halo",
        "test",
    )
    .await;
    assert_eq!(status, "zoho:sent");
    assert_eq!(http.sent().len(), 4);

    Ok(())
}

#[laravel::test]
async fn email_failover_stops_at_brevo_when_healthy(_app: Application) -> laravel::Result<()> {
    use app::config::services::NusawacheIntegrations;
    use app::services::email::send_email_with_config;
    use laravel::http::client;

    let cfg = NusawacheIntegrations {
        gemini_api_key: None,
        gemini_api_keys: None,
        gemini_model: None,
        gemini_cheapest_model: None,
        gemini_smartest_model: None,
        telegram_bot_token: None,
        telegram_chat_id: None,
        resend_api_key: Some("re_test".into()),
        brevo_api_key: Some("xkeysib_test".into()),
        plunk_api_key: Some("sk_plunk_test".into()),
        zoho_cpaas_api_key: Some("zoho_test".into()),
        alert_email: None,
        mail_from_address: None,
        webhook_url: None,
        google_client_id: None,
        google_client_secret: None,
        google_redirect_uri: None,
        rajaongkir_api_key: None,
        biteship_api_key: None,
        binderbyte_api_key: None,
        shopee_partner_id: None,
        shopee_partner_key: None,
        shopee_api_base_url: None,
        tiktok_shop_app_key: None,
        tiktok_shop_app_secret: None,
        tiktok_shop_api_base_url: None,
        serpapi_api_key: None,
    };

    let http = client::fake()
        .with(
            "api.resend.com/*",
            client::response()
                .status(429)
                .json(json!({ "message": "daily_quota_exceeded" })),
        )
        .with(
            "api.brevo.com/*",
            client::response().status(200).json(json!({ "messageId": "ok" })),
        )
        .with(
            "next-api.useplunk.com/*",
            client::response().status(200).json(json!({ "success": true })),
        )
        .prevent_stray_requests();

    let status = send_email_with_config(
        &cfg,
        "noreply@nusawache.web.id",
        "user@example.com",
        "Uji Brevo",
        "<p>Halo</p>",
        "Halo",
        "test",
    )
    .await;
    assert_eq!(status, "brevo:sent");
    assert_eq!(http.sent().len(), 2);

    Ok(())
}
