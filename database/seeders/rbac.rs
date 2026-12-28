use laravel::db::seeder;
use laravel::model::{create, update};

use crate::models::{PERMISSION_SPECS, Permission, ROLE_SPECS, Role, RoleHasPermission, default_permissions_for_role};

#[seeder]
pub async fn rbac() -> laravel::Result<()> {
    for spec in ROLE_SPECS {
        Role::first_or_create(
            Role::name.eq(spec.name) & Role::guard_name.eq("web"),
            create!(Role {
                name: spec.name,
                guard_name: "web",
                display_name: spec.display_name,
                description: spec.description,
                ..
            }),
        )
        .await?;
    }

    for spec in PERMISSION_SPECS {
        let mut perm = Permission::first_or_create(
            Permission::name.eq(spec.name) & Permission::guard_name.eq("web"),
            create!(Permission {
                name: spec.name,
                guard_name: "web",
                group_name: spec.group_name,
                description: spec.description,
                min_tier: spec.min_tier,
                ..
            }),
        )
        .await?;

        if perm.min_tier.trim().is_empty() {
            update!(perm {
                min_tier: spec.min_tier.to_string(),
                group_name: spec.group_name.to_string(),
                description: spec.description.to_string(),
            })
            .await?;
        }
    }

    for spec in ROLE_SPECS {
        let role = Role::query()
            .filter(Role::name.eq(spec.name) & Role::guard_name.eq("web"))
            .first_or_fail()
            .await?;

        for perm_name in default_permissions_for_role(spec.name) {
            let perm = Permission::query()
                .filter(Permission::name.eq(*perm_name) & Permission::guard_name.eq("web"))
                .first_or_fail()
                .await?;

            RoleHasPermission::first_or_create(
                RoleHasPermission::role_id.eq(role.id) & RoleHasPermission::permission_id.eq(perm.id),
                create!(RoleHasPermission {
                    role_id: role.id,
                    permission_id: perm.id,
                }),
            )
            .await?;
        }
    }

    Ok(())
}
