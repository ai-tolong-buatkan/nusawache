use laravel::http::{Response, StatusCode};
use laravel::prelude::*;

use crate::http::handlers::blog;

fn public_base_url() -> String {
    let app_cfg = laravel::config();
    let configured = app_cfg.app.url.trim_end_matches('/');
    if configured.is_empty() || configured.contains("localhost") || configured.contains("127.0.0.1") {
        "https://nusawache.web.id".to_owned()
    } else {
        configured.to_owned()
    }
}

fn xml_escape(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub async fn show() -> Response {
    let base = public_base_url();
    let static_entries: &[(&str, &str, &str, &str)] = &[
        ("/", "2026-12-27", "weekly", "1.0"),
        ("/features", "2026-12-27", "monthly", "0.9"),
        ("/pricing", "2026-12-28", "monthly", "0.9"),
        ("/about", "2026-12-27", "monthly", "0.8"),
        ("/blog", "2026-12-27", "weekly", "0.9"),
        ("/contact", "2026-12-27", "monthly", "0.8"),
        ("/contact?page=2", "2026-12-27", "monthly", "0.7"),
        ("/contact?page=3", "2026-12-27", "monthly", "0.7"),
        ("/login", "2026-12-27", "monthly", "0.5"),
        ("/register", "2026-12-27", "monthly", "0.6"),
    ];

    let mut xml = String::with_capacity(4096);
    xml.push_str(r#"<?xml version="1.0" encoding="UTF-8"?>"#);
    xml.push('\n');
    xml.push_str(r#"<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#);
    xml.push('\n');

    for (path, lastmod, changefreq, priority) in static_entries {
        let loc = if *path == "/" {
            format!("{base}/")
        } else {
            format!("{base}{path}")
        };
        xml.push_str("  <url>\n");
        xml.push_str(&format!("    <loc>{}</loc>\n", xml_escape(&loc)));
        xml.push_str(&format!("    <lastmod>{lastmod}</lastmod>\n"));
        xml.push_str(&format!("    <changefreq>{changefreq}</changefreq>\n"));
        xml.push_str(&format!("    <priority>{priority}</priority>\n"));
        xml.push_str("  </url>\n");
    }

    for article in blog::all_articles() {
        let loc = format!("{base}/blog/{}", article.slug);
        xml.push_str("  <url>\n");
        xml.push_str(&format!("    <loc>{}</loc>\n", xml_escape(&loc)));
        xml.push_str(&format!("    <lastmod>{}</lastmod>\n", article.lastmod));
        xml.push_str("    <changefreq>monthly</changefreq>\n");
        xml.push_str("    <priority>0.8</priority>\n");
        xml.push_str("  </url>\n");
    }

    xml.push_str("</urlset>\n");

    (StatusCode::OK, xml)
        .into_response()
        .with_header("content-type", "application/xml; charset=utf-8")
        .with_header("cache-control", "public, max-age=3600")
}
