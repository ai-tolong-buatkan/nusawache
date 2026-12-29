use laravel::queue::{Queueable, job};

use crate::services::email;

#[derive(Queueable)]
pub struct SendSaasBillingEmail {
    pub kind: String,
    pub to_email: String,
    pub recipient_name: String,
    pub entity_name: String,
    pub order_code: String,
    pub plan_label: String,
    pub cycle_label: String,
    pub amount_formatted: String,
    pub payment_method: String,
    pub active_until_wib: String,
    pub days_left: i64,
    pub heading: String,
    pub message_text: String,
}

#[job]
impl SendSaasBillingEmail {
    pub async fn handle(self) -> laravel::Result<()> {
        match self.kind.as_str() {
            "paid" => {
                email::send_saas_payment_paid_email(
                    &self.to_email,
                    &self.recipient_name,
                    &self.entity_name,
                    &self.order_code,
                    &self.plan_label,
                    &self.cycle_label,
                    &self.amount_formatted,
                    &self.payment_method,
                    &self.active_until_wib,
                )
                .await;
            }
            "reminder" => {
                email::send_saas_expiry_reminder_email(
                    &self.to_email,
                    &self.recipient_name,
                    &self.entity_name,
                    &self.plan_label,
                    self.days_left,
                    &self.active_until_wib,
                )
                .await;
            }
            _ => {
                email::send_saas_status_notice_email(
                    &self.to_email,
                    &self.recipient_name,
                    &self.entity_name,
                    &self.order_code,
                    &self.plan_label,
                    &self.heading,
                    &self.message_text,
                )
                .await;
            }
        }

        Ok(())
    }
}
