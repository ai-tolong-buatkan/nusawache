use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.string("password").nullable().change();
            table.string("provider").length(32).nullable();
            table.string("provider_id").length(191).nullable();
            table.string("avatar_url").length(500).nullable();

            table.unique(["provider", "provider_id"]);
        })
        .await
}
