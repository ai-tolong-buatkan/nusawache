use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "store_rules")]
pub struct StoreRule {
    pub id: u64,
    pub user_id: u64,
    pub rule_type: String,
    #[default]
    pub target_key: String,
    pub value_text: String,
    pub reason: String,
    #[default]
    pub active: bool,
    pub created_by: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
