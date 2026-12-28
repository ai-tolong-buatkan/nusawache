use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("permissions", |table| {
            table.string("min_tier").length(24).default("");
        })
        .await
}
