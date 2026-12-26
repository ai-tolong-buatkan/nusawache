use laravel::auth::Authenticated;
use laravel::http::File;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{ApprovalGate, AuditLog, DisputePack, User};
use crate::services::audit;
use crate::services::crypto::{format_idr, short_hash};
use crate::services::forensics;
use crate::services::webhook;

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let can_view_fin = user.can_view_financials();
    if !can_view_fin {
        return Ok(inertia::render(
            "Audit/Index",
            props! {
                packs => Vec::<serde_json::Value>::new(),
                logs => Vec::<serde_json::Value>::new(),
                canExportTax => false,
                canDispatchAlerts => false,
                canViewFinancials => false,
            },
        ));
    }

    let packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(user.id))
        .order_by(DisputePack::id.desc())
        .get()
        .await?;
    let logs = AuditLog::query()
        .filter(AuditLog::user_id.eq(user.id))
        .order_by(AuditLog::id.desc())
        .limit(128)
        .get()
        .await?;

    let pack_props: Vec<_> = packs
        .iter()
        .map(|p| {
            let category = match p.pack_type.as_str() {
                "dispute_pdf" => "Berkas Banding",
                "coretax_csv" => "CSV Coretax PMK 37/2025",
                "pmk37_letter_pdf" => "Surat & Rekap PMK 37/2025",
                _ => "Lampiran Harga SKU",
            };
            let wh_label = if p.webhook_status == "logged_local" {
                "Tercatat lokal".into()
            } else {
                p.webhook_status.clone()
            };
            json!({
                "id": p.id,
                "category": category,
                "title": p.title,
                "fileName": p.file_name,
                "description": format!(
                    "{} baris ({}) · Notifikasi: {}",
                    p.item_count,
                    format_idr(p.total_amount_idr),
                    wh_label
                ),
                "status": format!("SHA-256: {}", short_hash(&p.sha256_hash)),
                "fullHash": p.sha256_hash,
                "downloadUrl": format!("/audit/packs/{}/download", p.id),
                "primaryAction": p.pack_type == "dispute_pdf",
            })
        })
        .collect();

    let log_props: Vec<_> = logs
        .iter()
        .map(|l| {
            json!({
                "id": l.id,
                "time": l.created_at.to_string().chars().take(19).collect::<String>().replace('T', " "),
                "actor": l.actor_name,
                "actorType": l.actor_type,
                "action": l.action,
                "hash": short_hash(&l.payload_sha256),
                "fullHash": l.payload_sha256,
                "status": l.status,
                "category": l.category,
            })
        })
        .collect();

    Ok(inertia::render(
        "Audit/Index",
        props! {
            packs => pack_props,
            logs => log_props,
            canExportTax => user.can_export_tax(),
            canDispatchAlerts => user.can_dispatch_alerts(),
            canViewFinancials => true,
        },
    ))
}

pub async fn download_pack(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<File> {
    if !user.can_view_financials() {
        return Err(laravel::abort_with(
            403,
            "Admin Gudang tidak memiliki akses mengunduh dokumen keuangan dan pajak.",
        ));
    }

    let pack = DisputePack::query()
        .filter(DisputePack::id.eq(id) & DisputePack::user_id.eq(user.id))
        .first_or_fail()
        .await?;

    if matches!(pack.pack_type.as_str(), "coretax_csv" | "pmk37_letter_pdf") && !user.can_export_tax() {
        return Err(laravel::abort_with(
            403,
            "Peran Anda tidak punya izin mengunduh dokumen pajak PMK 37/2025.",
        ));
    }

    Ok(File::download(&pack.file_path).name(&pack.file_name))
}

pub async fn dispatch_alerts(Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    if !user.can_dispatch_alerts() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko atau Admin Keuangan yang dapat mengirim notifikasi peringatan keluar.",
        ));
    }

    let tax_report = forensics::audit_pmk37_tax(&user).await?;
    let pending_a = ApprovalGate::query()
        .filter(
            ApprovalGate::user_id.eq(user.id)
                & ApprovalGate::gate_code.eq("GATE_A")
                & ApprovalGate::status.eq("pending"),
        )
        .first()
        .await?;

    let sla_note = if let Some(g) = pending_a {
        format!("Gerbang A menunggu persetujuan ({}).", format_idr(g.impact_idr))
    } else {
        "Tidak ada sengketa SLA mendesak.".into()
    };
    let message = format!(
        "Entitas: {} | Omzet YTD: {} ({:.1}% dari Rp 500 Jt) | {sla_note}",
        user.entity_name,
        format_idr(tax_report.ytd_gross_idr),
        tax_report.utilization_pct
    );

    let delivery = webhook::dispatch_notification("Nusawache · Peringatan Dini SLA & PMK 37", &message).await;

    audit::record(
        user.id,
        "AGENT",
        "Early-Warning Bot (T4)",
        "tax",
        &format!("ALERT_DISPATCH · {delivery}"),
        "BOT-T4",
        &json!({ "message": message, "delivery": delivery }),
        "Terkirim",
    )
    .await?;

    inertia::flash(
        "toast",
        format!("Peringatan batas waktu klaim dan kuota pajak PMK 37/2025 telah dikirim ({delivery})."),
    )?;
    Ok(Redirect::back())
}
