mod rbac;
mod super_admin;

use laravel::db::seeder;
use laravel::model::create;

use crate::actions::sandbox;
use crate::models::{ROLE_OWNER, User, sync_user_role_pivot};

pub use rbac::rbac;
pub use super_admin::super_admin;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    rbac().await?;
    super_admin().await?;

    let user = User::first_or_create(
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

    sync_user_role_pivot(user.id, &user.role).await?;
    sandbox::seed_sandbox_for_user(&user, false).await?;

    Ok(())
}
