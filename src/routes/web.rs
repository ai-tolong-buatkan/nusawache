use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::head::{Head, ImageType, OgImage, OgType, TwitterCard};
use laravel::prelude::*;

use crate::http::handlers::{
    agent, analytics, approvals, audit, auth, billing, dashboard, ingest, landing, market, operations, sandbox,
    sandbox_api, security, social, super_admin,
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

pub fn routes(route: &mut Router) {
    route.get("/", landing::show).with_head(page_head(
        "Nusawache · Agen AI Forensik Pencairan & Pajak PMK 37/2025",
        "Rekonsiliasi pencairan Shopee, TikTok Shop, dan Tokopedia, pantau batas PPh 22 PMK 37/2025, dan kunci keputusan lewat 3 gerbang persetujuan.",
        "home",
        "Nusawache: Setiap Rupiah Diaudit, Setiap Keputusan Anda",
        OgType::Website,
    ));
    route.get("/features", landing::features).with_head(page_head(
        "Fitur Lengkap · Nusawache",
        "Banding selisih pencairan, pantau kuota PMK 37/2025 lintas toko, OCR resi ganda, hingga pelacakan ongkir failover.",
        "features",
        "Fitur Lengkap Nusawache: Audit Forensik, Pajak, dan Kontrol Margin",
        OgType::Website,
    ));
    route.get("/about", landing::about).with_head(page_head(
        "Tentang Tim & Arsitektur · Nusawache",
        "Kenapa seller UMKM butuh kontrol manusia pada setiap keputusan klaim pencairan, harga, dan dokumen pajak.",
        "about",
        "Tentang Nusawache: Arsitektur Human-in-the-Loop",
        OgType::Website,
    ));
    route.get("/blog", landing::blog).with_head(page_head(
        "Wawasan & Panduan · Nusawache",
        "Catatan lapangan tentang selisih ongkir retur COD, bukti timbangan SHA-256, dan kepatuhan PPh 22 PMK 37/2025.",
        "blog",
        "Wawasan dan Panduan Praktis Pencairan serta PMK 37/2025",
        OgType::Article,
    ));
    route.get("/contact", landing::contact).with_head(page_head(
        "Hubungi Kami · Nusawache",
        "Hubungi tim Nusawache atau baca 30 FAQ seputar impor CSV, Sandbox 450 pesanan, keamanan akun, dan dukungan 8 bahasa.",
        "contact",
        "Kontak dan 30 FAQ Seller Nusawache",
        OgType::Website,
    ));
    route.get("/pricing", landing::pricing).with_head(page_head(
        "Paket & Harga · Nusawache",
        "Pilih paket Free, Plus, atau Pro untuk audit pencairan, kontrol margin SKU, dan kepatuhan PPh 22 PMK 37/2025. Bayar aman via Midtrans.",
        "features",
        "Paket Langganan Nusawache: Free, Plus, dan Pro",
        OgType::Website,
    ));
    route.post("/contact", landing::submit_contact);

    route.post("/sandbox/enter", sandbox::enter);
    route.get("/email/verify/{token}", security::verify_email);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::show_login).with_head(page_head(
            "Masuk · Nusawache",
            "Gunakan akun Google atau email toko terdaftar untuk memeriksa pencairan, pajak, dan antrean persetujuan.",
            "login",
            "Masuk ke Ruang Kerja Toko Nusawache",
            OgType::Website,
        ));
        route.post("/login", auth::login);
        route
            .get("/admin/login", super_admin::show_login)
            .with_head(Head::new().exact_title("Portal Super Admin · Nusawache"));
        route.post("/admin/login", super_admin::login);
        route
            .get("/two-factor-challenge", security::show_two_factor_challenge)
            .with_head(page_head(
                "Verifikasi 2FA · Nusawache",
                "Masukkan kode 6 digit authenticator atau kode pemulihan untuk menyelesaikan masuk.",
                "login",
                "Verifikasi Dua Faktor Nusawache",
                OgType::Website,
            ));
        route.post("/two-factor-challenge", security::verify_two_factor_challenge);
        route.post("/two-factor-challenge/cancel", security::cancel_two_factor_challenge);
        route
            .get("/forgot-password", security::show_forgot_password)
            .with_head(page_head(
                "Lupa Kata Sandi · Nusawache",
                "Minta tautan sekali pakai untuk mengatur ulang kata sandi akun toko Nusawache Anda.",
                "login",
                "Atur Ulang Kata Sandi Nusawache",
                OgType::Website,
            ));
        route.post("/forgot-password", security::send_reset_link);
        route
            .get("/reset-password/{token}", security::show_reset_password)
            .with_head(page_head(
                "Atur Ulang Kata Sandi · Nusawache",
                "Tetapkan kata sandi baru untuk akun toko Nusawache Anda.",
                "login",
                "Tetapkan Kata Sandi Baru Nusawache",
                OgType::Website,
            ));
        route.post("/reset-password", security::reset_password);
        route.get("/register", auth::show_register).with_head(page_head(
            "Daftar Entitas UMKM · Nusawache",
            "Siapkan profil toko, status pajak PMK 37/2025, dan mulai audit menggunakan data asli atau contoh Sandbox.",
            "register",
            "Daftar Entitas Toko UMKM di Nusawache",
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

        route.get("/dashboard", dashboard::show).with_head(page_head(
            "Dashboard & KPI Recovery · Nusawache",
            "Pantau klaim tertahan, utilisasi batas Rp 500 juta tahunan, dan antrean gerbang persetujuan dalam satu layar.",
            "dashboard",
            "Dashboard Nusawache: Ringkasan Kas Pulih dan Kuota Pajak",
            OgType::Website,
        ));

        route.get("/ingest", ingest::index).with_head(page_head(
            "Impor Data & Brankas Bukti · Nusawache",
            "Unggah mutasi marketplace, bukti potong pajak, dan foto timbangan untuk diverifikasi silang dengan buku besar.",
            "ingest",
            "Impor CSV, Brankas Bukti SHA-256, dan OCR Resi Nusawache",
            OgType::Website,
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
            .post("/ingest/evidence", ingest::store_evidence)
            .middleware(require_permission("vault.upload"));
        route.get("/ingest/evidence/{id}/file", ingest::show_evidence_file);
        route.get("/ingest/samples/{kind}", ingest::download_sample);
        route.post("/ingest/connectors/check-ongkir", sandbox_api::check_ongkir);
        route.post("/ingest/connectors/check-tracking", sandbox_api::check_tracking);
        route.post("/ingest/connectors/test-contract", sandbox_api::test_contract);
        route
            .post("/ingest/ocr/scan", operations::scan_ocr)
            .middleware(require_permission("ocr.scan"));
        route
            .post("/ingest/ocr/verify-text", operations::verify_ocr_text)
            .middleware(require_permission("ocr.scan"));
        route
            .post("/ingest/returns", operations::store_return_inspection)
            .middleware(require_permission("vault.upload"));

        route.get("/agent", agent::index).with_head(page_head(
            "Cek Toko Otomatis · Nusawache",
            "Pemindaian deterministik atas selisih fee, pajak, dan SKU rugi yang berhenti di gerbang persetujuan Anda.",
            "agent",
            "Cek Toko Otomatis dengan Batas Aman di Nusawache",
            OgType::Website,
        ));
        route
            .post("/agent/runs", agent::store)
            .middleware(require_permission("agent.run"));
        route
            .get("/agent/runs/{id}/stream", agent::stream)
            .middleware(require_permission("agent.run"));

        route.get("/approvals", approvals::index).with_head(page_head(
            "HITL Approval Inbox · Nusawache",
            "Tinjau banding pencairan (Gate A), harga dan COD (Gate B), serta kunci pajak PMK 37/2025 (Gate C).",
            "approvals",
            "3 Gerbang Persetujuan Sebelum Eksekusi di Nusawache",
            OgType::Website,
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

        route.get("/analytics", analytics::index).with_head(page_head(
            "Margin & COD Lab · Nusawache",
            "Simulasi biaya operasional, harga paket bundling, dan penyaringan pesanan COD sebelum dikirim.",
            "analytics",
            "Margin dan COD Lab Nusawache",
            OgType::Website,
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

        route.get("/audit", audit::index).with_head(page_head(
            "Audit Trail & Arsip · Nusawache",
            "Arsip keputusan tim, unduhan berkas PDF banding, ekspor Coretax, dan pengaturan peran akses workspace.",
            "audit",
            "Jejak Audit, Paket Klaim, dan Manajemen Tim Nusawache",
            OgType::Website,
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

        route.get("/security", security::show).with_head(page_head(
            "Keamanan Akun & 2FA · Nusawache",
            "Kelola verifikasi email, autentikasi dua faktor TOTP, kode pemulihan, dan status keamanan sesi.",
            "login",
            "Keamanan Akun dan 2FA Nusawache",
            OgType::Website,
        ));
        route.post("/security/email/resend", security::resend_verification);
        route.post("/security/2fa/enable", security::begin_two_factor);
        route.post("/security/2fa/cancel", security::cancel_two_factor_setup);
        route.post("/security/2fa/confirm", security::confirm_two_factor);
        route.post("/security/2fa/recovery-codes", security::regenerate_recovery_codes);
        route.post("/security/2fa/disable", security::disable_two_factor);

        route.get("/billing", billing::index).with_head(page_head(
            "Paket & Tagihan · Nusawache",
            "Kelola paket langganan Free, Plus, atau Pro dan riwayat pembayaran Midtrans toko Anda.",
            "dashboard",
            "Paket dan Tagihan Nusawache",
            OgType::Website,
        ));
        route.post("/billing/checkout", billing::store);
        route.patch("/billing/subscriptions/{order}", billing::update);
    });

    route.middleware(require_super_admin).group(|route| {
        route
            .get("/admin", super_admin::index)
            .middleware(require_permission("platform.admin"))
            .with_head(Head::new().exact_title("Ringkasan Super Admin · Nusawache"));
        route
            .get("/admin/users", super_admin::users)
            .middleware(require_permission("platform.users.manage"))
            .with_head(Head::new().exact_title("Kelola Akun & Keamanan · Super Admin"));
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
            .with_head(Head::new().exact_title("Atur Hak Akses RBAC · Super Admin"));
        route
            .get("/admin/audits", super_admin::audits)
            .middleware(require_permission("platform.admin"))
            .with_head(Head::new().exact_title("Log Keamanan & Audit · Super Admin"));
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
