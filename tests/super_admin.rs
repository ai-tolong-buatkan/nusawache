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
