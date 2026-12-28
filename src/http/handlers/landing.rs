use laravel::auth::Auth;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::{InvalidInput, ValidRequest};
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::billing::midtrans_client_props;
use crate::models::{User, user_permissions};
use crate::services::crypto::sha256_hex;
use crate::services::midtrans::SAAS_PLAN_CATALOG;
use crate::services::sanitize;

const CONTACT_MAX_PER_WINDOW: u32 = 5;
const CONTACT_WINDOW_SECS: i64 = 300;

#[laravel::input]
#[validate(anyone)]
pub struct ContactInput {
    #[validate(required, max_length(80))]
    pub first_name: String,
    #[validate(required, max_length(80))]
    pub last_name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(required, min_length(8), max_length(2000))]
    pub message: String,
    #[serde(default)]
    pub agreed: bool,
}

async fn load_public_stats() -> laravel::Result<Value> {
    Ok(json!({
        "ordersAudited": 450,
        "storesConnected": 3,
        "gatesEnforced": 3,
        "coreFeatures": 8,
        "addonFeatures": 6,
    }))
}

pub async fn show(auth: Auth<User>) -> laravel::Result<Page> {
    let user = auth.user().await?;
    let signed_in = user.is_some();
    let (current_plan, can_purchase) = match user {
        Some(ref account) => {
            let permissions = user_permissions(account).await?;
            (
                Some(account.effective_plan_tier(&permissions)),
                account.can_manage_team(),
            )
        }
        None => (None, false),
    };
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "Landing",
        props! {
            signedIn => signed_in,
            currentPlan => current_plan,
            canPurchase => can_purchase,
            aiEngineMode => integrations.engine_mode(),
            stats,
            plans => SAAS_PLAN_CATALOG.to_vec(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn pricing(auth: Auth<User>) -> laravel::Result<Page> {
    let user = auth.user().await?;
    let signed_in = user.is_some();
    let (current_plan, can_purchase) = match user {
        Some(ref account) => {
            let permissions = user_permissions(account).await?;
            (
                Some(account.effective_plan_tier(&permissions)),
                account.can_manage_team(),
            )
        }
        None => (None, false),
    };

    Ok(inertia::render(
        "Pricing",
        props! {
            signedIn => signed_in,
            currentPlan => current_plan,
            canPurchase => can_purchase,
            plans => SAAS_PLAN_CATALOG.to_vec(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn features(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "Features",
        props! {
            signedIn => signed_in,
            aiEngineMode => integrations.engine_mode(),
            stats,
        },
    ))
}

pub async fn about(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "About",
        props! {
            signedIn => signed_in,
            stats,
        },
    ))
}

pub async fn blog(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;

    Ok(inertia::render(
        "Blog",
        props! {
            signedIn => signed_in,
        },
    ))
}

pub async fn contact(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;

    Ok(inertia::render(
        "Contact",
        props! {
            signedIn => signed_in,
        },
    ))
}

pub async fn submit_contact(input: ValidRequest<ContactInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let rl_key = format!("nw_rl_contact_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, CONTACT_MAX_PER_WINDOW, CONTACT_WINDOW_SECS).await {
        return Err(InvalidInput::new()
            .with(
                "email",
                format!("Terlalu banyak pesan dikirim dari jaringan ini. Silakan tunggu {wait_secs} detik."),
            )
            .into());
    }

    let safe_first = sanitize::clean_single_line(&form.first_name, 80);
    let safe_last = sanitize::clean_single_line(&form.last_name, 80);
    let safe_email = sanitize::clean_single_line(&form.email, 160);

    tracing::info!(
        first_name = %safe_first,
        last_name = %safe_last,
        email = %safe_email,
        agreed = form.agreed,
        "Nusawache public contact inquiry received"
    );

    inertia::flash("contact_sent_name", safe_first.clone())?;
    inertia::flash(
        "contact_sent",
        format!(
            "Terima kasih, {safe_first}! Pesan Anda sudah kami terima dan akan segera ditindaklanjuti oleh tim Nusawache."
        ),
    )?;
    Ok(Redirect::back())
}
