use laravel::auth::{Auth, Authenticated};
use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use crate::actions::sandbox;
use crate::http::handlers::dashboard;
use crate::models::{ROLE_OWNER, User, VALID_ROLES};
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
        "owner" | "pemilik toko" | "owner · akses penuh" => "owner",
        "finance_admin" | "admin" | "admin keuangan" => "finance_admin",
        "warehouse_admin" | "gudang" | "admin gudang" => "warehouse_admin",
        "accountant" | "akuntan" | "akuntan eksternal" => "accountant",
        _ => "owner",
    }
}

pub async fn enter(auth: Auth<User>, input: ValidRequest<SandboxEnterInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let rl_key = format!("nw_rl_sandbox_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, SANDBOX_ENTER_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan membuka Sandbox. Tunggu {wait_secs} detik."),
        ));
    }

    let target_role = normalize_role(form.role.as_deref());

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
            ..
        }),
    )
    .await?;

    if user.role != target_role || !user.is_sandbox {
        update!(user {
            role: target_role,
            is_sandbox: true,
        })
        .await?;
    }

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
    if !user.is_sandbox {
        return Err(laravel::abort_with(
            403,
            "Reset 450 pesanan hanya tersedia untuk akun Judge Sandbox.",
        ));
    }

    sandbox::seed_sandbox_for_user(&user, true).await?;
    inertia::flash(
        "toast",
        "Data Sandbox dimuat ulang: 450 pesanan, 3 toko, 6 SKU, dan 3 gerbang persetujuan.",
    )?;
    Ok(Redirect::back())
}

pub async fn switch_role(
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

    update!(user { role: next_role }).await?;
    inertia::flash("toast", format!("Peran aktif diganti menjadi {}.", user.role_label()))?;
    Ok(Redirect::back())
}
