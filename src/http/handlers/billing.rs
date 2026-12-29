use laravel::auth::Authenticated;
use laravel::cache;
use laravel::http::Download;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::ToSpan;
use serde_json::{Value, json};

use crate::actions::billing::{self as billing_actions, PaymentUpdate};
use crate::config::services::MidtransConfig;
use crate::models::{
    PLAN_FREE, SaasSubscription, Store, User, max_staff_for_tier, max_stores_for_tier, resolve_workspace_plan_tier,
};
use crate::services::audit;
use crate::services::crypto::format_idr;
use crate::services::midtrans::{self, SAAS_PLAN_CATALOG, SNAP_PAYMENT_TTL_MINUTES, SnapCheckout};
use crate::services::pdf_generator;

#[laravel::input]
#[validate(authenticated)]
pub struct CheckoutInput {
    #[validate(required, max_length(24))]
    pub plan_tier: String,
    #[validate(max_length(24))]
    pub billing_cycle: Option<String>,
    #[validate(max_length(40))]
    pub voucher_code: Option<String>,
}

#[laravel::query]
#[derive(Default)]
pub struct QuoteQuery {
    #[default]
    pub plan_tier: String,
    #[default]
    pub billing_cycle: String,
    #[default]
    pub voucher_code: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TrialInput {
    pub plan_tier: Option<String>,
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
    let has_receipt = matches!(sub.status.as_str(), "paid" | "refunded");
    json!({
        "id": sub.id,
        "orderCode": sub.order_code,
        "planTier": sub.plan_tier,
        "planLabel": User::plan_tier_label(&sub.plan_tier),
        "billingCycle": sub.billing_cycle,
        "grossAmountIdr": sub.gross_amount_idr,
        "grossAmountFormatted": format_idr(sub.gross_amount_idr),
        "voucherCode": sub.voucher_code,
        "discountIdr": sub.discount_idr,
        "prorateCreditIdr": sub.prorate_credit_idr,
        "isTrial": sub.is_trial,
        "status": sub.status,
        "paymentType": sub.payment_type,
        "snapToken": if sub.status == "pending" && !sub.is_payment_expired() {
            sub.snap_token.clone()
        } else {
            None
        },
        "receiptUrl": has_receipt.then(|| format!("/billing/subscriptions/{}/receipt", sub.order_code)),
        "paidAt": format_wib(sub.paid_at),
        "expiresAt": format_wib(sub.expires_at),
        "paymentExpiresAt": format_wib(sub.payment_expires_at),
        "isPaymentExpired": sub.is_payment_expired(),
        "createdAt": format_wib(Some(sub.created_at)),
    })
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let initial_owner = User::find(owner_id).await?.unwrap_or_else(|| user.clone());
    let current_plan = resolve_workspace_plan_tier(&initial_owner).await?;
    let owner = User::find(owner_id).await?.unwrap_or(initial_owner);

    let subscriptions = SaasSubscription::query()
        .filter(SaasSubscription::user_id.eq(owner_id))
        .order_by(SaasSubscription::id.desc())
        .limit(50)
        .get()
        .await?;

    let expires_ts = owner.plan_expires_at.or_else(|| {
        subscriptions
            .iter()
            .find(|sub| sub.status == "paid" && sub.plan_tier == current_plan)
            .and_then(|sub| sub.expires_at)
    });
    let active_until = if current_plan == PLAN_FREE {
        None
    } else {
        format_wib(expires_ts)
    };
    let days_remaining = if current_plan == PLAN_FREE {
        None
    } else {
        expires_ts.map(|ts| {
            let secs = ts.as_second() - laravel::now().timestamp().as_second();
            ((secs + 86_399) / 86_400).max(0)
        })
    };

    let store_count = Store::query()
        .filter(Store::user_id.eq(owner_id) & Store::active.eq(true))
        .count()
        .await? as usize;
    let staff_count = User::query().filter(User::team_owner_id.eq(owner_id)).count().await? as usize;
    let raw_max_stores = max_stores_for_tier(current_plan);
    let raw_max_staff = max_staff_for_tier(current_plan);
    let is_over_quota = store_count > raw_max_stores || staff_count > raw_max_staff;

    let history: Vec<Value> = subscriptions.iter().map(subscription_props).collect();

    Ok(inertia::render(
        "Billing/Index",
        props! {
            currentPlan => current_plan,
            activeUntil => active_until,
            daysRemaining => days_remaining,
            storeCount => store_count,
            maxStores => (raw_max_stores < usize::MAX).then_some(raw_max_stores),
            staffCount => staff_count,
            maxStaff => (raw_max_staff < usize::MAX).then_some(raw_max_staff),
            isOverQuota => is_over_quota,
            canStartTrial => owner.can_start_free_trial(),
            hasUsedTrial => owner.trial_used_at.is_some(),
            plans => SAAS_PLAN_CATALOG.to_vec(),
            subscriptions => history,
            canPurchase => user.can_manage_team(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn quote(
    Authenticated(user): Authenticated<User>,
    Query(query): Query<QuoteQuery>,
) -> laravel::Result<Json<Value>> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Owner utama UMKM yang dapat menghitung simulasi tagihan.",
        ));
    }

    let owner = User::find(user.owner_id()).await?.unwrap_or(user);
    let result = billing_actions::compute_checkout_quote(
        &owner,
        &query.plan_tier,
        if query.billing_cycle.trim().is_empty() {
            "monthly"
        } else {
            &query.billing_cycle
        },
        Some(&query.voucher_code),
    )
    .await?;

    Ok(Json(serde_json::to_value(result).unwrap_or(Value::Null)))
}

pub async fn trial(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<TrialInput>,
) -> laravel::Result<Json<Value>> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Owner utama UMKM yang dapat mengaktifkan uji coba gratis.",
        ));
    }

    let owner = User::find(user.owner_id()).await?.unwrap_or(user);
    let target = input.plan_tier.as_deref().unwrap_or("pro");
    let (sub, expires_at) = billing_actions::start_free_trial(&owner, target).await?;

    Ok(Json(json!({
        "mode": "trial",
        "orderCode": sub.order_code,
        "planTier": sub.plan_tier,
        "expiresAt": format_wib(Some(expires_at)),
        "message": format!(
            "Uji coba gratis 7 hari paket {} aktif. Nikmati semua fitur hingga {}.",
            User::plan_tier_label(&sub.plan_tier),
            format_wib(Some(expires_at)).unwrap_or_default()
        ),
    })))
}

pub async fn receipt(
    Authenticated(user): Authenticated<User>,
    Params(order_code): Params<String>,
) -> laravel::Result<Download> {
    let sub = if user.is_super_admin() {
        SaasSubscription::query()
            .filter(SaasSubscription::order_code.eq(order_code.trim()))
            .first_or_fail()
            .await?
    } else {
        let owner_id = user.owner_id();
        SaasSubscription::query()
            .filter(SaasSubscription::order_code.eq(order_code.trim()) & SaasSubscription::user_id.eq(owner_id))
            .first_or_fail()
            .await?
    };

    if !matches!(sub.status.as_str(), "paid" | "refunded") {
        return Err(laravel::abort_with(
            422,
            "Kwitansi PDF hanya tersedia untuk transaksi yang sudah lunas atau di-refund.",
        ));
    }

    let owner = User::find(sub.user_id).await?.unwrap_or(user);
    let (base_price_idr, _, _) = midtrans::price_for_plan(&sub.plan_tier, &sub.billing_cycle).unwrap_or((
        sub.gross_amount_idr,
        "monthly",
        String::new(),
    ));

    let cycle_label = if sub.is_trial {
        "Trial 7 Hari"
    } else if sub.billing_cycle == "yearly" {
        "Tahunan (365 Hari)"
    } else {
        "Bulanan (30 Hari)"
    };
    let status_label = if sub.status == "refunded" { "REFUNDED" } else { "LUNAS" };
    let payment_label = match sub.payment_type.as_deref().unwrap_or("") {
        "free_trial" => "Trial Gratis 7 Hari".to_string(),
        "voucher_100" => "Voucher Diskon 100%".to_string(),
        "qris" => "QRIS".to_string(),
        "bank_transfer" => "Virtual Account".to_string(),
        other if !other.is_empty() => other.replace('_', " "),
        _ => "Midtrans Snap".to_string(),
    };

    let pdf_bytes = pdf_generator::generate_billing_invoice_pdf(
        &sub.order_code,
        &owner.entity_name,
        &owner.npwp16,
        &owner.name,
        &owner.email,
        User::plan_tier_label(&sub.plan_tier),
        cycle_label,
        &payment_label,
        status_label,
        &format_wib(sub.paid_at).unwrap_or_else(|| "-".into()),
        &format_wib(sub.expires_at).unwrap_or_else(|| "-".into()),
        if sub.is_trial { 0 } else { base_price_idr },
        sub.prorate_credit_idr,
        sub.discount_idr,
        sub.gross_amount_idr,
        sub.voucher_code.as_deref(),
        sub.midtrans_transaction_id.as_deref(),
    );

    Ok(Download::new(format!("Kwitansi-{}.pdf", sub.order_code), pdf_bytes))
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

    let owner_snapshot = User::find(user.id).await?.unwrap_or_else(|| user.clone());
    let quote = billing_actions::compute_checkout_quote(
        &owner_snapshot,
        &input.plan_tier,
        input.billing_cycle.as_deref().unwrap_or("monthly"),
        input.voucher_code.as_deref(),
    )
    .await?;

    let lock_key = format!("nw_billing_checkout_{}", user.id);
    let Some(response_json) = cache::lock(&lock_key, 20.seconds())?
        .get(async || -> laravel::Result<Value> {
            let app_cfg = laravel::config();
            let cfg = app_cfg.section::<MidtransConfig>();

            if quote.plan_tier == PLAN_FREE {
                let open_pending = SaasSubscription::query()
                    .filter(SaasSubscription::user_id.eq(user.id) & SaasSubscription::status.eq("pending"))
                    .get()
                    .await?;
                for pending in open_pending {
                    let is_expired = pending.is_payment_expired();
                    let _ = billing_actions::cancel_pending_subscription(pending, cfg, &user.name, is_expired, false)
                        .await?;
                }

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
                return Ok(json!({
                    "mode": "free",
                    "planTier": PLAN_FREE,
                    "message": "Paket Free sudah aktif untuk toko Anda.",
                }));
            }

            // Voucher 100% covers full amount -> activate directly without Midtrans Snap.
            if quote.final_amount_idr == 0 {
                let open_pending = SaasSubscription::query()
                    .filter(SaasSubscription::user_id.eq(user.id) & SaasSubscription::status.eq("pending"))
                    .get()
                    .await?;
                for pending in open_pending {
                    let is_expired = pending.is_payment_expired();
                    let _ = billing_actions::cancel_pending_subscription(pending, cfg, &user.name, is_expired, false)
                        .await?;
                }

                let order_code = midtrans::generate_order_code(&quote.plan_tier, user.id)?;
                let sub = create!(SaasSubscription {
                    user_id: user.id,
                    order_code: &order_code,
                    plan_tier: &quote.plan_tier,
                    billing_cycle: &quote.billing_cycle,
                    gross_amount_idr: 0,
                    voucher_code: quote.voucher_code.as_deref(),
                    discount_idr: quote.voucher_discount_idr,
                    prorate_credit_idr: quote.prorate_credit_idr,
                    status: "pending",
                })
                .await?;

                let settled = billing_actions::apply_payment(
                    sub,
                    PaymentUpdate {
                        mapped_status: "paid",
                        payment_type: Some("voucher_100".to_string()),
                        transaction_id: None,
                        raw_json: None,
                    },
                )
                .await?;

                return Ok(json!({
                    "mode": "voucher_free",
                    "orderCode": settled.order_code,
                    "planTier": settled.plan_tier,
                    "message": format!(
                        "Voucher promo aktif 100%. Paket {} langsung diaktifkan.",
                        User::plan_tier_label(&settled.plan_tier)
                    ),
                }));
            }

            if !cfg.is_configured() {
                return Err(laravel::abort_with(
                    503,
                    "Pembayaran Midtrans belum dikonfigurasi. Hubungi Super Admin platform.",
                ));
            }

            let existing_pending = SaasSubscription::query()
                .filter(SaasSubscription::user_id.eq(user.id) & SaasSubscription::status.eq("pending"))
                .order_by(SaasSubscription::id.desc())
                .get()
                .await?;

            let mut reusable: Option<SaasSubscription> = None;

            for pending in existing_pending {
                let mut current = pending;
                if let Ok(remote) = midtrans::fetch_transaction_status(cfg, &current.order_code).await {
                    if remote.mapped_status == "paid" {
                        if remote
                            .gross_amount
                            .as_deref()
                            .is_some_and(|g| midtrans::parse_midtrans_gross_amount_idr(g) != Some(current.gross_amount_idr))
                        {
                            return Err(laravel::abort_with(
                                422,
                                "Nominal transaksi Midtrans tidak cocok dengan tagihan.",
                            ));
                        }
                        let settled = billing_actions::apply_payment(
                            current,
                            PaymentUpdate {
                                mapped_status: remote.mapped_status,
                                payment_type: remote.payment_type,
                                transaction_id: remote.transaction_id,
                                raw_json: Some(remote.raw_json),
                            },
                        )
                        .await?;
                        return Err(laravel::abort_with(
                            409,
                            format!(
                                "Pembayaran untuk invoice {} sudah lunas di Midtrans. Muat ulang halaman untuk memakai paket {}.",
                                settled.order_code,
                                User::plan_tier_label(&settled.plan_tier)
                            ),
                        ));
                    }

                    if remote.mapped_status != "pending" {
                        let _ = billing_actions::apply_payment(
                            current,
                            PaymentUpdate {
                                mapped_status: remote.mapped_status,
                                payment_type: remote.payment_type,
                                transaction_id: remote.transaction_id,
                                raw_json: Some(remote.raw_json),
                            },
                        )
                        .await?;
                        continue;
                    }
                    current = SaasSubscription::find_or_fail(current.id).await?;
                }

                let same_selection = current.plan_tier == quote.plan_tier
                    && current.billing_cycle == quote.billing_cycle
                    && current.gross_amount_idr == quote.final_amount_idr
                    && current.voucher_code == quote.voucher_code;
                let has_active_token =
                    !current.is_payment_expired() && current.snap_token.as_deref().is_some_and(|t| !t.is_empty());

                if same_selection && has_active_token && reusable.is_none() {
                    reusable = Some(current);
                } else {
                    let expired_local = current.is_payment_expired();
                    billing_actions::cancel_pending_subscription(current, cfg, &user.name, expired_local, false)
                        .await?;
                }
            }

            if let Some(active_sub) = reusable {
                return Ok(json!({
                    "mode": "snap",
                    "reused": true,
                    "token": active_sub.snap_token,
                    "redirectUrl": active_sub.snap_redirect_url,
                    "orderCode": active_sub.order_code,
                    "paymentExpiresAt": format_wib(active_sub.payment_expires_at),
                    "message": "Melanjutkan invoice pembayaran aktif sebelumnya agar tidak terjadi tagihan ganda.",
                }));
            }

            let order_code = midtrans::generate_order_code(&quote.plan_tier, user.id)?;
            let payment_expires_at: laravel::time::Timestamp =
                (laravel::now() + SNAP_PAYMENT_TTL_MINUTES.minutes()).into();

            let mut sub = create!(SaasSubscription {
                user_id: user.id,
                order_code: &order_code,
                plan_tier: &quote.plan_tier,
                billing_cycle: &quote.billing_cycle,
                gross_amount_idr: quote.final_amount_idr,
                voucher_code: quote.voucher_code.as_deref(),
                discount_idr: quote.voucher_discount_idr,
                prorate_credit_idr: quote.prorate_credit_idr,
                status: "pending",
                payment_expires_at: Some(payment_expires_at),
            })
            .await?;

            let short_item_name: String = quote.item_name.chars().take(50).collect();
            let snap = midtrans::create_snap_transaction(
                cfg,
                &SnapCheckout {
                    order_code: &order_code,
                    plan_tier: &quote.plan_tier,
                    billing_cycle: &quote.billing_cycle,
                    gross_amount_idr: quote.final_amount_idr,
                    item_name: &short_item_name,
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
                    User::plan_tier_label(&quote.plan_tier),
                    format_idr(quote.final_amount_idr)
                ),
                &order_code,
                &json!({
                    "order_code": order_code,
                    "plan_tier": quote.plan_tier,
                    "billing_cycle": quote.billing_cycle,
                    "amount": quote.final_amount_idr,
                    "base_price_idr": quote.base_price_idr,
                    "prorate_credit_idr": quote.prorate_credit_idr,
                    "voucher_code": quote.voucher_code,
                    "discount_idr": quote.voucher_discount_idr,
                    "payment_expires_at": payment_expires_at.as_second(),
                }),
                "Menunggu",
            )
            .await?;

            Ok(json!({
                "mode": "snap",
                "reused": false,
                "token": snap.token,
                "redirectUrl": snap.redirect_url,
                "orderCode": order_code,
                "paymentExpiresAt": format_wib(Some(payment_expires_at)),
            }))
        })
        .await?
    else {
        return Err(laravel::abort_with(
            429,
            "Checkout pembayaran sedang diproses. Mohon tunggu beberapa detik.",
        ));
    };

    Ok(Json(response_json))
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
            if sub.is_payment_expired() {
                let expired = billing_actions::cancel_pending_subscription(sub, cfg, &user.name, true, false).await?;
                return Ok(Json(json!({
                    "status": expired.status,
                    "planTier": expired.plan_tier,
                    "message": "Batas waktu pembayaran invoice ini sudah berakhir.",
                })));
            }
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
        "canceled" => "Transaksi telah dibatalkan.".to_string(),
        "refunded" => "Pembayaran telah di-refund dan akses dikembalikan ke paket sebelumnya.".to_string(),
        _ => "Pembayaran tidak berhasil. Silakan coba lagi.".to_string(),
    };

    Ok(Json(json!({
        "status": updated.status,
        "planTier": updated.plan_tier,
        "message": message,
    })))
}

pub async fn cancel(
    Authenticated(user): Authenticated<User>,
    Params(order_code): Params<String>,
) -> laravel::Result<Json<Value>> {
    if !user.can_manage_team() {
        return Err(laravel::abort_with(
            403,
            "Hanya Owner utama UMKM yang dapat membatalkan invoice langganan.",
        ));
    }

    let owner_id = user.owner_id();
    let sub = SaasSubscription::query()
        .filter(SaasSubscription::order_code.eq(order_code.trim()) & SaasSubscription::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    if sub.status == "paid" {
        return Err(laravel::abort_with(
            422,
            "Transaksi yang sudah lunas tidak dapat dibatalkan.",
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();

    if sub.status == "pending"
        && let Ok(remote) = midtrans::fetch_transaction_status(cfg, &sub.order_code).await
        && remote.mapped_status == "paid"
    {
        if remote
            .gross_amount
            .as_deref()
            .is_some_and(|g| midtrans::parse_midtrans_gross_amount_idr(g) != Some(sub.gross_amount_idr))
        {
            return Err(laravel::abort_with(
                422,
                "Nominal transaksi Midtrans tidak cocok dengan tagihan.",
            ));
        }
        let settled = billing_actions::apply_payment(
            sub,
            PaymentUpdate {
                mapped_status: remote.mapped_status,
                payment_type: remote.payment_type,
                transaction_id: remote.transaction_id,
                raw_json: Some(remote.raw_json),
            },
        )
        .await?;
        return Err(laravel::abort_with(
            409,
            format!(
                "Pembayaran {} ternyata sudah lunas di Midtrans dan paket {} telah diaktifkan.",
                settled.order_code,
                User::plan_tier_label(&settled.plan_tier)
            ),
        ));
    }

    let canceled = billing_actions::cancel_pending_subscription(sub, cfg, &user.name, false, true).await?;

    Ok(Json(json!({
        "status": canceled.status,
        "orderCode": canceled.order_code,
        "message": "Invoice tertunda berhasil dibatalkan sehingga aman dari tagihan ganda.",
    })))
}
