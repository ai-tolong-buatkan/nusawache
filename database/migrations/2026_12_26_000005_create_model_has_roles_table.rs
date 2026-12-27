use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("model_has_roles", |table| {
            table.id();
            table.foreign_id("role_id").constrained().cascade_on_delete();
            table.string("model_type").length(64).default("User");
            table.big_integer("model_id").unsigned();
            table.timestamps();

            table
                .unique(["role_id", "model_type", "model_id"])
                .name("model_has_roles_unique");
            table
                .index(["model_type", "model_id"])
                .name("model_has_roles_model_idx");
        })
        .await
}
