use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::billing::{self as billing_actions, PaymentUpdate};
use crate::config::services::MidtransConfig;
use crate::models::SaasSubscription;
use crate::services::midtrans;

#[laravel::input]
#[validate(anyone)]
pub struct MidtransNotificationInput {
    #[validate(required, max_length(64))]
    pub order_id: String,
    #[validate(required, max_length(8))]
    pub status_code: String,
    #[validate(required, max_length(32))]
    pub gross_amount: String,
    #[validate(required, max_length(256))]
    pub signature_key: String,
    #[validate(required, max_length(32))]
    pub transaction_status: String,
    pub fraud_status: Option<String>,
    pub payment_type: Option<String>,
    pub transaction_id: Option<String>,
}

pub async fn store(Valid(input): Valid<MidtransNotificationInput>) -> laravel::Result<Json<Value>> {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    let Some(server_key) = cfg.trimmed_server_key() else {
        return Err(laravel::abort_with(503, "Midtrans belum dikonfigurasi."));
    };

    if !midtrans::verify_midtrans_signature(
        &input.order_id,
        &input.status_code,
        &input.gross_amount,
        server_key,
        &input.signature_key,
    ) {
        tracing::warn!(order_id = %input.order_id, "Rejected Midtrans notification with invalid signature");
        return Err(laravel::abort_with(403, "Signature notifikasi Midtrans tidak valid."));
    }

    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(input.order_id.trim()))
        .first_or_fail()
        .await?;

    let Some(reported_idr) = midtrans::parse_midtrans_gross_amount_idr(&input.gross_amount) else {
        return Err(laravel::abort_with(422, "Format gross_amount Midtrans tidak valid."));
    };
    if reported_idr != sub.gross_amount_idr {
        return Err(laravel::abort_with(
            422,
            "Nominal gross_amount tidak sesuai dengan tagihan.",
        ));
    }

    let mapped_status = midtrans::map_midtrans_status(&input.transaction_status, input.fraud_status.as_deref());
    let expected_paid_code = input.status_code.trim() == "200";
    if mapped_status == "paid" && !expected_paid_code {
        tracing::warn!(
            order_id = %input.order_id,
            status_code = %input.status_code,
            tx_status = %input.transaction_status,
            "Rejected settled Midtrans notification with non-200 status_code"
        );
        return Err(laravel::abort_with(
            422,
            "Status code Midtrans tidak konsisten dengan status pembayaran lunas.",
        ));
    }

    let raw_json = json!({
        "order_id": input.order_id,
        "status_code": input.status_code,
        "gross_amount": input.gross_amount,
        "transaction_status": input.transaction_status,
        "fraud_status": input.fraud_status,
        "payment_type": input.payment_type,
        "transaction_id": input.transaction_id,
    })
    .to_string();

    let updated = billing_actions::apply_payment(
        sub,
        PaymentUpdate {
            mapped_status,
            payment_type: input.payment_type.clone(),
            transaction_id: input.transaction_id.clone(),
            raw_json: Some(raw_json),
        },
    )
    .await?;

    Ok(Json(json!({
        "received": true,
        "status": updated.status,
    })))
}
