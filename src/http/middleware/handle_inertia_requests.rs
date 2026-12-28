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

        let (pending_count, pending_preview, store_count, permissions, plan_tier, access_tier, permission_tiers) =
            if let Some(ref u) = user {
                let owner_id = u.owner_id();
                let pending_filter = ApprovalGate::user_id.eq(owner_id) & ApprovalGate::status.eq("pending");
                let count = ApprovalGate::query().filter(pending_filter.clone()).count().await?;
                let gates = ApprovalGate::query()
                    .filter(pending_filter)
                    .order_by(ApprovalGate::gate_code.asc())
                    .limit(3)
                    .get()
                    .await?;
                let now = laravel::now();
                let can_view_fin = u.can_view_financials();
                let preview: Vec<_> = gates
                    .into_iter()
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
                let perms = crate::models::user_permissions(u).await?;
                let resolved_saas = crate::models::resolve_workspace_plan_tier(u).await?;
                let resolved_access = if u.is_super_admin() {
                    "internal"
                } else if !u.plan_tier.trim().is_empty() || u.team_owner_id.is_some() {
                    resolved_saas
                } else {
                    u.effective_plan_tier(&perms)
                };
                let tiers = crate::models::permission_tier_map().await.unwrap_or_default();
                (count, preview, stores, perms, resolved_saas, resolved_access, tiers)
            } else {
                (0u64, Vec::new(), 0u64, Vec::new(), "pro", "free", serde_json::Map::new())
            };
        let safe_user = user.as_ref().map(|u| {
            json!({
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "email_verified_at": u.email_verified_at,
                "avatar_url": u.avatar_url,
                "role": u.role,
                "entity_name": u.entity_name,
                "is_sandbox": u.is_sandbox,
            })
        });

        Ok(props! {
            name => laravel::config().app.name.clone(),
            auth => json!({
                "user": safe_user,
                "permissions": permissions,
                "planTier": plan_tier,
                "accessTier": access_tier,
                "permissionTiers": permission_tiers,
            }),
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
