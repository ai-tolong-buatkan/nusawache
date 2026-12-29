use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "saas_subscriptions")]
pub struct SaasSubscription {
    pub id: u64,
    pub user_id: u64,
    pub order_code: String,
    pub plan_tier: String,
    #[default]
    pub billing_cycle: String,
    #[default]
    pub gross_amount_idr: i64,
    pub voucher_code: Option<String>,
    #[default]
    pub discount_idr: i64,
    #[default]
    pub prorate_credit_idr: i64,
    #[default]
    pub is_trial: bool,
    #[default]
    pub status: String,
    pub payment_type: Option<String>,
    pub snap_token: Option<String>,
    pub snap_redirect_url: Option<String>,
    pub midtrans_transaction_id: Option<String>,
    pub paid_at: Option<Timestamp>,
    pub expires_at: Option<Timestamp>,
    pub payment_expires_at: Option<Timestamp>,
    pub raw_response_json: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl SaasSubscription {
    pub fn is_payment_expired(&self) -> bool {
        self.status == "pending"
            && self
                .payment_expires_at
                .is_some_and(|exp| exp <= laravel::now().timestamp())
    }
}
