use app::http::handlers::super_admin;
use app::models::{
    ModelHasRole, Permission, ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_OWNER, ROLE_SUPER_ADMIN, ROLE_WAREHOUSE_ADMIN,
    Role, RoleHasPermission, User,
};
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
    assert_eq!(Permission::query().count().await?, 11);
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
        .assert_redirect_to_route(super_admin::index, ());

    let seeded_super_admin = User::query()
        .filter(User::email.eq("superadmin@nusawache.id"))
        .first_or_fail()
        .await?;
    assert_eq!(seeded_super_admin.role, ROLE_SUPER_ADMIN);
    assert!(seeded_super_admin.is_sandbox);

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
