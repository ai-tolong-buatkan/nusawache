use std::collections::HashMap;

use laravel::auth::{Auth, Authenticated};
use laravel::db::{FromRow, col, table};
use laravel::hash::{self, Password};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::time::{Timestamp, ToSpan};
use laravel::validation::{InvalidInput, ValidRequest};
use serde_json::json;

use crate::actions::billing::{self as billing_actions, PaymentUpdate};
use crate::actions::platform_settings::{
    SiteServerSettings, ensure_maintenance_bypass_secret, get_maintenance_config, get_site_server_settings,
    parse_local_datetime_to_epoch, refresh_settings_cache, rotate_maintenance_bypass_secret, save_maintenance_config,
    save_site_server_settings,
};
use crate::actions::sandbox as sandbox_actions;
use crate::config::services::{MidtransConfig, NusawacheIntegrations, SuperAdminConfig};
use crate::http::handlers::auth::{AuthSecurityOutcome, LoginInput, authenticate_with_security};
use crate::http::handlers::security::revoke_user_sessions;
use crate::http::middleware::{get_maintenance_state, set_maintenance_state};
use crate::models::{
    ApprovalGate, AuditLog, EmailVerificationToken, ModelHasPermission, ModelHasRole, PLAN_FREE, PLAN_INTERNAL,
    PasswordResetToken, Permission, ROLE_OWNER, ROLE_SUPER_ADMIN, Role, RoleHasPermission, SaasSubscription,
    SaasVoucher, SettlementRow, Store, User, VALID_ROLES, VALID_SAAS_PLANS, default_permissions_for_role,
    sync_user_role_pivot,
};
use crate::services::audit;
use crate::services::crypto::format_idr;
use crate::services::midtrans;

#[laravel::input]
#[validate(authenticated)]
pub struct ToggleMaintenanceInput {
    pub enabled: bool,
    #[validate(max_length(500))]
    pub message: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateMaintenanceSettingsInput {
    pub enabled: bool,
    #[serde(default)]
    pub auto_enable: bool,
    #[validate(max_length(500))]
    pub message: Option<String>,
    #[validate(max_length(64))]
    pub estimated_duration: Option<String>,
    #[validate(max_length(32))]
    pub scheduled_start_local: Option<String>,
    #[validate(max_length(32))]
    pub scheduled_end_local: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateWebsiteServerInput {
    #[validate(required, max_length(64))]
    pub site_name: String,
    #[validate(max_length(120))]
    pub site_tagline: Option<String>,
    #[validate(max_length(160))]
    pub support_email: Option<String>,
    #[validate(max_length(32))]
    pub contact_whatsapp: Option<String>,
    #[validate(max_length(200))]
    pub footer_copyright: Option<String>,
    #[serde(default)]
    pub announcement_enabled: bool,
    #[validate(max_length(300))]
    pub announcement_text: Option<String>,
    #[serde(default)]
    pub registration_enabled: bool,
    #[serde(default)]
    pub sandbox_enabled: bool,
    #[serde(default)]
    pub google_oauth_enabled: bool,
    #[serde(default)]
    pub enforce_email_verification: bool,
    pub max_upload_mb: i32,
    pub login_max_attempts: i32,
    pub login_lockout_minutes: i32,
    pub api_rate_limit_per_minute: i32,
    #[validate(max_length(32))]
    pub timezone_display: String,
    pub log_retention_days: i32,
    pub maintenance_retry_after_secs: i32,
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

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUserFeatureInput {
    pub user_id: u64,
    pub permission_id: u64,
    #[validate(required, max_length(16))]
    pub mode: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreVoucherInput {
    #[validate(required, min_length(3), max_length(40))]
    pub code: String,
    #[validate(required, max_length(180))]
    pub description: String,
    pub discount_percent: Option<i32>,
    pub discount_amount_idr: Option<i64>,
    pub min_plan_tier: Option<String>,
    pub max_uses: Option<i32>,
    pub valid_days: Option<i64>,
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
    let owner_ids: Vec<u64> = {
        let mut set = std::collections::HashSet::new();
        for u in &all_users {
            set.insert(u.owner_id());
        }
        set.into_iter().collect()
    };
    let (store_counts, order_counts) = if owner_ids.is_empty() {
        (HashMap::new(), HashMap::new())
    } else {
        #[derive(FromRow)]
        struct UserCountRow {
            user_id: u64,
            cnt: i64,
        }
        let store_rows: Vec<UserCountRow> = table("stores")
            .select([col("user_id").into(), col("*").count().alias("cnt")])
            .filter(col("user_id").is_in(owner_ids.clone()))
            .group_by([col("user_id")])
            .get()
            .await?;
        let order_rows: Vec<UserCountRow> = table("settlement_rows")
            .select([col("user_id").into(), col("*").count().alias("cnt")])
            .filter(col("user_id").is_in(owner_ids))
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
    let model_permissions = ModelHasPermission::query()
        .filter(ModelHasPermission::model_type.eq("User"))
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

    let total_users_count = all_users.len();
    let mut users_payload = Vec::with_capacity(total_users_count);
    for mut account in all_users {
        if account.is_paid_plan_expired() {
            let _ = billing_actions::downgrade_expired_workspace(account.owner_id()).await?;
            if let Some(refreshed) = User::find(account.id).await? {
                account = refreshed;
            }
        }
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

        let store_count = store_counts.get(&account.owner_id()).copied().unwrap_or(0);
        let order_count = order_counts.get(&account.owner_id()).copied().unwrap_or(0);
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
        let access_tier = if account.team_owner_id.is_some() {
            crate::models::resolve_workspace_plan_tier(&account).await?
        } else {
            account.effective_plan_tier(&account_permissions)
        };
        match access_tier {
            "internal" => internal_count += 1,
            "pro" => pro_count += 1,
            "plus" => plus_count += 1,
            _ => free_count += 1,
        }

        let effective_rank = crate::models::saas_tier_rank(access_tier);
        let user_overrides: std::collections::HashMap<u64, &str> = model_permissions
            .iter()
            .filter(|ov| ov.model_id == account.id)
            .map(|ov| (ov.permission_id, ov.effect.as_str()))
            .collect();
        let role_perm_set: std::collections::HashSet<String> = account_permissions.iter().cloned().collect();
        let mut active_permissions = Vec::new();
        let mut override_count = 0usize;

        for perm in &permissions_catalog {
            if perm.name.starts_with("platform.") && !account.is_super_admin() {
                continue;
            }
            match user_overrides.get(&perm.id).copied() {
                Some("deny") => {
                    override_count += 1;
                }
                Some("allow") => {
                    override_count += 1;
                    active_permissions.push(perm.name.clone());
                }
                _ => {
                    let perm_tier = crate::models::effective_permission_min_tier(perm);
                    if role_perm_set.contains(&perm.name) && effective_rank >= crate::models::saas_tier_rank(perm_tier)
                    {
                        active_permissions.push(perm.name.clone());
                    }
                }
            }
        }
        if permissions_catalog.is_empty() {
            for perm_name in account_permissions {
                let perm_tier = crate::models::default_min_tier_for_permission(&perm_name);
                if effective_rank >= crate::models::saas_tier_rank(perm_tier) {
                    active_permissions.push(perm_name);
                }
            }
        }

        users_payload.push(json!({
            "id": account.id,
            "name": account.name,
            "email": account.email,
            "role": account.role,
            "roleLabel": account.role_label(),
            "planTier": access_tier,
            "accessTier": access_tier,
            "planExpiresAt": format_timestamp_wib(account.plan_expires_at),
            "permissionsCount": active_permissions.len(),
            "overrideCount": override_count,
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
                "total": total_users_count,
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

    let target = User::find(target_id).await?.or_abort(404)?;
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

    let workspace_owner_id = target.owner_id();
    let previous_plan = if target.plan_tier.trim().is_empty() {
        "default".to_string()
    } else {
        target.plan_tier.clone()
    };
    billing_actions::activate_plan_for_workspace(workspace_owner_id, &next_plan).await?;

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
            "USER_PLAN_UPDATE · Ubah paket SaaS workspace {} ({}) menjadi {}",
            target.entity_name, target.email, plan_label
        ),
        &format!("USER-{}", workspace_owner_id),
        &json!({
            "target_user_id": target.id,
            "workspace_owner_id": workspace_owner_id,
            "previous_plan": previous_plan,
            "next_plan": next_plan,
        }),
        plan_label,
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Paket SaaS workspace {} diperbarui menjadi {} untuk pemilik & tim.",
            target.entity_name, plan_label
        ),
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
            ModelHasPermission::query()
                .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(*member_id))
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
        ModelHasPermission::query()
            .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(target_id_for_tx))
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

pub async fn features(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let all_users = User::query().order_by(User::id.asc()).limit(150).get().await?;
    let roles = Role::query()
        .filter(Role::guard_name.eq("web"))
        .order_by(Role::id.asc())
        .get()
        .await?;
    let permissions = Permission::query()
        .filter(Permission::guard_name.eq("web"))
        .order_by(Permission::id.asc())
        .get()
        .await?;
    let role_permissions = RoleHasPermission::query().get().await?;
    let model_roles = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User"))
        .get()
        .await?;
    let model_permissions = ModelHasPermission::query()
        .filter(ModelHasPermission::model_type.eq("User"))
        .get()
        .await?;

    let total_users_count = all_users.len();
    let mut users_payload = Vec::with_capacity(total_users_count);
    for account in &all_users {
        let ws_tier = crate::models::resolve_workspace_plan_tier(account).await?;
        let ws_rank = crate::models::saas_tier_rank(ws_tier);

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
        let role_perm_ids_set: std::collections::HashSet<u64> = role_permissions
            .iter()
            .filter(|link| role_ids.contains(&link.role_id))
            .map(|link| link.permission_id)
            .collect();

        let overrides: std::collections::HashMap<u64, &str> = model_permissions
            .iter()
            .filter(|ov| ov.model_id == account.id)
            .map(|ov| (ov.permission_id, ov.effect.as_str()))
            .collect();

        let mut role_permission_ids = Vec::new();
        let mut allowed_permission_ids = Vec::new();
        let mut denied_permission_ids = Vec::new();
        let mut effective_permission_ids = Vec::new();

        for perm in &permissions {
            if perm.name.starts_with("platform.") && !account.is_super_admin() {
                continue;
            }
            let in_role = if roles.is_empty() {
                default_permissions_for_role(&account.role).contains(&perm.name.as_str())
            } else {
                role_perm_ids_set.contains(&perm.id)
            };
            if in_role {
                role_permission_ids.push(perm.id);
            }

            let is_protected = account.is_super_admin()
                && matches!(
                    perm.name.as_str(),
                    "platform.admin" | "platform.rbac.manage" | "platform.users.manage"
                );
            match overrides.get(&perm.id).copied() {
                Some("deny") if !is_protected => {
                    denied_permission_ids.push(perm.id);
                }
                Some("allow") => {
                    allowed_permission_ids.push(perm.id);
                    effective_permission_ids.push(perm.id);
                }
                _ => {
                    let req_tier = crate::models::effective_permission_min_tier(perm);
                    if in_role && ws_rank >= crate::models::saas_tier_rank(req_tier) {
                        effective_permission_ids.push(perm.id);
                    }
                }
            }
        }

        let effective_plan = if account.is_super_admin() {
            PLAN_INTERNAL
        } else {
            ws_tier
        };

        users_payload.push(json!({
            "id": account.id,
            "name": account.name,
            "email": account.email,
            "role": account.role,
            "roleLabel": account.role_label(),
            "entityName": account.entity_name,
            "planTier": effective_plan,
            "isSandbox": account.is_sandbox,
            "isActive": account.is_active,
            "rolePermissionIds": role_permission_ids,
            "allowedPermissionIds": allowed_permission_ids,
            "deniedPermissionIds": denied_permission_ids,
            "effectivePermissionIds": effective_permission_ids,
            "effectiveCount": effective_permission_ids.len(),
            "overrideCount": allowed_permission_ids.len() + denied_permission_ids.len(),
        }));
    }

    let permissions_payload: Vec<_> = permissions
        .iter()
        .map(|perm| {
            json!({
                "id": perm.id,
                "name": perm.name,
                "groupName": perm.group_name,
                "description": perm.description,
                "minTier": crate::models::effective_permission_min_tier(perm),
            })
        })
        .collect();

    Ok(inertia::render(
        "SuperAdmin/Features",
        props! {
            users => users_payload,
            permissions => permissions_payload,
            rbacSeeded => !roles.is_empty() && !permissions.is_empty(),
        },
    ))
}

pub async fn update_user_feature(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateUserFeatureInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mode = input.mode.trim().to_ascii_lowercase();
    if !matches!(mode.as_str(), "inherit" | "allow" | "deny") {
        return Err(laravel::abort_with(
            422,
            "Mode fitur harus berupa inherit, allow, atau deny.",
        ));
    }

    let target = User::find(input.user_id).await?.or_abort(404)?;
    let perm = Permission::find(input.permission_id).await?.or_abort(404)?;

    if perm.name.starts_with("platform.") && !target.is_super_admin() {
        return Err(laravel::abort_with(
            422,
            "Izin sistem internal platform hanya dapat diberikan kepada akun Super Admin.",
        ));
    }
    if target.is_super_admin()
        && mode == "deny"
        && matches!(
            perm.name.as_str(),
            "platform.admin" | "platform.rbac.manage" | "platform.users.manage"
        )
    {
        return Err(laravel::abort_with(
            422,
            "Izin inti kontrol platform pada Super Admin tidak dapat dinonaktifkan.",
        ));
    }

    crate::models::set_user_permission_override(target.id, perm.id, &mode).await?;

    let mode_label = match mode.as_str() {
        "allow" => "Aktifkan Khusus",
        "deny" => "Nonaktifkan",
        _ => "Ikut Role & Paket",
    };

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "USER_FEATURE_OVERRIDE · Fitur `{}` untuk {} disetel: {}",
            perm.name, target.email, mode_label
        ),
        &format!("USER-{}", target.id),
        &json!({
            "target_user_id": target.id,
            "permission": perm.name,
            "mode": mode,
        }),
        mode_label,
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Fitur `{}` untuk {} disetel ke: {mode_label}.", perm.name, target.name),
    )?;

    Ok(Redirect::back())
}

pub async fn reset_user_features(
    Authenticated(user): Authenticated<User>,
    Params(target_id): Params<u64>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let target = User::find(target_id).await?.or_abort(404)?;
    crate::models::reset_user_permission_overrides(target.id).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "rbac",
        &format!(
            "USER_FEATURE_RESET · Reset penyesuaian fitur {} ke default peran & paket",
            target.email
        ),
        &format!("USER-{}", target.id),
        &json!({ "target_user_id": target.id }),
        "Default",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Seluruh fitur {} dikembalikan mengikuti peran Spatie & paket SaaS.",
            target.name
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

pub async fn subscriptions(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let subs = SaasSubscription::query()
        .order_by(SaasSubscription::id.desc())
        .limit(150)
        .get()
        .await?;
    let all_users = User::query().get().await?;
    let users_by_id: std::collections::HashMap<u64, User> = all_users.into_iter().map(|u| (u.id, u)).collect();

    let mut paid_count = 0usize;
    let mut pending_count = 0usize;
    let mut expired_count = 0usize;
    let mut canceled_count = 0usize;
    let mut refunded_count = 0usize;
    let mut failed_count = 0usize;
    let mut total_revenue_idr = 0i64;

    let items: Vec<_> = subs
        .iter()
        .map(|sub| {
            match sub.status.as_str() {
                "paid" => {
                    paid_count += 1;
                    total_revenue_idr += sub.gross_amount_idr;
                }
                "pending" => pending_count += 1,
                "expired" => expired_count += 1,
                "canceled" => canceled_count += 1,
                "refunded" => refunded_count += 1,
                _ => failed_count += 1,
            }
            let owner = users_by_id.get(&sub.user_id);
            json!({
                "id": sub.id,
                "orderCode": sub.order_code,
                "ownerId": sub.user_id,
                "ownerName": owner.map(|u| u.name.as_str()).unwrap_or("UMKM"),
                "ownerEmail": owner.map(|u| u.email.as_str()).unwrap_or("-"),
                "entityName": owner.map(|u| u.entity_name.as_str()).unwrap_or("-"),
                "ownerCurrentPlan": owner.map(|u| User::plan_tier_label(&u.plan_tier)).unwrap_or("Free"),
                "planTier": sub.plan_tier,
                "planLabel": User::plan_tier_label(&sub.plan_tier),
                "billingCycle": sub.billing_cycle,
                "grossAmountIdr": sub.gross_amount_idr,
                "grossAmountFormatted": format_idr(sub.gross_amount_idr),
                "voucherCode": sub.voucher_code,
                "discountIdr": sub.discount_idr,
                "prorateCreditIdr": sub.prorate_credit_idr,
                "isTrial": sub.is_trial,
                "receiptUrl": matches!(sub.status.as_str(), "paid" | "refunded")
                    .then(|| format!("/billing/subscriptions/{}/receipt", sub.order_code)),
                "status": sub.status,
                "paymentType": sub.payment_type,
                "midtransTransactionId": sub.midtrans_transaction_id,
                "paidAt": format_timestamp_wib(sub.paid_at),
                "expiresAt": format_timestamp_wib(sub.expires_at),
                "paymentExpiresAt": format_timestamp_wib(sub.payment_expires_at),
                "isPaymentExpired": sub.is_payment_expired(),
                "createdAt": format_timestamp_wib(Some(sub.created_at)),
            })
        })
        .collect();

    let active_paid_workspaces = users_by_id
        .values()
        .filter(|u| !u.is_super_admin() && u.team_owner_id.is_none() && matches!(u.plan_tier.as_str(), "plus" | "pro"))
        .count();

    let voucher_rows = SaasVoucher::query()
        .order_by(SaasVoucher::id.desc())
        .limit(100)
        .get()
        .await?;
    let vouchers: Vec<_> = voucher_rows
        .iter()
        .map(|v| {
            json!({
                "id": v.id,
                "code": v.code,
                "description": v.description,
                "discountPercent": v.discount_percent,
                "discountAmountIdr": v.discount_amount_idr,
                "minPlanTier": v.min_plan_tier,
                "maxUses": v.max_uses,
                "usedCount": v.used_count,
                "validUntil": format_timestamp_wib(v.valid_until),
                "active": v.active,
            })
        })
        .collect();

    Ok(inertia::render(
        "SuperAdmin/Subscriptions",
        props! {
            summary => json!({
                "totalOrders": items.len(),
                "paidCount": paid_count,
                "pendingCount": pending_count,
                "expiredCount": expired_count,
                "canceledCount": canceled_count,
                "refundedCount": refunded_count,
                "failedCount": failed_count,
                "totalRevenueIdr": total_revenue_idr,
                "totalRevenueFormatted": format_idr(total_revenue_idr),
                "activePaidWorkspaces": active_paid_workspaces,
            }),
            subscriptions => items,
            vouchers => vouchers,
        },
    ))
}

pub async fn store_voucher(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreVoucherInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let code: String = input
        .code
        .trim()
        .to_ascii_uppercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if code.len() < 3 {
        return Err(InvalidInput::new()
            .with("code", "Kode voucher minimal 3 karakter alfanumerik.")
            .into());
    }
    if SaasVoucher::query()
        .filter(SaasVoucher::code.eq(&code))
        .first()
        .await?
        .is_some()
    {
        return Err(InvalidInput::new()
            .with("code", "Kode voucher tersebut sudah terdaftar.")
            .into());
    }

    let pct = input.discount_percent.unwrap_or(0).clamp(0, 100);
    let amount = input.discount_amount_idr.unwrap_or(0).max(0);
    if pct == 0 && amount == 0 {
        return Err(InvalidInput::new()
            .with("discount_percent", "Isi persentase atau nominal potongan harga.")
            .into());
    }

    let min_tier = match input.min_plan_tier.as_deref().map(str::trim) {
        Some("plus") => "plus",
        Some("pro") => "pro",
        _ => "",
    };
    let valid_until = input
        .valid_days
        .filter(|d| *d > 0)
        .map(|d| (laravel::now() + (d * 24).hours()).timestamp());

    let voucher = create!(SaasVoucher {
        code: &code,
        description: input.description.trim(),
        discount_percent: pct,
        discount_amount_idr: amount,
        min_plan_tier: min_tier,
        max_uses: input.max_uses.filter(|m| *m > 0),
        used_count: 0,
        valid_until: valid_until,
        active: true,
    })
    .await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "billing",
        &format!(
            "VOUCHER_CREATED · Tambah voucher promo {} ({}% / {})",
            voucher.code, voucher.discount_percent, voucher.discount_amount_idr
        ),
        &voucher.code,
        &json!({ "voucher_id": voucher.id, "code": voucher.code }),
        "Aktif",
    )
    .await?;

    inertia::flash("toast", format!("Voucher promo {} berhasil ditambahkan.", voucher.code))?;
    Ok(Redirect::back())
}

pub async fn toggle_voucher(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let mut voucher = SaasVoucher::find(id).await?.or_abort(404)?;
    let next_active = !voucher.active;
    update!(voucher { active: next_active }).await?;

    inertia::flash(
        "toast",
        format!(
            "Voucher {} {}.",
            voucher.code,
            if next_active { "diaktifkan" } else { "dinonaktifkan" }
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn sync_subscription(
    Authenticated(user): Authenticated<User>,
    Params(order_code): Params<String>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(order_code.trim()))
        .first_or_fail()
        .await?;

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    let remote = match midtrans::fetch_transaction_status(cfg, &sub.order_code).await {
        Ok(remote) => remote,
        Err(message) => {
            if sub.is_payment_expired() {
                let expired = billing_actions::cancel_pending_subscription(sub, cfg, &user.name, true, true).await?;
                inertia::flash(
                    "toast",
                    format!(
                        "Invoice {} melewati batas waktu dan ditandai kedaluwarsa.",
                        expired.order_code
                    ),
                )?;
                return Ok(Redirect::back());
            }
            return Err(laravel::abort_with(422, message));
        }
    };

    if remote.mapped_status == "paid"
        && let Some(ref gross) = remote.gross_amount
        && midtrans::parse_midtrans_gross_amount_idr(gross) != Some(sub.gross_amount_idr)
    {
        return Err(laravel::abort_with(
            422,
            "Nominal transaksi Midtrans tidak cocok dengan tagihan.",
        ));
    }

    let updated = billing_actions::apply_payment(
        sub,
        PaymentUpdate {
            mapped_status: remote.mapped_status,
            payment_type: remote.payment_type,
            transaction_id: remote.transaction_id,
            raw_json: Some(remote.raw_json),
        },
    )
    .await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "billing",
        &format!(
            "ADMIN_BILLING_SYNC · Sinkron status {} menjadi {}",
            updated.order_code, updated.status
        ),
        &updated.order_code,
        &json!({ "order_code": updated.order_code, "status": updated.status }),
        &updated.status,
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Status invoice {} disinkronkan dari Midtrans: {}.",
            updated.order_code, updated.status
        ),
    )?;

    Ok(Redirect::back())
}

pub async fn cancel_subscription(
    Authenticated(user): Authenticated<User>,
    Params(order_code): Params<String>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(order_code.trim()))
        .first_or_fail()
        .await?;

    if sub.status == "paid" {
        return Err(laravel::abort_with(
            422,
            "Transaksi yang sudah lunas tidak dapat dibatalkan.",
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    if sub.status == "pending"
        && let Ok(remote) = midtrans::fetch_transaction_status(cfg, &sub.order_code).await
        && remote.mapped_status == "paid"
    {
        if remote
            .gross_amount
            .as_deref()
            .is_some_and(|g| midtrans::parse_midtrans_gross_amount_idr(g) != Some(sub.gross_amount_idr))
        {
            return Err(laravel::abort_with(
                422,
                "Nominal transaksi Midtrans tidak cocok dengan tagihan.",
            ));
        }
        let settled = billing_actions::apply_payment(
            sub,
            PaymentUpdate {
                mapped_status: remote.mapped_status,
                payment_type: remote.payment_type,
                transaction_id: remote.transaction_id,
                raw_json: Some(remote.raw_json),
            },
        )
        .await?;
        inertia::flash(
            "toast",
            format!(
                "Invoice {} ternyata sudah lunas di Midtrans sehingga paket {} langsung diaktifkan.",
                settled.order_code,
                User::plan_tier_label(&settled.plan_tier)
            ),
        )?;
        return Ok(Redirect::back());
    }

    let canceled = billing_actions::cancel_pending_subscription(sub, cfg, &user.name, false, true).await?;

    inertia::flash(
        "toast",
        format!("Invoice {} dibatalkan di Midtrans dan database.", canceled.order_code),
    )?;

    Ok(Redirect::back())
}

pub async fn settings(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Page> {
    ensure_super_admin(&user)?;

    let actor_identity = format!("{} ({})", user.name, user.email);
    let maint_cfg = ensure_maintenance_bypass_secret(Some(&actor_identity)).await?;
    let site_cfg = get_site_server_settings().await;
    let now_sec = laravel::now().timestamp().as_second();
    let tz = site_cfg.normalized_timezone();
    let maintenance = maint_cfg.to_public_snapshot(now_sec, false, tz);

    let req_origin = request.origin().trim_end_matches('/').to_string();
    let origin = if req_origin.starts_with("http://") || req_origin.starts_with("https://") {
        req_origin
    } else {
        laravel::config().app.url.trim_end_matches('/').to_string()
    };
    let bypass_path = format!("/maintenance/bypass/{}", maint_cfg.bypass_secret);
    let bypass_url = format!("{origin}{bypass_path}");

    let db_started = std::time::Instant::now();
    let db_ok = tokio::time::timeout(
        std::time::Duration::from_secs(3),
        laravel::db::query!("SELECT 1").scalar::<i64>(),
    )
    .await
    .is_ok_and(|res| matches!(res, Ok(Some(1))));
    let db_latency_ms = db_started.elapsed().as_millis() as u64;

    let users_count = User::query().count().await?;
    let stores_count = Store::query().count().await?;
    let orders_count = SettlementRow::query().count().await?;
    let subs_count = SaasSubscription::query().count().await?;
    let audits_count = AuditLog::query().count().await?;
    let now_ts = laravel::now().timestamp();
    let expired_verif = EmailVerificationToken::query()
        .filter(EmailVerificationToken::expires_at.le(now_ts))
        .count()
        .await?;
    let expired_reset = PasswordResetToken::query()
        .filter(PasswordResetToken::expires_at.le(now_ts))
        .count()
        .await?;
    let pending_subs = SaasSubscription::query()
        .filter(SaasSubscription::status.eq("pending"))
        .count()
        .await?;

    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let midtrans_cfg = app_cfg.section::<MidtransConfig>();
    let cache_driver = std::env::var("CACHE_STORE").unwrap_or_else(|_| "memory".to_string());
    let queue_driver = std::env::var("QUEUE_CONNECTION").unwrap_or_else(|_| "sync".to_string());
    let mail_driver = std::env::var("MAIL_MAILER").unwrap_or_else(|_| "log".to_string());

    Ok(inertia::render(
        "SuperAdmin/Settings",
        props! {
            maintenance => maintenance,
            bypassSecret => maint_cfg.bypass_secret,
            bypassPath => bypass_path,
            bypassUrl => bypass_url,
            siteSettings => site_cfg,
            serverStatus => json!({
                "dbOk": db_ok,
                "dbLatencyMs": db_latency_ms,
                "laravelVersion": laravel::VERSION,
                "appEnv": format!("{:?}", app_cfg.app.env).to_lowercase(),
                "cacheDriver": cache_driver,
                "queueDriver": queue_driver,
                "mailDriver": mail_driver,
                "aiEngineMode": integrations.engine_mode(),
                "aiModelName": integrations.model_name(),
                "hasGemini": integrations.has_gemini_key(),
                "hasResend": integrations.has_resend(),
                "hasTelegram": integrations.has_telegram(),
                "midtransMode": if !midtrans_cfg.is_configured() {
                    "Belum Aktif"
                } else if midtrans_cfg.is_production {
                    "Live Production"
                } else {
                    "Sandbox"
                },
                "counts": {
                    "users": users_count,
                    "stores": stores_count,
                    "orders": orders_count,
                    "subscriptions": subs_count,
                    "audits": audits_count,
                    "expiredTokens": expired_verif + expired_reset,
                    "pendingSaas": pending_subs,
                },
            }),
        },
    ))
}

pub async fn update_maintenance_settings(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateMaintenanceSettingsInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let site_cfg = get_site_server_settings().await;
    let tz = site_cfg.normalized_timezone();

    let start_epoch = parse_local_datetime_to_epoch(input.scheduled_start_local.as_deref(), tz)
        .map_err(|msg| InvalidInput::new().with("scheduled_start_local", msg))?;
    let end_epoch = parse_local_datetime_to_epoch(input.scheduled_end_local.as_deref(), tz)
        .map_err(|msg| InvalidInput::new().with("scheduled_end_local", msg))?;

    if input.auto_enable && start_epoch.is_none() {
        return Err(InvalidInput::new()
            .with(
                "scheduled_start_local",
                "Tentukan waktu mulai pemeliharaan saat Jadwal Otomatis diaktifkan.",
            )
            .into());
    }
    if let (Some(start), Some(end)) = (start_epoch, end_epoch)
        && end <= start
    {
        return Err(InvalidInput::new()
            .with(
                "scheduled_end_local",
                "Waktu selesai pemeliharaan harus lebih akhir dari waktu mulai.",
            )
            .into());
    }

    let mut cfg = get_maintenance_config().await;
    cfg.enabled = input.enabled;
    cfg.auto_enable = input.auto_enable;
    cfg.message = input
        .message
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(crate::actions::platform_settings::DEFAULT_MAINTENANCE_MESSAGE)
        .to_string();
    cfg.estimated_duration = input
        .estimated_duration
        .as_deref()
        .map(str::trim)
        .unwrap_or("")
        .to_string();
    cfg.scheduled_start_epoch = start_epoch;
    cfg.scheduled_end_epoch = end_epoch;

    let actor_identity = format!("{} ({})", user.name, user.email);
    let saved = save_maintenance_config(cfg, Some(&actor_identity)).await?;
    let now_sec = laravel::now().timestamp().as_second();
    let effective = saved.is_effectively_active(now_sec);

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        if effective {
            "MAINTENANCE_ON · Mode & jadwal pemeliharaan diaktifkan"
        } else if saved.auto_enable {
            "MAINTENANCE_SCHEDULED · Jadwal pemeliharaan otomatis ditetapkan"
        } else {
            "MAINTENANCE_OFF · Pemeliharaan dimatikan dan sistem online"
        },
        "PLATFORM-MAINTENANCE",
        &json!({
            "enabled": saved.enabled,
            "auto_enable": saved.auto_enable,
            "effective_now": effective,
            "scheduled_start_epoch": saved.scheduled_start_epoch,
            "scheduled_end_epoch": saved.scheduled_end_epoch,
        }),
        if effective {
            "Maintenance"
        } else if saved.auto_enable {
            "Terjadwal"
        } else {
            "Online"
        },
    )
    .await?;

    inertia::flash(
        "toast",
        if effective {
            "Mode Maintenance aktif (HTTP 503). Gunakan URL bypass rahasia atau login Super Admin untuk meninjau situs."
        } else if saved.is_upcoming(now_sec) {
            "Jadwal pemeliharaan tersimpan. Pemberitahuan akan tampil sebelum jadwal dimulai dan sistem terkunci otomatis pada waktunya."
        } else {
            "Pengaturan mode maintenance diperbarui. Website berstatus Online."
        },
    )?;

    Ok(Redirect::back())
}

pub async fn rotate_maintenance_secret(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let actor_identity = format!("{} ({})", user.name, user.email);
    let _ = rotate_maintenance_bypass_secret(Some(&actor_identity)).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "security",
        "MAINTENANCE_SECRET_ROTATED · Token URL bypass maintenance diputar ulang",
        "PLATFORM-MAINTENANCE",
        &json!({ "rotated_by": user.email }),
        "Diputar",
    )
    .await?;

    inertia::flash(
        "toast",
        "URL bypass rahasia berhasil diperbarui. Tautan & sesi bypass lama otomatis tidak berlaku.",
    )?;

    Ok(Redirect::back())
}

pub async fn update_website_server_settings(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateWebsiteServerInput>,
) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let actor_identity = format!("{} ({})", user.name, user.email);
    let existing = get_site_server_settings().await;
    let next = SiteServerSettings {
        site_name: input.site_name,
        site_tagline: input.site_tagline.unwrap_or_default(),
        support_email: input.support_email.unwrap_or(existing.support_email),
        contact_whatsapp: input.contact_whatsapp.unwrap_or_default(),
        footer_copyright: input.footer_copyright.unwrap_or(existing.footer_copyright),
        announcement_enabled: input.announcement_enabled,
        announcement_text: input.announcement_text.unwrap_or_default(),
        registration_enabled: input.registration_enabled,
        sandbox_enabled: input.sandbox_enabled,
        google_oauth_enabled: input.google_oauth_enabled,
        enforce_email_verification: input.enforce_email_verification,
        max_upload_mb: input.max_upload_mb,
        login_max_attempts: input.login_max_attempts,
        login_lockout_minutes: input.login_lockout_minutes,
        api_rate_limit_per_minute: input.api_rate_limit_per_minute,
        timezone_display: input.timezone_display,
        log_retention_days: input.log_retention_days,
        maintenance_retry_after_secs: input.maintenance_retry_after_secs,
        updated_by: existing.updated_by,
        updated_at: existing.updated_at,
    };

    let saved = save_site_server_settings(next, Some(&actor_identity)).await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        "PLATFORM_SETTINGS_UPDATED · Konfigurasi website dan server diperbarui",
        "PLATFORM-CONFIG",
        &json!({
            "registration_enabled": saved.registration_enabled,
            "sandbox_enabled": saved.sandbox_enabled,
            "google_oauth_enabled": saved.google_oauth_enabled,
            "max_upload_mb": saved.max_upload_mb,
            "login_max_attempts": saved.login_max_attempts,
            "timezone_display": saved.timezone_display,
        }),
        "Tersimpan",
    )
    .await?;

    inertia::flash("toast", "Konfigurasi website dan kebijakan server berhasil disimpan.")?;
    Ok(Redirect::back())
}

pub async fn clear_app_cache(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    laravel::cache::flush().await?;
    refresh_settings_cache().await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        "SERVER_CACHE_FLUSHED · Cache aplikasi dibersihkan oleh Super Admin",
        "SERVER-CACHE",
        &json!({ "actor": user.email }),
        "Sukses",
    )
    .await?;

    inertia::flash(
        "toast",
        "Cache aplikasi berhasil dibersihkan. Pengaturan database dimuat ulang.",
    )?;
    Ok(Redirect::back())
}

pub async fn prune_expired_tokens(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let now_ts = laravel::now().timestamp();
    let verif_count = EmailVerificationToken::query()
        .filter(EmailVerificationToken::expires_at.le(now_ts))
        .count()
        .await?;
    let reset_count = PasswordResetToken::query()
        .filter(PasswordResetToken::expires_at.le(now_ts))
        .count()
        .await?;

    if verif_count > 0 {
        EmailVerificationToken::query()
            .filter(EmailVerificationToken::expires_at.le(now_ts))
            .delete()
            .await?;
    }
    if reset_count > 0 {
        PasswordResetToken::query()
            .filter(PasswordResetToken::expires_at.le(now_ts))
            .delete()
            .await?;
    }

    let total_pruned = verif_count + reset_count;
    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        &format!("SERVER_TOKENS_PRUNED · {total_pruned} token kedaluwarsa dihapus"),
        "SERVER-TOKENS",
        &json!({ "verif_pruned": verif_count, "reset_pruned": reset_count }),
        "Bersih",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("{total_pruned} token verifikasi/reset kedaluwarsa berhasil dibersihkan."),
    )?;
    Ok(Redirect::back())
}

pub async fn sync_saas_now(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    let (downgraded, expired, settled) = billing_actions::sync_expired_plans_and_pending_orders().await?;

    audit::record(
        user.id,
        "SUPER_ADMIN",
        &user.name,
        "system",
        &format!(
            "SERVER_SAAS_SYNC · Sync manual selesai ({downgraded} turun Free, {expired} pending kedaluwarsa, {settled} lunas terlambat)"
        ),
        "SERVER-SAAS",
        &json!({ "downgraded": downgraded, "expired": expired, "settled": settled }),
        "Sukses",
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Sinkronisasi SaaS selesai: {downgraded} downgrade Free, {expired} invoice kedaluwarsa, {settled} terlambat lunas."
        ),
    )?;
    Ok(Redirect::back())
}
