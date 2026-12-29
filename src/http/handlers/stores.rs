use laravel::auth::Authenticated;
use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Store, User, max_stores_for_tier, resolve_workspace_plan_tier};
use crate::services::audit;
use crate::services::sanitize;

#[laravel::input]
#[validate(authenticated)]
pub struct StoreMarketplaceInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[validate(required, max_length(24))]
    pub platform: String,
    pub contract_fee_bps: Option<i32>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateStoreInput {
    #[validate(max_length(120))]
    pub name: Option<String>,
    pub active: Option<bool>,
    pub contract_fee_bps: Option<i32>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreMarketplaceInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "sales.ingest", "Tambah Toko Marketplace").await?;

    let owner_id = user.owner_id();
    let platform = sanitize::normalize_platform(&input.platform);
    if !matches!(platform, "shopee" | "tiktok" | "tokopedia") {
        return Err(laravel::abort_with(
            422,
            "Pilih kanal marketplace yang valid: Shopee, TikTok Shop, atau Tokopedia.",
        ));
    }

    if Store::query()
        .filter(Store::user_id.eq(owner_id) & Store::platform.eq(platform))
        .first()
        .await?
        .is_some()
    {
        return Err(laravel::abort_with(
            422,
            "Toko untuk marketplace tersebut sudah terdaftar. Aktifkan atau ubah di daftar toko.",
        ));
    }

    let ws_tier = resolve_workspace_plan_tier(&user).await?;
    let max_stores = max_stores_for_tier(ws_tier);
    let active_stores = Store::query()
        .filter(Store::user_id.eq(owner_id) & Store::active.eq(true))
        .count()
        .await? as usize;
    if active_stores >= max_stores {
        return Err(laravel::abort_with(
            403,
            format!(
                "Paket {} dibatasi maksimal {} toko marketplace aktif. Nonaktifkan toko lain atau upgrade paket di Paket & Tagihan.",
                User::plan_tier_label(ws_tier),
                max_stores
            ),
        ));
    }

    let clean_name = sanitize::clean_single_line(&input.name, 120);
    if clean_name.is_empty() {
        return Err(laravel::abort_with(422, "Nama toko wajib diisi."));
    }
    let fee_bps = input.contract_fee_bps.unwrap_or(600).clamp(100, 2500);

    let created = create!(Store {
        user_id: owner_id,
        name: &clean_name,
        platform: platform,
        shop_code: format!("{}-{}", platform.to_uppercase(), owner_id),
        contract_fee_bps: fee_bps,
        active: true,
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "ingest",
        &format!("STORE_CREATED · Tambah toko {} ({})", created.name, created.platform),
        &created.shop_code,
        &json!({ "store_id": created.id, "platform": created.platform }),
        "Aktif",
    )
    .await?;

    inertia::flash("toast", format!("Toko {} berhasil ditambahkan.", created.name))?;
    Ok(Redirect::back())
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UpdateStoreInput>,
) -> laravel::Result<Redirect> {
    crate::models::ensure_user_permission(&user, "sales.ingest", "Kelola Toko Marketplace").await?;

    let owner_id = user.owner_id();
    let mut target = Store::query()
        .filter(Store::id.eq(id) & Store::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let next_name = input
        .name
        .as_deref()
        .map(|n| sanitize::clean_single_line(n, 120))
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| target.name.clone());
    let next_fee_bps = input
        .contract_fee_bps
        .unwrap_or(target.contract_fee_bps)
        .clamp(100, 2500);
    let next_active = input.active.unwrap_or(target.active);

    if next_active && !target.active {
        let ws_tier = resolve_workspace_plan_tier(&user).await?;
        let max_stores = max_stores_for_tier(ws_tier);
        let active_stores = Store::query()
            .filter(Store::user_id.eq(owner_id) & Store::active.eq(true))
            .count()
            .await? as usize;
        if active_stores >= max_stores {
            return Err(laravel::abort_with(
                403,
                format!(
                    "Paket {} hanya mengizinkan {} toko aktif. Nonaktifkan toko lain terlebih dahulu atau upgrade paket.",
                    User::plan_tier_label(ws_tier),
                    max_stores
                ),
            ));
        }
    }

    update!(target {
        name: next_name,
        contract_fee_bps: next_fee_bps,
        active: next_active,
    })
    .await?;

    let status_label = if target.active { "Aktif" } else { "Nonaktif" };
    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "ingest",
        &format!("STORE_UPDATED · Toko {} disetel {}", target.name, status_label),
        &target.shop_code,
        &json!({ "store_id": target.id, "active": target.active }),
        status_label,
    )
    .await?;

    inertia::flash("toast", format!("Toko {} diperbarui ({status_label}).", target.name))?;
    Ok(Redirect::back())
}
