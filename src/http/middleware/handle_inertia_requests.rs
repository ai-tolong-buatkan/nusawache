use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::actions::platform_settings::get_site_server_settings;
use crate::config::services::NusawacheIntegrations;
use crate::http::middleware::get_maintenance_state_for_request;
use crate::models::{ApprovalGate, Store, User};
use crate::services::crypto::format_idr;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let app_cfg = laravel::config();
        let integrations = app_cfg.section::<NusawacheIntegrations>();

        let (
            pending_count,
            pending_preview,
            store_count,
            permissions,
            role_permissions,
            user_allowed_permissions,
            user_denied_permissions,
            plan_tier,
            access_tier,
        ) = if let Some(ref u) = user {
            let owner_id = u.owner_id();
            let perm_profile = crate::models::user_permission_profile(u).await?;
            let can_view_fin = u.can_view_financials()
                || perm_profile.effective.iter().any(|perm| {
                    matches!(
                        perm.as_str(),
                        "sales.ingest" | "agent.run" | "tax.export" | "tax.coretax"
                    )
                });
            let pending_filter = ApprovalGate::user_id.eq(owner_id) & ApprovalGate::status.eq("pending");
            let count = ApprovalGate::query().filter(pending_filter.clone()).count().await?;
            let gates = ApprovalGate::query()
                .filter(pending_filter)
                .order_by(ApprovalGate::gate_code.asc())
                .limit(3)
                .get()
                .await?;
            let now = laravel::now();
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
            let resolved_saas = crate::models::resolve_workspace_plan_tier(u).await?;
            let resolved_access = if u.is_super_admin() {
                "internal"
            } else if !u.plan_tier.trim().is_empty() || u.team_owner_id.is_some() {
                resolved_saas
            } else {
                u.effective_plan_tier(&perm_profile.effective)
            };
            (
                count,
                preview,
                stores,
                perm_profile.effective,
                perm_profile.role_granted,
                perm_profile.user_allowed,
                perm_profile.user_denied,
                resolved_saas,
                resolved_access,
            )
        } else {
            (
                0u64,
                Vec::new(),
                0u64,
                Vec::new(),
                Vec::new(),
                Vec::new(),
                Vec::new(),
                "pro",
                "free",
            )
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

        let permission_tiers = crate::models::permission_tier_map().await.unwrap_or_default();
        let site_settings = get_site_server_settings().await;
        let maintenance_snapshot = get_maintenance_state_for_request(request).await;

        Ok(props! {
            name => site_settings.site_name.clone(),
            auth => json!({
                "user": safe_user,
                "permissions": permissions,
                "rolePermissions": role_permissions,
                "userAllowedPermissions": user_allowed_permissions,
                "userDeniedPermissions": user_denied_permissions,
                "planTier": plan_tier,
                "accessTier": access_tier,
                "permissionTiers": permission_tiers,
            }),
            pendingGatesCount => pending_count,
            pendingGatesPreview => pending_preview,
            storeCount => store_count,
            aiEngineMode => integrations.engine_mode(),
            aiModelName => integrations.model_name(),
            maintenanceMode => maintenance_snapshot,
            platformConfig => site_settings,
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
