use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.boolean("is_active").default(true);
            table.string("suspended_reason").length(255).nullable();
            table.integer("failed_login_attempts").default(0);
            table.timestamp("locked_until").nullable();
            table.timestamp("last_login_at").nullable();
            table.string("last_login_ip").length(45).nullable();
        })
        .await
}
