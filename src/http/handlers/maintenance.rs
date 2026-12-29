use laravel::cookie::Cookie;
use laravel::inertia;
use laravel::prelude::*;
use laravel::time::ToSpan;

use crate::actions::platform_settings::get_maintenance_config;
use crate::http::middleware::MAINTENANCE_BYPASS_COOKIE;
use crate::services::totp::constant_time_eq;

/// Grants a temporary signed/encrypted browser cookie bypass when presented with the secret maintenance token.
pub async fn bypass(Params(secret): Params<String>) -> laravel::Result<Redirect> {
    let cfg = get_maintenance_config().await;
    let candidate = secret.trim();

    if candidate.is_empty()
        || cfg.bypass_secret.trim().is_empty()
        || !constant_time_eq(cfg.bypass_secret.trim().as_bytes(), candidate.as_bytes())
    {
        return Err(laravel::abort_with(404, "Halaman tidak ditemukan."));
    }

    let Some(digest) = cfg.bypass_digest() else {
        return Err(laravel::abort_with(404, "Halaman tidak ditemukan."));
    };

    inertia::flash(
        "toast",
        "Mode bypass maintenance aktif untuk browser Anda. Publik tetap melihat halaman 503.",
    )?;

    Ok(Redirect::to("/").with_cookie(
        Cookie::new(MAINTENANCE_BYPASS_COOKIE, digest)
            .path("/")
            .http_only(true)
            .max_age(12.hours()),
    ))
}

/// Clears the maintenance bypass cookie so the browser returns to standard visitor behavior.
pub async fn clear_bypass() -> laravel::Result<Redirect> {
    inertia::flash("toast", "Mode bypass maintenance telah dicabut dari browser ini.")?;

    Ok(Redirect::to("/").without_cookie(Cookie::new(MAINTENANCE_BYPASS_COOKIE, "").path("/")))
}
