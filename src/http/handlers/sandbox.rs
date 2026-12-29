use laravel::auth::{Auth, Authenticated};
use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use crate::actions::platform_settings::get_site_server_settings;
use crate::actions::sandbox;
use crate::http::handlers::dashboard;
use crate::models::{
    ROLE_ACCOUNTANT, ROLE_FINANCE_ADMIN, ROLE_OWNER, ROLE_SUPER_ADMIN, ROLE_WAREHOUSE_ADMIN, User, VALID_ROLES,
    sync_user_role_pivot,
};
use crate::services::crypto::sha256_hex;
use crate::services::sanitize;

const SANDBOX_ENTER_MAX_PER_MIN: u32 = 10;

#[laravel::input]
#[validate(anyone)]
pub struct SandboxEnterInput {
    pub role: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct SwitchRoleInput {
    #[validate(required)]
    pub role: String,
}

fn normalize_role(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or(ROLE_OWNER).trim().to_lowercase().as_str() {
        "super_admin" | "super admin" | "superadmin" | "super admin · pemilik website" | "platform" => {
            ROLE_SUPER_ADMIN
        }
        "owner" | "pemilik toko" | "owner · akses penuh" | "owner · ceo umkm" | "ceo" | "owner (ceo)" => ROLE_OWNER,
        "finance_admin" | "admin" | "admin keuangan" | "staf keuangan" | "keuangan" => ROLE_FINANCE_ADMIN,
        "warehouse_admin" | "gudang" | "admin gudang" | "staf gudang" => ROLE_WAREHOUSE_ADMIN,
        "accountant" | "akuntan" | "akuntan eksternal" | "akuntan pajak" => ROLE_ACCOUNTANT,
        _ => ROLE_OWNER,
    }
}

pub async fn enter(auth: Auth<User>, input: ValidRequest<SandboxEnterInput>) -> laravel::Result<Redirect> {
    let site_cfg = get_site_server_settings().await;
    if !site_cfg.sandbox_enabled {
        return Err(laravel::abort_with(
            403,
            "Akses Judge Sandbox sedang dinonaktifkan sementara oleh Super Admin.",
        ));
    }

    let (form, request) = input.into_parts();
    let rl_key = format!("nw_rl_sandbox_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SANDBOX_ENTER_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan membuka Sandbox. Tunggu {wait_secs} detik."),
        ));
    }

    let target_role = normalize_role(form.role.as_deref());

    if target_role == ROLE_SUPER_ADMIN {
        let mut admin = User::first_or_create(
            User::email.eq("superadmin@nusawache.id"),
            create!(User {
                name: "Platform Maintainer Nusawache",
                email_verified_at: laravel::now(),
                password: "password123",
                role: ROLE_SUPER_ADMIN,
                entity_name: "Nusawache Platform",
                npwp16: "0000000000000000",
                tax_status: "platform_owner",
                has_exemption_letter: false,
                is_sandbox: true,
                is_active: true,
                failed_login_attempts: 0,
                ..
            }),
        )
        .await?;

        if admin.role != ROLE_SUPER_ADMIN || !admin.is_sandbox || !admin.is_active {
            update!(admin {
                role: ROLE_SUPER_ADMIN,
                is_sandbox: true,
                is_active: true,
            })
            .await?;
        }

        sync_user_role_pivot(admin.id, ROLE_SUPER_ADMIN).await?;
        auth.login(&admin).await?;
        inertia::flash(
            "toast",
            "Judge Sandbox aktif sebagai Super Admin · Pemilik Website (Konsol Maintenance & Tata Kelola).",
        )?;
        return Ok(redirect!(crate::http::handlers::super_admin::index));
    }

    let mut user = User::first_or_create(
        User::email.eq("keuangan@fesyen-nusantara.id"),
        create!(User {
            name: "Muhammad Fikri Haikal",
            email_verified_at: laravel::now(),
            password: "password123",
            role: target_role,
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

    if user.role != target_role || !user.is_sandbox || !user.is_active {
        update!(user {
            role: target_role,
            is_sandbox: true,
            is_active: true,
        })
        .await?;
    }

    sync_user_role_pivot(user.id, target_role).await?;
    sandbox::seed_sandbox_for_user(&user, false).await?;
    auth.login(&user).await?;

    inertia::flash(
        "toast",
        format!(
            "Sandbox aktif sebagai {} dengan 450 pesanan siap dicek.",
            user.role_label()
        ),
    )?;
    Ok(redirect!(dashboard::show))
}

pub async fn reset(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    if !user.is_sandbox && !user.is_super_admin() {
        return Err(laravel::abort_with(
            403,
            "Reset 450 pesanan hanya tersedia untuk akun Judge Sandbox.",
        ));
    }

    if user.is_super_admin() {
        if let Some(merchant) = User::query()
            .filter(User::email.eq("keuangan@fesyen-nusantara.id"))
            .first()
            .await?
        {
            sandbox::seed_sandbox_for_user(&merchant, true).await?;
        }
        inertia::flash(
            "toast",
            "Dataset Sandbox UMKM (Toko Fesyen Nusantara · 450 order) berhasil direset.",
        )?;
        return Ok(Redirect::back());
    }

    sandbox::seed_sandbox_for_user(&user, true).await?;
    inertia::flash(
        "toast",
        "Data Sandbox dimuat ulang: 450 pesanan, 3 toko, 6 SKU, dan 3 gerbang persetujuan.",
    )?;
    Ok(Redirect::back())
}

pub async fn switch_role(
    auth: Auth<User>,
    Authenticated(mut user): Authenticated<User>,
    Valid(input): Valid<SwitchRoleInput>,
) -> laravel::Result<Redirect> {
    // Only isolated Sandbox accounts may self-switch roles to test RBAC; real/staff accounts cannot escalate.
    if !user.is_sandbox || user.team_owner_id.is_some() {
        return Err(laravel::abort_with(
            403,
            "Pergantian peran mandiri hanya diizinkan pada akun Judge Sandbox.",
        ));
    }

    let next_role = normalize_role(Some(&input.role));
    if !VALID_ROLES.contains(&next_role) {
        return Err(laravel::abort_with(422, "Peran pengguna tidak dikenali."));
    }

    if next_role == ROLE_SUPER_ADMIN {
        let mut admin = User::first_or_create(
            User::email.eq("superadmin@nusawache.id"),
            create!(User {
                name: "Platform Maintainer Nusawache",
                email_verified_at: laravel::now(),
                password: "password123",
                role: ROLE_SUPER_ADMIN,
                entity_name: "Nusawache Platform",
                npwp16: "0000000000000000",
                tax_status: "platform_owner",
                has_exemption_letter: false,
                is_sandbox: true,
                is_active: true,
                failed_login_attempts: 0,
                ..
            }),
        )
        .await?;

        if admin.role != ROLE_SUPER_ADMIN || !admin.is_sandbox || !admin.is_active {
            update!(admin {
                role: ROLE_SUPER_ADMIN,
                is_sandbox: true,
                is_active: true,
            })
            .await?;
        }

        sync_user_role_pivot(admin.id, ROLE_SUPER_ADMIN).await?;
        auth.login(&admin).await?;
        inertia::flash("toast", format!("Peran aktif diubah menjadi {}.", admin.role_label()))?;
        return Ok(redirect!(crate::http::handlers::super_admin::index));
    }

    if user.email == "superadmin@nusawache.id" {
        let mut merchant = User::first_or_create(
            User::email.eq("keuangan@fesyen-nusantara.id"),
            create!(User {
                name: "Muhammad Fikri Haikal",
                email_verified_at: laravel::now(),
                password: "password123",
                role: next_role,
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

        if merchant.role != next_role || !merchant.is_sandbox || !merchant.is_active {
            update!(merchant {
                role: next_role,
                is_sandbox: true,
                is_active: true,
            })
            .await?;
        }

        sync_user_role_pivot(merchant.id, next_role).await?;
        sandbox::seed_sandbox_for_user(&merchant, false).await?;
        auth.login(&merchant).await?;
        inertia::flash(
            "toast",
            format!("Peran aktif diubah menjadi {}.", merchant.role_label()),
        )?;
        return Ok(redirect!(dashboard::show));
    }

    update!(user { role: next_role }).await?;
    sync_user_role_pivot(user.id, next_role).await?;
    inertia::flash("toast", format!("Peran aktif diubah menjadi {}.", user.role_label()))?;
    Ok(Redirect::back())
}
