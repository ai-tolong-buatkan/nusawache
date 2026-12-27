use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::models::{ApprovalGate, Store, User};
use crate::services::crypto::format_idr;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let app_cfg = laravel::config();
        let integrations = app_cfg.section::<NusawacheIntegrations>();

        let (pending_count, pending_preview, store_count) = if let Some(ref u) = user {
            let owner_id = u.owner_id();
            let gates = ApprovalGate::query()
                .filter(ApprovalGate::user_id.eq(owner_id) & ApprovalGate::status.eq("pending"))
                .order_by(ApprovalGate::gate_code.asc())
                .get()
                .await?;
            let count = gates.len();
            let now = laravel::now();
            let can_view_fin = u.can_view_financials();
            let preview: Vec<_> = gates
                .into_iter()
                .take(3)
                .map(|g| {
                    let sla_hours = g
                        .sla_deadline_at
                        .map(|d| (d.as_second() - now.timestamp().as_second()) / 3600)
                        .unwrap_or(24)
                        .max(1);
                    json!({
                        "id": g.id,
                        "gate_code": g.gate_code,
                        "title": g.title,
                        "detail": if can_view_fin {
                            format!("Nilai {}", format_idr(g.impact_idr))
                        } else {
                            "Akses nominal dibatasi".into()
                        },
                        "sla": format!("{sla_hours}j lagi"),
                    })
                })
                .collect();
            let stores = Store::query()
                .filter(Store::user_id.eq(owner_id) & Store::active.eq(true))
                .count()
                .await?;
            (count, preview, stores)
        } else {
            (0usize, Vec::new(), 0u64)
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            auth => json!({ "user": user }),
            pendingGatesCount => pending_count,
            pendingGatesPreview => pending_preview,
            storeCount => store_count,
            aiEngineMode => integrations.engine_mode(),
            aiModelName => integrations.model_name(),
            maintenanceMode => crate::http::middleware::get_maintenance_state().await,
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
