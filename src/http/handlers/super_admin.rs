use laravel::auth::{Auth, Authenticated};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::time::Timestamp;
use laravel::validation::ValidRequest;
use serde_json::json;

use crate::actions::sandbox as sandbox_actions;
use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::auth::{LoginInput, authenticate_with_security};
use crate::http::middleware::{get_maintenance_state, set_maintenance_state};
use crate::models::{
    ApprovalGate, AuditLog, ModelHasRole, Permission, ROLE_OWNER, ROLE_SUPER_ADMIN, Role, RoleHasPermission,
    SettlementRow, Store, User, VALID_ROLES, sync_user_role_pivot,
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
    inertia::render("Auth/AdminLogin", ())
}

pub async fn login(auth: Auth<User>, form: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let key = format!(
        "admin_login:{}|{}",
        form.email.to_lowercase(),
        form.request().ip_network()
    );
    rate_limit::attempt(&key, Limit::per_minute(5)).await??;

    let _admin =
        authenticate_with_security(&auth, form.request(), &form.email, &form.password, form.remember, true).await?;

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
    let roles = Role::query().order_by(Role::id.asc()).get().await?;
    let model_roles = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User"))
        .get()
        .await?;

    let mut active_count = 0_usize;
    let mut suspended_count = 0_usize;
    let mut locked_count = 0_usize;
    let mut production_count = 0_usize;
    let mut sandbox_count = 0_usize;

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

        let store_count = Store::query().filter(Store::user_id.eq(account.id)).count().await?;
        let order_count = SettlementRow::query()
            .filter(SettlementRow::user_id.eq(account.id))
            .count()
            .await?;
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

        users_payload.push(json!({
            "id": account.id,
            "name": account.name,
            "email": account.email,
            "role": account.role,
            "roleLabel": account.role_label(),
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
        })
        .await?;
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

pub async fn seed_rbac(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    ensure_super_admin(&user)?;

    crate::seeders::rbac().await?;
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
