use laravel::model::{create, model, update};
use laravel::time::Timestamp;
use serde_json::{Map, Value};

use crate::models::user::{
    PLAN_FREE, PLAN_INTERNAL, PLAN_PLUS, PLAN_PRO, ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_OWNER, ROLE_SUPER_ADMIN,
    ROLE_WAREHOUSE_ADMIN, User,
};

#[model]
pub struct Role {
    pub id: u64,
    pub name: String,
    #[default]
    pub guard_name: String,
    pub display_name: String,
    pub description: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct Permission {
    pub id: u64,
    pub name: String,
    #[default]
    pub guard_name: String,
    pub group_name: String,
    pub description: String,
    #[default]
    pub min_tier: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "role_has_permissions")]
pub struct RoleHasPermission {
    pub id: u64,
    pub permission_id: u64,
    pub role_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "model_has_roles")]
pub struct ModelHasRole {
    pub id: u64,
    pub role_id: u64,
    #[default]
    pub model_type: String,
    pub model_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "model_has_permissions")]
pub struct ModelHasPermission {
    pub id: u64,
    pub permission_id: u64,
    #[default]
    pub model_type: String,
    pub model_id: u64,
    #[default]
    pub effect: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub struct UserPermissionProfile {
    pub effective: Vec<String>,
    pub role_granted: Vec<String>,
    pub user_allowed: Vec<String>,
    pub user_denied: Vec<String>,
}

pub struct RoleSpec {
    pub name: &'static str,
    pub display_name: &'static str,
    pub description: &'static str,
}

pub struct PermissionSpec {
    pub name: &'static str,
    pub group_name: &'static str,
    pub description: &'static str,
    pub min_tier: &'static str,
}

pub const ROLE_SPECS: [RoleSpec; 5] = [
    RoleSpec {
        name: ROLE_SUPER_ADMIN,
        display_name: "Super Admin · Pemilik Website",
        description: "Pemilik platform untuk maintenance, keamanan akun, RBAC Spatie, dan seeding sandbox.",
    },
    RoleSpec {
        name: ROLE_OWNER,
        display_name: "Owner · CEO UMKM",
        description: "1 akun utama pemilik UMKM: akses penuh seluruh operasional, harga >10%, dan Gate C pajak.",
    },
    RoleSpec {
        name: ROLE_FINANCE_ADMIN,
        display_name: "Staf Keuangan",
        description: "Staf keuangan internal untuk impor CSV, eksekusi agen audit, serta Gate A/B (<=10%).",
    },
    RoleSpec {
        name: ROLE_WAREHOUSE_ADMIN,
        display_name: "Staf Gudang",
        description: "Petugas packing untuk mengunggah foto timbangan & resi SHA-256 ke Evidence Vault.",
    },
    RoleSpec {
        name: ROLE_ACCOUNTANT,
        display_name: "Akuntan Pajak",
        description: "Akuntan/konsultan baca-saja untuk audit trail append-only dan unduh CSV Coretax.",
    },
];

pub const PERMISSION_SPECS: [PermissionSpec; 19] = [
    PermissionSpec {
        name: "platform.admin",
        group_name: "Platform & Super Admin",
        description: "Akses konsol Super Admin (/admin) dan statistik lintas sistem.",
        min_tier: PLAN_INTERNAL,
    },
    PermissionSpec {
        name: "platform.maintenance",
        group_name: "Platform & Super Admin",
        description: "Mengaktifkan atau mematikan Mode Maintenance (HTTP 503).",
        min_tier: PLAN_INTERNAL,
    },
    PermissionSpec {
        name: "platform.users.manage",
        group_name: "Platform & Super Admin",
        description: "Kelola akun pengguna, paket SaaS, reset sandi, dan buka kunci login.",
        min_tier: PLAN_INTERNAL,
    },
    PermissionSpec {
        name: "platform.rbac.manage",
        group_name: "Platform & Super Admin",
        description: "Mengelola matriks izin Spatie Role, Permission, dan pemetaan paket SaaS.",
        min_tier: PLAN_INTERNAL,
    },
    PermissionSpec {
        name: "platform.sandbox.seed",
        group_name: "Platform & Super Admin",
        description: "Menyemai ulang dataset Judge Sandbox 450 pesanan.",
        min_tier: PLAN_INTERNAL,
    },
    PermissionSpec {
        name: "sales.ingest",
        group_name: "Operasional UMKM",
        description: "Mengunggah CSV mutasi penjualan (sesuai kuota toko paket) dan mengelola HPP SKU.",
        min_tier: PLAN_FREE,
    },
    PermissionSpec {
        name: "vault.upload",
        group_name: "Operasional UMKM",
        description: "Mengunggah foto timbangan & resi SHA-256 ke Brankas Bukti serta cek fisik retur.",
        min_tier: PLAN_FREE,
    },
    PermissionSpec {
        name: "agent.run",
        group_name: "Operasional UMKM",
        description: "Menjalankan Cek Toko Otomatis atas pencairan, margin, dan kuota pajak.",
        min_tier: PLAN_FREE,
    },
    PermissionSpec {
        name: "gate.approve_low",
        group_name: "Otorisasi HITL",
        description: "Memutuskan Gerbang A banding klaim pencairan PDF dan status tiket klaim.",
        min_tier: PLAN_FREE,
    },
    PermissionSpec {
        name: "tax.export",
        group_name: "Kepatuhan & Audit",
        description: "Membaca Jejak Audit SHA-256, simulasi margin dasar, dan mengunduh PDF Gerbang A.",
        min_tier: PLAN_FREE,
    },
    PermissionSpec {
        name: "gate.approve_b",
        group_name: "Otorisasi HITL",
        description: "Memutuskan Gerbang B koreksi harga SKU merugi dan jeda COD wilayah.",
        min_tier: PLAN_PLUS,
    },
    PermissionSpec {
        name: "ops.manage",
        group_name: "Operasional UMKM",
        description: "Mencatat biaya operasional luar, simulasi promo bundling, aturan toko, dan keputusan tim.",
        min_tier: PLAN_PLUS,
    },
    PermissionSpec {
        name: "ocr.scan",
        group_name: "Operasional UMKM",
        description: "Memindai foto nota & resi otomatis menggunakan OCR Vision / Tesseract.",
        min_tier: PLAN_PLUS,
    },
    PermissionSpec {
        name: "cod.screen",
        group_name: "Operasional UMKM",
        description: "Menyaring risiko pesanan COD pra-kirim beserta draf konfirmasi WhatsApp.",
        min_tier: PLAN_PLUS,
    },
    PermissionSpec {
        name: "team.manage",
        group_name: "Kepatuhan & Audit",
        description: "Mengelola akun staf tim (Gudang, Keuangan, Akuntan) dalam workspace UMKM.",
        min_tier: PLAN_PLUS,
    },
    PermissionSpec {
        name: "gate.approve_c",
        group_name: "Otorisasi HITL",
        description: "Mengunci kertas kerja pajak PPh 22 PMK 37/2025 pada Gerbang C (khusus Owner).",
        min_tier: PLAN_PRO,
    },
    PermissionSpec {
        name: "tax.coretax",
        group_name: "Kepatuhan & Audit",
        description: "Mengunggah e-Bupot PPh 22 dan mengunduh CSV Coretax DJP serta Surat Pernyataan PPh 22.",
        min_tier: PLAN_PRO,
    },
    PermissionSpec {
        name: "market.price",
        group_name: "Kepatuhan & Audit",
        description: "Membandingkan harga pasar kompetitor secara langsung (Google Shopping).",
        min_tier: PLAN_PRO,
    },
    PermissionSpec {
        name: "alerts.dispatch",
        group_name: "Kepatuhan & Audit",
        description: "Mengirim peringatan dini SLA klaim <48 jam via Telegram, Email, dan Webhook.",
        min_tier: PLAN_PRO,
    },
];

pub fn default_permissions_for_role(role_name: &str) -> &'static [&'static str] {
    match role_name {
        ROLE_SUPER_ADMIN => &[
            "platform.admin",
            "platform.maintenance",
            "platform.users.manage",
            "platform.rbac.manage",
            "platform.sandbox.seed",
            "tax.export",
            "tax.coretax",
        ],
        ROLE_OWNER => &[
            "sales.ingest",
            "vault.upload",
            "agent.run",
            "gate.approve_low",
            "tax.export",
            "gate.approve_b",
            "ops.manage",
            "ocr.scan",
            "cod.screen",
            "team.manage",
            "gate.approve_c",
            "tax.coretax",
            "market.price",
            "alerts.dispatch",
        ],
        ROLE_FINANCE_ADMIN => &[
            "sales.ingest",
            "vault.upload",
            "agent.run",
            "gate.approve_low",
            "tax.export",
            "gate.approve_b",
            "ops.manage",
            "ocr.scan",
            "cod.screen",
            "tax.coretax",
            "market.price",
            "alerts.dispatch",
        ],
        ROLE_WAREHOUSE_ADMIN => &["vault.upload", "ocr.scan", "cod.screen"],
        ROLE_ACCOUNTANT => &["tax.export", "tax.coretax", "market.price"],
        _ => &[],
    }
}

pub fn default_min_tier_for_permission(perm_name: &str) -> &'static str {
    PERMISSION_SPECS
        .iter()
        .find(|spec| spec.name == perm_name)
        .map(|spec| spec.min_tier)
        .unwrap_or(PLAN_FREE)
}

pub fn effective_permission_min_tier(perm: &Permission) -> &str {
    let trimmed = perm.min_tier.trim();
    if trimmed.is_empty() {
        default_min_tier_for_permission(&perm.name)
    } else {
        trimmed
    }
}

pub fn saas_tier_rank(tier: &str) -> u8 {
    match tier.trim() {
        PLAN_FREE => 0,
        PLAN_PLUS => 1,
        PLAN_PRO => 2,
        PLAN_INTERNAL => 3,
        _ => 2,
    }
}

pub fn max_stores_for_tier(tier: &str) -> usize {
    match tier.trim() {
        PLAN_FREE => 1,
        PLAN_PLUS => 3,
        _ => usize::MAX,
    }
}

pub fn max_staff_for_tier(tier: &str) -> usize {
    match tier.trim() {
        PLAN_FREE => 0,
        PLAN_PLUS => 3,
        _ => usize::MAX,
    }
}

pub async fn resolve_workspace_plan_tier(user: &User) -> laravel::Result<&'static str> {
    if user.is_super_admin() {
        return Ok(PLAN_INTERNAL);
    }

    let owner_opt = if let Some(owner_id) = user.team_owner_id {
        User::find(owner_id).await?
    } else {
        Some(user.clone())
    };

    if let Some(owner) = owner_opt {
        if owner.is_paid_plan_expired() {
            crate::actions::billing::downgrade_expired_workspace(owner.id).await?;
            return Ok(PLAN_FREE);
        }

        if !owner.plan_tier.trim().is_empty() {
            return Ok(match owner.plan_tier.trim() {
                PLAN_FREE => PLAN_FREE,
                PLAN_PLUS => PLAN_PLUS,
                PLAN_PRO => PLAN_PRO,
                _ => PLAN_PRO,
            });
        }
    }

    Ok(match user.plan_tier.trim() {
        PLAN_FREE => PLAN_FREE,
        PLAN_PLUS => PLAN_PLUS,
        PLAN_PRO => PLAN_PRO,
        _ => PLAN_PRO,
    })
}

const PERMISSION_TIER_CACHE_KEY: &str = "nw:rbac:permission_tiers";

pub async fn invalidate_permission_tier_cache() {
    let _ = laravel::cache::forget(PERMISSION_TIER_CACHE_KEY).await;
}

pub async fn permission_tier_map() -> laravel::Result<Map<String, Value>> {
    use laravel::time::ToSpan;

    if let Ok(Some(cached)) = laravel::cache::get::<Map<String, Value>>(PERMISSION_TIER_CACHE_KEY).await {
        return Ok(cached);
    }

    let mut map = Map::new();
    for spec in PERMISSION_SPECS {
        map.insert(spec.name.to_string(), Value::String(spec.min_tier.to_string()));
    }

    if let Ok(rows) = Permission::query().filter(Permission::guard_name.eq("web")).get().await {
        for perm in rows {
            let tier = effective_permission_min_tier(&perm).to_string();
            map.insert(perm.name, Value::String(tier));
        }
    }

    let _ = laravel::cache::put(PERMISSION_TIER_CACHE_KEY, &map, 300.seconds()).await;
    Ok(map)
}

pub async fn sync_user_role_pivot(user_id: u64, role_name: &str) -> laravel::Result<()> {
    let Some(role) = Role::query()
        .filter(Role::name.eq(role_name) & Role::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(());
    };

    ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user_id))
        .delete()
        .await?;

    create!(ModelHasRole {
        role_id: role.id,
        model_type: "User",
        model_id: user_id,
    })
    .await?;

    Ok(())
}

pub async fn user_has_role(user: &User, role_name: &str) -> laravel::Result<bool> {
    if user.role != role_name {
        return Ok(false);
    }

    let assigned_rows = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user.id))
        .get()
        .await?;

    if assigned_rows.is_empty() {
        return Ok(true);
    }

    let Some(target_role) = Role::query()
        .filter(Role::name.eq(role_name) & Role::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(true);
    };

    Ok(assigned_rows.iter().any(|row| row.role_id == target_role.id))
}

fn is_protected_super_admin_permission(user: &User, perm_name: &str) -> bool {
    user.is_super_admin()
        && matches!(
            perm_name,
            "platform.admin" | "platform.rbac.manage" | "platform.users.manage"
        )
}

async fn resolve_user_role_ids(user: &User) -> laravel::Result<Vec<u64>> {
    let assigned_rows = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user.id))
        .get()
        .await?;

    if !assigned_rows.is_empty() {
        return Ok(assigned_rows.into_iter().map(|row| row.role_id).collect());
    }

    Ok(Role::query()
        .filter(Role::name.eq(&user.role) & Role::guard_name.eq("web"))
        .first()
        .await?
        .map(|role| vec![role.id])
        .unwrap_or_default())
}

pub async fn user_has_explicit_allow(user_id: u64, permission_name: &str) -> laravel::Result<bool> {
    let Some(permission) = Permission::query()
        .filter(Permission::name.eq(permission_name) & Permission::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(false);
    };

    let row = ModelHasPermission::query()
        .filter(
            ModelHasPermission::model_type.eq("User")
                & ModelHasPermission::model_id.eq(user_id)
                & ModelHasPermission::permission_id.eq(permission.id),
        )
        .first()
        .await?;

    Ok(row.is_some_and(|item| item.effect.eq_ignore_ascii_case("allow")))
}

pub async fn user_has_permission(user: &User, permission_name: &str) -> laravel::Result<bool> {
    if permission_name.starts_with("platform.") && !user.is_super_admin() {
        return Ok(false);
    }

    let ws_tier = resolve_workspace_plan_tier(user).await?;
    let ws_rank = saas_tier_rank(ws_tier);

    let role_count = Role::query().count().await?;
    if role_count == 0 {
        if !default_permissions_for_role(&user.role).contains(&permission_name) {
            return Ok(false);
        }
        let req_tier = default_min_tier_for_permission(permission_name);
        return Ok(ws_rank >= saas_tier_rank(req_tier));
    }

    let Some(permission) = Permission::query()
        .filter(Permission::name.eq(permission_name) & Permission::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(false);
    };

    let direct_override = ModelHasPermission::query()
        .filter(
            ModelHasPermission::model_type.eq("User")
                & ModelHasPermission::model_id.eq(user.id)
                & ModelHasPermission::permission_id.eq(permission.id),
        )
        .first()
        .await?;

    if let Some(ref item) = direct_override {
        if item.effect.eq_ignore_ascii_case("deny") && !is_protected_super_admin_permission(user, permission_name) {
            return Ok(false);
        }
        if item.effect.eq_ignore_ascii_case("allow") {
            return Ok(true);
        }
    }

    let req_tier = effective_permission_min_tier(&permission);
    if ws_rank < saas_tier_rank(req_tier) {
        return Ok(false);
    }

    let role_ids = resolve_user_role_ids(user).await?;
    for role_id in role_ids {
        let has_link = RoleHasPermission::query()
            .filter(RoleHasPermission::role_id.eq(role_id) & RoleHasPermission::permission_id.eq(permission.id))
            .count()
            .await?
            > 0;
        if has_link {
            return Ok(true);
        }
    }

    Ok(false)
}

pub fn format_permission_denied_message(
    feature_label: &str,
    required_tier: &str,
    ws_tier: &str,
    role_label: &str,
) -> String {
    if saas_tier_rank(ws_tier) < saas_tier_rank(required_tier) {
        format!(
            "{feature_label} tersedia mulai paket {}. Tingkatkan paket di menu Paket & Tagihan.",
            User::plan_tier_label(required_tier)
        )
    } else {
        format!(
            "{feature_label} tidak tersedia untuk peran {role_label}. Hubungi Pemilik Toko jika Anda memerlukan akses."
        )
    }
}

pub async fn permission_denied_message(
    user: &User,
    permission_name: &str,
    feature_label: &str,
) -> laravel::Result<String> {
    let ws_tier = resolve_workspace_plan_tier(user).await?;
    let perm_opt = Permission::query()
        .filter(Permission::name.eq(permission_name) & Permission::guard_name.eq("web"))
        .first()
        .await?;

    if let Some(ref perm) = perm_opt {
        let direct = ModelHasPermission::query()
            .filter(
                ModelHasPermission::model_type.eq("User")
                    & ModelHasPermission::model_id.eq(user.id)
                    & ModelHasPermission::permission_id.eq(perm.id),
            )
            .first()
            .await?;
        if direct.is_some_and(|item| item.effect.eq_ignore_ascii_case("deny"))
            && !is_protected_super_admin_permission(user, permission_name)
        {
            return Ok(format!(
                "Fitur {feature_label} dinonaktifkan sementara untuk akun Anda oleh Super Admin."
            ));
        }
    }

    let required_tier = perm_opt
        .as_ref()
        .map(effective_permission_min_tier)
        .unwrap_or_else(|| default_min_tier_for_permission(permission_name));

    Ok(format_permission_denied_message(
        feature_label,
        required_tier,
        ws_tier,
        user.role_label(),
    ))
}

pub async fn ensure_user_permission(user: &User, permission_name: &str, feature_label: &str) -> laravel::Result<()> {
    if user_has_permission(user, permission_name).await? {
        return Ok(());
    }

    let msg = permission_denied_message(user, permission_name, feature_label).await?;
    Err(laravel::abort_with(403, msg))
}

pub fn access_tier_for_permissions(role_name: &str, permissions: &[String]) -> &'static str {
    if role_name == ROLE_SUPER_ADMIN || permissions.iter().any(|perm| perm.starts_with("platform.")) {
        return PLAN_INTERNAL;
    }
    if permissions.iter().any(|perm| perm == "gate.approve_c") {
        return PLAN_PRO;
    }
    if permissions
        .iter()
        .any(|perm| perm == "gate.approve_b" || perm == "ops.manage")
    {
        return PLAN_PLUS;
    }
    PLAN_FREE
}

pub async fn user_permission_profile(user: &User) -> laravel::Result<UserPermissionProfile> {
    let ws_tier = resolve_workspace_plan_tier(user).await?;
    let ws_rank = saas_tier_rank(ws_tier);

    let roles = Role::query().filter(Role::guard_name.eq("web")).get().await?;
    let permissions = Permission::query()
        .filter(Permission::guard_name.eq("web"))
        .order_by(Permission::id.asc())
        .get()
        .await?;

    if roles.is_empty() || permissions.is_empty() {
        let role_granted: Vec<String> = default_permissions_for_role(&user.role)
            .iter()
            .map(|perm| (*perm).to_string())
            .collect();
        let effective: Vec<String> = role_granted
            .iter()
            .filter(|perm| ws_rank >= saas_tier_rank(default_min_tier_for_permission(perm)))
            .cloned()
            .collect();
        return Ok(UserPermissionProfile {
            effective,
            role_granted,
            user_allowed: Vec::new(),
            user_denied: Vec::new(),
        });
    }

    let role_ids = resolve_user_role_ids(user).await?;
    let role_links = RoleHasPermission::query().get().await?;
    let granted_ids: std::collections::HashSet<u64> = role_links
        .into_iter()
        .filter(|link| role_ids.contains(&link.role_id))
        .map(|link| link.permission_id)
        .collect();

    let user_overrides = ModelHasPermission::query()
        .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(user.id))
        .get()
        .await?;
    let override_map: std::collections::HashMap<u64, String> = user_overrides
        .into_iter()
        .map(|item| (item.permission_id, item.effect.to_ascii_lowercase()))
        .collect();

    let mut effective = Vec::new();
    let mut role_granted = Vec::new();
    let mut user_allowed = Vec::new();
    let mut user_denied = Vec::new();

    for perm in permissions {
        if perm.name.starts_with("platform.") && !user.is_super_admin() {
            continue;
        }

        let in_role = granted_ids.contains(&perm.id);
        if in_role {
            role_granted.push(perm.name.clone());
        }

        match override_map.get(&perm.id).map(String::as_str) {
            Some("deny") if !is_protected_super_admin_permission(user, &perm.name) => {
                user_denied.push(perm.name);
            }
            Some("allow") => {
                user_allowed.push(perm.name.clone());
                effective.push(perm.name);
            }
            _ => {
                let tier_ok = ws_rank >= saas_tier_rank(effective_permission_min_tier(&perm));
                if in_role && tier_ok {
                    effective.push(perm.name);
                }
            }
        }
    }

    Ok(UserPermissionProfile {
        effective,
        role_granted,
        user_allowed,
        user_denied,
    })
}

pub async fn user_permissions(user: &User) -> laravel::Result<Vec<String>> {
    Ok(user_permission_profile(user).await?.effective)
}

pub async fn set_role_permission(role_id: u64, permission_id: u64, granted: bool) -> laravel::Result<()> {
    if granted {
        RoleHasPermission::first_or_create(
            RoleHasPermission::role_id.eq(role_id) & RoleHasPermission::permission_id.eq(permission_id),
            create!(RoleHasPermission {
                role_id: role_id,
                permission_id: permission_id,
            }),
        )
        .await?;
    } else {
        RoleHasPermission::query()
            .filter(RoleHasPermission::role_id.eq(role_id) & RoleHasPermission::permission_id.eq(permission_id))
            .delete()
            .await?;
    }

    Ok(())
}

pub async fn set_user_permission_override(user_id: u64, permission_id: u64, mode: &str) -> laravel::Result<()> {
    let existing = ModelHasPermission::query()
        .filter(
            ModelHasPermission::model_type.eq("User")
                & ModelHasPermission::model_id.eq(user_id)
                & ModelHasPermission::permission_id.eq(permission_id),
        )
        .first()
        .await?;

    if mode == "inherit" {
        if existing.is_some() {
            ModelHasPermission::query()
                .filter(
                    ModelHasPermission::model_type.eq("User")
                        & ModelHasPermission::model_id.eq(user_id)
                        & ModelHasPermission::permission_id.eq(permission_id),
                )
                .delete()
                .await?;
        }
        return Ok(());
    }

    let effect = if mode == "deny" { "deny" } else { "allow" };
    if let Some(mut row) = existing {
        update!(row {
            effect: effect.to_string(),
        })
        .await?;
    } else {
        create!(ModelHasPermission {
            permission_id: permission_id,
            model_type: "User",
            model_id: user_id,
            effect,
        })
        .await?;
    }

    Ok(())
}

pub async fn reset_user_permission_overrides(user_id: u64) -> laravel::Result<()> {
    ModelHasPermission::query()
        .filter(ModelHasPermission::model_type.eq("User") & ModelHasPermission::model_id.eq(user_id))
        .delete()
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn permission_denied_messages_use_plain_indonesian() {
        let tier_msg = format_permission_denied_message("Persetujuan Gerbang B", PLAN_PLUS, PLAN_FREE, "Pemilik Toko");
        assert!(tier_msg.contains("paket Plus"));
        assert!(!tier_msg.contains("Spatie"));
        assert!(!tier_msg.contains("gate."));

        let role_msg = format_permission_denied_message("Persetujuan Gerbang B", PLAN_PLUS, PLAN_PRO, "Staf Gudang");
        assert!(role_msg.contains("Staf Gudang"));
        assert!(!role_msg.contains("Spatie"));
        assert!(!role_msg.contains("gate."));
    }
}
