use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "platform_settings")]
pub struct PlatformSetting {
    pub id: u64,
    pub setting_key: String,
    pub value_json: String,
    pub updated_by: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
