use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::billing::{self as billing_actions, PaymentUpdate};
use crate::config::services::MidtransConfig;
use crate::models::{PLAN_FREE, SaasSubscription, User, user_permissions};
use crate::services::audit;
use crate::services::crypto::format_idr;
use crate::services::midtrans::{self, SAAS_PLAN_CATALOG, SnapCheckout};

#[laravel::input]
#[validate(authenticated)]
pub struct CheckoutInput {
    #[validate(required, max_length(24))]
    pub plan_tier: String,
    #[validate(max_length(24))]
    pub billing_cycle: Option<String>,
}

pub fn midtrans_client_props() -> Value {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    json!({
        "configured": cfg.is_configured(),
        "clientKey": cfg.trimmed_client_key().unwrap_or(""),
        "snapUrl": cfg.snap_js_url(),
        "isProduction": cfg.is_production,
    })
}

fn format_wib(ts: Option<laravel::time::Timestamp>) -> Option<String> {
    ts.map(|instant| {
        instant
            .in_tz("Asia/Jakarta")
            .map(|dt| dt.format("%d %b %Y %H:%M WIB"))
            .unwrap_or_else(|_| instant.format("%d %b %Y %H:%M UTC"))
    })
}

fn subscription_props(sub: &SaasSubscription) -> Value {
    json!({
        "id": sub.id,
        "orderCode": sub.order_code,
        "planTier": sub.plan_tier,
        "planLabel": User::plan_tier_label(&sub.plan_tier),
        "billingCycle": sub.billing_cycle,
        "grossAmountIdr": sub.gross_amount_idr,
        "grossAmountFormatted": format_idr(sub.gross_amount_idr),
        "status": sub.status,
        "paymentType": sub.payment_type,
        "snapToken": if sub.status == "pending" { sub.snap_token.clone() } else { None },
        "paidAt": format_wib(sub.paid_at),
        "expiresAt": format_wib(sub.expires_at),
        "createdAt": format_wib(Some(sub.created_at)),
    })
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let owner = User::find(owner_id).await?.unwrap_or_else(|| user.clone());
    let permissions = user_permissions(&owner).await?;
    let current_plan = owner.effective_plan_tier(&permissions);

    let subscriptions = SaasSubscription::query()
        .filter(SaasSubscription::user_id.eq(owner_id))
        .order_by(SaasSubscription::id.desc())
        .limit(50)
        .get()
        .await?;

    let active_until = subscriptions
        .iter()
        .find(|sub| sub.status == "paid" && sub.plan_tier == current_plan)
        .and_then(|sub| format_wib(sub.expires_at));

    let history: Vec<Value> = subscriptions.iter().map(subscription_props).collect();

    Ok(inertia::render(
        "Billing/Index",
        props! {
            currentPlan => current_plan,
            activeUntil => active_until,
            plans => SAAS_PLAN_CATALOG.to_vec(),
            subscriptions => history,
            canPurchase => user.can_manage_team(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<CheckoutInput>,
) -> laravel::Result<Json<Value>> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Owner utama UMKM yang dapat membeli atau mengganti paket langganan.",
        ));
    }

    let Some((amount, cycle, item_name)) =
        midtrans::price_for_plan(&input.plan_tier, input.billing_cycle.as_deref().unwrap_or("monthly"))
    else {
        return Err(laravel::abort_with(
            422,
            "Paket SaaS tidak dikenali. Pilih Free, Plus, atau Pro.",
        ));
    };
    let plan_tier = input.plan_tier.trim().to_ascii_lowercase();

    if amount == 0 || plan_tier == PLAN_FREE {
        billing_actions::activate_plan_for_workspace(user.id, PLAN_FREE).await?;
        audit::record(
            user.id,
            "HUMAN",
            &user.name,
            "billing",
            "SAAS_PLAN_FREE · Beralih ke paket Free",
            &format!("USER-{}", user.id),
            &json!({ "plan_tier": PLAN_FREE }),
            "Aktif",
        )
        .await?;
        return Ok(Json(json!({
            "mode": "free",
            "planTier": PLAN_FREE,
            "message": "Paket Free sudah aktif untuk toko Anda.",
        })));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    if !cfg.is_configured() {
        return Err(laravel::abort_with(
            503,
            "Pembayaran Midtrans belum dikonfigurasi. Hubungi Super Admin platform.",
        ));
    }

    let order_code = midtrans::generate_order_code(&plan_tier, user.id)?;
    let mut sub = create!(SaasSubscription {
        user_id: user.id,
        order_code: &order_code,
        plan_tier: &plan_tier,
        billing_cycle: cycle,
        gross_amount_idr: amount,
        status: "pending",
    })
    .await?;

    let snap = midtrans::create_snap_transaction(
        cfg,
        &SnapCheckout {
            order_code: &order_code,
            plan_tier: &plan_tier,
            billing_cycle: cycle,
            gross_amount_idr: amount,
            item_name: &item_name,
            customer_name: &user.name,
            customer_email: &user.email,
        },
    )
    .await;

    let snap = match snap {
        Ok(snap) => snap,
        Err(message) => {
            update!(sub {
                status: "failed".to_string(),
                raw_response_json: Some(message.clone()),
            })
            .await?;
            return Err(laravel::abort_with(502, message));
        }
    };

    update!(sub {
        snap_token: Some(snap.token.clone()),
        snap_redirect_url: Some(snap.redirect_url.clone()),
        raw_response_json: Some(snap.raw_json),
    })
    .await?;

    audit::record(
        user.id,
        "HUMAN",
        &user.name,
        "billing",
        &format!(
            "SAAS_CHECKOUT · Mulai pembayaran paket {} ({})",
            User::plan_tier_label(&plan_tier),
            format_idr(amount)
        ),
        &order_code,
        &json!({ "order_code": order_code, "plan_tier": plan_tier, "billing_cycle": cycle, "amount": amount }),
        "Menunggu",
    )
    .await?;

    Ok(Json(json!({
        "mode": "snap",
        "token": snap.token,
        "redirectUrl": snap.redirect_url,
        "orderCode": order_code,
    })))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Params(order_code): Params<String>,
) -> laravel::Result<Json<Value>> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Owner utama UMKM yang dapat memverifikasi pembayaran langganan.",
        ));
    }

    let owner_id = user.owner_id();
    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(order_code.trim()) & SaasSubscription::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    if sub.status == "paid" {
        return Ok(Json(json!({
            "status": sub.status,
            "planTier": sub.plan_tier,
            "message": "Pembayaran sudah lunas dan paket aktif.",
        })));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();
    let remote = match midtrans::fetch_transaction_status(cfg, &sub.order_code).await {
        Ok(remote) => remote,
        Err(message) => {
            return Ok(Json(json!({
                "status": sub.status,
                "planTier": sub.plan_tier,
                "message": message,
            })));
        }
    };

    if remote.mapped_status == "paid"
        && remote
            .gross_amount
            .as_deref()
            .and_then(midtrans::parse_midtrans_gross_amount_idr)
            != Some(sub.gross_amount_idr)
    {
        return Err(laravel::abort_with(
            422,
            "Nominal transaksi Midtrans tidak cocok dengan tagihan.",
        ));
    }

    let updated = billing_actions::apply_payment(
        sub,
        PaymentUpdate {
            mapped_status: remote.mapped_status,
            payment_type: remote.payment_type,
            transaction_id: remote.transaction_id,
            raw_json: Some(remote.raw_json),
        },
    )
    .await?;

    let message = match updated.status.as_str() {
        "paid" => format!(
            "Pembayaran lunas. Paket {} aktif.",
            User::plan_tier_label(&updated.plan_tier)
        ),
        "pending" => "Pembayaran masih menunggu penyelesaian.".to_string(),
        "expired" => "Waktu pembayaran sudah habis. Silakan buat transaksi baru.".to_string(),
        _ => "Pembayaran tidak berhasil. Silakan coba lagi.".to_string(),
    };

    Ok(Json(json!({
        "status": updated.status,
        "planTier": updated.plan_tier,
        "message": message,
    })))
}
