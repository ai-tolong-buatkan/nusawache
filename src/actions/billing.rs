use laravel::db::{Values, col, table};
use laravel::model::update;
use laravel::time::ToSpan;
use serde_json::json;

use crate::models::{SaasSubscription, User};
use crate::services::audit;
use crate::services::midtrans::duration_days_for_cycle;

pub struct PaymentUpdate<'a> {
    pub mapped_status: &'a str,
    pub payment_type: Option<String>,
    pub transaction_id: Option<String>,
    pub raw_json: Option<String>,
}

/// Idempotently applies a Midtrans payment result and activates the owner's SaaS plan once paid.
pub async fn apply_payment(mut sub: SaasSubscription, payment: PaymentUpdate<'_>) -> laravel::Result<SaasSubscription> {
    if sub.status == "paid" {
        return Ok(sub);
    }

    let next_status = payment.mapped_status.to_string();
    let payment_type = payment.payment_type.or_else(|| sub.payment_type.clone());
    let transaction_id = payment.transaction_id.or_else(|| sub.midtrans_transaction_id.clone());
    let raw_json = payment.raw_json.or_else(|| sub.raw_response_json.clone());

    if next_status != "paid" {
        let updated_rows = table("saas_subscriptions")
            .filter(col("id").eq(sub.id) & col("status").ne("paid"))
            .update(Values::new().set("status", next_status.as_str()))
            .await?;
        if updated_rows == 0 {
            return SaasSubscription::find_or_fail(sub.id).await;
        }
        update!(sub {
            status: next_status,
            payment_type,
            midtrans_transaction_id: transaction_id,
            raw_response_json: raw_json,
        })
        .await?;
        return Ok(sub);
    }

    let claimed = table("saas_subscriptions")
        .filter(col("id").eq(sub.id) & col("status").ne("paid"))
        .update(Values::new().set("status", "paid"))
        .await?;
    if claimed == 0 {
        return SaasSubscription::find_or_fail(sub.id).await;
    }

    let days = duration_days_for_cycle(&sub.billing_cycle);
    let now = laravel::now();
    let expires_at = (laravel::now() + (days * 24).hours()).timestamp();

    update!(sub {
        status: next_status,
        payment_type,
        midtrans_transaction_id: transaction_id,
        raw_response_json: raw_json,
        paid_at: Some(now.timestamp()),
        expires_at: Some(expires_at),
    })
    .await?;

    activate_plan_for_workspace(sub.user_id, &sub.plan_tier).await?;

    if let Some(owner) = User::find(sub.user_id).await? {
        audit::record(
            owner.id,
            "PAYMENT",
            "Midtrans",
            "billing",
            &format!(
                "SAAS_PAYMENT_PAID · Paket {} aktif ({} hari) untuk {}",
                User::plan_tier_label(&sub.plan_tier),
                days,
                owner.email
            ),
            &sub.order_code,
            &json!({
                "order_code": sub.order_code,
                "plan_tier": sub.plan_tier,
                "billing_cycle": sub.billing_cycle,
                "gross_amount_idr": sub.gross_amount_idr,
                "payment_type": sub.payment_type,
            }),
            "Lunas",
        )
        .await?;
    }

    Ok(sub)
}

pub async fn activate_plan_for_workspace(owner_id: u64, plan_tier: &str) -> laravel::Result<()> {
    if let Some(mut owner) = User::find(owner_id).await?
        && !owner.is_super_admin()
    {
        update!(owner {
            plan_tier: plan_tier.to_string(),
        })
        .await?;
    }

    let members = User::query().filter(User::team_owner_id.eq(owner_id)).get().await?;
    for mut member in members {
        update!(member {
            plan_tier: plan_tier.to_string(),
        })
        .await?;
    }

    Ok(())
}
