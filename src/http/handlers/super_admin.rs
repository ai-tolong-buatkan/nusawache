use std::collections::HashMap;

use laravel::auth::{Auth, Authenticated};
use laravel::db::{FromRow, col, table};
use laravel::hash::{self, Password};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::time::Timestamp;
use laravel::validation::{InvalidInput, ValidRequest};
use serde_json::json;

use crate::actions::sandbox as sandbox_actions;
use crate::config::services::{NusawacheIntegrations, SuperAdminConfig};
use crate::http::handlers::auth::{AuthSecurityOutcome, LoginInput, authenticate_with_security};
use crate::http::handlers::security::revoke_user_sessions;
use crate::http::middleware::{get_maintenance_state, set_maintenance_state};
use crate::models::{
    ApprovalGate, AuditLog, ModelHasRole, PLAN_FREE, PLAN_INTERNAL, PasswordResetToken, Permission, ROLE_OWNER,
    ROLE_SUPER_ADMIN, Role, RoleHasPermission, SettlementRow, Store, User, VALID_ROLES, VALID_SAAS_PLANS,
    default_permissions_for_role, sync_user_role_pivot,
};
use crate::services::audit;

#[laravel::input]
#[validate(authenticated)]
pub struct ToggleMaintenanceInput {
    pub enabled: bool,
    #[validate(max_length(500))]
    pub message: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUserRoleInput {
    #[validate(required, max_length(64))]
    pub role: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUserPlanInput {
    #[validate(required, max_length(24))]
    pub plan_tier: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ToggleUserStatusInput {
    pub is_active: bool,
    #[validate(max_length(255))]
    pub reason: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateRolePermissionInput {
    pub role_id: u64,
    pub permission_id: u64,
    pub granted: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreAdminUserInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(180))]
    pub email: String,
    #[validate(required, min_length(8), max_length(128))]
    pub password: Password,
    #[validate(required, max_length(64))]
    pub role: String,
    #[validate(max_length(24))]
    pub plan_tier: Option<String>,
    #[validate(max_length(160))]
    pub entity_name: Option<String>,
    #[validate(max_length(32))]
    pub npwp16: Option<String>,
    #[validate(max_length(32))]
    pub tax_status: Option<String>,
    pub is_active: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateAdminUserInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(180))]
    pub email: String,
    pub password: Option<String>,
    #[validate(required, max_length(64))]
    pub role: String,
    #[validate(max_length(24))]
    pub plan_tier: Option<String>,
    #[validate(max_length(160))]
    pub entity_name: Option<String>,
    #[validate(max_length(32))]
    pub npwp16: Option<String>,
    #[validate(max_length(32))]
    pub tax_status: Option<String>,
    pub is_active: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ResetAdminUserPasswordInput {
    #[validate(required, min_length(8), max_length(128))]
    pub password: Password,
    #[validate(required, min_length(8), max_length(128))]
    pub password_confirmation: Password,
    pub unlock_account: Option<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePermissionTierInput {
    #[validate(required, max_length(24))]
    pub min_tier: String,
}

fn ensure_super_admin(user: &User) -> laravel::Result<()> {
    if !user.is_super_admin() {
        return Err(laravel::abort_with(
            403,
            "Konsol Platform & Maintenance hanya dapat diakses oleh Super Admin (Pemilik Website).",
        ));
    }

    Ok(())
}

fn format_timestamp_wib(ts: Option<Timestamp>) -> Option<String> {
    ts.map(|instant| {
        instant
            .in_tz("Asia/Jakarta")
            .map(|dt| dt.format("%d %b %Y %H:%M WIB"))
            .unwrap_or_else(|_| instant.format("%d %b %Y %H:%M UTC"))
    })
}

pub async fn show_login() -> Page {
    let app_cfg = laravel::config();
    let seed_shortcut = if app_cfg.app.env.is_local() {
        let seed_cfg = app_cfg.section::<SuperAdminConfig>();
        Some(json!({
            "email": seed_cfg.email.trim(),
            "password": seed_cfg.password,
        }))
    } else {
        None
    };

    inertia::render(
        "Auth/AdminLogin",
        props! {
            seedShortcut => seed_shortcut,
        },
    )
}

pub async fn login(auth: Auth<User>, form: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let key = format!(
        "admin_login:{}|{}",
        form.email.to_lowercase(),
        form.request().ip_network()
    );
    rate_limit::attempt(&key, Limit::per_minute(5)).await??;

    match authenticate_with_security(&auth, form.request(), &form.email, &form.password, form.remember, true).await? {
        AuthSecurityOutcome::TwoFactorRequired => {
            return Ok(Redirect::to("/two-factor-challenge"));
        }
        AuthSecurityOutcome::LoggedIn(_) => {}
    }

    inertia::flash(
        "toast",
        "Sesi Super Admin terverifikasi. Keamanan akun & RBAC Spatie aktif.",
    )?;

    Ok(Redirect::intended(index, ()))
}

fn build_security_summary(user: &User) -> serde_json::Value {
    json!({
        "email": user.email,
        "lastLoginAt": format_timestamp_wib(user.last_login_at),
        "lastLoginIp": user.last_login_ip,
        "middlewareGuards": [
            "Authenticate + ensure_active_account",
            "require_super_admin (platform.admin)",
            "Spatie RBAC require_permission(...)",
            "5x Failed Login Lockout (15m)",
            "account_security_headers (no-store) + security_headers (SAMEORIGIN)",
        ],
    })
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let total_users = User::query().count().await?;
    let umkm_owners = User::query()
        .filter(User::role.eq(ROLE_OWNER) & User::is_sandbox.eq(false))
        .count()
        .await?;
    let sandbox_users = User::query().filter(User::is_sandbox.eq(true)).count().await?;
    let suspended_users = User::query().filter(User::is_active.eq(false)).count().await?;
    let total_stores = Store::query().count().await?;
    let total_orders = SettlementRow::query().count().await?;
    let pending_gates = ApprovalGate::query()
        .filter(ApprovalGate::status.eq("pending"))
        .count()
        .await?;
    let audit_entries = AuditLog::query().count().await?;
    let roles_count = Role::query().count().await?;
    let permissions_count = Permission::query().count().await?;
    let assignments_count = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User"))
        .count()
        .await?;

    let config = laravel::config();
    let integrations = config.section::<NusawacheIntegrations>();
    let maintenance = get_maintenance_state().await;

    Ok(inertia::render(
        "SuperAdmin/Index",
        props! {
            maintenance => maintenance,
            metrics => json!({
                "totalUsers": total_users,
                "umkmOwners": umkm_owners,
                "sandboxUsers": sandbox_users,
                "suspendedUsers": suspended_users,
                "totalStores": total_stores,
                "totalOrders": total_orders,
                "pendingGates": pending_gates,
                "auditEntries": audit_entries,
            }),
            rbacSummary => json!({
                "rolesCount": roles_count,
                "permissionsCount": permissions_count,
                "assignmentsCount": assignments_count,
            }),
            diagnostics => json!({
                "appName": config.app.name.clone(),
                "aiEngineMode": integrations.engine_mode(),
                "aiModelName": integrations.model_name(),
                "hasGeminiKey": integrations.has_gemini_key(),
                "hasTelegram": integrations.has_telegram(),
                "hasResend": integrations.has_resend(),
                "hasWebhook": integrations.has_webhook(),
            }),
            securitySummary => build_security_summary(&user),
        },
    ))
}

pub async fn users(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let all_users = User::query().order_by(User::id.asc()).limit(150).get().await?;
    let user_ids: Vec<u64> = all_users.iter().map(|u| u.id).collect();
    let (store_counts, order_counts) = if user_ids.is_empty() {
        (HashMap::new(), HashMap::new())
    } else {
        #[derive(FromRow)]
        struct UserCountRow {
            user_id: u64,
            cnt: i64,
        }
        let store_rows: Vec<UserCountRow> = table("stores")
            .select([col("user_id").into(), col("*").count().alias("cnt")])
            .filter(col("user_id").is_in(user_ids.clone()))
            .group_by([col("user_id")])
            .get()
            .await?;
        let order_rows: Vec<UserCountRow> = table("settlement_rows")
            .select([col("user_id").into(), col("*").count().alias("cnt")])
            .filter(col("user_id").is_in(user_ids))
            .group_by([col("user_id")])
            .get()
            .await?;
        let s_map = store_rows
            .into_iter()
            .map(|r| (r.user_id, r.cnt.max(0) as u64))
            .collect();
        let o_map = order_rows
            .into_iter()
            .map(|r| (r.user_id, r.cnt.max(0) as u64))
            .collect();
        (s_map, o_map)
    };
    let roles = Role::query().order_by(Role::id.asc()).get().await?;
    let permissions_catalog = Permission::query()
        .filter(Permission::guard_name.eq("web"))
        .order_by(Permission::id.asc())
        .get()
        .await?;
    let role_permissions = RoleHasPermission::query().get().await?;
    let model_roles = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User"))
        .get()
        .await?;

    let mut active_count = 0_usize;
    let mut suspended_count = 0_usize;
    let mut locked_count = 0_usize;
    let mut production_count = 0_usize;
    let mut sandbox_count = 0_usize;
    let mut free_count = 0_usize;
    let mut plus_count = 0_usize;
    let mut pro_count = 0_usize;
    let mut internal_count = 0_usize;

    let mut users_payload = Vec::with_capacity(all_users.len());
    for account in &all_users {
        let is_locked = account.is_locked();
        if account.is_active {
            active_count += 1;
        } else {
            suspended_count += 1;
        }
        if is_locked {
            locked_count += 1;
        }
        if account.is_sandbox {
            sandbox_count += 1;
        } else {
            production_count += 1;
        }

        let store_count = store_counts.get(&account.id).copied().unwrap_or(0);
        let order_count = order_counts.get(&account.id).copied().unwrap_or(0);
        let assigned_rbac_roles: Vec<&str> = model_roles
            .iter()
            .filter(|pivot| pivot.model_id == account.id)
            .filter_map(|pivot| {
                roles
                    .iter()
                    .find(|role| role.id == pivot.role_id)
                    .map(|role| role.name.as_str())
            })
            .collect();

        let account_permissions: Vec<String> = if roles.is_empty() {
            default_permissions_for_role(&account.role)
                .iter()
                .map(|perm| (*perm).to_string())
                .collect()
        } else {
            let role_ids: Vec<u64> = {
                let pivoted: Vec<u64> = model_roles
                    .iter()
                    .filter(|pivot| pivot.model_id == account.id)
                    .map(|pivot| pivot.role_id)
                    .collect();
                if !pivoted.is_empty() {
                    pivoted
                } else {
                    roles
                        .iter()
                        .find(|role| role.name == account.role)
                        .map(|role| vec![role.id])
                        .unwrap_or_default()
                }
            };
            let granted_ids: std::collections::HashSet<u64> = role_permissions
                .iter()
                .filter(|link| role_ids.contains(&link.role_id))
                .map(|link| link.permission_id)
                .collect();
            permissions_catalog
                .iter()
                .filter(|perm| granted_ids.contains(&perm.id))
                .map(|perm| perm.name.clone())
                .collect()
        };
        let access_tier = account.effective_plan_tier(&account_permissions);
        match access_tier {
            "internal" => internal_count += 1,
            "pro" => pro_count += 1,
            "plus" => plus_count += 1,
            _ => free_count += 1,
        }

        let effective_rank = crate::models::saas_tier_rank(access_tier);
        let active_permissions: Vec<String> = account_permissions
            .into_iter()
            .filter(|perm_name| {
                let perm_tier = permissions_catalog
                    .iter()
                    .find(|p| p.name == *perm_name)
                    .map(crate::models::effective_permission_min_tier)
                    .unwrap_or_else(|| crate::models::default_min_tier_for_permission(perm_name));
                effective_rank >= crate::models::saas_tier_rank(perm_tier)
            })
            .collect();

        users_payload.push(json!({
            "id": account.id,
            "name": account.name,
            "email": account.email,
            "role": account.role,
            "roleLabel": account.role_label(),
            "planTier": access_tier,
            "accessTier": access_tier,
            "permissionsCount": active_permissions.len(),
            "permissions": active_permissions,
            "entityName": account.entity_name,
            "npwp16": account.npwp16,
            "taxStatus": account.tax_status,
            "isSandbox": account.is_sandbox,
            "isActive": account.is_active,
            "suspendedReason": account.suspended_reason,
            "isLocked": is_locked,
            "failedLoginAttempts": account.failed_login_attempts,
            "lastLoginAt": format_timestamp_wib(account.last_login_at),
            "lastLoginIp": account.last_login_ip,
            "assignedRbacRoles": assigned_rbac_roles,
            "storeCount": store_count,
            "orderCount": order_count,
        }));
    }

    Ok(inertia::render(
        "SuperAdmin/Users",
        props! {
            summary => json!({
                "total": all_users.len(),
                "active": active_count,
                "suspended": suspended_count,
                "locked": locked_count,
                "production": production_count,
                "sandbox": sandbox_count,
                "free": free_count,
                "plus": plus_count,
                "pro": pro_count,
                "internal": internal_count,
            }),
            users => users_payload,
        },
    ))
}

pub async fn rbac(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let roles = Role::query().order_by(Role::id.asc()).get().await?;
    let permissions = Permission::query().order_by(Permission::id.asc()).get().await?;
    let role_permissions = RoleHasPermission::query().get().await?;
    let assignments_count = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User"))
        .count()
        .await?;

    let rbac_roles_payload: Vec<_> = roles
        .iter()
        .map(|role| {
            let perm_ids: Vec<u64> = role_permissions
                .iter()
                .filter(|link| link.role_id == role.id)
                .map(|link| link.permission_id)
                .collect();
            json!({
                "id": role.id,
                "name": role.name,
                "guardName": role.guard_name,
                "displayName": role.display_name,
                "description": role.description,
                "permissionIds": perm_ids,
            })
        })
        .collect();

    let rbac_permissions_payload: Vec<_> = permissions
        .iter()
        .map(|perm| {
            json!({
                "id": perm.id,
                "name": perm.name,
                "guardName": perm.guard_name,
                "groupName": perm.group_name,
                "description": perm.description,
                "minTier": crate::models::effective_permission_min_tier(perm),
            })
        })
        .collect();

    Ok(inertia::render(
        "SuperAdmin/Rbac",
        props! {
            rbacMatrix => json!({
                "roles": rbac_roles_payload,
                "permissions": rbac_permissions_payload,
                "modelRoleAssignmentsCount": assignments_count,
            }),
        },
    ))
}

pub async fn audits(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let audit_rows = AuditLog::query().order_by(AuditLog::id.desc()).limit(60).get().await?;
    let audits_payload: Vec<_> = audit_rows
        .iter()
        .map(|entry| {
            let sha_short: String = entry.payload_sha256.chars().take(12).collect();
            json!({
                "id": entry.id,
                "userId": entry.user_id,
                "actorType": entry.actor_type,
                "actorName": entry.actor_name,
                "category": entry.category,
                "action": entry.action,
                "entityRef": entry.entity_ref,
                "status": entry.status,
                "sha256Short": sha_short,
                "createdAt": format_timestamp_wib(Some(entry.created_at)),
            })
        })
        .collect();

    Ok(inertia::render(
        "SuperAdmin/Audits",
        props! {
            audits => audits_payload,
        },
    ))
}

pub async fn toggle_maintenance(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<ToggleMaintenanceInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let actor_identity = format!("{} ({})", user.name, user.email);
    let state = set_maintenance_state(input.enabled, input.message, Some(actor_identity)).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        if state.enabled {
            "MAINTENANCE_ON · Mode pemeliharaan website diaktifkan"
        } else {
            "MAINTENANCE_OFF · Website dibuka kembali untuk seluruh UMKM"
        },
        "PLATFORM-MAINTENANCE",
        &json!({
            "enabled": state.enabled,
            "message": state.message,
        }),
        if state.enabled { "Maintenance" } else { "Online" },
    )
    .await?;

    inertia::flash(
        "toast",
        if state.enabled {
            "Mode Maintenance diaktifkan. Pengguna UMKM melihat halaman 503 sementara Super Admin tetap memiliki akses penuh."
        } else {
            "Mode Maintenance dinonaktifkan. Seluruh layanan UMKM kembali online."
        },
    )?;

    Ok(Redirect::back())
}

pub async fn update_user_role(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
    Valid(input): Valid<UpdateUserRoleInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let next_role = input.role.trim().to_lowercase();
    if !VALID_ROLES.contains(&next_role.as_str()) {
        return Err(laravel::abort_with(422, "Peran RBAC tidak valid."));
    }

    let mut target = User::find(target_id).await?.or_abort(404)?;
    if target.id == user.id && next_role != ROLE_SUPER_ADMIN {
        return Err(laravel::abort_with(
            422,
            "Anda tidak dapat menurunkan peran akun Super Admin yang sedang aktif digunakan.",
        ));
    }

    let previous_role = target.role.clone();
    update!(target { role: next_role }).await?;
    sync_user_role_pivot(target.id, &target.role).await?;

    let action_desc = format!(
        "ROLE_UPDATE · Ubah peran {} ({}) dari {} ke {}",
        target.name,
        target.email,
        previous_role,
        target.role_label()
    );
    let entity_ref = format!("USER-{}", target.id);
    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &action_desc,
        &entity_ref,
        &json!({
            "target_user_id": target.id,
            "previous_role": previous_role,
            "next_role": target.role,
        }),
        "Diperbarui",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Peran akun {} diperbarui menjadi {} (tersinkron ke RBAC Spatie).",
            target.name,
            target.role_label()
        ),
    )?;

    Ok(Redirect::back())
}

fn resolve_plan_tier_for_role(role: &str, requested: Option<&str>) -> laravel::Result<String> {
    if role == ROLE_SUPER_ADMIN {
        return Ok(PLAN_INTERNAL.to_string());
    }
    if let Some(raw) = requested.map(str::trim).filter(|val| !val.is_empty()) {
        let normalized = raw.to_lowercase();
        if !VALID_SAAS_PLANS.contains(&normalized.as_str()) {
            return Err(InvalidInput::new()
                .with("plan_tier", "Pilih paket SaaS yang valid: Free, Plus, atau Pro.")
                .into());
        }
        return Ok(normalized);
    }
    Ok(PLAN_FREE.to_string())
}

pub async fn update_user_plan(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
    Valid(input): Valid<UpdateUserPlanInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut target = User::find(target_id).await?.or_abort(404)?;
    if target.is_super_admin() {
        return Err(laravel::abort_with(
            422,
            "Akun Super Admin menggunakan akses Internal platform dan tidak memakai paket SaaS UMKM.",
        ));
    }

    let next_plan = input.plan_tier.trim().to_lowercase();
    if !VALID_SAAS_PLANS.contains(&next_plan.as_str()) {
        return Err(laravel::abort_with(
            422,
            "Paket SaaS tidak valid. Pilih Free, Plus, atau Pro.",
        ));
    }

    let previous_plan = if target.plan_tier.trim().is_empty() {
        "default".to_string()
    } else {
        target.plan_tier.clone()
    };
    update!(target {
        plan_tier: next_plan.clone(),
    })
    .await?;

    if target.team_owner_id.is_none() && !target.is_super_admin() {
        crate::actions::billing::activate_plan_for_workspace(target.id, &next_plan).await?;
    }

    let plan_label = User::plan_tier_label(&next_plan);
    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "USER_PLAN_UPDATE · Ubah paket SaaS {} ({}) menjadi {}",
            target.name, target.email, plan_label
        ),
        &format!("USER-{}", target.id),
        &json!({
            "target_user_id": target.id,
            "previous_plan": previous_plan,
            "next_plan": next_plan,
        }),
        plan_label,
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Paket SaaS akun {} diperbarui menjadi {}.", target.name, plan_label),
    )?;

    Ok(Redirect::back())
}

pub async fn store_user(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreAdminUserInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let role = input.role.trim().to_lowercase();
    if !VALID_ROLES.contains(&role.as_str()) {
        return Err(InvalidInput::new().with("role", "Peran RBAC tidak valid.").into());
    }

    let email = input.email.trim().to_lowercase();
    if User::query().filter(User::email.eq(&email)).first().await?.is_some() {
        return Err(InvalidInput::new()
            .with("email", "Email tersebut sudah terdaftar pada akun lain.")
            .into());
    }

    let default_entity = if role == ROLE_SUPER_ADMIN {
        "Nusawache Platform"
    } else {
        "Entitas UMKM"
    };
    let entity_name = input
        .entity_name
        .as_deref()
        .map(str::trim)
        .filter(|val| !val.is_empty())
        .unwrap_or(default_entity);
    let npwp16 = input.npwp16.as_deref().map(str::trim).unwrap_or("");
    let tax_status = match input.tax_status.as_deref().map(str::trim) {
        Some("pkp_over_500m") => "pkp_over_500m",
        _ => "under_500m",
    };
    let is_active = input.is_active.unwrap_or(true);
    let plan_tier = resolve_plan_tier_for_role(&role, input.plan_tier.as_deref())?;

    let created = create!(User {
        name: input.name.trim(),
        email: &email,
        email_verified_at: laravel::now(),
        password: &input.password,
        role: &role,
        plan_tier: &plan_tier,
        entity_name,
        npwp16,
        tax_status,
        has_exemption_letter: tax_status == "under_500m",
        is_sandbox: false,
        is_active,
        failed_login_attempts: 0,
    })
    .await?;

    sync_user_role_pivot(created.id, &created.role).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "USER_CREATED · Tambah akun {} ({}) sebagai {}",
            created.name,
            created.email,
            created.role_label()
        ),
        &format!("USER-{}", created.id),
        &json!({
            "created_user_id": created.id,
            "email": created.email,
            "role": created.role,
            "entity_name": created.entity_name,
        }),
        "Dibuat",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Akun {} ({}) berhasil ditambahkan sebagai {}.",
            created.name,
            created.email,
            created.role_label()
        ),
    )?;

    Ok(Redirect::back())
}

pub async fn update_user(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
    Valid(input): Valid<UpdateAdminUserInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut target = User::find(target_id).await?.or_abort(404)?;

    let next_role = input.role.trim().to_lowercase();
    if !VALID_ROLES.contains(&next_role.as_str()) {
        return Err(InvalidInput::new().with("role", "Peran RBAC tidak valid.").into());
    }
    if target.id == user.id && next_role != ROLE_SUPER_ADMIN {
        return Err(InvalidInput::new()
            .with(
                "role",
                "Anda tidak dapat menurunkan peran akun Super Admin yang sedang aktif digunakan.",
            )
            .into());
    }
    if target.id == user.id && input.is_active == Some(false) {
        return Err(laravel::abort_with(
            422,
            "Anda tidak dapat menonaktifkan akun Super Admin yang sedang Anda gunakan.",
        ));
    }

    let next_email = input.email.trim().to_lowercase();
    if let Some(conflict) = User::query().filter(User::email.eq(&next_email)).first().await?
        && conflict.id != target.id
    {
        return Err(InvalidInput::new()
            .with("email", "Email tersebut sudah digunakan oleh akun lain.")
            .into());
    }

    let next_entity = input
        .entity_name
        .as_deref()
        .map(str::trim)
        .filter(|val| !val.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| target.entity_name.clone());
    let next_npwp = input
        .npwp16
        .as_deref()
        .map(str::trim)
        .map(ToString::to_string)
        .unwrap_or_else(|| target.npwp16.clone());
    let next_tax_status = match input.tax_status.as_deref().map(str::trim) {
        Some("pkp_over_500m") => "pkp_over_500m".to_string(),
        Some("under_500m") => "under_500m".to_string(),
        _ => target.tax_status.clone(),
    };
    let next_active = input.is_active.unwrap_or(target.is_active);
    let next_plan = if next_role == ROLE_SUPER_ADMIN {
        PLAN_INTERNAL.to_string()
    } else if let Some(requested_plan) = input.plan_tier.as_deref().map(str::trim).filter(|p| !p.is_empty()) {
        resolve_plan_tier_for_role(&next_role, Some(requested_plan))?
    } else if VALID_SAAS_PLANS.contains(&target.plan_tier.trim()) {
        target.plan_tier.trim().to_string()
    } else {
        resolve_plan_tier_for_role(&next_role, None)?
    };
    let next_suspended_reason = if next_active {
        None
    } else {
        Some(
            target
                .suspended_reason
                .clone()
                .unwrap_or_else(|| "Dinonaktifkan oleh Super Admin.".to_string()),
        )
    };

    let mut password_changed = false;
    if let Some(raw_pw) = input.password.as_deref().map(str::trim).filter(|pw| !pw.is_empty()) {
        if raw_pw.len() < 8 {
            return Err(InvalidInput::new()
                .with("password", "Kata sandi baru minimal 8 karakter.")
                .into());
        }
        password_changed = true;
        let new_hash = hash::make(raw_pw).await?;
        update!(target {
            name: input.name.trim().to_string(),
            email: next_email,
            password: Some(new_hash),
            remember_token: None::<laravel::auth::RememberToken>,
            role: next_role,
            plan_tier: next_plan,
            entity_name: next_entity,
            npwp16: next_npwp,
            tax_status: next_tax_status.clone(),
            has_exemption_letter: next_tax_status == "under_500m",
            is_active: next_active,
            suspended_reason: next_suspended_reason,
        })
        .await?;
    } else if !next_active {
        update!(target {
            name: input.name.trim().to_string(),
            email: next_email,
            remember_token: None::<laravel::auth::RememberToken>,
            role: next_role,
            plan_tier: next_plan,
            entity_name: next_entity,
            npwp16: next_npwp,
            tax_status: next_tax_status.clone(),
            has_exemption_letter: next_tax_status == "under_500m",
            is_active: next_active,
            suspended_reason: next_suspended_reason,
        })
        .await?;
    } else {
        update!(target {
            name: input.name.trim().to_string(),
            email: next_email,
            role: next_role,
            plan_tier: next_plan,
            entity_name: next_entity,
            npwp16: next_npwp,
            tax_status: next_tax_status.clone(),
            has_exemption_letter: next_tax_status == "under_500m",
            is_active: next_active,
            suspended_reason: next_suspended_reason,
        })
        .await?;
    }

    if password_changed || !next_active {
        revoke_user_sessions(target.id).await;
    }

    if target.team_owner_id.is_none() && !target.is_super_admin() {
        crate::actions::billing::activate_plan_for_workspace(target.id, &target.plan_tier).await?;
    }

    sync_user_role_pivot(target.id, &target.role).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "USER_UPDATED · Perbarui data akun {} ({}) · {}",
            target.name,
            target.email,
            target.role_label()
        ),
        &format!("USER-{}", target.id),
        &json!({
            "target_user_id": target.id,
            "email": target.email,
            "role": target.role,
            "entity_name": target.entity_name,
            "is_active": target.is_active,
        }),
        "Diperbarui",
    )
    .await?;

    inertia::flash("toast", format!("Data akun {} berhasil diperbarui.", target.name))?;

    Ok(Redirect::back())
}

pub async fn destroy_user(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let target = User::find(target_id).await?.or_abort(404)?;
    if target.id == user.id {
        return Err(laravel::abort_with(
            422,
            "Anda tidak dapat menghapus akun Super Admin yang sedang Anda gunakan.",
        ));
    }

    let deleted_name = target.name.clone();
    let deleted_email = target.email.clone();
    let deleted_role = target.role.clone();

    let target_id_for_tx = target.id;
    let deleted_member_ids = laravel::db::transaction(async move |_tx| {
        let team_members = User::query()
            .filter(User::team_owner_id.eq(target_id_for_tx))
            .get()
            .await?;
        let member_ids: Vec<u64> = team_members.iter().map(|m| m.id).collect();
        for member_id in &member_ids {
            ModelHasRole::query()
                .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(*member_id))
                .delete()
                .await?;
        }
        if !member_ids.is_empty() {
            User::query()
                .filter(User::team_owner_id.eq(target_id_for_tx))
                .delete()
                .await?;
        }

        ModelHasRole::query()
            .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(target_id_for_tx))
            .delete()
            .await?;

        User::query().filter(User::id.eq(target_id_for_tx)).delete().await?;
        Ok(member_ids)
    })
    .await?;

    for member_id in &deleted_member_ids {
        revoke_user_sessions(*member_id).await;
    }
    revoke_user_sessions(target.id).await;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "security",
        &format!("USER_DELETED · Hapus permanen akun {deleted_name} ({deleted_email})"),
        &format!("USER-{target_id}"),
        &json!({
            "deleted_user_id": target_id,
            "email": deleted_email,
            "role": deleted_role,
        }),
        "Dihapus",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Akun {deleted_name} ({deleted_email}) telah dihapus permanen."),
    )?;

    Ok(Redirect::back())
}

pub async fn reset_user_password(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
    Valid(input): Valid<ResetAdminUserPasswordInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    if input.password.as_str() != input.password_confirmation.as_str() {
        return Err(InvalidInput::new()
            .with("password_confirmation", "Konfirmasi kata sandi baru tidak cocok.")
            .into());
    }

    let mut target = User::find(target_id).await?.or_abort(404)?;
    let new_hash = hash::make(input.password.as_str()).await?;
    let unlock = input.unlock_account.unwrap_or(true);

    if unlock {
        update!(target {
            password: Some(new_hash),
            remember_token: None::<laravel::auth::RememberToken>,
            failed_login_attempts: 0,
            locked_until: None::<Timestamp>,
        })
        .await?;
    } else {
        update!(target {
            password: Some(new_hash),
            remember_token: None::<laravel::auth::RememberToken>,
        })
        .await?;
    }

    revoke_user_sessions(target.id).await;
    PasswordResetToken::query()
        .filter(PasswordResetToken::user_id.eq(target.id))
        .delete()
        .await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "security",
        &format!(
            "USER_PASSWORD_RESET · Reset kata sandi akun {} ({})",
            target.name, target.email
        ),
        &format!("USER-{}", target.id),
        &json!({
            "target_user_id": target.id,
            "email": target.email,
            "unlocked": unlock,
        }),
        "Direset",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Kata sandi akun {} ({}) berhasil direset.", target.name, target.email),
    )?;

    Ok(Redirect::back())
}

pub async fn toggle_user_status(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
    Valid(input): Valid<ToggleUserStatusInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut target = User::find(target_id).await?.or_abort(404)?;
    if target.id == user.id && !input.is_active {
        return Err(laravel::abort_with(
            422,
            "Anda tidak dapat menonaktifkan akun Super Admin yang sedang Anda gunakan.",
        ));
    }

    let reason = input
        .reason
        .as_deref()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(ToString::to_string);

    if input.is_active {
        update!(target {
            is_active: true,
            suspended_reason: None::<String>,
            failed_login_attempts: 0,
            locked_until: None::<Timestamp>,
        })
        .await?;
    } else {
        let final_reason = reason.unwrap_or_else(|| "Dinonaktifkan sementara oleh Super Admin platform.".to_string());
        update!(target {
            is_active: false,
            suspended_reason: Some(final_reason),
            remember_token: None::<laravel::auth::RememberToken>,
        })
        .await?;
        revoke_user_sessions(target.id).await;
    }

    let entity_ref = format!("USER-{}", target.id);
    let action_desc = if target.is_active {
        format!("USER_ACTIVATED · Akun {} diaktifkan kembali", target.email)
    } else {
        format!("USER_SUSPENDED · Akun {} dinonaktifkan sementara", target.email)
    };
    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "security",
        &action_desc,
        &entity_ref,
        &json!({
            "target_user_id": target.id,
            "is_active": target.is_active,
            "suspended_reason": target.suspended_reason,
        }),
        if target.is_active { "Aktif" } else { "Nonaktif" },
    )
    .await?;

    inertia::flash(
        "toast",
        if target.is_active {
            format!("Akun {} kembali diaktifkan.", target.email)
        } else {
            format!(
                "Akun {} dinonaktifkan. Middleware akan memblokir sesi aktifnya.",
                target.email
            )
        },
    )?;

    Ok(Redirect::back())
}

pub async fn unlock_user(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut target = User::find(target_id).await?.or_abort(404)?;
    update!(target {
        failed_login_attempts: 0,
        locked_until: None::<Timestamp>,
    })
    .await?;

    let entity_ref = format!("USER-{}", target.id);
    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "security",
        &format!("USER_UNLOCKED · Kunci lockout akun {} dibuka", target.email),
        &entity_ref,
        &json!({ "target_user_id": target.id }),
        "Terbuka",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Kunci keamanan login untuk {} telah dibuka.", target.email),
    )?;

    Ok(Redirect::back())
}

pub async fn update_role_permission(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateRolePermissionInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let role = Role::find(input.role_id).await?.or_abort(404)?;
    let perm = Permission::find(input.permission_id).await?.or_abort(404)?;

    if role.name == ROLE_SUPER_ADMIN
        && !input.granted
        && matches!(
            perm.name.as_str(),
            "platform.admin" | "platform.rbac.manage" | "platform.users.manage"
        )
    {
        return Err(laravel::abort_with(
            422,
            "Izin inti kontrol platform pada Super Admin tidak dapat dicabut.",
        ));
    }

    crate::models::set_role_permission(role.id, perm.id, input.granted).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "RBAC_MATRIX · {} izin {} untuk peran {}",
            if input.granted { "Berikan" } else { "Cabut" },
            perm.name,
            role.name
        ),
        &format!("ROLE-{}", role.id),
        &json!({
            "role": role.name,
            "permission": perm.name,
            "granted": input.granted,
        }),
        if input.granted { "Granted" } else { "Revoked" },
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Izin `{}` pada peran {} berhasil {}.",
            perm.name,
            role.display_name,
            if input.granted { "diaktifkan" } else { "dicabut" }
        ),
    )?;

    Ok(Redirect::back())
}

pub async fn update_permission_tier(
    Authenticated(user): Authenticated<User>,
    Params(permission_id): Params<u64>,
    Valid(input): Valid<UpdatePermissionTierInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut perm = Permission::find(permission_id).await?.or_abort(404)?;
    if perm.name.starts_with("platform.") {
        return Err(laravel::abort_with(
            422,
            "Izin platform Super Admin selalu berstatus Internal dan tidak dapat dipindah ke paket UMKM.",
        ));
    }

    let next_tier = input.min_tier.trim().to_ascii_lowercase();
    if !VALID_SAAS_PLANS.contains(&next_tier.as_str()) {
        return Err(laravel::abort_with(
            422,
            "Pilih paket SaaS yang valid: Free, Plus, atau Pro.",
        ));
    }

    let previous_tier = crate::models::effective_permission_min_tier(&perm).to_string();
    update!(perm {
        min_tier: next_tier.clone(),
    })
    .await?;
    crate::models::invalidate_permission_tier_cache().await;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "RBAC_TIER_UPDATE · Paket izin {} diubah: {} -> {}",
            perm.name,
            User::plan_tier_label(&previous_tier),
            User::plan_tier_label(&next_tier)
        ),
        &format!("PERM-{}", perm.id),
        &json!({
            "permission": perm.name,
            "previous_tier": previous_tier,
            "next_tier": next_tier,
        }),
        User::plan_tier_label(&next_tier),
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Izin Spatie `{}` sekarang tersedia mulai paket {}.",
            perm.name,
            User::plan_tier_label(&next_tier)
        ),
    )?;

    Ok(Redirect::back())
}

pub async fn seed_rbac(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    crate::seeders::rbac().await?;
    crate::models::invalidate_permission_tier_cache().await;
    sync_user_role_pivot(user.id, &user.role).await?;

    inertia::flash(
        "toast",
        "Fondasi tabel Roles & Permissions (Spatie RBAC) berhasil disinkronkan.",
    )?;

    Ok(Redirect::back())
}

pub async fn seed_sandbox(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut merchant = User::first_or_create(
        User::email.eq("keuangan@fesyen-nusantara.id"),
        create!(User {
            name: "Muhammad Fikri Haikal",
            email_verified_at: laravel::now(),
            password: "password123",
            role: ROLE_OWNER,
            entity_name: "Toko Fesyen Nusantara",
            npwp16: "3273012405910004",
            tax_status: "under_500m",
            has_exemption_letter: true,
            is_sandbox: true,
            is_active: true,
            failed_login_attempts: 0,
            ..
        }),
    )
    .await?;

    if !merchant.is_sandbox || !merchant.is_active {
        update!(merchant {
            is_sandbox: true,
            is_active: true,
        })
        .await?;
    }

    sync_user_role_pivot(merchant.id, &merchant.role).await?;
    sandbox_actions::seed_sandbox_for_user(&merchant, true).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        "SANDBOX_RESEED · Dataset Judge Sandbox 450 order disemai ulang oleh Super Admin",
        "SANDBOX-450",
        &json!({ "target_user_id": merchant.id }),
        "Sukses",
    )
    .await?;

    inertia::flash(
        "toast",
        "Dataset Judge Sandbox (450 order Toko Fesyen Nusantara) berhasil disemai ulang.",
    )?;

    Ok(Redirect::back())
}
