use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::head::schema::{Breadcrumbs, Faq, Thing, WebPage, WebSite};
use laravel::head::{Head, ImageType, OgImage, OgType, Robots, TwitterCard};
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::discovery::{self, PUBLIC_ORIGIN};
use crate::http::handlers::{
    agent, analytics, approvals, audit, auth, billing, blog, dashboard, ingest, landing, maintenance, market,
    operations, sandbox, sandbox_api, security, sitemap, social, stores, super_admin,
};
use crate::http::middleware::{ensure_active_account, require_permission, require_super_admin};

fn page_head(title: &str, description: &str, og_slug: &str, og_alt: &str, og_type: OgType) -> Head {
    Head::new()
        .exact_title(title)
        .description(description)
        .canonical()
        .og_type(og_type)
        .og_title(title)
        .og_description(description)
        .og_image(
            OgImage::new(format!("/images/og/{og_slug}.png"))
                .size(1200, 630)
                .mime(ImageType::Png)
                .alt(og_alt),
        )
        .twitter_card(TwitterCard::SummaryLargeImage)
}

fn public_page_head(path: &str, title: &str, description: &str, og_slug: &str, og_alt: &str, og_type: OgType) -> Head {
    let full_url = if path == "/" {
        PUBLIC_ORIGIN.to_owned()
    } else {
        format!("{PUBLIC_ORIGIN}{path}")
    };

    page_head(title, description, og_slug, og_alt, og_type)
        .alternate("id-ID", &full_url)
        .alternate("x-default", &full_url)
        .link(discovery::llms_link(PUBLIC_ORIGIN))
}

fn workspace_head(title: &str, description: &str, og_slug: &str, og_alt: &str) -> Head {
    page_head(title, description, og_slug, og_alt, OgType::Website).robots([Robots::NoIndex, Robots::NoFollow])
}

fn home_head() -> Head {
    let title = "Nusawache.web.id — Audit Pencairan Marketplace & Pajak PMK 37/2025";
    let desc = "Nusawache.web.id adalah platform AI forensik pencairan Shopee, TikTok Shop, dan Tokopedia untuk UMKM: cek retur COD, pantau PPh 22 PMK 37/2025, dan 3 gerbang HITL.";

    public_page_head(
        "/",
        title,
        desc,
        "home",
        "Nusawache.web.id: Setiap Rupiah Diaudit, Setiap Keputusan Dikunci Anda",
        OgType::Website,
    )
    .schema(discovery::organization_schema(PUBLIC_ORIGIN))
    .schema(
        WebSite::new()
            .name("Nusawache.web.id")
            .url(PUBLIC_ORIGIN)
            .set("@id", format!("{PUBLIC_ORIGIN}/#website"))
            .set("alternateName", ["Nusawache", "Nusawache Audit Pencairan & Pajak UMKM"])
            .set("inLanguage", "id-ID")
            .set("publisher", discovery::organization_ref(PUBLIC_ORIGIN)),
    )
    .schema(discovery::software_application_schema(PUBLIC_ORIGIN, desc))
    .schema(
        Faq::new()
            .question(
                "Data marketplace apa saja yang bisa diperiksa di Nusawache.web.id?",
                "Anda bisa mengunggah laporan pencairan (CSV) dari Shopee, TikTok Shop, dan Tokopedia, ditambah rekap e-Bupot PPh 22 bulanan serta daftar modal produk (HPP). Bila susunan kolom laporan toko Anda berbeda, nama kolom tetap bisa dicocokkan langsung saat mengunggah.",
            )
            .question(
                "Bagaimana cara menyiapkan bukti saat mengajukan banding selisih ongkir atau retur COD?",
                "Staf gudang cukup menyimpan foto timbangan paket dan label resi sesuai nomor pesanan di ruang Brankas Bukti. Begitu Anda menyetujui pengajuan di Gerbang A, Nusawache.web.id menyusun rincian selisih beserta lampiran foto bukti SHA-256 menjadi satu file PDF yang siap dikirim ke pihak marketplace.",
            )
            .question(
                "Apakah harga jual atau laporan pajak bisa berubah sendiri tanpa izin pemilik toko?",
                "Tidak. Nusawache.web.id hanya menghitung dan menyiapkan usulan. Setiap tindakan penting selalu berhenti di 3 gerbang persetujuan: pengajuan klaim (Gerbang A), penyesuaian harga dan aturan COD (Gerbang B), serta penguncian kertas kerja pajak (Gerbang C) yang hanya bisa dibuka oleh pemilik toko.",
            )
            .question(
                "Kalau saya punya beberapa toko berbeda, bagaimana batas pajak Rp 500 juta dihitung?",
                "Nusawache.web.id menggabungkan omzet seluruh toko di bawah satu pemilik (NIK atau NPWP 16 digit yang sama) sepanjang tahun pajak, sambil memisahkan voucher toko dari subsidi platform. Peringatan muncul otomatis saat omzet gabungan melewati 85% dan 95% dari batas Rp 500 juta.",
            )
            .question(
                "Apakah laporan PMK 37/2025 di Nusawache.web.id menggantikan konsultan pajak resmi?",
                "Tidak. Nusawache.web.id membantu merapikan pencatatan, memeriksa potongan PPh 22, dan menyiapkan berkas CSV Coretax agar mudah diperiksa. Sebelum melapor ke kantor pajak, hasil akhirnya tetap disarankan untuk ditinjau bersama akuntan atau konsultan pajak berlisensi.",
            ),
    )
}

pub fn routes(route: &mut Router) {
    route.get("/sitemap.xml", sitemap::show);
    route.get("/llms.txt", discovery::llms_txt);
    route.get("/llms-full.txt", discovery::llms_full_txt);
    route.get("/.well-known/agent.json", discovery::agent_card);

    route.get("/", landing::show).with_head(home_head());
    route.get("/features", landing::features).with_head(
        public_page_head(
            "/features",
            "Fitur Audit & Pajak UMKM · Nusawache.web.id",
            "Jelajahi fitur lengkap Nusawache.web.id: rekonsiliasi CSV pencairan, pantau kuota PMK 37/2025 lintas toko, brankas bukti SHA-256, dan OCR resi ganda.",
            "features",
            "Fitur Lengkap Nusawache.web.id: Audit Forensik, Pajak, dan Kontrol Margin",
            OgType::Website,
        )
        .schema(
            WebPage::new()
                .name("Fitur Audit & Pajak UMKM · Nusawache.web.id")
                .description("Jelajahi fitur lengkap Nusawache.web.id: rekonsiliasi CSV pencairan, pantau kuota PMK 37/2025 lintas toko, brankas bukti SHA-256, dan OCR resi ganda.")
                .url(format!("{PUBLIC_ORIGIN}/features"))
                .set("isPartOf", discovery::website_ref(PUBLIC_ORIGIN))
                .set(
                    "about",
                    json!({
                        "@type": "SoftwareApplication",
                        "@id": format!("{PUBLIC_ORIGIN}/#software"),
                        "name": "Nusawache.web.id",
                        "url": PUBLIC_ORIGIN,
                    }),
                )
                .set("inLanguage", "id-ID"),
        )
        .schema(
            Thing::new("ItemList")
                .set("name", "Daftar Kapabilitas Utama Nusawache.web.id")
                .set(
                    "itemListElement",
                    discovery::SOFTWARE_FEATURE_LIST
                        .iter()
                        .enumerate()
                        .map(|(idx, feature)| {
                            json!({
                                "@type": "ListItem",
                                "position": idx + 1,
                                "name": feature,
                            })
                        })
                        .collect::<Vec<_>>(),
                ),
        )
        .schema(
            Breadcrumbs::new()
                .item("Nusawache.web.id", PUBLIC_ORIGIN)
                .item("Fitur Audit & Pajak UMKM", format!("{PUBLIC_ORIGIN}/features")),
        ),
    );
    route.get("/pricing", landing::pricing).with_head(
        public_page_head(
            "/pricing",
            "Paket & Harga SaaS · Nusawache.web.id",
            "Pilih paket Free, Plus, atau Pro untuk audit pencairan, kontrol margin SKU, dan kepatuhan PPh 22 PMK 37/2025. Aktivasi instan via Midtrans.",
            "features",
            "Paket Langganan Nusawache.web.id: Free, Plus, dan Pro",
            OgType::Website,
        )
        .schema(
            WebPage::new()
                .name("Paket & Harga SaaS · Nusawache.web.id")
                .description("Pilih paket Free, Plus, atau Pro untuk audit pencairan, kontrol margin SKU, dan kepatuhan PPh 22 PMK 37/2025. Aktivasi instan via Midtrans.")
                .url(format!("{PUBLIC_ORIGIN}/pricing"))
                .set("isPartOf", discovery::website_ref(PUBLIC_ORIGIN))
                .set("inLanguage", "id-ID"),
        )
        .schema(discovery::software_application_schema(
            PUBLIC_ORIGIN,
            "Paket langganan SaaS Nusawache.web.id (Free, Plus, dan Pro) untuk audit pencairan marketplace dan kepatuhan pajak PPh 22 PMK 37/2025.",
        ))
        .schema(
            Breadcrumbs::new()
                .item("Nusawache.web.id", PUBLIC_ORIGIN)
                .item("Paket & Harga SaaS", format!("{PUBLIC_ORIGIN}/pricing")),
        ),
    );
    route.get("/about", landing::about).with_head(
        public_page_head(
            "/about",
            "Tentang Platform & Arsitektur HITL · Nusawache.web.id",
            "Kenali arsitektur Human-in-the-Loop Nusawache.web.id yang menjaga setiap klaim pencairan, penyesuaian harga SKU, dan pajak UMKM tetap di tangan pemilik.",
            "about",
            "Tentang Nusawache.web.id: Arsitektur Human-in-the-Loop untuk UMKM",
            OgType::Website,
        )
        .schema(
            Thing::new("AboutPage")
                .set("name", "Tentang Platform & Arsitektur HITL · Nusawache.web.id")
                .set(
                    "description",
                    "Kenali arsitektur Human-in-the-Loop Nusawache.web.id yang menjaga setiap klaim pencairan, penyesuaian harga SKU, dan pajak UMKM tetap di tangan pemilik.",
                )
                .set("url", format!("{PUBLIC_ORIGIN}/about"))
                .set("inLanguage", "id-ID")
                .set("isPartOf", discovery::website_ref(PUBLIC_ORIGIN))
                .set("mainEntity", discovery::organization_ref(PUBLIC_ORIGIN))
                .set(
                    "citation",
                    discovery::OFFICIAL_REFERENCES
                        .iter()
                        .map(|(name, url)| json!({ "@type": "WebSite", "name": name, "url": url }))
                        .collect::<Vec<_>>(),
                ),
        )
        .schema(discovery::organization_schema(PUBLIC_ORIGIN))
        .schema(
            Breadcrumbs::new()
                .item("Nusawache.web.id", PUBLIC_ORIGIN)
                .item("Tentang Platform", format!("{PUBLIC_ORIGIN}/about")),
        ),
    );
    route.get("/blog", blog::index).with_head(
        public_page_head(
            "/blog",
            "Wawasan Pencairan & Pajak PMK 37/2025 · Nusawache.web.id",
            "Panduan praktis Nusawache.web.id seputar selisih ongkir retur COD, bukti timbangan SHA-256, margin SKU marketplace, dan kepatuhan PPh 22 PMK 37/2025.",
            "blog",
            "Wawasan dan Panduan Praktis Pencairan serta PMK 37/2025 di Nusawache.web.id",
            OgType::Website,
        )
        .schema(
            Thing::new("CollectionPage")
                .set("name", "Wawasan Pencairan & Pajak PMK 37/2025 · Nusawache.web.id")
                .set(
                    "description",
                    "Panduan praktis Nusawache.web.id seputar selisih ongkir retur COD, bukti timbangan SHA-256, margin SKU marketplace, dan kepatuhan PPh 22 PMK 37/2025.",
                )
                .set("url", format!("{PUBLIC_ORIGIN}/blog"))
                .set("isPartOf", discovery::website_ref(PUBLIC_ORIGIN))
                .set("publisher", discovery::organization_ref(PUBLIC_ORIGIN))
                .set("inLanguage", "id-ID"),
        )
        .schema(
            Breadcrumbs::new()
                .item("Nusawache.web.id", PUBLIC_ORIGIN)
                .item("Wawasan & Panduan", format!("{PUBLIC_ORIGIN}/blog")),
        ),
    );
    route.get("/blog/{slug}", blog::show);
    route.get("/contact", landing::contact).with_head(
        public_page_head(
            "/contact",
            "Hubungi Kami & 30 FAQ Seller · Nusawache.web.id",
            "Hubungi tim resmi Nusawache.web.id atau pelajari 30 FAQ seputar impor CSV marketplace, Sandbox 450 pesanan, keamanan 2FA, dan rekonsiliasi Coretax.",
            "contact",
            "Kontak dan 30 FAQ Seller Nusawache.web.id",
            OgType::Website,
        )
        .schema(
            Thing::new("ContactPage")
                .set("name", "Hubungi Kami & 30 FAQ Seller · Nusawache.web.id")
                .set(
                    "description",
                    "Hubungi tim resmi Nusawache.web.id atau pelajari 30 FAQ seputar impor CSV marketplace, Sandbox 450 pesanan, keamanan 2FA, dan rekonsiliasi Coretax.",
                )
                .set("url", format!("{PUBLIC_ORIGIN}/contact"))
                .set("inLanguage", "id-ID")
                .set("isPartOf", discovery::website_ref(PUBLIC_ORIGIN))
                .set("mainEntity", discovery::organization_ref(PUBLIC_ORIGIN)),
        )
        .schema(
            Breadcrumbs::new()
                .item("Nusawache.web.id", PUBLIC_ORIGIN)
                .item("Hubungi Kami & FAQ", format!("{PUBLIC_ORIGIN}/contact")),
        ),
    );
    route.post("/contact", landing::submit_contact);

    route.post("/sandbox/enter", sandbox::enter);
    route.get("/maintenance/bypass/{secret}", maintenance::bypass);
    route.post("/maintenance/bypass/clear", maintenance::clear_bypass);
    route.get("/email/verify/{token}", security::verify_email);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::show_login).with_head(public_page_head(
            "/login",
            "Masuk Akun Toko · Nusawache.web.id",
            "Masuk ke ruang kerja toko Anda di Nusawache.web.id menggunakan akun Google atau email untuk memeriksa pencairan, pajak PMK 37/2025, dan persetujuan.",
            "login",
            "Masuk ke Ruang Kerja Toko Nusawache.web.id",
            OgType::Website,
        ));
        route.post("/login", auth::login);
        route
            .get("/admin/login", super_admin::show_login)
            .with_head(
                Head::new()
                    .exact_title("Portal Super Admin · Nusawache")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route.post("/admin/login", super_admin::login);
        route
            .get("/two-factor-challenge", security::show_two_factor_challenge)
            .with_head(
                page_head(
                    "Verifikasi 2FA · Nusawache",
                    "Masukkan kode 6 digit authenticator atau kode pemulihan untuk menyelesaikan masuk.",
                    "login",
                    "Verifikasi Dua Faktor Nusawache",
                    OgType::Website,
                )
                .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route.post("/two-factor-challenge", security::verify_two_factor_challenge);
        route.post("/two-factor-challenge/cancel", security::cancel_two_factor_challenge);
        route
            .get("/forgot-password", security::show_forgot_password)
            .with_head(
                page_head(
                    "Lupa Kata Sandi · Nusawache",
                    "Minta tautan sekali pakai untuk mengatur ulang kata sandi akun toko Nusawache Anda.",
                    "login",
                    "Atur Ulang Kata Sandi Nusawache",
                    OgType::Website,
                )
                .robots([Robots::NoIndex, Robots::Follow]),
            );
        route.post("/forgot-password", security::send_reset_link);
        route
            .get("/reset-password/{token}", security::show_reset_password)
            .with_head(
                page_head(
                    "Atur Ulang Kata Sandi · Nusawache",
                    "Tetapkan kata sandi baru untuk akun toko Nusawache Anda.",
                    "login",
                    "Tetapkan Kata Sandi Baru Nusawache",
                    OgType::Website,
                )
                .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route.post("/reset-password", security::reset_password);
        route.get("/register", auth::show_register).with_head(public_page_head(
            "/register",
            "Daftar Toko UMKM · Nusawache.web.id",
            "Daftarkan entitas toko UMKM Anda di Nusawache.web.id, atur status pajak PMK 37/2025, dan mulai audit menggunakan CSV asli atau Sandbox 450 pesanan.",
            "register",
            "Daftar Entitas Toko UMKM di Nusawache.web.id",
            OgType::Website,
        ));
        route.post("/register", auth::register);
        route.get("/auth/{provider}/redirect", social::redirect);
        route.get("/auth/{provider}/callback", social::callback);
    });

    route.middleware((Authenticate, ensure_active_account)).group(|route| {
        route.post("/logout", auth::logout);
        route.post("/sandbox/reset", sandbox::reset);
        route.patch("/sandbox/role", sandbox::switch_role);

        route.get("/dashboard", dashboard::show).with_head(workspace_head(
            "Dashboard & KPI Recovery · Nusawache",
            "Pantau klaim tertahan, utilisasi batas Rp 500 juta tahunan, dan antrean gerbang persetujuan dalam satu layar.",
            "dashboard",
            "Dashboard Nusawache: Ringkasan Kas Pulih dan Kuota Pajak",
        ));

        route.get("/ingest", ingest::index).with_head(workspace_head(
            "Impor Data & Brankas Bukti · Nusawache",
            "Unggah mutasi marketplace, bukti potong pajak, dan foto timbangan untuk diverifikasi silang dengan buku besar.",
            "ingest",
            "Impor CSV, Brankas Bukti SHA-256, dan OCR Resi Nusawache",
        ));
        route
            .post("/ingest/csv", ingest::store_csv)
            .middleware(require_permission("sales.ingest"));
        route
            .post("/ingest/bupot", ingest::store_bupot)
            .middleware(require_permission("tax.coretax"));
        route
            .post("/ingest/skus", ingest::store_sku)
            .middleware(require_permission("sales.ingest"));
        route
            .post("/ingest/stores", stores::store)
            .middleware(require_permission("sales.ingest"));
        route
            .patch("/ingest/stores/{id}", stores::update)
            .middleware(require_permission("sales.ingest"));
        route
            .post("/ingest/evidence", ingest::store_evidence)
            .middleware(require_permission("vault.upload"));
        route.get("/ingest/evidence/{id}/file", ingest::show_evidence_file);
        route.get("/ingest/samples/{kind}", ingest::download_sample);
        route
            .post("/ingest/connectors/check-ongkir", sandbox_api::check_ongkir)
            .middleware(require_permission("sales.ingest"));
        route
            .post("/ingest/connectors/check-tracking", sandbox_api::check_tracking)
            .middleware(require_permission("vault.upload"));
        route
            .post("/ingest/connectors/test-contract", sandbox_api::test_contract)
            .middleware(require_permission("sales.ingest"));
        route
            .post("/ingest/ocr/scan", operations::scan_ocr)
            .middleware(require_permission("ocr.scan"));
        route
            .post("/ingest/ocr/verify-text", operations::verify_ocr_text)
            .middleware(require_permission("ocr.scan"));
        route
            .post("/ingest/returns", operations::store_return_inspection)
            .middleware(require_permission("vault.upload"));

        route.get("/agent", agent::index).with_head(workspace_head(
            "Cek Toko Otomatis · Nusawache",
            "Pemindaian deterministik atas selisih fee, pajak, dan SKU rugi yang berhenti di gerbang persetujuan Anda.",
            "agent",
            "Cek Toko Otomatis dengan Batas Aman di Nusawache",
        ));
        route
            .post("/agent/runs", agent::store)
            .middleware(require_permission("agent.run"));
        route
            .get("/agent/runs/{id}/stream", agent::stream)
            .middleware(require_permission("agent.run"));

        route.get("/approvals", approvals::index).with_head(workspace_head(
            "HITL Approval Inbox · Nusawache",
            "Tinjau banding pencairan (Gate A), harga dan COD (Gate B), serta kunci pajak PMK 37/2025 (Gate C).",
            "approvals",
            "3 Gerbang Persetujuan Sebelum Eksekusi di Nusawache",
        ));
        route.post("/approvals/{id}/decide", approvals::decide);
        route
            .post("/approvals/returns/{id}/decide", operations::decide_return_inspection)
            .middleware(require_permission("ops.manage"));
        route
            .post("/approvals/expenses/{id}/decide", operations::decide_operating_expense)
            .middleware(require_permission("ops.manage"));
        route
            .post("/approvals/promos/{id}/decide", operations::decide_promo_proposal)
            .middleware(require_permission("ops.manage"));
        route
            .post("/approvals/rules", operations::store_rule)
            .middleware(require_permission("ops.manage"));
        route
            .post("/approvals/rules/{id}/toggle", operations::toggle_rule)
            .middleware(require_permission("ops.manage"));

        route.get("/analytics", analytics::index).with_head(workspace_head(
            "Margin & COD Lab · Nusawache",
            "Simulasi biaya operasional, harga paket bundling, dan penyaringan pesanan COD sebelum dikirim.",
            "analytics",
            "Margin dan COD Lab Nusawache",
        ));
        route
            .post("/analytics/expenses", operations::store_operating_expense)
            .middleware(require_permission("ops.manage"));
        route
            .post("/analytics/promos", operations::store_promo_proposal)
            .middleware(require_permission("ops.manage"));
        route
            .post("/analytics/cod-reviews", operations::store_cod_risk_review)
            .middleware(require_permission("cod.screen"));
        route
            .post("/analytics/cod-reviews/{id}/decide", operations::decide_cod_risk_review)
            .middleware(require_permission("cod.screen"));
        route
            .post("/analytics/market-price", market::check)
            .middleware(require_permission("market.price"));

        route.get("/audit", audit::index).with_head(workspace_head(
            "Audit Trail & Arsip · Nusawache",
            "Arsip keputusan tim, unduhan berkas PDF banding, ekspor Coretax, dan pengaturan peran akses workspace.",
            "audit",
            "Jejak Audit, Paket Klaim, dan Manajemen Tim Nusawache",
        ));
        route.get("/audit/packs/{id}/download", audit::download_pack);
        route
            .patch("/audit/packs/{id}/status", audit::update_pack_status)
            .middleware(require_permission("gate.approve_low"));
        route
            .post("/audit/alerts/dispatch", audit::dispatch_alerts)
            .middleware(require_permission("alerts.dispatch"));
        route
            .post("/audit/team", operations::store_team_member)
            .middleware(require_permission("team.manage"));
        route
            .patch("/audit/team/{id}/role", operations::update_team_member_role)
            .middleware(require_permission("team.manage"));
        route
            .delete("/audit/team/{id}", operations::remove_team_member)
            .middleware(require_permission("team.manage"));

        route.get("/security", security::show).with_head(workspace_head(
            "Pengaturan Akun & Keamanan · Nusawache",
            "Kelola profil akun, pindah email dengan OTP, ganti kata sandi dengan OTP, 2FA TOTP, dan sesi perangkat.",
            "login",
            "Pengaturan Akun dan Keamanan Nusawache",
        ));
        route.patch("/security/profile", security::update_profile);
        route.post("/security/email/resend", security::resend_verification);
        route.post("/security/email/request-otp", security::request_email_change_otp);
        route.post("/security/email/confirm-otp", security::confirm_email_change_otp);
        route.post("/security/email/cancel-otp", security::cancel_email_change_otp);
        route.post("/security/password/request-otp", security::request_password_otp);
        route.post("/security/password/confirm-otp", security::confirm_password_otp);
        route.post("/security/password/cancel-otp", security::cancel_password_otp);
        route.post("/security/sessions/revoke-all", security::revoke_all_sessions);
        route.post("/security/2fa/enable", security::begin_two_factor);
        route.post("/security/2fa/cancel", security::cancel_two_factor_setup);
        route.post("/security/2fa/confirm", security::confirm_two_factor);
        route.post("/security/2fa/recovery-codes", security::regenerate_recovery_codes);
        route.post("/security/2fa/disable", security::disable_two_factor);

        route.get("/billing", billing::index).with_head(workspace_head(
            "Paket & Tagihan · Nusawache",
            "Kelola paket langganan Free, Plus, atau Pro dan riwayat pembayaran Midtrans toko Anda.",
            "dashboard",
            "Paket dan Tagihan Nusawache",
        ));
        route.get("/billing/quote", billing::quote);
        route.post("/billing/trial", billing::trial);
        route.post("/billing/checkout", billing::store);
        route.patch("/billing/subscriptions/{order}", billing::update);
        route.post("/billing/subscriptions/{order}/cancel", billing::cancel);
        route.get("/billing/subscriptions/{order}/receipt", billing::receipt);
    });

    route.middleware(require_super_admin).group(|route| {
        route
            .get("/admin", super_admin::index)
            .middleware(require_permission("platform.admin"))
            .with_head(
                Head::new()
                    .exact_title("Ringkasan Super Admin · Nusawache")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .get("/admin/users", super_admin::users)
            .middleware(require_permission("platform.users.manage"))
            .with_head(
                Head::new()
                    .exact_title("Kelola Akun & Keamanan · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .post("/admin/users", super_admin::store_user)
            .middleware(require_permission("platform.users.manage"));
        route
            .patch("/admin/users/{id}", super_admin::update_user)
            .middleware(require_permission("platform.users.manage"));
        route
            .patch("/admin/users/{id}/password", super_admin::reset_user_password)
            .middleware(require_permission("platform.users.manage"));
        route
            .delete("/admin/users/{id}", super_admin::destroy_user)
            .middleware(require_permission("platform.users.manage"));
        route
            .get("/admin/rbac", super_admin::rbac)
            .middleware(require_permission("platform.rbac.manage"))
            .with_head(
                Head::new()
                    .exact_title("Atur Hak Akses RBAC · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .get("/admin/features", super_admin::features)
            .middleware(require_permission("platform.rbac.manage"))
            .with_head(
                Head::new()
                    .exact_title("Atur Fitur Pengguna · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .post("/admin/features/user", super_admin::update_user_feature)
            .middleware(require_permission("platform.rbac.manage"));
        route
            .post("/admin/features/user/{id}/reset", super_admin::reset_user_features)
            .middleware(require_permission("platform.rbac.manage"));
        route
            .get("/admin/subscriptions", super_admin::subscriptions)
            .middleware(require_permission("platform.users.manage"))
            .with_head(
                Head::new()
                    .exact_title("Transaksi & Langganan SaaS · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .patch("/admin/subscriptions/{order}/sync", super_admin::sync_subscription)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/subscriptions/{order}/cancel", super_admin::cancel_subscription)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/vouchers", super_admin::store_voucher)
            .middleware(require_permission("platform.users.manage"));
        route
            .patch("/admin/vouchers/{id}/toggle", super_admin::toggle_voucher)
            .middleware(require_permission("platform.users.manage"));
        route
            .get("/admin/audits", super_admin::audits)
            .middleware(require_permission("platform.admin"))
            .with_head(
                Head::new()
                    .exact_title("Log Keamanan & Audit · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .get("/admin/settings", super_admin::settings)
            .middleware(require_permission("platform.maintenance"))
            .with_head(
                Head::new()
                    .exact_title("Konfigurasi Website, Server & Maintenance · Super Admin")
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        route
            .post("/admin/settings/maintenance", super_admin::update_maintenance_settings)
            .middleware(require_permission("platform.maintenance"));
        route
            .post(
                "/admin/settings/maintenance/rotate-secret",
                super_admin::rotate_maintenance_secret,
            )
            .middleware(require_permission("platform.maintenance"));
        route
            .post("/admin/settings/website", super_admin::update_website_server_settings)
            .middleware(require_permission("platform.maintenance"));
        route
            .post("/admin/settings/server/clear-cache", super_admin::clear_app_cache)
            .middleware(require_permission("platform.maintenance"));
        route
            .post("/admin/settings/server/prune-tokens", super_admin::prune_expired_tokens)
            .middleware(require_permission("platform.maintenance"));
        route
            .post("/admin/settings/server/sync-saas", super_admin::sync_saas_now)
            .middleware(require_permission("platform.maintenance"));
        route
            .post("/admin/maintenance", super_admin::toggle_maintenance)
            .middleware(require_permission("platform.maintenance"));
        route
            .patch("/admin/users/{id}/role", super_admin::update_user_role)
            .middleware(require_permission("platform.users.manage"));
        route
            .patch("/admin/users/{id}/plan", super_admin::update_user_plan)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/users/{id}/status", super_admin::toggle_user_status)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/users/{id}/unlock", super_admin::unlock_user)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/rbac/permissions", super_admin::update_role_permission)
            .middleware(require_permission("platform.rbac.manage"));
        route
            .patch("/admin/rbac/permissions/{id}/tier", super_admin::update_permission_tier)
            .middleware(require_permission("platform.rbac.manage"));
        route
            .post("/admin/rbac/seed", super_admin::seed_rbac)
            .middleware(require_permission("platform.rbac.manage"));
        route
            .post("/admin/sandbox/seed", super_admin::seed_sandbox)
            .middleware(require_permission("platform.sandbox.seed"));
    });

    route.fallback(async || laravel::abort(404));
}
