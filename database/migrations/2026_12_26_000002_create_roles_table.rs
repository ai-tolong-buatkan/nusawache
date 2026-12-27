use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("roles", |table| {
            table.id();
            table.string("name").length(64);
            table.string("guard_name").length(32).default("web");
            table.string("display_name").length(120);
            table.string("description").length(255);
            table.timestamps();

            table.unique(["name", "guard_name"]);
        })
        .await
}
