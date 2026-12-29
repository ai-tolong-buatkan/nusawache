use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "saas_vouchers")]
pub struct SaasVoucher {
    pub id: u64,
    pub code: String,
    pub description: String,
    #[default]
    pub discount_percent: i32,
    #[default]
    pub discount_amount_idr: i64,
    #[default]
    pub min_plan_tier: String,
    pub max_uses: Option<i32>,
    #[default]
    pub used_count: i32,
    pub valid_until: Option<Timestamp>,
    #[default]
    pub active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
