use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "cod_risk_reviews")]
pub struct CodRiskReview {
    pub id: u64,
    pub user_id: u64,
    pub order_code: String,
    pub platform: String,
    pub buyer_name: String,
    pub buyer_phone: Option<String>,
    pub shipping_region: String,
    pub sku_code: String,
    #[default]
    pub quantity: i32,
    #[default]
    pub cod_total_idr: i64,
    #[default]
    pub region_rts_bps: i32,
    pub risk_level: String,
    pub risk_reason: String,
    #[default]
    pub status: String,
    pub decided_by: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
