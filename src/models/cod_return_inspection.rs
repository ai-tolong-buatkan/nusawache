use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "cod_return_inspections")]
pub struct CodReturnInspection {
    pub id: u64,
    pub user_id: u64,
    pub order_code: String,
    pub platform: String,
    #[default]
    pub sku_code: String,
    pub awb_number: Option<String>,
    pub physical_condition: String,
    #[default]
    pub weight_grams: i32,
    #[default]
    pub claim_amount_idr: i64,
    pub notes: String,
    pub evidence_item_id: Option<u64>,
    pub ocr_raw_text: Option<String>,
    pub inspected_by: String,
    #[default]
    pub review_status: String,
    pub reviewed_by: Option<String>,
    pub review_note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
