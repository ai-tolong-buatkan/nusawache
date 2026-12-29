use laravel::db::seeder;
use laravel::model::{create, update};
use serde_json::json;

use crate::config::services::SuperAdminConfig;
use crate::models::{ROLE_SUPER_ADMIN, User, sync_user_role_pivot};
use crate::services::audit;

#[seeder]
pub async fn super_admin() -> laravel::Result<()> {
    super::rbac().await?;

    let config = laravel::config();
    let seed_cfg = config.section::<SuperAdminConfig>();
    let email = seed_cfg.email.trim().to_lowercase();
    let name = seed_cfg.name.trim();
    let password = seed_cfg.password.as_str();

    if !matches!(
        config.app.env,
        laravel::config::app::Environment::Local | laravel::config::app::Environment::Testing
    ) && (password.trim().is_empty() || password == "SuperAdmin#2026")
    {
        return Err(laravel::abort_with(
            500,
            "SUPER_ADMIN_PASSWORD wajib diubah dari nilai default sebelum menjalankan seeder di produksi.",
        ));
    }

    let mut admin = User::first_or_create(
        User::email.eq(&email),
        create!(User {
            name: name,
            email_verified_at: laravel::now(),
            password: password,
            role: ROLE_SUPER_ADMIN,
            entity_name: "Nusawache Platform",
            npwp16: "0000000000000000",
            tax_status: "platform_owner",
            has_exemption_letter: false,
            is_sandbox: false,
            is_active: true,
            failed_login_attempts: 0,
            ..
        }),
    )
    .await?;

    if admin.role != ROLE_SUPER_ADMIN || !admin.is_active || admin.is_sandbox {
        update!(admin {
            role: ROLE_SUPER_ADMIN,
            is_active: true,
            is_sandbox: false,
        })
        .await?;
    }

    sync_user_role_pivot(admin.id, ROLE_SUPER_ADMIN).await?;

    audit::record(
        admin.id,
        "SEEDER",
        "DatabaseSeeder",
        "rbac",
        "SEED_SUPER_ADMIN · Akun Super Admin & fondasi RBAC Spatie siap",
        &format!("USER-{}", admin.id),
        &json!({ "email": admin.email, "role": ROLE_SUPER_ADMIN }),
        "Aktif",
    )
    .await?;

    Ok(())
}
