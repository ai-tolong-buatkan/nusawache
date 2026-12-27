use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("dispute_packs", |table| {
            table.string("claim_status").length(32).default("draft");
            table.string("marketplace_ticket_no").length(80).nullable();
        })
        .await
}
