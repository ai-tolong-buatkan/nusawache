use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "operating_expenses")]
pub struct OperatingExpense {
    pub id: u64,
    pub user_id: u64,
    pub period_month: String,
    pub category: String,
    pub title: String,
    pub vendor_name: Option<String>,
    #[default]
    pub amount_idr: i64,
    pub receipt_path: Option<String>,
    pub receipt_sha256: Option<String>,
    pub ocr_extracted_json: Option<String>,
    #[default]
    pub status: String,
    pub submitted_by: String,
    pub reviewed_by: Option<String>,
    pub review_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
