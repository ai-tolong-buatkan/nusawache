use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("saas_subscriptions", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("order_code").length(64);
            table.string("plan_tier").length(24);
            table.string("billing_cycle").length(24).default("monthly");
            table.big_integer("gross_amount_idr").default(0);
            table.string("status").length(32).default("pending");
            table.string("payment_type").length(48).nullable();
            table.string("snap_token").length(128).nullable();
            table.string("snap_redirect_url").length(255).nullable();
            table.string("midtrans_transaction_id").length(96).nullable();
            table.timestamp("paid_at").nullable();
            table.timestamp("expires_at").nullable();
            table.text("raw_response_json").nullable();
            table.timestamps();

            table.unique(["order_code"]);
            table.index(["user_id", "status"]);
        })
        .await
}
