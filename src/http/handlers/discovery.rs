use laravel::head::Link;
use laravel::head::schema::{Organization, Thing};
use laravel::http::{Response, StatusCode};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::{blog, landing};
use crate::services::crypto::format_idr;
use crate::services::midtrans::SAAS_PLAN_CATALOG;

pub const PUBLIC_ORIGIN: &str = "https://nusawache.web.id";

pub const SUPPORTED_MARKETPLACES: &[&str] = &["Shopee", "TikTok Shop", "Tokopedia"];

pub const SUPPORTED_LOCALES: &[(&str, &str)] = &[
    ("id", "Bahasa Indonesia"),
    ("en", "English"),
    ("zh", "中文"),
    ("hi", "हिन्दी"),
    ("es", "Español"),
    ("fr", "Français"),
    ("ar", "العربية"),
    ("pt", "Português"),
];

pub const ORGANIZATION_KNOWS_ABOUT: &[&str] = &[
    "Audit Pencairan Marketplace",
    "PPh Pasal 22 PMK 37/2025",
    "Rekonsiliasi Coretax DJP",
    "Retur COD dan Selisih Ongkir",
    "Margin SKU UMKM",
    "Shopee Seller Center",
    "TikTok Shop dan Tokopedia Finance",
    "Human-in-the-Loop AI",
];

pub const SOFTWARE_FEATURE_LIST: &[&str] = &[
    "Rekonsiliasi CSV pencairan Shopee, TikTok Shop, dan Tokopedia dengan pencocokan kolom manual",
    "Brankas Bukti foto timbangan dan resi gudang dengan tanda integritas SHA-256",
    "Deteksi selisih ongkir retur COD ganda, komisi admin, dan paket hilang berbasis SLA",
    "Pemantauan batas omzet Rp 500 juta lintas toko (NIK/NPWP 16 digit) dan DPP PPh Pasal 22 PMK 37/2025",
    "Ekspor berkas PDF banding klaim dan CSV rekonsiliasi Coretax DJP",
    "3 gerbang persetujuan Human-in-the-Loop: Gerbang A (klaim), Gerbang B (harga/COD), Gerbang C (pajak)",
    "OCR resi dan nota 3 tahap (SVG langsung, Gemini Vision, tesseract.js ind+eng)",
    "RBAC 4 peran toko (Pemilik Toko, Admin Keuangan, Admin Gudang, Akuntan Eksternal)",
    "Mode ganda Google Gemini dengan fallback deterministik Rust tanpa ketergantungan API key",
    "Sandbox 450 pesanan terpisah untuk uji coba tanpa unggah data toko asli",
];

pub const OFFICIAL_REFERENCES: &[(&str, &str)] = &[
    ("Direktorat Jenderal Pajak (DJP)", "https://www.pajak.go.id/"),
    (
        "Database Peraturan BPK RI — JDIH (PMK 37/2025)",
        "https://peraturan.bpk.go.id/",
    ),
    ("JDIH Kementerian Keuangan RI", "https://jdih.kemenkeu.go.id/"),
];

pub const TAX_DISCLAIMER: &str = "Nusawache membantu merapikan pencatatan, memeriksa potongan PPh Pasal 22 (0,5%), dan menyiapkan berkas CSV Coretax agar mudah diperiksa. Nusawache bukan konsultan pajak berlisensi; pelaporan pajak resmi tetap disarankan ditinjau bersama akuntan atau konsultan pajak berlisensi.";

const HITL_GATES: &[(&str, &str, &str)] = &[
    (
        "Gate A",
        "Pengajuan Klaim Pencairan & Banding PDF",
        "Menahan penerbitan berkas PDF banding selisih ongkir, potongan admin, atau retur COD hingga pemilik toko atau admin keuangan menyetujui daftar pesanan.",
    ),
    (
        "Gate B",
        "Penyesuaian Harga SKU & Pembatasan COD Wilayah",
        "Menahan perubahan harga jual, paket promo bundling, maupun pembatasan wilayah retur COD agar tetap melewati simulasi margin dan persetujuan manusia.",
    ),
    (
        "Gate C",
        "Penguncian Kertas Kerja Pajak PMK 37/2025",
        "Hanya dapat dibuka dan dikunci oleh Pemilik Toko sebelum mengunduh CSV Coretax DJP dan rekonsiliasi e-Bupot PPh Pasal 22.",
    ),
];

pub fn public_base_url() -> String {
    let app_cfg = laravel::config();
    let configured = app_cfg.app.url.trim_end_matches('/');
    if configured.is_empty() || configured.contains("localhost") || configured.contains("127.0.0.1") {
        PUBLIC_ORIGIN.to_owned()
    } else {
        configured.to_owned()
    }
}

pub fn llms_link(base: &str) -> Link {
    Link::new("alternate", format!("{base}/llms.txt"))
        .attr("type", "text/plain")
        .attr("title", "Nusawache LLMs Context")
}

pub fn website_ref(base: &str) -> Value {
    json!({
        "@type": "WebSite",
        "@id": format!("{base}/#website"),
        "name": "Nusawache",
        "url": base,
    })
}

pub fn organization_ref(base: &str) -> Value {
    json!({
        "@type": "Organization",
        "@id": format!("{base}/#organization"),
        "name": "Nusawache",
        "url": base,
    })
}

pub fn organization_schema(base: &str) -> Organization {
    let locale_codes: Vec<&str> = SUPPORTED_LOCALES.iter().map(|(code, _)| *code).collect();

    Organization::new()
        .name("Nusawache")
        .url(base)
        .logo(format!("{base}/images/brand/nusawache-icon-512.png"))
        .set("@id", format!("{base}/#organization"))
        .set(
            "alternateName",
            [
                "Nusawache — Kawal Dana, Oleh Nusantara",
                "Nusawache Audit Pencairan & Pajak UMKM",
            ],
        )
        .set(
            "description",
            "Nusawache adalah platform AI forensik pencairan marketplace dan kepatuhan pajak PPh 22 PMK 37/2025 untuk UMKM Indonesia.",
        )
        .set("areaServed", json!({ "@type": "Country", "name": "Indonesia" }))
        .set("knowsAbout", ORGANIZATION_KNOWS_ABOUT)
        .set("knowsLanguage", &locale_codes)
        .set(
            "contactPoint",
            json!({
                "@type": "ContactPoint",
                "contactType": "customer support",
                "url": format!("{base}/contact"),
                "availableLanguage": locale_codes,
            }),
        )
}

pub fn software_offers_json(base: &str) -> Vec<Value> {
    SAAS_PLAN_CATALOG
        .iter()
        .map(|spec| {
            json!({
                "@type": "Offer",
                "name": format!("Nusawache Paket {}", spec.name),
                "description": spec.tagline,
                "price": spec.monthly_price_idr.to_string(),
                "priceCurrency": "IDR",
                "availability": "https://schema.org/OnlineOnly",
                "url": format!("{base}/pricing"),
                "category": spec.max_stores_label,
            })
        })
        .collect()
}

pub fn software_application_schema(base: &str, description: &str) -> Thing {
    let locale_codes: Vec<&str> = SUPPORTED_LOCALES.iter().map(|(code, _)| *code).collect();

    Thing::new("SoftwareApplication")
        .set("@id", format!("{base}/#software"))
        .set("name", "Nusawache")
        .set("applicationCategory", "BusinessApplication")
        .set(
            "applicationSubCategory",
            "Marketplace Payout Audit and Tax Compliance Software",
        )
        .set("operatingSystem", "Web")
        .set("url", base)
        .set("inLanguage", locale_codes)
        .set("description", description)
        .set("publisher", organization_ref(base))
        .set("featureList", SOFTWARE_FEATURE_LIST)
        .set("offers", software_offers_json(base))
}

fn append_llms_header(out: &mut String, base: &str) {
    out.push_str("# Nusawache\n\n");
    out.push_str(
        "> Platform AI forensik pencairan marketplace (Shopee, TikTok Shop, Tokopedia), kontrol margin SKU, dan kepatuhan PPh Pasal 22 (0,5%) PMK 37/2025 untuk seller UMKM Indonesia dengan 3 gerbang persetujuan Human-in-the-Loop (HITL).\n\n",
    );

    out.push_str("## Fakta Utama\n\n");
    out.push_str(&format!("- Situs resmi: {base}\n"));
    out.push_str(&format!(
        "- Marketplace didukung: {}\n",
        SUPPORTED_MARKETPLACES.join(", ")
    ));
    out.push_str("- Fokus regulasi: PMK 37/2025 (PPh Pasal 22 e-commerce 0,5% dan ambang Rp 500 juta/tahun lintas toko dalam satu NIK/NPWP 16 digit)\n");
    out.push_str("- Arsitektur AI: Mode ganda Google Gemini dengan fallback deterministik Rust di atas MySQL (perhitungan rupiah selalu dieksekusi kode terprogram, bukan teks prediksi LLM)\n");
    out.push_str("- Sandbox publik: 450 pesanan sintetis terpisah dari akun pribadi untuk uji coba aman\n");
    let locale_summary: Vec<String> = SUPPORTED_LOCALES
        .iter()
        .map(|(code, label)| format!("{label} ({code})"))
        .collect();
    out.push_str(&format!(
        "- Dukungan bahasa ({}): {}\n",
        SUPPORTED_LOCALES.len(),
        locale_summary.join(", ")
    ));
    out.push_str(&format!("- Catatan kepatuhan: {TAX_DISCLAIMER}\n\n"));

    out.push_str("## Halaman Utama\n\n");
    out.push_str(&format!(
        "- [Beranda]({base}/): Ringkasan platform, preview sandbox, dan 3 gerbang HITL\n"
    ));
    out.push_str(&format!(
        "- [Fitur Audit & Pajak]({base}/features): Rekonsiliasi CSV, Brankas Bukti SHA-256, OCR resi, kuota PMK 37/2025\n"
    ));
    out.push_str(&format!(
        "- [Paket & Harga SaaS]({base}/pricing): Paket Free, Plus, dan Pro dengan aktivasi Midtrans\n"
    ));
    out.push_str(&format!(
        "- [Tentang Platform]({base}/about): Prinsip arsitektur Human-in-the-Loop dan target pengguna UMKM\n"
    ));
    out.push_str(&format!(
        "- [Wawasan & Panduan]({base}/blog): Artikel orisinal pencairan marketplace, COD, dan PMK 37/2025\n"
    ));
    out.push_str(&format!(
        "- [Kontak & 30 FAQ Seller]({base}/contact): Formulir kontak resmi dan 30 FAQ (halaman 1–3)\n\n"
    ));

    out.push_str("## Paket Langganan (IDR)\n\n");
    for spec in &SAAS_PLAN_CATALOG {
        let monthly = format_idr(spec.monthly_price_idr);
        let yearly = format_idr(spec.yearly_price_idr);
        out.push_str(&format!(
            "- **{}** ({}) — {monthly}/bulan atau {yearly}/tahun. {}\n",
            spec.name, spec.max_stores_label, spec.tagline
        ));
    }
    out.push('\n');

    out.push_str("## 3 Gerbang Human-in-the-Loop (HITL)\n\n");
    for (code, name, desc) in HITL_GATES {
        out.push_str(&format!("- **{code} — {name}**: {desc}\n"));
    }
    out.push('\n');

    out.push_str("## Panduan & Artikel Orisinal\n\n");
    for article in blog::all_articles() {
        out.push_str(&format!(
            "- [{}]({base}/blog/{}): {} ({}, {})\n",
            article.title, article.slug, article.excerpt, article.category, article.date
        ));
    }
    out.push('\n');

    out.push_str("## Rujukan Resmi\n\n");
    for (label, url) in OFFICIAL_REFERENCES {
        out.push_str(&format!("- [{label}]({url})\n"));
    }
    out.push('\n');

    out.push_str("## Penemuan Mesin & Agen (GEO / AEO)\n\n");
    out.push_str(&format!(
        "- [Konteks Lengkap LLMs]({base}/llms-full.txt): Teks penuh panduan dan 30 FAQ seller\n"
    ));
    out.push_str(&format!(
        "- [Sitemap XML]({base}/sitemap.xml): Daftar URL kanonis yang diindeks\n"
    ));
    out.push_str(&format!(
        "- [Agent Card]({base}/.well-known/agent.json): Kapabilitas baca-saja untuk agen otomatis\n"
    ));
    out.push_str(&format!(
        "- [Katalog Publik JSON]({base}/api/public/catalog): Paket SaaS, panduan, FAQ, dan aturan HITL dalam format JSON\n"
    ));
}

pub async fn llms_txt() -> Response {
    let base = public_base_url();
    let mut out = String::with_capacity(6144);
    append_llms_header(&mut out, &base);

    (StatusCode::OK, out)
        .into_response()
        .with_header("content-type", "text/plain; charset=utf-8")
        .with_header("cache-control", "public, max-age=3600")
}

pub async fn llms_full_txt() -> Response {
    let base = public_base_url();
    let mut out = String::with_capacity(28_672);
    append_llms_header(&mut out, &base);

    out.push_str("---\n\n## Detail Paket & Fitur\n\n");
    for spec in &SAAS_PLAN_CATALOG {
        out.push_str(&format!(
            "### Paket {} — {}/bulan ({}/tahun)\n",
            spec.name,
            format_idr(spec.monthly_price_idr),
            format_idr(spec.yearly_price_idr)
        ));
        out.push_str(&format!("Kapasitas: {}\n\n{}\n\n", spec.max_stores_label, spec.tagline));
        for feature in spec.features {
            out.push_str(&format!("- {feature}\n"));
        }
        out.push('\n');
    }

    out.push_str("---\n\n## Isi Lengkap Panduan & Artikel\n\n");
    for article in blog::all_articles() {
        out.push_str(&format!("### {}\n", article.title));
        out.push_str(&format!(
            "URL: {base}/blog/{}\nKategori: {} · Terbit: {} · Diperbarui: {} · Estimasi: {}\n\n",
            article.slug, article.category, article.date, article.lastmod, article.read_time
        ));
        out.push_str(&format!("{}\n\n", article.excerpt));
        for paragraph in article.paragraphs {
            out.push_str(paragraph);
            out.push_str("\n\n");
        }
        if !article.takeaways.is_empty() {
            out.push_str("Poin utama:\n");
            for point in article.takeaways {
                out.push_str(&format!("- {point}\n"));
            }
            out.push('\n');
        }
    }

    out.push_str("---\n\n## 30 FAQ Seller Nusawache\n\n");
    for (idx, (question, answer)) in landing::CONTACT_FAQS_SCHEMA.iter().enumerate() {
        let page = (idx / 10) + 1;
        let url = if page == 1 {
            format!("{base}/contact")
        } else {
            format!("{base}/contact?page={page}")
        };
        out.push_str(&format!("### {}. {}\n{}\nSumber: {url}\n\n", idx + 1, question, answer));
    }

    (StatusCode::OK, out)
        .into_response()
        .with_header("content-type", "text/plain; charset=utf-8")
        .with_header("cache-control", "public, max-age=3600")
}

pub async fn agent_card() -> Response {
    let base = public_base_url();
    let card = json!({
        "name": "Nusawache",
        "description": "Platform AI forensik pencairan marketplace (Shopee, TikTok Shop, Tokopedia) dan kepatuhan PPh Pasal 22 PMK 37/2025 untuk UMKM Indonesia dengan 3 gerbang persetujuan Human-in-the-Loop (HITL).",
        "url": base,
        "version": env!("CARGO_PKG_VERSION"),
        "documentationUrl": format!("{base}/llms.txt"),
        "provider": {
            "organization": "Nusawache",
            "url": base,
            "contactUrl": format!("{base}/contact"),
        },
        "capabilities": {
            "readOnlyPublicCatalog": true,
            "streaming": false,
            "pushNotifications": false,
            "automatedMutations": false,
            "humanInTheLoopRequired": true,
        },
        "authentication": {
            "publicDiscoveryEndpoints": "none",
            "workspaceAndCheckout": "session-auth-and-human-approval-required",
        },
        "defaultInputModes": ["text/plain", "application/json"],
        "defaultOutputModes": ["application/json", "text/plain"],
        "skills": [
            {
                "id": "pricing_catalog",
                "name": "Katalog Paket & Harga SaaS",
                "description": "Membaca spesifikasi paket Free, Plus, dan Pro beserta harga bulanan/tahunan dalam IDR.",
                "endpoint": format!("{base}/api/public/catalog"),
                "method": "GET",
                "readOnly": true,
            },
            {
                "id": "guides_and_citations",
                "name": "Panduan PMK 37/2025 & Audit Pencairan",
                "description": "Mengambil ringkasan dan isi lengkap panduan orisinal serta rujukan resmi pemerintah terkait PMK 37/2025 dan retur COD.",
                "endpoint": format!("{base}/llms-full.txt"),
                "method": "GET",
                "readOnly": true,
            },
            {
                "id": "seller_faq",
                "name": "Tanya Jawab Seller (30 FAQ)",
                "description": "Menemukan jawaban faktual seputar impor CSV, Brankas Bukti SHA-256, PPh 22, RBAC 4 peran, dan 3 gerbang HITL.",
                "endpoint": format!("{base}/api/public/catalog"),
                "method": "GET",
                "readOnly": true,
            },
        ],
        "resources": {
            "llmsTxt": format!("{base}/llms.txt"),
            "llmsFullTxt": format!("{base}/llms-full.txt"),
            "sitemapXml": format!("{base}/sitemap.xml"),
            "publicCatalog": format!("{base}/api/public/catalog"),
            "pricingPage": format!("{base}/pricing"),
        },
        "safetyNotice": "Endpoint ini bersifat baca-saja dan hanya memuat informasi publik. Agen otomatis tidak diizinkan mengakses ruang kerja toko, menyetujui Gerbang A/B/C, mengubah harga, mengunci laporan pajak, atau memproses pembayaran Midtrans tanpa sesi manusia yang terautentikasi.",
    });

    (StatusCode::OK, Json(card))
        .into_response()
        .with_header("cache-control", "public, max-age=3600")
}

pub async fn public_catalog() -> Response {
    let base = public_base_url();
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();

    let plans: Vec<Value> = SAAS_PLAN_CATALOG
        .iter()
        .map(|spec| {
            json!({
                "tier": spec.tier,
                "name": spec.name,
                "tagline": spec.tagline,
                "currency": "IDR",
                "monthlyPriceIdr": spec.monthly_price_idr,
                "yearlyPriceIdr": spec.yearly_price_idr,
                "availability": "https://schema.org/OnlineOnly",
                "maxStoresLabel": spec.max_stores_label,
                "features": spec.features,
                "checkoutUrl": format!("{base}/pricing"),
                "requiresHumanApproval": true,
            })
        })
        .collect();

    let guides: Vec<Value> = blog::all_articles()
        .iter()
        .map(|article| {
            json!({
                "slug": article.slug,
                "title": article.title,
                "category": article.category,
                "publishedAt": article.published_at,
                "lastmod": article.lastmod,
                "readTime": article.read_time,
                "url": format!("{base}/blog/{}", article.slug),
                "excerpt": article.excerpt,
                "takeaways": article.takeaways,
            })
        })
        .collect();

    let faqs: Vec<Value> = landing::CONTACT_FAQS_SCHEMA
        .iter()
        .enumerate()
        .map(|(idx, (question, answer))| {
            let page = (idx / 10) + 1;
            let url = if page == 1 {
                format!("{base}/contact")
            } else {
                format!("{base}/contact?page={page}")
            };
            json!({
                "number": idx + 1,
                "page": page,
                "question": question,
                "answer": answer,
                "url": url,
            })
        })
        .collect();

    let gates: Vec<Value> = HITL_GATES
        .iter()
        .map(|(code, name, desc)| {
            json!({
                "gate": code,
                "name": name,
                "description": desc,
                "automatedExecutionAllowed": false,
            })
        })
        .collect();

    let languages: Vec<Value> = SUPPORTED_LOCALES
        .iter()
        .map(|(code, name)| json!({ "code": code, "name": name }))
        .collect();

    let references: Vec<Value> = OFFICIAL_REFERENCES
        .iter()
        .map(|(label, url)| json!({ "label": label, "url": url }))
        .collect();

    let payload = json!({
        "schemaVersion": "1.0",
        "updatedAt": "2026-12-28",
        "service": {
            "name": "Nusawache",
            "tagline": "Kawal Dana, Oleh Nusantara.",
            "url": base,
            "description": "Platform AI forensik pencairan Shopee, TikTok Shop, dan Tokopedia, kontrol margin SKU, dan rekonsiliasi pajak PPh Pasal 22 PMK 37/2025 untuk UMKM Indonesia.",
            "regulationFocus": "PMK 37/2025 — PPh Pasal 22 e-commerce (0,5%) dan ambang omzet Rp 500 juta/tahun lintas toko",
            "marketplaces": SUPPORTED_MARKETPLACES,
            "languages": languages,
            "aiEngineMode": integrations.engine_mode(),
            "features": SOFTWARE_FEATURE_LIST,
            "disclaimer": TAX_DISCLAIMER,
        },
        "humanInTheLoop": {
            "requiredForMutations": true,
            "gates": gates,
        },
        "plans": plans,
        "guides": guides,
        "faqs": faqs,
        "references": references,
        "discovery": {
            "llmsTxt": format!("{base}/llms.txt"),
            "llmsFullTxt": format!("{base}/llms-full.txt"),
            "sitemapXml": format!("{base}/sitemap.xml"),
            "agentCard": format!("{base}/.well-known/agent.json"),
        },
    });

    (StatusCode::OK, Json(payload))
        .into_response()
        .with_header("cache-control", "public, max-age=300")
}
