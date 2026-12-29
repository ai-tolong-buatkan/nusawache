use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("saas_vouchers", |table| {
            table.id();
            table.string("code").length(40);
            table.string("description").length(180);
            table.integer("discount_percent").default(0);
            table.big_integer("discount_amount_idr").default(0);
            table.string("min_plan_tier").length(24).default("");
            table.integer("max_uses").nullable();
            table.integer("used_count").default(0);
            table.timestamp("valid_until").nullable();
            table.boolean("active").default(true);
            table.timestamps();

            table.unique(["code"]);
            table.index(["active"]);
        })
        .await
}
