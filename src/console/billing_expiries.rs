use laravel::console::{Console, command};

use crate::actions::billing;

/// Sync expired paid SaaS plans back to Free and resolve overdue pending Midtrans orders.
#[command("billing:sync-expiries")]
pub async fn sync_expiries(console: &mut Console) -> laravel::Result<()> {
    let (downgraded, expired, settled) = billing::sync_expired_plans_and_pending_orders().await?;

    console.success(format!(
        "Sinkronisasi SaaS selesai: {downgraded} workspace kedaluwarsa turun ke Free, {expired} invoice pending kedaluwarsa, {settled} invoice terlambat terselesaikan."
    ));

    Ok(())
}
