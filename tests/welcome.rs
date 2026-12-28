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

    app.get("/features")
        .await
        .assert_ok()
        .assert_head()
        .title("Fitur Audit & Pajak UMKM · Nusawache.web.id")
        .schema("WebPage")
        .schema("ItemList")
        .schema("BreadcrumbList");

    let pricing = app.get("/pricing").await;
    pricing
        .assert_ok()
        .assert_head()
        .title("Paket & Harga SaaS · Nusawache.web.id")
        .schema("WebPage")
        .schema("SoftwareApplication")
        .schema("BreadcrumbList");
    assert!(pricing.text().contains("149000"));
    assert!(pricing.text().contains("349000"));

    app.get("/about")
        .await
        .assert_ok()
        .assert_head()
        .title("Tentang Platform & Arsitektur HITL · Nusawache.web.id")
        .schema("AboutPage")
        .schema("Organization")
        .schema("BreadcrumbList");

    app.get("/blog")
        .await
        .assert_ok()
        .assert_head()
        .title("Wawasan Pencairan & Pajak PMK 37/2025 · Nusawache.web.id")
        .meta("og:type", "website")
        .schema("CollectionPage")
        .schema("BreadcrumbList");

    let pmk_article = app.get("/blog/panduan-pmk-37-2025-umkm-multi-toko").await;
    pmk_article
        .assert_ok()
        .assert_head()
        .title("Cara UMKM Multi-Toko Memantau Batas Omzet Rp 500 Juta pada PMK 37/2025 · Nusawache.web.id")
        .meta("og:type", "article")
        .meta("og:image:type", "image/jpeg")
        .meta("og:image:width", "1280")
        .meta("og:image:height", "854")
        .schema("BlogPosting")
        .schema("BreadcrumbList");
    let pmk_html = pmk_article.text();
    assert!(pmk_html.contains("https://www.pajak.go.id/"));
    assert!(pmk_html.contains("/llms.txt"));

    let pmk_schemas = extract_json_ld(&pmk_html);
    let blog_posting = pmk_schemas
        .iter()
        .find(|s| s["@type"] == "BlogPosting")
        .expect("BlogPosting JSON-LD present");
    assert_eq!(
        blog_posting["author"]["@id"],
        "https://nusawache.web.id/#editorial-team"
    );
    assert_eq!(
        blog_posting["publisher"]["@id"],
        "https://nusawache.web.id/#organization"
    );
    assert_eq!(blog_posting["publisher"]["name"], "Nusawache");
    assert_eq!(
        blog_posting["author"]["parentOrganization"]["@id"],
        blog_posting["publisher"]["@id"]
    );
    assert_ne!(blog_posting["author"]["@id"], blog_posting["publisher"]["@id"]);
    assert!(blog_posting["mainEntityOfPage"]["@id"].is_string());
    assert!(blog_posting["wordCount"].as_u64().unwrap_or(0) > 100);
    assert!(
        blog_posting["dateModified"].as_str().unwrap_or("") >= blog_posting["datePublished"].as_str().unwrap_or("")
    );

    for slug in [
        "anatomi-selisih-pencairan-shopee-tiktok",
        "membongkar-bleeding-sku-perang-voucher",
        "strategi-zona-merah-cod",
        "arsitektur-tiga-gerbang-hitl",
        "mode-ganda-gemini-dan-fallback-deterministik",
        "evidence-vault-sha256-banding-marketplace",
    ] {
        let resp = app.get(format!("/blog/{slug}")).await;
        resp.assert_ok().assert_head().schema("BlogPosting");
        assert!(!extract_json_ld(&resp.text()).is_empty());
    }

    app.get("/contact?page=2")
        .await
        .assert_ok()
        .assert_head()
        .title("Hubungi Kami & 30 FAQ Seller (Halaman 2) · Nusawache.web.id")
        .link("canonical", "http://localhost/contact?page=2")
        .link("prev", "/contact")
        .link("next", "/contact?page=3")
        .schema("ContactPage")
        .schema("FAQPage");

    app.get("/contact?page=99")
        .await
        .assert_ok()
        .assert_head()
        .title("Hubungi Kami & 30 FAQ Seller (Halaman 3) · Nusawache.web.id")
        .link("canonical", "http://localhost/contact?page=3");

    app.get("/contact?page=1")
        .await
        .assert_ok()
        .assert_head()
        .link("canonical", "http://localhost/contact");

    for path in ["/", "/features", "/pricing", "/about", "/blog", "/contact"] {
        let html = app.get(path).await.assert_ok().text();
        assert!(!extract_json_ld(&html).is_empty(), "valid JSON-LD expected on {path}");
    }

    let admin_login = app.get("/admin/login").await;
    admin_login
        .assert_ok()
        .assert_head()
        .meta("robots", "noindex, nofollow");
    assert!(!admin_login.text().contains("/llms.txt"));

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

fn extract_json_ld(html: &str) -> Vec<serde_json::Value> {
    let mut blocks = Vec::new();
    let mut rest = html;
    while let Some(pos) = rest.find("application/ld+json") {
        let after_attr = &rest[pos..];
        let Some(open_end) = after_attr.find('>') else {
            break;
        };
        let content_start = &after_attr[open_end + 1..];
        let Some(close_start) = content_start.find("</script>") else {
            break;
        };
        let raw_json = content_start[..close_start].trim();
        let parsed: serde_json::Value = serde_json::from_str(raw_json).expect("valid JSON-LD block");
        blocks.push(parsed);
        rest = &content_start[close_start + "</script>".len()..];
    }
    blocks
}

#[laravel::test]
async fn geo_and_aeo_discovery_endpoints_serve_consistent_public_data(app: Application) -> laravel::Result<()> {
    let llms = app.get("/llms.txt").await;
    llms.assert_ok();
    llms.assert_header_contains("content-type", "text/plain");
    let llms_body = llms.text();
    assert!(llms_body.contains("# Nusawache.web.id"));
    assert!(llms_body.contains("Rp 149.000/bulan"));
    assert!(llms_body.contains("Rp 349.000/bulan"));
    assert!(llms_body.contains("panduan-pmk-37-2025-umkm-multi-toko"));
    assert!(llms_body.contains("evidence-vault-sha256-banding-marketplace"));
    assert!(llms_body.contains("bukan konsultan pajak berlisensi"));
    assert!(llms_body.contains("/.well-known/agent.json"));
    assert!(llms_body.contains("/api/public/catalog"));
    assert!(!llms_body.contains("/api/system-status"));

    let llms_full = app.get("/llms-full.txt").await;
    llms_full.assert_ok();
    llms_full.assert_header_contains("content-type", "text/plain");
    let llms_full_body = llms_full.text();
    assert!(llms_full_body.contains("## Isi Lengkap Panduan & Artikel"));
    assert!(llms_full_body.contains("## 30 FAQ Seller Nusawache.web.id"));
    assert!(llms_full_body.contains("### 30. "));

    let agent_resp = app.get("/.well-known/agent.json").await;
    agent_resp.assert_ok();
    agent_resp.assert_header_contains("content-type", "application/json");
    let agent_text = agent_resp.text();
    assert!(!agent_text.contains("/api/system-status"));
    let card: serde_json::Value = serde_json::from_str(&agent_text).expect("valid agent.json");
    assert_eq!(card["name"], "Nusawache.web.id");
    assert_eq!(card["capabilities"]["readOnlyPublicCatalog"], true);
    assert_eq!(card["capabilities"]["automatedMutations"], false);
    assert_eq!(card["capabilities"]["humanInTheLoopRequired"], true);
    assert_eq!(card["skills"].as_array().map(Vec::len), Some(3));

    let catalog_resp = app.get("/api/public/catalog").await;
    catalog_resp.assert_ok();
    catalog_resp.assert_header_contains("content-type", "application/json");
    let serialized = catalog_resp.text();
    let catalog: serde_json::Value = serde_json::from_str(&serialized).expect("valid public catalog JSON");
    assert_eq!(catalog["humanInTheLoop"]["requiredForMutations"], true);
    assert_eq!(catalog["plans"].as_array().map(Vec::len), Some(3));
    assert_eq!(catalog["guides"].as_array().map(Vec::len), Some(7));
    assert_eq!(catalog["faqs"].as_array().map(Vec::len), Some(30));
    assert_eq!(catalog["service"]["languages"].as_array().map(Vec::len), Some(8));
    assert_eq!(catalog["plans"][0]["monthlyPriceIdr"], 0);
    assert_eq!(catalog["plans"][1]["monthlyPriceIdr"], 149_000);
    assert_eq!(catalog["plans"][2]["monthlyPriceIdr"], 349_000);
    assert!(!serialized.contains("GEMINI_API_KEY"));
    assert!(!serialized.contains("SERVER_KEY"));
    assert!(!serialized.contains("/admin"));
    assert!(!serialized.contains("/api/system-status"));

    let robots = std::fs::read_to_string("public/robots.txt").expect("robots.txt readable");
    assert!(robots.contains("Allow: /api/public/"));
    assert!(robots.contains("Disallow: /api/"));

    // Public discovery endpoints must keep public cache-control even for signed-in users.
    let user = User::factory().create().await?;
    for path in ["/sitemap.xml", "/llms.txt", "/llms-full.txt", "/.well-known/agent.json"] {
        let resp = app.get(path).acting_as(&user).await;
        resp.assert_ok();
        let cc = resp.header("cache-control").unwrap_or_default();
        assert!(
            cc.contains("public"),
            "expected public cache-control on {path}, got {cc}"
        );
        assert!(
            !cc.contains("no-store") && !cc.contains("private"),
            "unexpected private cache-control on {path}: {cc}"
        );
    }

    Ok(())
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
