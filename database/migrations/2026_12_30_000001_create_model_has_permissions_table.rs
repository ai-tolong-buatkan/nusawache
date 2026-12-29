use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("model_has_permissions", |table| {
            table.id();
            table
                .foreign_id("permission_id")
                .constrained()
                .cascade_on_delete();
            table.string("model_type").length(64).default("User");
            table.big_integer("model_id").unsigned();
            table.string("effect").length(16).default("allow");
            table.timestamps();

            table
                .unique(["permission_id", "model_type", "model_id"])
                .name("model_has_permissions_unique");
            table
                .index(["model_type", "model_id"])
                .name("model_has_permissions_model_idx");
        })
        .await
}
