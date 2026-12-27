use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.foreign_id("team_owner_id").nullable();
            table.index(["team_owner_id"]);
        })
        .await?;

    tx.schema()
        .alter("dispute_packs", |table| {
            table.big_integer("recovered_amount_idr").default(0);
            table.string("claim_note").length(300).nullable();
        })
        .await?;

    tx.schema()
        .create("cod_return_inspections", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("order_code").length(80);
            table.string("platform").length(32);
            table.string("sku_code").length(80).default("-");
            table.string("awb_number").length(80).nullable();
            table.string("physical_condition").length(32);
            table.integer("weight_grams").default(0);
            table.big_integer("claim_amount_idr").default(0);
            table.string("notes").length(500);
            table.foreign_id("evidence_item_id").nullable();
            table.text("ocr_raw_text").nullable();
            table.string("inspected_by").length(120);
            table.string("review_status").length(32).default("pending_owner");
            table.string("reviewed_by").length(120).nullable();
            table.string("review_note").length(300).nullable();
            table.timestamps();

            table.index(["user_id", "review_status"]);
            table.index(["user_id", "order_code"]);
        })
        .await?;

    tx.schema()
        .create("operating_expenses", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("period_month").length(16);
            table.string("category").length(32);
            table.string("title").length(160);
            table.string("vendor_name").length(120).nullable();
            table.big_integer("amount_idr").default(0);
            table.string("receipt_path").length(255).nullable();
            table.string("receipt_sha256").length(64).nullable();
            table.text("ocr_extracted_json").nullable();
            table.string("status").length(32).default("pending");
            table.string("submitted_by").length(120);
            table.string("reviewed_by").length(120).nullable();
            table.string("review_note").length(255).nullable();
            table.timestamps();

            table.index(["user_id", "status"]);
            table.index(["user_id", "period_month"]);
        })
        .await?;

    tx.schema()
        .create("store_rules", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("rule_type").length(40);
            table.string("target_key").length(80).default("ALL");
            table.string("value_text").length(120);
            table.string("reason").length(300);
            table.boolean("active").default(true);
            table.string("created_by").length(120);
            table.timestamps();

            table.index(["user_id", "active"]);
        })
        .await?;

    tx.schema()
        .create("promo_proposals", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("bundle_name").length(160);
            table.string("platform").length(32);
            table.text("items_json");
            table.big_integer("normal_price_idr").default(0);
            table.big_integer("bundle_price_idr").default(0);
            table.big_integer("campaign_subsidy_idr").default(0);
            table.big_integer("estimated_fee_idr").default(0);
            table.big_integer("cogs_idr").default(0);
            table.big_integer("net_profit_idr").default(0);
            table.integer("net_margin_bps").default(0);
            table.string("status").length(32).default("pending");
            table.string("created_by").length(120);
            table.string("reviewed_by").length(120).nullable();
            table.string("review_note").length(255).nullable();
            table.timestamps();

            table.index(["user_id", "status"]);
        })
        .await?;

    tx.schema()
        .create("cod_risk_reviews", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("order_code").length(80);
            table.string("platform").length(32);
            table.string("buyer_name").length(120);
            table.string("buyer_phone").length(40).nullable();
            table.string("shipping_region").length(80);
            table.string("sku_code").length(80);
            table.integer("quantity").default(1);
            table.big_integer("cod_total_idr").default(0);
            table.integer("region_rts_bps").default(0);
            table.string("risk_level").length(24);
            table.string("risk_reason").length(240);
            table.string("status").length(32).default("pending");
            table.string("decided_by").length(120).nullable();
            table.timestamps();

            table.index(["user_id", "status"]);
        })
        .await
}
