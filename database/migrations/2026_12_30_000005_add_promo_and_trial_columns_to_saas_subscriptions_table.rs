use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("saas_subscriptions", |table| {
            table.string("voucher_code").length(40).nullable();
            table.big_integer("discount_idr").default(0);
            table.big_integer("prorate_credit_idr").default(0);
            table.boolean("is_trial").default(false);
        })
        .await
}
