use app::models::User;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn public_pages_render_expected_inertia_components(app: Application) {
    let routes = [
        ("/", "Landing"),
        ("/features", "Features"),
        ("/pricing", "Pricing"),
        ("/about", "About"),
        ("/blog", "Blog"),
        ("/contact", "Contact"),
        ("/login", "Auth/Login"),
        ("/register", "Auth/Register"),
    ];

    for (path, component) in routes {
        app.get(path).await.assert_ok().assert_inertia().component(component);
    }

    app.get("/blog/panduan-pmk-37-2025-umkm-multi-toko")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Blog/Show");

    app.get("/blog/artikel-tidak-ada").await.assert_not_found();
}

#[laravel::test]
async fn seo_head_metadata_schemas_sitemap_and_noindex_rules_work(app: Application) {
    let home = app.get("/").await;
    home.assert_ok()
        .assert_head()
        .title("Nusawache.web.id — Audit Pencairan Marketplace & Pajak PMK 37/2025")
        .meta("og:site_name", "Nusawache.web.id")
        .link("canonical", "http://localhost")
        .schema("Organization")
        .schema("WebSite")
        .schema("SoftwareApplication")
        .schema("FAQPage")
        .missing("robots");

    // Ensure root template no longer renders a duplicate hardcoded <title> tag
    assert_eq!(home.text().matches("<title").count(), 1);

    app.get("/blog")
        .await
        .assert_ok()
        .assert_head()
        .title("Wawasan Pencairan & Pajak PMK 37/2025 · Nusawache.web.id")
        .meta("og:type", "website")
        .schema("CollectionPage")
        .schema("BreadcrumbList");

    app.get("/blog/panduan-pmk-37-2025-umkm-multi-toko")
        .await
        .assert_ok()
        .assert_head()
        .title("Cara UMKM Multi-Toko Memantau Batas Omzet Rp 500 Juta pada PMK 37/2025 · Nusawache.web.id")
        .meta("og:type", "article")
        .schema("BlogPosting")
        .schema("BreadcrumbList");

    app.get("/contact?page=2")
        .await
        .assert_ok()
        .assert_head()
        .title("Hubungi Kami & 30 FAQ Seller (Halaman 2) · Nusawache.web.id")
        .link("canonical", "http://localhost/contact?page=2")
        .link("prev", "/contact")
        .link("next", "/contact?page=3")
        .schema("FAQPage");

    app.get("/admin/login")
        .await
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, nofollow");

    app.get("/forgot-password")
        .await
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, follow");

    let sitemap = app.get("/sitemap.xml").await;
    sitemap.assert_ok();
    sitemap.assert_header_contains("content-type", "application/xml");
    assert!(sitemap.text().contains("https://nusawache.web.id/"));
    assert!(
        sitemap
            .text()
            .contains("https://nusawache.web.id/blog/panduan-pmk-37-2025-umkm-multi-toko")
    );
}

#[laravel::test]
async fn contact_form_submits_and_redirects_back_with_confirmation(app: Application) {
    app.post("/contact")
        .from("/contact")
        .json(json!({
            "first_name": "Haikal",
            "last_name": "Pratama",
            "email": "haikal@toko-contoh.id",
            "message": "Ingin berdiskusi mengenai integrasi Nusawache dan demo Tech League.",
            "agreed": true,
        }))
        .await
        .assert_redirect_back();
}

#[laravel::test]
async fn guests_are_redirected_from_workspace_pages(app: Application) {
    for path in [
        "/dashboard",
        "/ingest",
        "/agent",
        "/approvals",
        "/analytics",
        "/audit",
        "/billing",
    ] {
        app.get(path).await.assert_redirect();
    }
}

#[laravel::test]
async fn authenticated_users_can_view_all_workspace_pages(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    let routes = [
        ("/dashboard", "Dashboard"),
        ("/ingest", "Ingest/Index"),
        ("/agent", "Agent/Index"),
        ("/approvals", "Approvals/Index"),
        ("/analytics", "Analytics/Index"),
        ("/audit", "Audit/Index"),
        ("/billing", "Billing/Index"),
    ];

    for (path, component) in routes {
        app.get(path)
            .acting_as(&user)
            .await
            .assert_ok()
            .assert_inertia()
            .component(component);
    }

    Ok(())
}
