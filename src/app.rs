use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, ImageType, OgImage, OgType, Robots, TwitterCard};
use laravel::{Application, inertia, model};

use crate::http::middleware::{HandleInertiaRequests, apply_security_headers};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(apply_security_headers)
                    .append(crate::http::middleware::enforce_idle_session)
                    .append(inertia::middleware(HandleInertiaRequests))
                    .append(crate::http::middleware::account_security_headers)
                    .append(crate::http::middleware::maintenance_mode);
            });
            middleware.api(|api| {
                api.append(apply_security_headers);
            });
        })
        .with_head(|head, _config| {
            let default_og = OgImage::new("/images/og/default.png")
                .size(1200, 630)
                .mime(ImageType::Png)
                .alt("Nusawache.web.id — Platform Audit Pencairan Marketplace & Pajak UMKM PMK 37/2025");

            head.defaults(
                Head::new()
                    .title("Nusawache.web.id · Audit Pencairan Marketplace & Pajak UMKM")
                    .description(
                        "Nusawache.web.id membantu seller UMKM memeriksa selisih pencairan Shopee, TikTok Shop, dan Tokopedia, retur COD, serta pajak PPh 22 PMK 37/2025 lewat 3 gerbang persetujuan.",
                    )
                    .canonical()
                    .og_site_name("Nusawache.web.id")
                    .og_locale("id_ID")
                    .og_type(OgType::Website)
                    .og_image(default_og.clone())
                    .twitter_card(TwitterCard::SummaryLargeImage),
            );
            head.errors(
                Head::new()
                    .robots([Robots::NoIndex, Robots::Follow])
                    .og_image(default_og),
            );
        })
        .with_errors(|errors, _config| {
            errors.respond(|response, _error, _request| {
                response.with_header("cache-control", "no-store, no-cache, must-revalidate")
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
