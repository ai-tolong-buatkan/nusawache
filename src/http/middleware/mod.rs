mod account_security;
mod handle_inertia_requests;
mod maintenance;

use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use account_security::{
    account_security_headers, ensure_active_account, require_permission, require_role, require_super_admin,
};
pub use handle_inertia_requests::HandleInertiaRequests;
pub use maintenance::{MaintenanceState, get_maintenance_state, maintenance_mode, set_maintenance_state};

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
    next.run(request).await
}
