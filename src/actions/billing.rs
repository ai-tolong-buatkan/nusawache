use laravel::cache;
use laravel::model::{create, update};
use laravel::time::{Dates, Timestamp, ToSpan};
use serde::Serialize;
use serde_json::json;

use crate::config::services::MidtransConfig;
use crate::jobs::SendSaasBillingEmail;
use crate::models::{AuditLog, PLAN_FREE, PLAN_PLUS, PLAN_PRO, SaasSubscription, SaasVoucher, User, saas_tier_rank};
use crate::services::audit;
use crate::services::crypto::format_idr;
use crate::services::midtrans::{self, SNAP_PAYMENT_TTL_MINUTES, duration_days_for_cycle};

pub struct PaymentUpdate<'a> {
    pub mapped_status: &'a str,
    pub payment_type: Option<String>,
    pub transaction_id: Option<String>,
    pub raw_json: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckoutQuote {
    pub plan_tier: String,
    pub billing_cycle: String,
    pub item_name: String,
    pub base_price_idr: i64,
    pub prorate_credit_idr: i64,
    pub voucher_discount_idr: i64,
    pub final_amount_idr: i64,
    pub voucher_code: Option<String>,
    pub voucher_description: Option<String>,
}

fn format_wib_instant(ts: Timestamp) -> String {
    ts.in_tz("Asia/Jakarta")
        .map(|dt| dt.format("%d %b %Y %H:%M WIB"))
        .unwrap_or_else(|_| ts.format("%d %b %Y %H:%M UTC"))
}

fn cycle_label_id(cycle: &str) -> &'static str {
    if cycle.trim().eq_ignore_ascii_case("yearly") {
        "Tahunan"
    } else {
        "Bulanan"
    }
}

fn payment_method_label(raw: Option<&str>) -> String {
    match raw.map(str::trim).unwrap_or("") {
        "" => "Midtrans Snap".into(),
        "free_trial" => "Trial Gratis 7 Hari".into(),
        "voucher_100" => "Voucher Diskon 100%".into(),
        "qris" => "QRIS".into(),
        "gopay" => "GoPay".into(),
        "shopeepay" => "ShopeePay".into(),
        "bank_transfer" => "Virtual Account".into(),
        "echannel" => "Mandiri Bill".into(),
        "permata" => "VA Permata".into(),
        "credit_card" => "Kartu Kredit / Debit".into(),
        other => other.replace('_', " "),
    }
}

/// Computes upgrade pricing with remaining-day prorate credit (`Plus -> Pro`) and promo voucher validation.
pub async fn compute_checkout_quote(
    owner: &User,
    target_tier: &str,
    cycle: &str,
    voucher_input: Option<&str>,
) -> laravel::Result<CheckoutQuote> {
    let normalized_tier = target_tier.trim().to_ascii_lowercase();
    let Some((base_price_idr, normalized_cycle, item_name)) = midtrans::price_for_plan(&normalized_tier, cycle) else {
        return Err(laravel::abort_with(
            422,
            "Paket SaaS tidak dikenali. Pilih Free, Plus, atau Pro.",
        ));
    };

    if base_price_idr == 0 || normalized_tier == PLAN_FREE {
        return Ok(CheckoutQuote {
            plan_tier: PLAN_FREE.to_string(),
            billing_cycle: normalized_cycle.to_string(),
            item_name,
            base_price_idr: 0,
            prorate_credit_idr: 0,
            voucher_discount_idr: 0,
            final_amount_idr: 0,
            voucher_code: None,
            voucher_description: None,
        });
    }

    let now_ts = laravel::now().timestamp();
    let mut prorate_credit_idr = 0i64;

    if owner.plan_tier.trim() == PLAN_PLUS
        && normalized_tier == PLAN_PRO
        && let Some(exp) = owner.plan_expires_at
        && exp > now_ts
    {
        let active_paid_plus = SaasSubscription::query()
            .filter(
                SaasSubscription::user_id.eq(owner.id)
                    & SaasSubscription::plan_tier.eq(PLAN_PLUS)
                    & SaasSubscription::status.eq("paid")
                    & SaasSubscription::is_trial.eq(false),
            )
            .order_by(SaasSubscription::id.desc())
            .first()
            .await?;

        if let Some(active_sub) = active_paid_plus
            && active_sub.gross_amount_idr > 0
        {
            let total_days = duration_days_for_cycle(&active_sub.billing_cycle).max(1);
            let rem_days = ((exp.as_second() - now_ts.as_second()) / 86_400).clamp(0, total_days);
            if rem_days >= 1 {
                let raw_credit = (active_sub.gross_amount_idr * rem_days) / total_days;
                let max_prorate = base_price_idr.saturating_sub(10_000).max(0);
                prorate_credit_idr = raw_credit.clamp(0, max_prorate);
            }
        }
    }

    let after_prorate = (base_price_idr - prorate_credit_idr).max(0);
    let clean_voucher = voucher_input
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty());

    let (voucher_discount_idr, voucher_code, voucher_description) = if let Some(code) = clean_voucher {
        let Some(voucher) = SaasVoucher::query().filter(SaasVoucher::code.eq(&code)).first().await? else {
            return Err(laravel::abort_with(
                422,
                format!("Kode voucher `{code}` tidak ditemukan."),
            ));
        };

        if !voucher.active {
            return Err(laravel::abort_with(
                422,
                format!("Voucher `{code}` sedang dinonaktifkan."),
            ));
        }

        if voucher.valid_until.is_some_and(|until| until <= now_ts) {
            return Err(laravel::abort_with(
                422,
                format!("Masa berlaku voucher `{code}` sudah berakhir."),
            ));
        }

        if voucher.max_uses.is_some_and(|max| voucher.used_count >= max) {
            return Err(laravel::abort_with(
                422,
                format!("Kuota penggunaan voucher `{code}` sudah habis."),
            ));
        }

        let min_req = voucher.min_plan_tier.trim();
        if !min_req.is_empty() && saas_tier_rank(&normalized_tier) < saas_tier_rank(min_req) {
            return Err(laravel::abort_with(
                422,
                format!(
                    "Voucher `{code}` berlaku minimal untuk paket {}.",
                    User::plan_tier_label(min_req)
                ),
            ));
        }

        let pct = i64::from(voucher.discount_percent.clamp(0, 100));
        let pct_discount = if pct > 0 { (after_prorate * pct) / 100 } else { 0 };
        let total_discount = (pct_discount + voucher.discount_amount_idr.max(0)).min(after_prorate);

        (total_discount, Some(voucher.code), Some(voucher.description))
    } else {
        (0, None, None)
    };

    let final_amount_idr = (after_prorate - voucher_discount_idr).max(0);

    Ok(CheckoutQuote {
        plan_tier: normalized_tier,
        billing_cycle: normalized_cycle.to_string(),
        item_name,
        base_price_idr,
        prorate_credit_idr,
        voucher_discount_idr,
        final_amount_idr,
        voucher_code,
        voucher_description,
    })
}

/// Idempotently applies a Midtrans payment result under a per-order lock and activates or refunds the workspace plan.
pub async fn apply_payment(sub: SaasSubscription, payment: PaymentUpdate<'_>) -> laravel::Result<SaasSubscription> {
    let lock_key = format!("nw_billing_apply_{}", sub.order_code);
    let sub_id = sub.id;
    let next_status = payment.mapped_status.to_string();
    let payment_type = payment.payment_type;
    let transaction_id = payment.transaction_id;
    let raw_json = payment.raw_json;

    let locked = cache::lock(&lock_key, 15.seconds())?
        .block(5.seconds())
        .get(async move || {
            let mut fresh = SaasSubscription::find_or_fail(sub_id).await?;
            let merged_payment_type = payment_type.or_else(|| fresh.payment_type.clone());
            let merged_tx_id = transaction_id.or_else(|| fresh.midtrans_transaction_id.clone());
            let merged_raw = raw_json.or_else(|| fresh.raw_response_json.clone());

            if fresh.status == "refunded" {
                return Ok(fresh);
            }

            if fresh.status == "paid" {
                if next_status != "refunded" {
                    return Ok(fresh);
                }

                update!(fresh {
                    status: "refunded".to_string(),
                    payment_type: merged_payment_type,
                    midtrans_transaction_id: merged_tx_id,
                    raw_response_json: merged_raw,
                })
                .await?;

                restore_or_downgrade_after_refund(fresh.user_id, fresh.id).await?;

                if let Some(owner) = User::find(fresh.user_id).await? {
                    let plan_label = User::plan_tier_label(&fresh.plan_tier).to_string();
                    audit::record(
                        owner.id,
                        "PAYMENT",
                        "Midtrans",
                        "billing",
                        &format!(
                            "SAAS_PAYMENT_REFUNDED · Paket {} dicabut akibat refund/chargeback ({})",
                            plan_label, owner.email
                        ),
                        &fresh.order_code,
                        &json!({
                            "order_code": fresh.order_code,
                            "plan_tier": fresh.plan_tier,
                            "gross_amount_idr": fresh.gross_amount_idr,
                        }),
                        "Refund",
                    )
                    .await?;

                    dispatch_status_notice_email(
                        &owner,
                        &fresh.order_code,
                        &plan_label,
                        &format!("Dana Dikembalikan (Refund) · Paket {plan_label}"),
                        "Pembayaran Anda telah di-refund di Midtrans sehingga akses workspace disesuaikan ke paket aktif sebelumnya.",
                    )
                    .await;
                }

                return Ok(fresh);
            }

            if next_status != "paid" {
                // Keep terminal local states (`canceled` / `expired`) immutable against stale `pending` polls.
                if matches!(fresh.status.as_str(), "canceled" | "expired") && next_status == "pending" {
                    return Ok(fresh);
                }

                update!(fresh {
                    status: next_status,
                    payment_type: merged_payment_type,
                    midtrans_transaction_id: merged_tx_id,
                    raw_response_json: merged_raw,
                })
                .await?;
                return Ok(fresh);
            }

            let days = duration_days_for_cycle(&fresh.billing_cycle);
            let now = laravel::now();
            let now_ts = now.timestamp();
            let current_owner = User::find(fresh.user_id).await?;
            let renewal_base = current_owner
                .as_ref()
                .filter(|owner| owner.plan_tier.trim() == fresh.plan_tier.trim())
                .and_then(|owner| owner.plan_expires_at)
                .filter(|exp| *exp > now_ts)
                .unwrap_or(now_ts);
            let expires_at = renewal_base + (days * 24).hours();

            update!(fresh {
                status: "paid".to_string(),
                payment_type: merged_payment_type,
                midtrans_transaction_id: merged_tx_id,
                raw_response_json: merged_raw,
                paid_at: Some(now_ts),
                expires_at: Some(expires_at),
            })
            .await?;

            if let Some(ref code) = fresh.voucher_code
                && let Some(mut voucher) = SaasVoucher::query()
                    .filter(SaasVoucher::code.eq(code))
                    .first()
                    .await?
            {
                update!(voucher {
                    used_count: voucher.used_count + 1,
                })
                .await?;
            }

            activate_plan_for_workspace_until(fresh.user_id, &fresh.plan_tier, Some(expires_at)).await?;

            if let Some(owner) = current_owner {
                let plan_label = User::plan_tier_label(&fresh.plan_tier).to_string();
                let cycle_label = cycle_label_id(&fresh.billing_cycle).to_string();
                let active_until_wib = format_wib_instant(expires_at);
                let amount_formatted = format_idr(fresh.gross_amount_idr);
                let payment_method = payment_method_label(fresh.payment_type.as_deref());

                audit::record(
                    owner.id,
                    "PAYMENT",
                    "Midtrans",
                    "billing",
                    &format!(
                        "SAAS_PAYMENT_PAID · Paket {} aktif ({} hari) untuk {}",
                        plan_label, days, owner.email
                    ),
                    &fresh.order_code,
                    &json!({
                        "order_code": fresh.order_code,
                        "plan_tier": fresh.plan_tier,
                        "billing_cycle": fresh.billing_cycle,
                        "gross_amount_idr": fresh.gross_amount_idr,
                        "voucher_code": fresh.voucher_code,
                        "discount_idr": fresh.discount_idr,
                        "prorate_credit_idr": fresh.prorate_credit_idr,
                        "payment_type": fresh.payment_type,
                        "expires_at": expires_at.as_second(),
                    }),
                    "Lunas",
                )
                .await?;

                let _ = (SendSaasBillingEmail {
                    kind: "paid".into(),
                    to_email: owner.email.clone(),
                    recipient_name: owner.name.clone(),
                    entity_name: owner.entity_name.clone(),
                    order_code: fresh.order_code.clone(),
                    plan_label,
                    cycle_label,
                    amount_formatted,
                    payment_method,
                    active_until_wib,
                    days_left: days,
                    heading: String::new(),
                    message_text: String::new(),
                })
                .dispatch()
                .await;
            }

            Ok(fresh)
        })
        .await?;

    Ok(locked)
}

async fn dispatch_status_notice_email(
    owner: &User,
    order_code: &str,
    plan_label: &str,
    heading: &str,
    message_text: &str,
) {
    let _ = (SendSaasBillingEmail {
        kind: "notice".into(),
        to_email: owner.email.clone(),
        recipient_name: owner.name.clone(),
        entity_name: owner.entity_name.clone(),
        order_code: order_code.to_string(),
        plan_label: plan_label.to_string(),
        cycle_label: String::new(),
        amount_formatted: String::new(),
        payment_method: String::new(),
        active_until_wib: String::new(),
        days_left: 0,
        heading: heading.to_string(),
        message_text: message_text.to_string(),
    })
    .dispatch()
    .await;
}

pub async fn start_free_trial(owner: &User, requested_tier: &str) -> laravel::Result<(SaasSubscription, Timestamp)> {
    if !owner.can_start_free_trial() {
        return Err(laravel::abort_with(
            422,
            "Masa uji coba gratis hanya berlaku 1 kali untuk workspace Free.",
        ));
    }

    let tier = match requested_tier.trim().to_ascii_lowercase().as_str() {
        PLAN_PRO => PLAN_PRO,
        _ => PLAN_PLUS,
    };

    let now_ts = laravel::now().timestamp();
    let expires_at = now_ts + (7 * 24).hours();
    let order_code = midtrans::generate_order_code("TRIAL", owner.id)?;

    let mut owner_row = User::find_or_fail(owner.id).await?;
    update!(owner_row {
        trial_used_at: Some(now_ts),
    })
    .await?;

    let sub = create!(SaasSubscription {
        user_id: owner.id,
        order_code: &order_code,
        plan_tier: tier,
        billing_cycle: "monthly",
        gross_amount_idr: 0,
        is_trial: true,
        status: "paid",
        payment_type: Some("free_trial".to_string()),
        paid_at: Some(now_ts),
        expires_at: Some(expires_at),
    })
    .await?;

    activate_plan_for_workspace_until(owner.id, tier, Some(expires_at)).await?;

    let plan_label = User::plan_tier_label(tier);
    let until_wib = format_wib_instant(expires_at);
    audit::record(
        owner.id,
        "HUMAN",
        &owner.name,
        "billing",
        &format!("SAAS_TRIAL_STARTED · Trial gratis 7 hari paket {plan_label} aktif hingga {until_wib}"),
        &order_code,
        &json!({ "plan_tier": tier, "expires_at": expires_at.as_second() }),
        "Trial Aktif",
    )
    .await?;

    dispatch_status_notice_email(
        owner,
        &order_code,
        plan_label,
        &format!("Uji Coba Gratis 7 Hari Paket {plan_label} Aktif"),
        &format!("Workspace Anda menikmati fitur paket {plan_label} tanpa biaya hingga {until_wib}."),
    )
    .await;

    Ok((sub, expires_at))
}

async fn restore_or_downgrade_after_refund(owner_id: u64, refunded_sub_id: u64) -> laravel::Result<()> {
    let now_ts = laravel::now().timestamp();
    let active_alt = SaasSubscription::query()
        .filter(
            SaasSubscription::user_id.eq(owner_id)
                & SaasSubscription::status.eq("paid")
                & SaasSubscription::id.ne(refunded_sub_id),
        )
        .order_by(SaasSubscription::id.desc())
        .get()
        .await?
        .into_iter()
        .find(|sub| sub.expires_at.is_some_and(|exp| exp > now_ts));

    if let Some(alt) = active_alt {
        activate_plan_for_workspace_until(owner_id, &alt.plan_tier, alt.expires_at).await?;
    } else {
        activate_plan_for_workspace_until(owner_id, PLAN_FREE, None).await?;
    }

    Ok(())
}

pub async fn activate_plan_for_workspace(owner_id: u64, plan_tier: &str) -> laravel::Result<()> {
    activate_plan_for_workspace_until(owner_id, plan_tier, None).await
}

pub async fn activate_plan_for_workspace_until(
    owner_id: u64,
    plan_tier: &str,
    plan_expires_at: Option<Timestamp>,
) -> laravel::Result<()> {
    if let Some(mut owner) = User::find(owner_id).await?
        && !owner.is_super_admin()
    {
        update!(owner {
            plan_tier: plan_tier.to_string(),
            plan_expires_at: plan_expires_at,
        })
        .await?;
    }

    let members = User::query().filter(User::team_owner_id.eq(owner_id)).get().await?;
    for mut member in members {
        update!(member {
            plan_tier: plan_tier.to_string(),
            plan_expires_at: plan_expires_at,
        })
        .await?;
    }

    Ok(())
}

pub async fn downgrade_expired_workspace(owner_id: u64) -> laravel::Result<bool> {
    let lock_key = format!("nw_billing_expire_{owner_id}");
    let downgraded = cache::lock(&lock_key, 10.seconds())?
        .block(3.seconds())
        .get(async move || {
            let Some(owner) = User::find(owner_id).await? else {
                return Ok(false);
            };
            if !owner.is_paid_plan_expired() {
                return Ok(false);
            }

            let previous_plan = owner.plan_tier.clone();
            let expired_at = owner.plan_expires_at.map(|ts| ts.as_second());
            activate_plan_for_workspace_until(owner.id, PLAN_FREE, None).await?;

            let prev_label = User::plan_tier_label(&previous_plan);
            audit::record(
                owner.id,
                "SYSTEM",
                "Scheduler SaaS",
                "billing",
                &format!("SAAS_PLAN_EXPIRED · Masa aktif paket {prev_label} berakhir dan otomatis kembali ke Free"),
                &format!("USER-{}", owner.id),
                &json!({
                    "previous_plan": previous_plan,
                    "expired_at": expired_at,
                }),
                "Downgrade Free",
            )
            .await?;

            dispatch_status_notice_email(
                &owner,
                &format!("USER-{}", owner.id),
                prev_label,
                &format!("Masa Aktif Paket {prev_label} Telah Berakhir"),
                "Paket workspace otomatis kembali ke Free. Riwayat data tetap tersimpan aman dan Anda dapat upgrade kembali kapan saja.",
            )
            .await;

            Ok(true)
        })
        .await?;

    Ok(downgraded)
}

pub async fn cancel_pending_subscription(
    mut sub: SaasSubscription,
    cfg: &MidtransConfig,
    actor_name: &str,
    mark_as_expired: bool,
    record_audit: bool,
) -> laravel::Result<SaasSubscription> {
    if sub.status != "pending" {
        return Ok(sub);
    }

    if cfg.is_configured() {
        let _ = midtrans::cancel_transaction(cfg, &sub.order_code).await;
    }

    let next_status = if mark_as_expired { "expired" } else { "canceled" };
    update!(sub {
        status: next_status.to_string(),
    })
    .await?;

    if record_audit {
        audit::record(
            sub.user_id,
            "HUMAN",
            actor_name,
            "billing",
            &format!(
                "SAAS_CHECKOUT_{} · Pembayaran {} ({}) ditandai {}",
                next_status.to_ascii_uppercase(),
                sub.order_code,
                User::plan_tier_label(&sub.plan_tier),
                if mark_as_expired { "Kedaluwarsa" } else { "Dibatalkan" }
            ),
            &sub.order_code,
            &json!({
                "order_code": sub.order_code,
                "status": next_status,
                "plan_tier": sub.plan_tier,
            }),
            if mark_as_expired { "Kedaluwarsa" } else { "Dibatalkan" },
        )
        .await?;
    }

    Ok(sub)
}

pub async fn sync_expired_plans_and_pending_orders() -> laravel::Result<(usize, usize, usize)> {
    let now_ts = laravel::now().timestamp();
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<MidtransConfig>();

    let active_paid_owners = User::query()
        .filter(
            User::team_owner_id.is_null()
                & (User::plan_tier.eq(PLAN_PLUS) | User::plan_tier.eq(PLAN_PRO))
                & User::plan_expires_at.is_not_null(),
        )
        .get()
        .await?;

    let mut downgraded_workspaces = 0usize;
    let reminder_window = now_ts + (3 * 24).hours();

    for owner in active_paid_owners {
        let Some(exp_ts) = owner.plan_expires_at else {
            continue;
        };
        if exp_ts <= now_ts {
            if downgrade_expired_workspace(owner.id).await? {
                downgraded_workspaces += 1;
            }
            continue;
        }

        // Send at most one H-3 expiry reminder per expiration timestamp.
        if exp_ts <= reminder_window {
            let marker = format!("EXP-{}-{}", owner.id, exp_ts.as_second());
            let already_sent = AuditLog::query()
                .filter(AuditLog::user_id.eq(owner.id) & AuditLog::entity_ref.eq(&marker))
                .count()
                .await?
                > 0;

            if !already_sent {
                let days_left = ((exp_ts.as_second() - now_ts.as_second() + 86_399) / 86_400).clamp(1, 3);
                let plan_label = User::plan_tier_label(&owner.plan_tier).to_string();
                let until_wib = format_wib_instant(exp_ts);

                audit::record(
                    owner.id,
                    "SYSTEM",
                    "Scheduler SaaS",
                    "billing",
                    &format!("SAAS_EXPIRY_REMINDER · Paket {plan_label} tersisa {days_left} hari"),
                    &marker,
                    &json!({ "days_left": days_left, "expires_at": exp_ts.as_second() }),
                    "Pengingat Terkirim",
                )
                .await?;

                let _ = (SendSaasBillingEmail {
                    kind: "reminder".into(),
                    to_email: owner.email.clone(),
                    recipient_name: owner.name.clone(),
                    entity_name: owner.entity_name.clone(),
                    order_code: marker,
                    plan_label,
                    cycle_label: String::new(),
                    amount_formatted: String::new(),
                    payment_method: String::new(),
                    active_until_wib: until_wib,
                    days_left,
                    heading: String::new(),
                    message_text: String::new(),
                })
                .dispatch()
                .await;
            }
        }
    }

    let fallback_cutoff = now_ts - (SNAP_PAYMENT_TTL_MINUTES * 60).seconds();
    let pending_subs = SaasSubscription::query()
        .filter(SaasSubscription::status.eq("pending"))
        .limit(100)
        .get()
        .await?;

    let mut expired_orders = 0usize;
    let mut settled_late_orders = 0usize;

    for sub in pending_subs {
        let is_past_due = sub
            .payment_expires_at
            .map(|exp| exp <= now_ts)
            .unwrap_or_else(|| sub.created_at <= fallback_cutoff);
        if !is_past_due {
            continue;
        }

        if cfg.is_configured()
            && let Ok(remote) = midtrans::fetch_transaction_status(cfg, &sub.order_code).await
        {
            if remote.mapped_status == "paid"
                && remote
                    .gross_amount
                    .as_deref()
                    .is_none_or(|g| midtrans::parse_midtrans_gross_amount_idr(g) == Some(sub.gross_amount_idr))
            {
                let updated = apply_payment(
                    sub,
                    PaymentUpdate {
                        mapped_status: remote.mapped_status,
                        payment_type: remote.payment_type,
                        transaction_id: remote.transaction_id,
                        raw_json: Some(remote.raw_json),
                    },
                )
                .await?;
                if updated.status == "paid" {
                    settled_late_orders += 1;
                }
                continue;
            }

            if remote.mapped_status != "pending" {
                let updated = apply_payment(
                    sub,
                    PaymentUpdate {
                        mapped_status: remote.mapped_status,
                        payment_type: remote.payment_type,
                        transaction_id: remote.transaction_id,
                        raw_json: Some(remote.raw_json),
                    },
                )
                .await?;
                if updated.status == "expired" {
                    expired_orders += 1;
                }
                continue;
            }
        }

        cancel_pending_subscription(sub, cfg, "Scheduler SaaS", true, false).await?;
        expired_orders += 1;
    }

    Ok((downgraded_workspaces, expired_orders, settled_late_orders))
}
