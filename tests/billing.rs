use app::actions::billing::activate_plan_for_workspace;
use app::actions::sandbox;
use app::config::services::MidtransConfig;
use app::models::{
    ApprovalGate, AuditLog, PLAN_FREE, PLAN_PLUS, PLAN_PRO, Permission, ROLE_FINANCE_ADMIN, ROLE_OWNER,
    ROLE_SUPER_ADMIN, SaasSubscription, User, user_permissions,
};
use app::services::midtrans::compute_midtrans_signature;
use laravel::http::client;
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

#[laravel::test]
async fn public_pricing_and_landing_expose_saas_catalog_and_register_funnel(app: Application) -> laravel::Result<()> {
    let _http = client::fake().with("api.resend.com/*", json!({ "id": "re_test_billing_reg" }));

    app.get("/pricing")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Pricing")
        .has("plans")
        .has("midtrans");

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Landing")
        .has("plans")
        .has("midtrans");

    let email = "owner-saas-funnel@toko-contoh.id";
    app.post("/register")
        .json(json!({
            "name": "Budi Santoso",
            "email": email,
            "password": "Password#2026",
            "entity_name": "Toko Berkah SaaS",
            "tax_id": "3273012345670011",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": false,
            "tokopedia": false,
            "load_sample": false,
            "intended_plan": "plus",
        }))
        .await
        .assert_redirect_to("/billing?plan=plus");

    let created = User::query().filter(User::email.eq(email)).first_or_fail().await?;
    assert_eq!(created.plan_tier, PLAN_FREE);

    // Logout and verify plain /register without intended_plan also defaults to Free
    app.post("/logout").acting_as(&created).await.assert_redirect();

    let plain_email = "owner-plain-register@toko-contoh.id";
    app.post("/register")
        .json(json!({
            "name": "Raro Rudu",
            "email": plain_email,
            "password": "Password#2026",
            "entity_name": "Toko Rudu Mandiri",
            "tax_id": "3273012345670022",
            "tax_status": "under_500m",
            "shopee": true,
            "tiktok": false,
            "tokopedia": false,
            "load_sample": false,
        }))
        .await
        .assert_redirect_to("/dashboard");

    let plain_user = User::query()
        .filter(User::email.eq(plain_email))
        .first_or_fail()
        .await?;
    assert_eq!(plain_user.plan_tier, PLAN_FREE);

    app.get("/dashboard")
        .acting_as(&plain_user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("auth.planTier", PLAN_FREE)
        .equals("auth.accessTier", PLAN_FREE);

    app.get("/billing")
        .acting_as(&plain_user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("currentPlan", PLAN_FREE);

    Ok(())
}

#[laravel::test]
async fn owner_can_checkout_via_midtrans_snap_and_staff_cannot_purchase(app: Application) -> laravel::Result<()> {
    let http = client::fake().with(
        "app.sandbox.midtrans.com/snap/v1/transactions",
        json!({
            "token": "snap-tok-test-123",
            "redirect_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok-test-123",
        }),
    );

    app.get("/billing").await.assert_redirect();

    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    let mut staff = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    update!(staff {
        team_owner_id: Some(owner.id),
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    app.get("/billing")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Billing/Index")
        .equals("currentPlan", PLAN_FREE)
        .equals("canPurchase", true)
        .has("plans")
        .has("midtrans");

    app.post("/billing/checkout")
        .acting_as(&staff)
        .json(json!({
            "plan_tier": PLAN_PLUS,
            "billing_cycle": "monthly",
        }))
        .await
        .assert_forbidden();

    let checkout_resp = app
        .post("/billing/checkout")
        .acting_as(&owner)
        .json(json!({
            "plan_tier": PLAN_PLUS,
            "billing_cycle": "monthly",
        }))
        .await;
    checkout_resp.assert_ok();

    let body: Value = checkout_resp.json();
    assert_eq!(body["mode"], "snap");
    assert_eq!(body["token"], "snap-tok-test-123");
    let order_code = body["orderCode"].as_str().expect("orderCode").to_string();

    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(&order_code))
        .first_or_fail()
        .await?;
    assert_eq!(sub.user_id, owner.id);
    assert_eq!(sub.plan_tier, PLAN_PLUS);
    assert_eq!(sub.gross_amount_idr, 149_000);
    assert_eq!(sub.status, "pending");
    assert_eq!(sub.snap_token.as_deref(), Some("snap-tok-test-123"));

    http.assert_sent_count(1);

    Ok(())
}

#[laravel::test]
async fn pull_sync_settles_subscription_and_upgrades_workspace_owner_and_team(app: Application) -> laravel::Result<()> {
    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    let mut staff = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    update!(staff {
        team_owner_id: Some(owner.id),
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    let order_code = format!("NW-PRO-SYNC-{}", owner.id);
    let sub = create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_code,
        plan_tier: PLAN_PRO,
        billing_cycle: "yearly",
        gross_amount_idr: 3_490_000,
        status: "pending",
    })
    .await?;

    let http = client::fake().with(
        "api.sandbox.midtrans.com/v2/*/status",
        json!({
            "transaction_status": "settlement",
            "fraud_status": "accept",
            "payment_type": "qris",
            "transaction_id": "mid-tx-999",
            "status_code": "200",
            "gross_amount": "3490000.00",
        }),
    );

    // Staff cannot trigger payment sync
    app.patch(format!("/billing/subscriptions/{order_code}"))
        .acting_as(&staff)
        .await
        .assert_forbidden();

    let sync_resp = app
        .patch(format!("/billing/subscriptions/{order_code}"))
        .acting_as(&owner)
        .await;
    sync_resp.assert_ok();

    let sync_body: Value = sync_resp.json();
    assert_eq!(sync_body["status"], "paid");
    assert_eq!(sync_body["planTier"], PLAN_PRO);

    let settled = SaasSubscription::find_or_fail(sub.id).await?;
    assert_eq!(settled.status, "paid");
    assert_eq!(settled.payment_type.as_deref(), Some("qris"));
    assert_eq!(settled.midtrans_transaction_id.as_deref(), Some("mid-tx-999"));
    assert!(settled.paid_at.is_some());
    assert!(settled.expires_at.is_some());

    let refreshed_owner = User::find_or_fail(owner.id).await?;
    let refreshed_staff = User::find_or_fail(staff.id).await?;
    assert_eq!(refreshed_owner.plan_tier, PLAN_PRO);
    assert_eq!(refreshed_staff.plan_tier, PLAN_PRO);

    let payment_logs = AuditLog::query()
        .filter(AuditLog::user_id.eq(owner.id) & AuditLog::actor_type.eq("PAYMENT"))
        .count()
        .await?;
    assert_eq!(payment_logs, 1);
    http.assert_sent_count(1);

    Ok(())
}

#[laravel::test]
async fn midtrans_webhook_verifies_sha512_signature_and_amount_idempotently(app: Application) -> laravel::Result<()> {
    let app_cfg = laravel::config();
    let midtrans_cfg = app_cfg.section::<MidtransConfig>();
    let server_key = midtrans_cfg
        .trimmed_server_key()
        .expect("MIDTRANS_SERVER_KEY must be configured in env")
        .to_string();

    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    let order_code = format!("NW-PLUS-HOOK-{}", owner.id);
    let sub = create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_code,
        plan_tier: PLAN_PLUS,
        billing_cycle: "monthly",
        gross_amount_idr: 149_000,
        status: "pending",
    })
    .await?;

    // Invalid signature is rejected with 403
    app.post("/api/midtrans/notification")
        .json(json!({
            "order_id": order_code,
            "status_code": "200",
            "gross_amount": "149000.00",
            "signature_key": "0000invalid",
            "transaction_status": "settlement",
        }))
        .await
        .assert_forbidden();
    assert_eq!(SaasSubscription::find_or_fail(sub.id).await?.status, "pending");

    // Valid signature with mismatched gross_amount is rejected with 422
    let wrong_amount_sig = compute_midtrans_signature(&order_code, "200", "999000.00", &server_key);
    app.post("/api/midtrans/notification")
        .json(json!({
            "order_id": order_code,
            "status_code": "200",
            "gross_amount": "999000.00",
            "signature_key": wrong_amount_sig,
            "transaction_status": "settlement",
        }))
        .await
        .assert_status(422);

    // Valid signature and matching gross_amount settles idempotently
    let valid_sig = compute_midtrans_signature(&order_code, "200", "149000.00", &server_key);
    let valid_payload = json!({
        "order_id": order_code,
        "status_code": "200",
        "gross_amount": "149000.00",
        "signature_key": valid_sig,
        "transaction_status": "settlement",
        "fraud_status": "accept",
        "payment_type": "bank_transfer",
        "transaction_id": "mid-hook-777",
    });

    app.post("/api/midtrans/notification")
        .json(valid_payload.clone())
        .await
        .assert_ok();

    let settled = SaasSubscription::find_or_fail(sub.id).await?;
    assert_eq!(settled.status, "paid");
    assert_eq!(User::find_or_fail(owner.id).await?.plan_tier, PLAN_PLUS);

    // Duplicate delivery returns 200 without duplicating AuditLog
    app.post("/api/midtrans/notification")
        .json(valid_payload)
        .await
        .assert_ok();

    let payment_logs = AuditLog::query()
        .filter(AuditLog::user_id.eq(owner.id) & AuditLog::actor_type.eq("PAYMENT"))
        .count()
        .await?;
    assert_eq!(payment_logs, 1);

    Ok(())
}

#[laravel::test]
async fn spatie_enforces_free_plus_and_pro_tier_boundaries_and_dynamic_super_admin_overrides(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;
    assert_eq!(super_admin.role, ROLE_SUPER_ADMIN);

    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;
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

    // 1. On Free tier, Spatie only grants the 5 Free permissions
    let free_perms = user_permissions(&owner).await?;
    assert!(free_perms.iter().any(|p| p == "sales.ingest"));
    assert!(free_perms.iter().any(|p| p == "vault.upload"));
    assert!(free_perms.iter().any(|p| p == "agent.run"));
    assert!(free_perms.iter().any(|p| p == "gate.approve_low"));
    assert!(free_perms.iter().any(|p| p == "tax.export"));
    assert!(!free_perms.iter().any(|p| p == "gate.approve_b"));
    assert!(!free_perms.iter().any(|p| p == "ops.manage"));
    assert!(!free_perms.iter().any(|p| p == "cod.screen"));
    assert!(!free_perms.iter().any(|p| p == "team.manage"));
    assert!(!free_perms.iter().any(|p| p == "gate.approve_c"));
    assert!(!free_perms.iter().any(|p| p == "tax.coretax"));
    assert!(!free_perms.iter().any(|p| p == "market.price"));
    assert!(!free_perms.iter().any(|p| p == "alerts.dispatch"));

    // Free Owner CAN approve Gate A
    app.post(format!("/approvals/{}/decide", gate_a.id))
        .from("/approvals")
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    // Free Owner is BLOCKED (403) from Plus & Pro endpoints
    app.post(format!("/approvals/{}/decide", gate_b.id))
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_forbidden();

    app.post(format!("/approvals/{}/decide", gate_c.id))
        .acting_as(&owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_forbidden();

    app.post("/audit/team")
        .acting_as(&owner)
        .json(json!({
            "name": "Staf Baru",
            "email": "staf-free-blocked@toko.id",
            "role": "warehouse_admin",
            "password": "Password#2026",
        }))
        .await
        .assert_forbidden();

    app.post("/approvals/rules")
        .acting_as(&owner)
        .json(json!({
            "rule_type": "max_price_increase_pct",
            "target_key": "ALL",
            "value_text": "8",
            "reason": "Uji pembatasan Free",
        }))
        .await
        .assert_forbidden();

    app.post("/analytics/cod-reviews")
        .acting_as(&owner)
        .json(json!({
            "order_code": "#SHP-FREE-COD-1",
            "platform": "shopee",
            "buyer_name": "Andi",
            "shipping_region": "Sumatera Utara",
            "sku_code": "Kamis-Batik-M",
            "quantity": 1,
            "cod_total_idr": 250000,
        }))
        .await
        .assert_forbidden();

    app.post("/analytics/market-price")
        .acting_as(&owner)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    app.post("/audit/alerts/dispatch")
        .acting_as(&owner)
        .await
        .assert_forbidden();

    // 2. Upgrade to Plus -> Plus endpoints unlock, Pro endpoints remain 403
    activate_plan_for_workspace(owner.id, PLAN_PLUS).await?;
    let plus_owner = User::find_or_fail(owner.id).await?;

    app.post("/approvals/rules")
        .from("/approvals")
        .acting_as(&plus_owner)
        .json(json!({
            "rule_type": "max_price_increase_pct",
            "target_key": "ALL",
            "value_text": "8",
            "reason": "Uji izin Plus aktif",
        }))
        .await
        .assert_redirect_back();

    app.post("/audit/team")
        .from("/audit")
        .acting_as(&plus_owner)
        .json(json!({
            "name": "Staf Gudang Plus",
            "email": "staf-plus-ok@toko.id",
            "role": "warehouse_admin",
            "password": "Password#2026",
        }))
        .await
        .assert_redirect_back();

    app.post(format!("/approvals/{}/decide", gate_b.id))
        .from("/approvals")
        .acting_as(&plus_owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    // Pro endpoints still 403 on Plus
    app.post(format!("/approvals/{}/decide", gate_c.id))
        .acting_as(&plus_owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_forbidden();

    app.post("/analytics/market-price")
        .acting_as(&plus_owner)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    app.post("/audit/alerts/dispatch")
        .acting_as(&plus_owner)
        .await
        .assert_forbidden();

    // 3. Upgrade to Pro -> Pro endpoints unlock
    activate_plan_for_workspace(owner.id, PLAN_PRO).await?;
    let pro_owner = User::find_or_fail(owner.id).await?;

    app.post("/analytics/market-price")
        .acting_as(&pro_owner)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_ok();

    app.post("/audit/alerts/dispatch")
        .from("/audit")
        .acting_as(&pro_owner)
        .await
        .assert_redirect_back();

    app.post(format!("/approvals/{}/decide", gate_c.id))
        .from("/approvals")
        .acting_as(&pro_owner)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    // 4. Super Admin dynamically moves `market.price` down to Free via Spatie tier matrix
    activate_plan_for_workspace(owner.id, PLAN_FREE).await?;
    let free_again = User::find_or_fail(owner.id).await?;
    app.post("/analytics/market-price")
        .acting_as(&free_again)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    let market_perm = Permission::query()
        .filter(Permission::name.eq("market.price") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;

    app.patch(format!("/admin/rbac/permissions/{}/tier", market_perm.id))
        .header("Referer", "/admin/rbac")
        .acting_as(&super_admin)
        .json(json!({ "min_tier": PLAN_FREE }))
        .await
        .assert_redirect_to("/admin/rbac");

    app.post("/analytics/market-price")
        .acting_as(&free_again)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn security_bounds_reject_missing_midtrans_gross_amount_tampered_gates_and_bad_money(
    app: Application,
) -> laravel::Result<()> {
    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_PRO.to_string(),
    })
    .await?;
    sandbox::seed_sandbox_for_user(&owner, false).await?;

    let mut finance = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    update!(finance {
        team_owner_id: Some(owner.id),
        plan_tier: PLAN_PRO.to_string(),
    })
    .await?;

    // 1. Midtrans pull-sync must fail closed (422) when gross_amount is omitted on settlement
    let order_code = format!("NW-PRO-NOGROSS-{}", owner.id);
    let sub = create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_code,
        plan_tier: PLAN_PRO,
        billing_cycle: "monthly",
        gross_amount_idr: 349_000,
        status: "pending",
    })
    .await?;
    let _http = client::fake().with(
        "api.sandbox.midtrans.com/v2/*/status",
        json!({
            "transaction_status": "settlement",
            "fraud_status": "accept",
            "payment_type": "qris",
            "transaction_id": "mid-tx-nogross",
            "status_code": "200",
        }),
    );
    app.patch(format!("/billing/subscriptions/{order_code}"))
        .acting_as(&owner)
        .await
        .assert_status(422);
    assert_eq!(SaasSubscription::find_or_fail(sub.id).await?.status, "pending");

    // 2. Finance Admin cannot bypass 10% Gate B cap by spoofing current_price_idr in edited_json
    let gate_b = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_B"))
        .first_or_fail()
        .await?;
    let proposed_b: Value = serde_json::from_str(&gate_b.proposed_json).expect("gate b json");
    let first_sku = proposed_b["items"][0]["sku_code"].as_str().expect("sku_code");
    let real_price = proposed_b["items"][0]["current_price_idr"].as_i64().expect("price");
    let spoofed_edited = json!({
        "items": [{
            "sku_code": first_sku,
            "current_price_idr": 10_000_000,
            "recommended_price_idr": real_price * 2,
        }]
    })
    .to_string();
    app.post(format!("/approvals/{}/decide", gate_b.id))
        .acting_as(&finance)
        .json(json!({
            "action": "approve",
            "edited_json": spoofed_edited,
        }))
        .await
        .assert_forbidden();

    // 3. Negative or absurdly large money inputs are rejected with 422
    app.post("/analytics/expenses")
        .acting_as(&owner)
        .json(json!({
            "period_month": "2026-12",
            "category": "packaging",
            "title": "Test negatif",
            "amount_idr": -5000,
        }))
        .await
        .assert_status(422);

    app.post("/analytics/expenses")
        .acting_as(&owner)
        .json(json!({
            "period_month": "2026-12",
            "category": "packaging",
            "title": "Test overflow",
            "amount_idr": 99_000_000_000i64,
        }))
        .await
        .assert_status(422);

    Ok(())
}
