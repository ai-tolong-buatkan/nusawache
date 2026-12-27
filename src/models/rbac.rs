use laravel::model::{create, model};
use laravel::time::Timestamp;

use crate::models::user::{
    ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_OWNER, ROLE_SUPER_ADMIN, ROLE_WAREHOUSE_ADMIN, User,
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

pub struct RoleSpec {
    pub name: &'static str,
    pub display_name: &'static str,
    pub description: &'static str,
}

pub struct PermissionSpec {
    pub name: &'static str,
    pub group_name: &'static str,
    pub description: &'static str,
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

pub const PERMISSION_SPECS: [PermissionSpec; 11] = [
    PermissionSpec {
        name: "platform.admin",
        group_name: "Platform & Super Admin",
        description: "Akses konsol Super Admin (/admin) dan statistik lintas sistem.",
    },
    PermissionSpec {
        name: "platform.maintenance",
        group_name: "Platform & Super Admin",
        description: "Mengaktifkan atau mematikan Mode Maintenance (HTTP 503).",
    },
    PermissionSpec {
        name: "platform.users.manage",
        group_name: "Platform & Super Admin",
        description: "Mengubah peran, menonaktifkan akun, dan membuka kunci lockout pengguna.",
    },
    PermissionSpec {
        name: "platform.rbac.manage",
        group_name: "Platform & Super Admin",
        description: "Mengelola matriks izin Role dan Permission (Spatie RBAC).",
    },
    PermissionSpec {
        name: "platform.sandbox.seed",
        group_name: "Platform & Super Admin",
        description: "Menyemai ulang dataset Judge Sandbox 450 order.",
    },
    PermissionSpec {
        name: "sales.ingest",
        group_name: "Operasional UMKM",
        description: "Mengunggah CSV mutasi marketplace dan mengelola HPP SKU.",
    },
    PermissionSpec {
        name: "vault.upload",
        group_name: "Operasional UMKM",
        description: "Mengunggah bukti timbangan dan resi ke Evidence Vault.",
    },
    PermissionSpec {
        name: "agent.run",
        group_name: "Operasional UMKM",
        description: "Menjalankan agen AI forensik pencairan dan kepatuhan pajak.",
    },
    PermissionSpec {
        name: "gate.approve_low",
        group_name: "Otorisasi HITL",
        description: "Memutuskan Gate A banding payout dan Gate B koreksi harga <=10%.",
    },
    PermissionSpec {
        name: "gate.approve_c",
        group_name: "Otorisasi HITL",
        description: "Mengunci kertas kerja pajak PMK 37/2025 pada Gate C (khusus Owner).",
    },
    PermissionSpec {
        name: "tax.export",
        group_name: "Kepatuhan & Audit",
        description: "Membaca log audit SHA-256 dan mengunduh ekspor CSV Coretax.",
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
        ],
        ROLE_OWNER => &[
            "sales.ingest",
            "vault.upload",
            "agent.run",
            "gate.approve_low",
            "gate.approve_c",
            "tax.export",
        ],
        ROLE_FINANCE_ADMIN => &[
            "sales.ingest",
            "vault.upload",
            "agent.run",
            "gate.approve_low",
            "tax.export",
        ],
        ROLE_WAREHOUSE_ADMIN => &["vault.upload"],
        ROLE_ACCOUNTANT => &["tax.export"],
        _ => &[],
    }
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

pub async fn user_has_permission(user: &User, permission_name: &str) -> laravel::Result<bool> {
    let role_count = Role::query().count().await?;
    if role_count == 0 {
        return Ok(default_permissions_for_role(&user.role).contains(&permission_name));
    }

    let Some(permission) = Permission::query()
        .filter(Permission::name.eq(permission_name) & Permission::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(false);
    };

    let assigned_rows = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user.id))
        .get()
        .await?;

    if !assigned_rows.is_empty() {
        for pivot in assigned_rows {
            let has_link = RoleHasPermission::query()
                .filter(
                    RoleHasPermission::role_id.eq(pivot.role_id) & RoleHasPermission::permission_id.eq(permission.id),
                )
                .count()
                .await?
                > 0;
            if has_link {
                return Ok(true);
            }
        }
        return Ok(false);
    }

    let Some(role) = Role::query()
        .filter(Role::name.eq(&user.role) & Role::guard_name.eq("web"))
        .first()
        .await?
    else {
        return Ok(false);
    };

    let has_link = RoleHasPermission::query()
        .filter(RoleHasPermission::role_id.eq(role.id) & RoleHasPermission::permission_id.eq(permission.id))
        .count()
        .await?
        > 0;

    Ok(has_link)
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
