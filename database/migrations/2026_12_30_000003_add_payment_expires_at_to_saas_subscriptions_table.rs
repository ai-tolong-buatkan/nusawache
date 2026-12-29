use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("saas_subscriptions", |table| {
            table.timestamp("payment_expires_at").nullable().index();
        })
        .await
}
