use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("permissions", |table| {
            table.id();
            table.string("name").length(96);
            table.string("guard_name").length(32).default("web");
            table.string("group_name").length(64);
            table.string("description").length(255);
            table.timestamps();

            table.unique(["name", "guard_name"]);
        })
        .await
}
