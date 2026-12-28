use laravel::auth::Authenticated;
use laravel::http::File;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{ApprovalGate, AuditLog, DisputePack, User};
use crate::services::audit;
use crate::services::crypto::{format_idr, short_hash};
use crate::services::forensics;
use crate::services::sanitize;
use crate::services::webhook;

const ALERT_DISPATCH_MAX_PER_MIN: u32 = 5;

const ALLOWED_CLAIM_STATUSES: &[&str] = &["draft", "submitted", "in_review", "recovered", "rejected"];

#[laravel::input]
#[validate(authenticated)]
pub struct UpdatePackStatusInput {
    #[validate(required, max_length(32))]
    pub claim_status: String,
    pub marketplace_ticket_no: Option<String>,
    pub recovered_amount_idr: Option<i64>,
    pub claim_note: Option<String>,
}

fn claim_status_label(status: &str) -> &'static str {
    match status {
        "submitted" => "Diajukan",
        "in_review" => "Diproses Marketplace",
        "recovered" => "Dana Cair",
        "rejected" => "Ditolak",
        _ => "Belum Diajukan",
    }
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let owner_id = user.owner_id();
    let can_view_fin = user.can_view_financials();
    if !can_view_fin {
        return Ok(inertia::render(
            "Audit/Index",
            props! {
                packs => Vec::<serde_json::Value>::new(),
                logs => Vec::<serde_json::Value>::new(),
                teamMembers => Vec::<serde_json::Value>::new(),
                canExportTax => false,
                canDispatchAlerts => false,
                canUpdateClaimStatus => false,
                canManageTeam => false,
                isSandbox => user.is_sandbox,
                canViewFinancials => false,
            },
        ));
    }

    let packs = DisputePack::query()
        .filter(DisputePack::user_id.eq(owner_id))
        .order_by(DisputePack::id.desc())
        .limit(200)
        .get()
        .await?;
    let logs = AuditLog::query()
        .filter(AuditLog::user_id.eq(owner_id))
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
                "packType": p.pack_type,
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
                "totalAmountIdr": p.total_amount_idr,
                "recoveredAmountIdr": p.recovered_amount_idr,
                "claimNote": p.claim_note.clone().unwrap_or_default(),
                "claimStatus": p.claim_status,
                "claimStatusLabel": claim_status_label(&p.claim_status),
                "ticketNo": p.marketplace_ticket_no.clone().unwrap_or_default(),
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

    let members = User::query()
        .filter(User::team_owner_id.eq(owner_id))
        .order_by(User::id.asc())
        .get()
        .await?;
    let team_members: Vec<_> = members
        .iter()
        .map(|m| {
            json!({
                "id": m.id,
                "name": m.name,
                "email": m.email,
                "role": m.role,
                "roleLabel": m.role_label(),
                "createdAt": m.created_at.to_string().chars().take(10).collect::<String>(),
            })
        })
        .collect();

    let perms = crate::models::user_permissions(&user).await?;

    Ok(inertia::render(
        "Audit/Index",
        props! {
            packs => pack_props,
            logs => log_props,
            teamMembers => team_members,
            canExportTax => user.can_export_tax() && perms.iter().any(|p| p == "tax.coretax"),
            canDispatchAlerts => user.can_dispatch_alerts() && perms.iter().any(|p| p == "alerts.dispatch"),
            canUpdateClaimStatus => user.can_dispatch_alerts() && perms.iter().any(|p| p == "gate.approve_low"),
            canManageTeam => user.can_manage_team() && perms.iter().any(|p| p == "team.manage"),
            isSandbox => user.is_sandbox,
            canViewFinancials => true,
        },
    ))
}

pub async fn update_pack_status(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<u64>,
    Valid(input): Valid<UpdatePackStatusInput>,
) -> laravel::Result<Redirect> {
    if !user.can_dispatch_alerts() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko atau Admin Keuangan yang dapat memperbarui status klaim.",
        ));
    }

    let next_status = input.claim_status.trim().to_ascii_lowercase();
    if !ALLOWED_CLAIM_STATUSES.contains(&next_status.as_str()) {
        return Err(laravel::abort_with(422, "Status klaim tidak dikenal."));
    }

    let ticket_clean = input
        .marketplace_ticket_no
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(80).collect::<String>());
    let note_clean = input
        .claim_note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(500).collect::<String>());

    if input
        .recovered_amount_idr
        .is_some_and(|v| !(0..=10_000_000_000).contains(&v))
    {
        return Err(laravel::abort_with(
            422,
            "Nominal dana cair harus antara Rp 0 dan Rp 10.000.000.000.",
        ));
    }
    let owner_id = user.owner_id();
    let mut pack = DisputePack::query()
        .filter(DisputePack::id.eq(id) & DisputePack::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    let next_recovered_idr = if next_status == "recovered" {
        match input.recovered_amount_idr {
            Some(val) if val > 0 => val,
            _ => {
                if pack.recovered_amount_idr > 0 {
                    pack.recovered_amount_idr
                } else {
                    pack.total_amount_idr
                }
            }
        }
    } else if matches!(next_status.as_str(), "draft" | "rejected") {
        input.recovered_amount_idr.unwrap_or(0).max(0)
    } else {
        input.recovered_amount_idr.unwrap_or(pack.recovered_amount_idr).max(0)
    };

    let prev_status = pack.claim_status.clone();
    update!(pack {
        claim_status: next_status.clone(),
        marketplace_ticket_no: ticket_clean.clone(),
        recovered_amount_idr: next_recovered_idr,
        claim_note: note_clean.clone(),
    })
    .await?;

    let ticket_note = ticket_clean
        .as_deref()
        .map(|t| format!(" (tiket {t})"))
        .unwrap_or_default();
    let cash_note = if next_status == "recovered" {
        format!(" · cair {}", format_idr(next_recovered_idr))
    } else {
        String::new()
    };

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "claim",
        &format!(
            "Status klaim '{}' diubah: {} -> {}{ticket_note}{cash_note}",
            pack.title,
            claim_status_label(&prev_status),
            claim_status_label(&next_status)
        ),
        &pack.file_name,
        &json!({
            "pack_id": pack.id,
            "previous_status": prev_status,
            "claim_status": next_status,
            "marketplace_ticket_no": ticket_clean,
            "recovered_amount_idr": next_recovered_idr,
            "claim_note": note_clean,
        }),
        claim_status_label(&next_status),
    )
    .await?;

    inertia::flash(
        "toast",
        format!(
            "Status klaim '{}' diperbarui menjadi {}{cash_note}.",
            pack.title,
            claim_status_label(&next_status)
        ),
    )?;
    Ok(Redirect::back())
}

pub async fn download_pack(Authenticated(user): Authenticated<User>, Params(id): Params<u64>) -> laravel::Result<File> {
    if !user.can_view_financials() {
        return Err(laravel::abort_with(
            403,
            "Admin Gudang tidak memiliki akses mengunduh dokumen keuangan dan pajak.",
        ));
    }

    let owner_id = user.owner_id();
    let pack = DisputePack::query()
        .filter(DisputePack::id.eq(id) & DisputePack::user_id.eq(owner_id))
        .first_or_fail()
        .await?;

    match pack.pack_type.as_str() {
        "coretax_csv" | "pmk37_letter_pdf" => {
            crate::models::ensure_user_permission(&user, "tax.coretax", "Unduh Dokumen Pajak Coretax PMK 37/2025")
                .await?;
            if !user.can_export_tax() {
                return Err(laravel::abort_with(
                    403,
                    "Peran Anda tidak punya izin mengunduh dokumen pajak PMK 37/2025.",
                ));
            }
        }
        "pricing_snapshot" => {
            crate::models::ensure_user_permission(&user, "gate.approve_b", "Unduh Lampiran Revisi Harga Gerbang B")
                .await?;
        }
        _ => {
            crate::models::ensure_user_permission(&user, "tax.export", "Unduh PDF Berkas Banding").await?;
        }
    }

    if !sanitize::is_safe_storage_path(&pack.file_path, &["storage/app/nusawache/packs/"]) {
        return Err(laravel::abort_with(403, "Jalur berkas arsip tidak valid."));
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

    let owner_id = user.owner_id();
    let rl_key = format!("nw_rl_alerts_{owner_id}");
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, ALERT_DISPATCH_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak notifikasi dikirim. Tunggu {wait_secs} detik."),
        ));
    }
    let tax_report = forensics::audit_pmk37_tax(&user).await?;
    let pending_a = ApprovalGate::query()
        .filter(
            ApprovalGate::user_id.eq(owner_id)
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
        owner_id,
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
