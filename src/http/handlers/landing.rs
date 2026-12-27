use laravel::auth::Auth;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::models::User;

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
    let signed_in = auth.check().await?;
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "Landing",
        props! {
            signedIn => signed_in,
            aiEngineMode => integrations.engine_mode(),
            stats,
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

pub async fn submit_contact(Valid(input): Valid<ContactInput>) -> laravel::Result<Redirect> {
    tracing::info!(
        first_name = %input.first_name,
        last_name = %input.last_name,
        email = %input.email,
        agreed = input.agreed,
        "Nusawache public contact inquiry received"
    );

    let trimmed_name = input.first_name.trim().to_string();
    inertia::flash("contact_sent_name", trimmed_name.clone())?;
    inertia::flash(
        "contact_sent",
        format!(
            "Terima kasih, {trimmed_name}! Pesan Anda sudah kami terima dan akan segera ditindaklanjuti oleh tim Nusawache."
        ),
    )?;
    Ok(Redirect::back())
}
