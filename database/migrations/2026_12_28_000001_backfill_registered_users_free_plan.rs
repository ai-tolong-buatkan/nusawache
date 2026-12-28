use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query("UPDATE users SET plan_tier = 'free' WHERE plan_tier = '' AND is_sandbox = 0 AND role != 'super_admin'")
        .statement()
        .await?;
    Ok(())
}
