use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::head::Head;
use laravel::prelude::*;

use crate::http::handlers::{
    agent, analytics, approvals, audit, auth, dashboard, ingest, landing, sandbox, super_admin,
};
use crate::http::middleware::{ensure_active_account, require_permission, require_super_admin};

pub fn routes(route: &mut Router) {
    route
        .get("/", landing::show)
        .with_head(Head::new().exact_title("Nusawache · Agen AI Forensik Pencairan & Pajak PMK 37/2025"));
    route
        .get("/features", landing::features)
        .with_head(Head::new().exact_title("Fitur Lengkap · Nusawache"));
    route
        .get("/about", landing::about)
        .with_head(Head::new().exact_title("Tentang Tim & Arsitektur · Nusawache"));
    route
        .get("/blog", landing::blog)
        .with_head(Head::new().exact_title("Wawasan & Panduan · Nusawache"));
    route
        .get("/contact", landing::contact)
        .with_head(Head::new().exact_title("Hubungi Kami · Nusawache"));
    route.post("/contact", landing::submit_contact);

    route.post("/sandbox/enter", sandbox::enter);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route
            .get("/login", auth::show_login)
            .with_head(Head::new().exact_title("Masuk · Nusawache"));
        route.post("/login", auth::login);
        route
            .get("/admin/login", super_admin::show_login)
            .with_head(Head::new().exact_title("Portal Super Admin · Nusawache"));
        route.post("/admin/login", super_admin::login);
        route
            .get("/register", auth::show_register)
            .with_head(Head::new().exact_title("Daftar Entitas UMKM · Nusawache"));
        route.post("/register", auth::register);
    });

    route.middleware((Authenticate, ensure_active_account)).group(|route| {
        route.post("/logout", auth::logout);
        route.post("/sandbox/reset", sandbox::reset);
        route.patch("/sandbox/role", sandbox::switch_role);

        route
            .get("/dashboard", dashboard::show)
            .with_head(Head::new().exact_title("Dashboard & KPI Recovery · Nusawache"));

        route
            .get("/ingest", ingest::index)
            .with_head(Head::new().exact_title("Impor & Evidence Vault · Nusawache"));
        route.post("/ingest/csv", ingest::store_csv);
        route.post("/ingest/evidence", ingest::store_evidence);
        route.get("/ingest/evidence/{id}/file", ingest::show_evidence_file);

        route
            .get("/agent", agent::index)
            .with_head(Head::new().exact_title("Agentic Command Center · Nusawache"));
        route.post("/agent/runs", agent::store);
        route.get("/agent/runs/{id}/stream", agent::stream);

        route
            .get("/approvals", approvals::index)
            .with_head(Head::new().exact_title("HITL Approval Inbox · Nusawache"));
        route.post("/approvals/{id}/decide", approvals::decide);

        route
            .get("/analytics", analytics::index)
            .with_head(Head::new().exact_title("Margin & COD Lab · Nusawache"));

        route
            .get("/audit", audit::index)
            .with_head(Head::new().exact_title("Audit Trail & Arsip · Nusawache"));
        route.get("/audit/packs/{id}/download", audit::download_pack);
        route.post("/audit/alerts/dispatch", audit::dispatch_alerts);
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
            .post("/admin/users/{id}/status", super_admin::toggle_user_status)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/users/{id}/unlock", super_admin::unlock_user)
            .middleware(require_permission("platform.users.manage"));
        route
            .post("/admin/rbac/permissions", super_admin::update_role_permission)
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
