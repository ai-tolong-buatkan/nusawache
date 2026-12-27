use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct EmailVerificationToken {
    pub id: u64,
    pub user_id: u64,
    pub token_hash: String,
    pub expires_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
