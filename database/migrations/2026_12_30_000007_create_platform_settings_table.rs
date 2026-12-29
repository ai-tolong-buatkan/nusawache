use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("platform_settings", |table| {
            table.id();
            table.string("setting_key").length(64);
            table.text("value_json");
            table.string("updated_by").length(160).nullable();
            table.timestamps();

            table.unique(["setting_key"]);
        })
        .await
}
