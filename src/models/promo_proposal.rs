use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "promo_proposals")]
pub struct PromoProposal {
    pub id: u64,
    pub user_id: u64,
    pub bundle_name: String,
    pub platform: String,
    pub items_json: String,
    #[default]
    pub normal_price_idr: i64,
    #[default]
    pub bundle_price_idr: i64,
    #[default]
    pub campaign_subsidy_idr: i64,
    #[default]
    pub estimated_fee_idr: i64,
    #[default]
    pub cogs_idr: i64,
    #[default]
    pub net_profit_idr: i64,
    #[default]
    pub net_margin_bps: i32,
    #[default]
    pub status: String,
    pub created_by: String,
    pub reviewed_by: Option<String>,
    pub review_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
