use app::models::{
    ApprovalGate, ModelHasPermission, ModelHasRole, PLAN_FREE, PLAN_PRO, Permission, ROLE_ACCOUNTANT,
    ROLE_FINANCE_ADMIN, ROLE_OWNER, ROLE_SUPER_ADMIN, ROLE_WAREHOUSE_ADMIN, Role, RoleHasPermission, SaasSubscription,
    SaasVoucher, User,
};
use laravel::http::client;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn only_super_admin_can_access_admin_console(app: Application) -> laravel::Result<()> {
    let super_admin = User::factory().with_role(ROLE_SUPER_ADMIN).create().await?;
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;
    let finance = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    let warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;
    let accountant = User::factory().with_role(ROLE_ACCOUNTANT).create().await?;

    app.get("/admin").await.assert_redirect_to("/admin/login");

    app.get("/admin/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/AdminLogin");

    app.get("/admin")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Index")
        .has("metrics")
        .has("rbacSummary")
        .has("diagnostics")
        .has("securitySummary");

    app.get("/admin/users")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Users")
        .has("summary")
        .equals("summary.internal", 1)
        .equals("summary.pro", 1)
        .equals("summary.plus", 1)
        .equals("summary.free", 2)
        .has("users");

    app.get("/admin/rbac")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Rbac")
        .has("rbacMatrix");

    app.get("/admin/audits")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Audits")
        .has("audits");

    for non_admin in [&owner, &finance, &warehouse, &accountant] {
        for path in ["/admin", "/admin/users", "/admin/rbac", "/admin/audits"] {
            app.get(path).acting_as(non_admin).await.assert_forbidden();
        }

        app.post("/admin/maintenance")
            .acting_as(non_admin)
            .form([("enabled", "true")])
            .await
            .assert_forbidden();
    }

    Ok(())
}

#[laravel::test]
async fn seeder_creates_spatie_rbac_and_super_admin_portal_login_works(app: Application) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;

    assert_eq!(Role::query().count().await?, 5);
    assert_eq!(
        Permission::query().count().await?,
        app::models::PERMISSION_SPECS.len() as u64
    );
    assert!(RoleHasPermission::query().count().await? >= 15);

    let seeded_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;
    assert_eq!(seeded_admin.role, ROLE_SUPER_ADMIN);
    assert!(seeded_admin.is_active);
    assert!(!seeded_admin.is_sandbox);

    let pivot_count = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(seeded_admin.id))
        .count()
        .await?;
    assert_eq!(pivot_count, 1);

    // Non-super-admin UMKM user must be rejected from /admin/login
    let umkm_owner = User::factory().with_role(ROLE_OWNER).create().await?;
    app.post("/admin/login")
        .json(json!({
            "email": umkm_owner.email,
            "password": "password",
            "remember": false,
        }))
        .await
        .assert_status(422);

    // Seeded Super Admin authenticates cleanly through /admin/login
    app.post("/admin/login")
        .json(json!({
            "email": "root@nusawache.id",
            "password": "SuperAdmin#2026",
            "remember": false,
        }))
        .await
        .assert_redirect_to("/admin");

    let after_login = User::find_or_fail(seeded_admin.id).await?;
    assert!(after_login.last_login_at.is_some());
    assert!(after_login.last_login_ip.is_some());
    assert_eq!(after_login.failed_login_attempts, 0);

    Ok(())
}

#[laravel::test]
async fn account_security_middleware_blocks_suspended_locked_and_revoked_permissions(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    // Suspend owner via Super Admin control -> active session request returns 403
    app.post(format!("/admin/users/{}/status", owner.id))
        .header("Referer", "/admin")
        .acting_as(&super_admin)
        .form([("is_active", "false"), ("reason", "Indikasi penyalahgunaan akun.")])
        .await
        .assert_redirect_to("/admin");

    let suspended = User::find_or_fail(owner.id).await?;
    assert!(!suspended.is_active);
    app.get("/dashboard").acting_as(&suspended).await.assert_forbidden();

    // Reactivate owner -> access returns 200
    app.post(format!("/admin/users/{}/status", owner.id))
        .header("Referer", "/admin")
        .acting_as(&super_admin)
        .form([("is_active", "true")])
        .await
        .assert_redirect_to("/admin");

    let reactivated = User::find_or_fail(owner.id).await?;
    assert!(reactivated.is_active);
    app.get("/dashboard").acting_as(&reactivated).await.assert_ok();

    // Test 5x wrong password lockout & Super Admin unlock
    for _ in 0..5 {
        app.post("/admin/login")
            .json(json!({
                "email": "root@nusawache.id",
                "password": "wrong-password",
                "remember": false,
            }))
            .await
            .assert_status(422);
    }
    let locked_admin = User::find_or_fail(super_admin.id).await?;
    assert!(locked_admin.is_locked());

    // Unlock using another super admin helper or direct unlock endpoint before permission check
    let helper_admin = User::factory().with_role(ROLE_SUPER_ADMIN).create().await?;
    app.post(format!("/admin/users/{}/unlock", super_admin.id))
        .header("Referer", "/admin")
        .acting_as(&helper_admin)
        .await
        .assert_redirect_to("/admin");

    let unlocked_admin = User::find_or_fail(super_admin.id).await?;
    assert!(!unlocked_admin.is_locked());
    assert_eq!(unlocked_admin.failed_login_attempts, 0);

    // Test Spatie role_has_permissions enforcement via middleware
    let sa_role = Role::query()
        .filter(Role::name.eq(ROLE_SUPER_ADMIN))
        .first_or_fail()
        .await?;
    let maint_perm = Permission::query()
        .filter(Permission::name.eq("platform.maintenance"))
        .first_or_fail()
        .await?;

    app.post("/admin/rbac/permissions")
        .header("Referer", "/admin")
        .acting_as(&unlocked_admin)
        .json(json!({
            "role_id": sa_role.id,
            "permission_id": maint_perm.id,
            "granted": false,
        }))
        .await
        .assert_redirect_to("/admin");

    app.post("/admin/maintenance")
        .acting_as(&unlocked_admin)
        .form([("enabled", "true")])
        .await
        .assert_forbidden();

    app.post("/admin/rbac/permissions")
        .header("Referer", "/admin")
        .acting_as(&unlocked_admin)
        .json(json!({
            "role_id": sa_role.id,
            "permission_id": maint_perm.id,
            "granted": true,
        }))
        .await
        .assert_redirect_to("/admin");

    Ok(())
}

#[laravel::test]
async fn maintenance_mode_blocks_public_and_umkm_with_503_while_super_admin_bypasses(
    app: Application,
) -> laravel::Result<()> {
    let super_admin = User::factory().with_role(ROLE_SUPER_ADMIN).create().await?;
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    app.post("/admin/maintenance")
        .header("Referer", "/admin")
        .acting_as(&super_admin)
        .form([
            ("enabled", "true"),
            ("message", "Upgrade database & pajak PMK 37/2025 sedang berlangsung."),
        ])
        .await
        .assert_redirect_to("/admin");

    app.get("/")
        .await
        .assert_status(503)
        .assert_inertia()
        .component("Maintenance")
        .equals(
            "maintenance.message",
            "Upgrade database & pajak PMK 37/2025 sedang berlangsung.",
        );

    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_status(503)
        .assert_inertia()
        .component("Maintenance");

    app.get("/dashboard")
        .header("Accept", "application/json")
        .acting_as(&owner)
        .await
        .assert_status(503)
        .assert_json(json!({
            "maintenance": true,
            "message": "Upgrade database & pajak PMK 37/2025 sedang berlangsung.",
        }));

    app.get("/login").await.assert_ok();
    app.get("/admin/login").await.assert_ok();

    app.get("/admin")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Index")
        .equals("maintenance.enabled", true);

    app.get("/dashboard").acting_as(&super_admin).await.assert_ok();

    app.post("/admin/maintenance")
        .header("Referer", "/admin")
        .acting_as(&super_admin)
        .form([("enabled", "false")])
        .await
        .assert_redirect_to("/admin");

    app.get("/dashboard").acting_as(&owner).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn umkm_accounts_cannot_escalate_to_super_admin_or_switch_outside_sandbox(
    app: Application,
) -> laravel::Result<()> {
    let real_owner = User::factory().with_role(ROLE_OWNER).create().await?;

    app.patch("/sandbox/role")
        .acting_as(&real_owner)
        .form([("role", ROLE_SUPER_ADMIN)])
        .await
        .assert_forbidden();

    app.patch("/sandbox/role")
        .acting_as(&real_owner)
        .form([("role", ROLE_FINANCE_ADMIN)])
        .await
        .assert_forbidden();

    let refreshed = User::find_or_fail(real_owner.id).await?;
    assert_eq!(refreshed.role, ROLE_OWNER);

    let sandbox_user = User::factory().sandbox().with_role(ROLE_OWNER).create().await?;
    app.patch("/sandbox/role")
        .header("Referer", "/dashboard")
        .acting_as(&sandbox_user)
        .form([("role", ROLE_FINANCE_ADMIN)])
        .await
        .assert_redirect_to("/dashboard");

    let switched = User::find_or_fail(sandbox_user.id).await?;
    assert_eq!(switched.role, ROLE_FINANCE_ADMIN);

    app.post("/sandbox/enter")
        .form([("role", ROLE_SUPER_ADMIN)])
        .await
        .assert_forbidden();

    app.patch("/sandbox/role")
        .acting_as(&sandbox_user)
        .form([("role", ROLE_SUPER_ADMIN)])
        .await
        .assert_forbidden();

    assert!(
        User::query()
            .filter(User::email.eq("superadmin@nusawache.id"))
            .first()
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn super_admin_manages_user_roles_but_cannot_approve_merchant_hitl_gates(
    app: Application,
) -> laravel::Result<()> {
    let super_admin = User::factory().with_role(ROLE_SUPER_ADMIN).create().await?;
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    assert!(super_admin.can_approve_gate("GATE_A", 0.0).is_err());
    assert!(super_admin.can_approve_gate("GATE_C", 0.0).is_err());
    assert!(owner.can_approve_gate("GATE_C", 0.0).is_ok());

    app.patch(format!("/admin/users/{}/role", owner.id))
        .header("Referer", "/admin")
        .acting_as(&super_admin)
        .form([("role", ROLE_FINANCE_ADMIN)])
        .await
        .assert_redirect_to("/admin");

    let updated = User::find_or_fail(owner.id).await?;
    assert_eq!(updated.role, ROLE_FINANCE_ADMIN);

    app.patch(format!("/admin/users/{}/role", super_admin.id))
        .acting_as(&super_admin)
        .form([("role", ROLE_OWNER)])
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn super_admin_can_create_update_and_delete_user_accounts_with_spatie_sync(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;
    let non_admin = User::factory().with_role(ROLE_OWNER).create().await?;

    // Non-super-admin cannot create, update, or delete accounts
    app.post("/admin/users")
        .acting_as(&non_admin)
        .json(json!({
            "name": "Blocked User",
            "email": "blocked@toko.id",
            "password": "Password#2026",
            "role": ROLE_OWNER,
        }))
        .await
        .assert_forbidden();

    // Create new account via Super Admin CRUD with explicit SaaS plan_tier
    app.post("/admin/users")
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .json(json!({
            "name": "Sari Dewi",
            "email": "SARI@TokoBatik.id",
            "password": "Password#2026",
            "role": ROLE_OWNER,
            "plan_tier": "free",
            "entity_name": "Batik Sari Nusantara",
            "npwp16": "3273012345670009",
            "tax_status": "under_500m",
            "is_active": true,
        }))
        .await
        .assert_redirect_to("/admin/users");

    let created = User::query()
        .filter(User::email.eq("sari@tokobatik.id"))
        .first_or_fail()
        .await?;
    assert_eq!(created.name, "Sari Dewi");
    assert_eq!(created.role, ROLE_OWNER);
    assert_eq!(created.plan_tier, "free");
    assert_eq!(created.entity_name, "Batik Sari Nusantara");
    assert!(created.is_active);

    // Change SaaS plan_tier via inline dropdown endpoint PATCH /admin/users/{id}/plan
    app.patch(format!("/admin/users/{}/plan", created.id))
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .json(json!({ "plan_tier": "plus" }))
        .await
        .assert_redirect_to("/admin/users");
    assert_eq!(User::find_or_fail(created.id).await?.plan_tier, "plus");

    // Super Admin account cannot be switched to an UMKM SaaS plan
    app.patch(format!("/admin/users/{}/plan", super_admin.id))
        .acting_as(&super_admin)
        .json(json!({ "plan_tier": "free" }))
        .await
        .assert_status(422);

    // Update account profile, role, plan_tier, and password via PATCH /admin/users/{id}
    app.patch(format!("/admin/users/{}", created.id))
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .json(json!({
            "name": "Sari Dewi Utama",
            "email": "sari.utama@tokobatik.id",
            "password": "NewPassword#2026",
            "role": ROLE_OWNER,
            "plan_tier": "pro",
            "entity_name": "PT Batik Sari Utama",
            "npwp16": "3273012345679999",
            "tax_status": "pkp_over_500m",
            "is_active": true,
        }))
        .await
        .assert_redirect_to("/admin/users");

    let updated = User::find_or_fail(created.id).await?;
    assert_eq!(updated.name, "Sari Dewi Utama");
    assert_eq!(updated.email, "sari.utama@tokobatik.id");
    assert_eq!(updated.role, ROLE_OWNER);
    assert_eq!(updated.plan_tier, "pro");
    assert_eq!(updated.entity_name, "PT Batik Sari Utama");
    assert_eq!(updated.tax_status, "pkp_over_500m");

    let owner_role = Role::query().filter(Role::name.eq(ROLE_OWNER)).first_or_fail().await?;
    let updated_pivot = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(updated.id))
        .first_or_fail()
        .await?;
    assert_eq!(updated_pivot.role_id, owner_role.id);

    // Mismatched password confirmation is rejected on reset password
    app.patch(format!("/admin/users/{}/password", updated.id))
        .acting_as(&super_admin)
        .json(json!({
            "password": "ResetPassword#1",
            "password_confirmation": "ResetPassword#2",
            "unlock_account": true,
        }))
        .await
        .assert_status(422);

    // Reset password via dedicated Super Admin endpoint & verify login works with new password
    app.patch(format!("/admin/users/{}/password", updated.id))
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .json(json!({
            "password": "ResetPassword#2026",
            "password_confirmation": "ResetPassword#2026",
            "unlock_account": true,
        }))
        .await
        .assert_redirect_to("/admin/users");

    app.post("/logout").acting_as(&super_admin).await.assert_redirect();
    app.post("/login")
        .json(json!({
            "email": "sari.utama@tokobatik.id",
            "password": "ResetPassword#2026",
            "remember": false,
        }))
        .await
        .assert_redirect_to("/dashboard");

    // Super Admin cannot delete their own active account
    app.delete(format!("/admin/users/{}", super_admin.id))
        .acting_as(&super_admin)
        .await
        .assert_status(422);

    // Delete target account permanently via DELETE /admin/users/{id}
    app.delete(format!("/admin/users/{}", updated.id))
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/users");

    assert!(User::find(updated.id).await?.is_none());
    let remaining_pivots = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(updated.id))
        .count()
        .await?;
    assert_eq!(remaining_pivots, 0);

    Ok(())
}

#[laravel::test]
async fn super_admin_can_customize_per_user_spatie_features_and_reset_to_plan_defaults(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;

    let owner_one = User::factory().with_role(ROLE_OWNER).create().await?;
    let owner_two = User::factory().with_role(ROLE_OWNER).create().await?;
    let mut owner_one = owner_one;
    let mut owner_two = owner_two;
    laravel::model::update!(owner_one {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;
    laravel::model::update!(owner_two {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    // Non-super-admin cannot open /admin/features
    for non_admin_role in [ROLE_OWNER, ROLE_FINANCE_ADMIN, ROLE_WAREHOUSE_ADMIN, ROLE_ACCOUNTANT] {
        let user = User::factory().with_role(non_admin_role).create().await?;
        app.get("/admin/features").acting_as(&user).await.assert_forbidden();
    }

    // Super Admin can access /admin/features
    app.get("/admin/features")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Features")
        .has("users")
        .has("permissions")
        .equals("rbacSeeded", true);

    // Owner One on Free initially has all 14 Owner features in rolePermissions (for disabled Pro UI preview)
    // while active `permissions` excludes Plus/Pro until upgrade or Admin override
    app.get("/dashboard")
        .acting_as(&owner_one)
        .await
        .assert_ok()
        .assert_inertia()
        .satisfies("auth.rolePermissions", |perms: Vec<String>| {
            perms.iter().any(|p| p == "gate.approve_c") && perms.iter().any(|p| p == "tax.coretax")
        })
        .satisfies("auth.permissions", |perms: Vec<String>| {
            !perms.iter().any(|p| p == "market.price") && !perms.iter().any(|p| p == "team.manage")
        });

    app.post("/analytics/market-price")
        .acting_as(&owner_one)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    let market_perm = Permission::query()
        .filter(Permission::name.eq("market.price") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;
    let team_perm = Permission::query()
        .filter(Permission::name.eq("team.manage") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;
    let ingest_perm = Permission::query()
        .filter(Permission::name.eq("sales.ingest") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;
    let admin_perm = Permission::query()
        .filter(Permission::name.eq("platform.admin") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;

    // Guardrail: Super Admin cannot grant `platform.admin` to non-super-admin or deny it on self
    app.post("/admin/features/user")
        .acting_as(&super_admin)
        .json(json!({
            "user_id": owner_one.id,
            "permission_id": admin_perm.id,
            "mode": "allow",
        }))
        .await
        .assert_status(422);

    app.post("/admin/features/user")
        .acting_as(&super_admin)
        .json(json!({
            "user_id": super_admin.id,
            "permission_id": admin_perm.id,
            "mode": "deny",
        }))
        .await
        .assert_status(422);

    // Super Admin allows `market.price` and `team.manage` specifically for owner_one
    for perm_id in [market_perm.id, team_perm.id] {
        app.post("/admin/features/user")
            .header("Referer", "/admin/features")
            .acting_as(&super_admin)
            .json(json!({
                "user_id": owner_one.id,
                "permission_id": perm_id,
                "mode": "allow",
            }))
            .await
            .assert_redirect_to("/admin/features");
    }

    assert_eq!(
        ModelHasPermission::query()
            .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(owner_one.id))
            .count()
            .await?,
        2
    );

    app.get("/dashboard")
        .acting_as(&owner_one)
        .await
        .assert_ok()
        .assert_inertia()
        .satisfies("auth.userAllowedPermissions", |perms: Vec<String>| {
            perms.iter().any(|p| p == "market.price") && perms.iter().any(|p| p == "team.manage")
        })
        .satisfies("auth.permissions", |perms: Vec<String>| {
            perms.iter().any(|p| p == "market.price") && perms.iter().any(|p| p == "team.manage")
        });

    // Owner One can now access Pro market price & invite team, while Owner Two on Free remains blocked
    app.post("/analytics/market-price")
        .acting_as(&owner_one)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_ok();

    app.post("/audit/team")
        .from("/audit")
        .acting_as(&owner_one)
        .json(json!({
            "name": "Staf Khusus Free",
            "email": "staf-khusus-override@toko.id",
            "role": "warehouse_admin",
            "password": "Password#2026",
        }))
        .await
        .assert_redirect_back();

    app.post("/analytics/market-price")
        .acting_as(&owner_two)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    // Super Admin denies `sales.ingest` specifically for owner_one
    app.post("/admin/features/user")
        .header("Referer", "/admin/features")
        .acting_as(&super_admin)
        .json(json!({
            "user_id": owner_one.id,
            "permission_id": ingest_perm.id,
            "mode": "deny",
        }))
        .await
        .assert_redirect_to("/admin/features");

    app.post("/ingest/skus")
        .acting_as(&owner_one)
        .json(json!({
            "sku_code": "DENIED-SKU-1",
            "sku_name": "SKU Terblokir",
            "current_price_idr": 100000,
            "hpp_idr": 50000,
            "packaging_cost_idr": 2000,
            "target_margin_pct": 10.0,
        }))
        .await
        .assert_forbidden();

    app.get("/dashboard")
        .acting_as(&owner_one)
        .await
        .assert_ok()
        .assert_inertia()
        .satisfies("auth.userDeniedPermissions", |perms: Vec<String>| {
            perms.iter().any(|p| p == "sales.ingest")
        })
        .satisfies("auth.permissions", |perms: Vec<String>| {
            !perms.iter().any(|p| p == "sales.ingest")
        });

    // Owner Two still retains Free `sales.ingest`
    app.post("/ingest/skus")
        .from("/ingest")
        .acting_as(&owner_two)
        .json(json!({
            "sku_code": "FREE-SKU-OK",
            "sku_name": "SKU Paket Free",
            "current_price_idr": 100000,
            "hpp_idr": 50000,
            "packaging_cost_idr": 2000,
            "target_margin_pct": 10.0,
        }))
        .await
        .assert_redirect_back();

    // Reset Owner One back to Role & Plan defaults
    app.post(format!("/admin/features/user/{}/reset", owner_one.id))
        .header("Referer", "/admin/features")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/features");

    assert_eq!(
        ModelHasPermission::query()
            .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(owner_one.id))
            .count()
            .await?,
        0
    );

    // After reset: `sales.ingest` works again, `market.price` returns to 403 on Free
    app.post("/ingest/skus")
        .from("/ingest")
        .acting_as(&owner_one)
        .json(json!({
            "sku_code": "RESET-SKU-OK",
            "sku_name": "SKU Setelah Reset",
            "current_price_idr": 100000,
            "hpp_idr": 50000,
            "packaging_cost_idr": 2000,
            "target_margin_pct": 10.0,
        }))
        .await
        .assert_redirect_back();

    app.post("/analytics/market-price")
        .acting_as(&owner_one)
        .json(json!({ "query": "Kamis Batik Modern" }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn super_admin_subscriptions_monitoring_workspace_plan_sync_and_warehouse_override_work(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;

    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    update!(owner {
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    let mut warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;
    update!(warehouse {
        team_owner_id: Some(owner.id),
        plan_tier: PLAN_FREE.to_string(),
    })
    .await?;

    // Non-super-admin cannot access /admin/subscriptions
    app.get("/admin/subscriptions")
        .acting_as(&owner)
        .await
        .assert_forbidden();

    // 1. Warehouse cannot access market.price initially, but granting Spatie override unlocks it directly!
    app.post("/analytics/market-price")
        .acting_as(&warehouse)
        .json(json!({ "query": "Gamis Silk" }))
        .await
        .assert_forbidden();

    let market_perm = Permission::query()
        .filter(Permission::name.eq("market.price") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;

    app.post("/admin/features/user")
        .header("Referer", "/admin/features")
        .acting_as(&super_admin)
        .json(json!({
            "user_id": warehouse.id,
            "permission_id": market_perm.id,
            "mode": "allow",
        }))
        .await
        .assert_redirect_to("/admin/features");

    app.post("/analytics/market-price")
        .acting_as(&warehouse)
        .json(json!({ "query": "Gamis Silk" }))
        .await
        .assert_ok();

    // 2. Super Admin updating a team member's or owner's plan propagates to whole workspace
    app.patch(format!("/admin/users/{}/plan", warehouse.id))
        .header("Referer", "/admin/users")
        .acting_as(&super_admin)
        .json(json!({ "plan_tier": PLAN_PRO }))
        .await
        .assert_redirect_to("/admin/users");

    assert_eq!(User::find_or_fail(owner.id).await?.plan_tier, PLAN_PRO);
    assert_eq!(User::find_or_fail(warehouse.id).await?.plan_tier, PLAN_PRO);

    // 3. Super Admin /admin/subscriptions lists transactions and can sync / cancel orders
    let order_sync = format!("NW-ADMIN-SYNC-{}", owner.id);
    create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_sync,
        plan_tier: PLAN_PRO,
        billing_cycle: "monthly",
        gross_amount_idr: 349_000,
        status: "pending",
    })
    .await?;

    let order_cancel = format!("NW-ADMIN-CANCEL-{}", owner.id);
    create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_cancel,
        plan_tier: "plus",
        billing_cycle: "monthly",
        gross_amount_idr: 149_000,
        status: "pending",
    })
    .await?;

    app.get("/admin/subscriptions")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Subscriptions")
        .has("summary")
        .has("subscriptions");

    let _http = client::fake()
        .with(
            &format!("api.sandbox.midtrans.com/v2/{order_sync}/status"),
            json!({
                "transaction_status": "settlement",
                "fraud_status": "accept",
                "payment_type": "bank_transfer",
                "transaction_id": "mid-adm-1",
                "status_code": "200",
                "gross_amount": "349000.00",
            }),
        )
        .with(
            &format!("api.sandbox.midtrans.com/v2/{order_cancel}/status"),
            client::response().status(404).json(json!({ "status_code": "404" })),
        )
        .with(
            &format!("api.sandbox.midtrans.com/v2/{order_cancel}/cancel"),
            json!({ "status_code": "200", "transaction_status": "cancel" }),
        );

    app.patch(format!("/admin/subscriptions/{order_sync}/sync"))
        .header("Referer", "/admin/subscriptions")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/subscriptions");

    assert_eq!(
        SaasSubscription::query()
            .filter(SaasSubscription::order_code.eq(&order_sync))
            .first_or_fail()
            .await?
            .status,
        "paid"
    );

    app.post(format!("/admin/subscriptions/{order_cancel}/cancel"))
        .header("Referer", "/admin/subscriptions")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/subscriptions");

    assert_eq!(
        SaasSubscription::query()
            .filter(SaasSubscription::order_code.eq(&order_cancel))
            .first_or_fail()
            .await?
            .status,
        "canceled"
    );

    // 4. Super Admin can download receipt PDF for settled subscription and create/toggle SaaS vouchers
    let admin_receipt = app
        .get(format!("/billing/subscriptions/{order_sync}/receipt"))
        .acting_as(&super_admin)
        .await;
    admin_receipt.assert_ok();
    assert!(admin_receipt.text().starts_with("%PDF-1.4"));

    app.post("/admin/vouchers")
        .header("Referer", "/admin/subscriptions")
        .acting_as(&super_admin)
        .json(json!({
            "code": "ADMINPROMO15",
            "description": "Promo 15% Super Admin",
            "discount_percent": 15,
            "min_plan_tier": "plus",
            "max_uses": 50,
            "valid_days": 30,
        }))
        .await
        .assert_redirect_to("/admin/subscriptions");

    let created_voucher = SaasVoucher::query()
        .filter(SaasVoucher::code.eq("ADMINPROMO15"))
        .first_or_fail()
        .await?;
    assert!(created_voucher.active);

    app.patch(format!("/admin/vouchers/{}/toggle", created_voucher.id))
        .header("Referer", "/admin/subscriptions")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/subscriptions");
    assert!(!SaasVoucher::find_or_fail(created_voucher.id).await?.active);

    // 5. Explicit Spatie `allow` override unlocks Gate C and Store Rules for a trusted Finance Admin
    let mut finance = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    update!(finance {
        team_owner_id: Some(owner.id),
        plan_tier: PLAN_PRO.to_string(),
    })
    .await?;
    app::actions::sandbox::seed_sandbox_for_user(&owner, false).await?;

    let gate_c = ApprovalGate::query()
        .filter(ApprovalGate::user_id.eq(owner.id) & ApprovalGate::gate_code.eq("GATE_C"))
        .first_or_fail()
        .await?;

    // Without override -> blocked (403)
    app.post(format!("/approvals/{}/decide", gate_c.id))
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_forbidden();

    app.post("/approvals/rules")
        .acting_as(&finance)
        .json(json!({
            "rule_type": "max_price_increase_pct",
            "target_key": "ALL",
            "value_text": "7",
            "reason": "Butuh override ops.manage",
        }))
        .await
        .assert_forbidden();

    // Grant explicit `gate.approve_c` & `ops.manage` overrides via Super Admin
    let gate_c_perm = Permission::query()
        .filter(Permission::name.eq("gate.approve_c") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;
    let ops_perm = Permission::query()
        .filter(Permission::name.eq("ops.manage") & Permission::guard_name.eq("web"))
        .first_or_fail()
        .await?;

    for perm in [gate_c_perm, ops_perm] {
        app.post("/admin/features/user")
            .header("Referer", "/admin/features")
            .acting_as(&super_admin)
            .json(json!({
                "user_id": finance.id,
                "permission_id": perm.id,
                "mode": "allow",
            }))
            .await
            .assert_redirect_to("/admin/features");
    }

    app.post("/approvals/rules")
        .from("/approvals")
        .acting_as(&finance)
        .json(json!({
            "rule_type": "max_price_increase_pct",
            "target_key": "ALL",
            "value_text": "7",
            "reason": "Diizinkan via override Spatie Super Admin",
        }))
        .await
        .assert_redirect_back();

    app.post(format!("/approvals/{}/decide", gate_c.id))
        .from("/approvals")
        .acting_as(&finance)
        .json(json!({ "action": "approve" }))
        .await
        .assert_redirect_back();

    Ok(())
}

#[laravel::test]
async fn super_admin_settings_scheduled_maintenance_secret_bypass_and_server_config_work(
    app: Application,
) -> laravel::Result<()> {
    use app::actions::platform_settings::{format_epoch_input, get_maintenance_config};
    use laravel::http::client;

    app.seed(app::seeders::super_admin).await;
    let super_admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;
    let owner = User::factory().with_role(ROLE_OWNER).create().await?;

    // 1. Non-super-admin cannot access /admin/settings or server endpoints
    app.get("/admin/settings").acting_as(&owner).await.assert_forbidden();
    app.post("/admin/settings/website")
        .acting_as(&owner)
        .json(json!({
            "site_name": "Hack",
            "max_upload_mb": 10,
            "login_max_attempts": 5,
            "login_lockout_minutes": 15,
            "api_rate_limit_per_minute": 60,
            "timezone_display": "Asia/Jakarta",
            "log_retention_days": 90,
            "maintenance_retry_after_secs": 3600,
        }))
        .await
        .assert_forbidden();

    // 2. Super Admin visits /admin/settings -> auto-generates bypass secret visible only to Super Admin
    app.get("/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("SuperAdmin/Settings")
        .has("bypassSecret")
        .has("bypassPath")
        .has("siteSettings")
        .has("serverStatus");

    let initial_secret = get_maintenance_config().await.bypass_secret;
    assert!(!initial_secret.is_empty());

    // 3. Scheduled maintenance window: shows upcoming notice before start, auto-locks 503 during window, reopens after end
    app.freeze_second();
    let now_sec = laravel::now().timestamp().as_second();
    let start_local = format_epoch_input(Some(now_sec + 7200), "Asia/Jakarta");
    let end_local = format_epoch_input(Some(now_sec + 14400), "Asia/Jakarta");

    app.post("/admin/settings/maintenance")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "enabled": false,
            "auto_enable": true,
            "message": "Perbaikan terjadwal indeks MariaDB & Coretax.",
            "estimated_duration": "2 jam",
            "scheduled_start_local": start_local,
            "scheduled_end_local": end_local,
        }))
        .await
        .assert_redirect_to("/admin/settings");

    // Before scheduled start: site stays 200 OK and exposes upcoming notice (never bypass_secret!)
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("maintenanceMode.enabled", false)
        .equals("maintenanceMode.is_upcoming", true)
        .equals("maintenanceMode.estimated_duration", "2 jam");

    // Advance 2 hours -> auto-maintenance activates HTTP 503 automatically
    app.travel(2.hours());
    app.get("/")
        .await
        .assert_status(503)
        .assert_inertia()
        .component("Maintenance")
        .equals("maintenance.estimated_duration", "2 jam");

    app.get("/dashboard").acting_as(&owner).await.assert_status(503);

    // 4. Secret bypass URL allows visitor/tester to browse normally during 503; wrong secret returns 404
    app.get("/maintenance/bypass/wrong-secret-guess")
        .await
        .assert_not_found();

    let bypass_resp = app.get(format!("/maintenance/bypass/{initial_secret}")).await;
    bypass_resp.assert_redirect_to("/");
    bypass_resp.assert_cookie_present("nw_maintenance_bypass");

    app.get("/")
        .with_cookies_from(&bypass_resp)
        .await
        .assert_ok()
        .assert_header("x-nusawache-maintenance-bypass", "active");

    app.get("/dashboard")
        .acting_as(&owner)
        .with_cookies_from(&bypass_resp)
        .await
        .assert_ok();

    // Rotating the secret invalidates the previous bypass cookie immediately
    app.post("/admin/settings/maintenance/rotate-secret")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/settings");

    let rotated_secret = get_maintenance_config().await.bypass_secret;
    assert_ne!(rotated_secret, initial_secret);

    app.get("/").with_cookies_from(&bypass_resp).await.assert_status(503);

    let clear_resp = app.post("/maintenance/bypass/clear").await;
    clear_resp.assert_redirect_to("/");
    clear_resp.assert_cookie_expired("nw_maintenance_bypass");

    // Advance past scheduled end (+3 hours) -> automatically exits 503 back to online 200 OK
    app.travel(3.hours());
    app.get("/").await.assert_ok();

    // 5. Website & Server configuration enforces registration/sandbox toggles and survives cache flush
    app.post("/admin/settings/website")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .json(json!({
            "site_name": "Nusawache ID",
            "site_tagline": "Audit UMKM Terpadu",
            "support_email": "help@nusawache.web.id",
            "contact_whatsapp": "628123456789",
            "footer_copyright": "Nusawache 2026",
            "announcement_enabled": true,
            "announcement_text": "Pembaruan server selesai.",
            "registration_enabled": false,
            "sandbox_enabled": false,
            "google_oauth_enabled": false,
            "enforce_email_verification": true,
            "max_upload_mb": 2,
            "login_max_attempts": 4,
            "login_lockout_minutes": 10,
            "api_rate_limit_per_minute": 120,
            "timezone_display": "Asia/Makassar",
            "log_retention_days": 180,
            "maintenance_retry_after_secs": 1800,
        }))
        .await
        .assert_redirect_to("/admin/settings");

    // Registration, sandbox, and Google OAuth blocked cleanly when disabled
    app.post("/register")
        .json(json!({
            "name": "Blocked Reg",
            "email": "blocked-reg@toko.id",
            "password": "Password#2026",
            "entity_name": "Toko Tutup Daftar",
            "tax_id": "3273012345670099",
            "tax_status": "under_500m",
        }))
        .await
        .assert_forbidden();

    app.post("/sandbox/enter")
        .json(json!({ "role": "owner" }))
        .await
        .assert_forbidden();

    app.get("/auth/google/redirect").await.assert_forbidden();

    // Server actions: clear-cache preserves DB settings, prune-tokens & sync-saas succeed cleanly
    let _http = client::fake().with("api.resend.com/*", json!({ "id": "re_test_srv_sync" }));

    app.post("/admin/settings/server/clear-cache")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/settings");

    app.post("/register")
        .json(json!({
            "name": "Still Blocked",
            "email": "still-blocked@toko.id",
            "password": "Password#2026",
            "entity_name": "Toko Tutup",
            "tax_id": "3273012345670098",
            "tax_status": "under_500m",
        }))
        .await
        .assert_forbidden();

    app.post("/admin/settings/server/prune-tokens")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/settings");

    app.post("/admin/settings/server/sync-saas")
        .header("Referer", "/admin/settings")
        .acting_as(&super_admin)
        .await
        .assert_redirect_to("/admin/settings");

    Ok(())
}

#[laravel::test]
async fn admin_login_enforces_2fa_inertia_redacts_pii_and_owner_downgrade_syncs_staff(
    app: Application,
) -> laravel::Result<()> {
    app.seed(app::seeders::super_admin).await;
    let mut admin = User::query()
        .filter(User::email.eq("root@nusawache.id"))
        .first_or_fail()
        .await?;

    // Enable 2FA on the seeded Super Admin account and verify /admin/login redirects to /two-factor-challenge
    let secret = app::services::totp::generate_secret_base32()?;
    let encrypted = laravel::crypt::encrypt_string(&secret).expect("encrypt totp secret");
    laravel::model::update!(admin {
        two_factor_secret: Some(encrypted),
        two_factor_confirmed_at: Some(laravel::now()),
    })
    .await?;

    app.post("/admin/login")
        .json(json!({
            "email": "root@nusawache.id",
            "password": "SuperAdmin#2026",
            "remember": false,
        }))
        .await
        .assert_redirect_to("/two-factor-challenge");

    // Warehouse staff Inertia shared auth.user must not leak npwp16 or last_login_ip
    let mut owner = User::factory().with_role(ROLE_OWNER).create().await?;
    laravel::model::update!(owner {
        plan_tier: "pro".to_string(),
        npwp16: "3273012405910099".to_string(),
    })
    .await?;

    let mut warehouse = User::factory().with_role(ROLE_WAREHOUSE_ADMIN).create().await?;
    laravel::model::update!(warehouse {
        team_owner_id: Some(owner.id),
        plan_tier: "pro".to_string(),
        npwp16: "3273012405910099".to_string(),
        last_login_ip: Some("203.0.113.42".to_string()),
    })
    .await?;

    app.get("/dashboard")
        .acting_as(&warehouse)
        .await
        .assert_ok()
        .assert_inertia()
        .missing("auth.user.npwp16")
        .missing("auth.user.last_login_ip")
        .missing("auth.user.tax_status");

    // When Super Admin downgrades Owner from Pro to Free, invited finance_admin also loses Pro/Plus permissions
    let mut finance = User::factory().with_role(ROLE_FINANCE_ADMIN).create().await?;
    laravel::model::update!(finance {
        team_owner_id: Some(owner.id),
        plan_tier: "pro".to_string(),
    })
    .await?;
    assert!(app::models::user_has_permission(&finance, "market.price").await?);

    app.patch(format!("/admin/users/{}/plan", owner.id))
        .header("Referer", "/admin/users")
        .acting_as(&admin)
        .json(json!({ "plan_tier": "free" }))
        .await
        .assert_redirect_to("/admin/users");

    let refreshed_finance = User::find_or_fail(finance.id).await?;
    assert_eq!(refreshed_finance.plan_tier, "free");
    assert!(!app::models::user_has_permission(&refreshed_finance, "market.price").await?);
    assert!(!app::models::user_has_permission(&refreshed_finance, "gate.approve_b").await?);

    Ok(())
}
