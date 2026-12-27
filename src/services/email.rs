use laravel::http::client;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;

fn escape_html(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn email_shell(heading: &str, body_html: &str, footer_note: &str) -> String {
    format!(
        r#"<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#faf8f3;font-family:'Segoe UI',Arial,sans-serif;color:#1f3d2b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d9d1bf;border-radius:16px;padding:32px;">
    <tr><td>
      <p style="margin:0 0 12px;font-size:18px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#1f3d2b;">Nusa<span style="color:#4a551f;">wache</span></p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#1f3d2b;">{heading}</h1>
      {body_html}
      <p style="margin:0;font-size:12.5px;color:#355240;border-top:1px solid #e8dcc4;padding-top:14px;">{footer_note}</p>
    </td></tr>
  </table>
</body>
</html>"#
    )
}

async fn send_resend_email(to_email: &str, subject: &str, html: String, text: String, kind_label: &str) -> String {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let Some(api_key) = cfg
        .resend_api_key
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    else {
        tracing::info!(
            to_email,
            kind_label,
            "Email logged locally because RESEND_API_KEY is not configured"
        );
        return "logged_local".into();
    };

    let from_email = cfg
        .mail_from_address
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .unwrap_or("onboarding@resend.dev");
    let from = format!("Nusawache <{from_email}>");

    match client::post("https://api.resend.com/emails")
        .token(api_key)
        .json(json!({
            "from": from,
            "to": [to_email],
            "subject": subject,
            "html": html,
            "text": text,
        }))
        .await
    {
        Ok(resp) if resp.successful() => "resend:sent".into(),
        Ok(resp) => {
            let status = resp.status().as_u16();
            tracing::warn!(status, kind_label, "Resend email returned non-2xx status");
            format!("resend:http_{status}")
        }
        Err(_) => {
            tracing::warn!(kind_label, "Resend email request failed");
            "resend:failed".into()
        }
    }
}

pub async fn send_verification_email(to_email: &str, recipient_name: &str, verify_url: &str) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_url = escape_html(verify_url);
    let body = format!(
        r#"<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#355240;">Halo {safe_name}, klik tombol di bawah untuk mengonfirmasi bahwa email ini milik akun toko Nusawache Anda. Tautan berlaku selama 24 jam dan hanya dapat digunakan satu kali.</p>
      <p style="margin:0 0 24px;">
        <a href="{safe_url}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#1f3d2b;color:#faf8f3;text-decoration:none;font-size:15px;font-weight:600;">Verifikasi Email Sekarang</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#355240;">Jika tombol tidak bisa diklik, salin tautan berikut ke browser:</p>
      <p style="margin:0 0 20px;font-size:12.5px;word-break:break-all;color:#4a551f;">{safe_url}</p>"#
    );
    let html = email_shell(
        "Verifikasi alamat email Anda",
        &body,
        "Jika Anda tidak merasa mendaftar di Nusawache, abaikan email ini.",
    );
    let text = format!(
        "Halo {recipient_name},\n\nKonfirmasi alamat email akun toko Nusawache Anda melalui tautan berikut (berlaku 24 jam, sekali pakai):\n{verify_url}\n\nJika Anda tidak merasa mendaftar, abaikan email ini."
    );
    send_resend_email(to_email, "Verifikasi Email Akun Nusawache", html, text, "verify_email").await
}

pub async fn send_password_reset_email(to_email: &str, recipient_name: &str, reset_url: &str) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_url = escape_html(reset_url);
    let body = format!(
        r#"<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#355240;">Halo {safe_name}, kami menerima permintaan untuk mengatur ulang kata sandi akun Nusawache Anda. Tautan di bawah berlaku selama 60 menit dan hanya dapat digunakan satu kali.</p>
      <p style="margin:0 0 24px;">
        <a href="{safe_url}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#1f3d2b;color:#faf8f3;text-decoration:none;font-size:15px;font-weight:600;">Atur Ulang Kata Sandi</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#355240;">Jika tombol tidak bisa diklik, salin tautan berikut ke browser:</p>
      <p style="margin:0 0 20px;font-size:12.5px;word-break:break-all;color:#4a551f;">{safe_url}</p>"#
    );
    let html = email_shell(
        "Permintaan atur ulang kata sandi",
        &body,
        "Jika Anda tidak meminta reset kata sandi, abaikan email ini. Kata sandi akun Anda tetap aman.",
    );
    let text = format!(
        "Halo {recipient_name},\n\nAtur ulang kata sandi akun Nusawache Anda melalui tautan berikut (berlaku 60 menit, sekali pakai):\n{reset_url}\n\nJika Anda tidak meminta reset ini, abaikan email ini."
    );
    send_resend_email(
        to_email,
        "Atur Ulang Kata Sandi Nusawache",
        html,
        text,
        "password_reset",
    )
    .await
}

pub async fn send_new_login_alert_email(
    to_email: &str,
    recipient_name: &str,
    method: &str,
    ip_address: &str,
    user_agent: &str,
    occurred_at_utc: &str,
    security_url: &str,
) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_method = escape_html(method);
    let safe_ip = escape_html(ip_address);
    let safe_ua = escape_html(user_agent);
    let safe_time = escape_html(occurred_at_utc);
    let safe_url = escape_html(security_url);

    let body = format!(
        r#"<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#355240;">Halo {safe_name}, kami mendeteksi login baru ke akun toko Nusawache Anda dengan rincian berikut:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;background:#faf8f3;border:1px solid #e8dcc4;border-radius:12px;padding:16px;font-size:14px;color:#1f3d2b;">
        <tr><td style="padding:4px 0;color:#355240;width:130px;">Metode</td><td style="padding:4px 0;font-weight:600;">{safe_method}</td></tr>
        <tr><td style="padding:4px 0;color:#355240;">Waktu (UTC)</td><td style="padding:4px 0;font-weight:600;">{safe_time}</td></tr>
        <tr><td style="padding:4px 0;color:#355240;">Jaringan / IP</td><td style="padding:4px 0;font-weight:600;">{safe_ip}</td></tr>
        <tr><td style="padding:4px 0;color:#355240;">Perangkat</td><td style="padding:4px 0;word-break:break-word;">{safe_ua}</td></tr>
      </table>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#355240;">Jika ini memang Anda, tidak ada tindakan yang diperlukan. Jika bukan Anda, segera ganti kata sandi dan periksa 2FA Anda.</p>
      <p style="margin:0 0 20px;">
        <a href="{safe_url}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#1f3d2b;color:#faf8f3;text-decoration:none;font-size:15px;font-weight:600;">Buka Pengaturan Keamanan</a>
      </p>"#
    );
    let html = email_shell(
        "Login baru terdeteksi pada akun Anda",
        &body,
        "Email ini dikirim otomatis untuk melindungi akses akun toko Nusawache Anda.",
    );
    let text = format!(
        "Halo {recipient_name},\n\nLogin baru terdeteksi pada akun Nusawache Anda:\n- Metode: {method}\n- Waktu (UTC): {occurred_at_utc}\n- Jaringan / IP: {ip_address}\n- Perangkat: {user_agent}\n\nJika bukan Anda, segera buka {security_url} untuk mengganti kata sandi dan mengaktifkan 2FA."
    );
    send_resend_email(
        to_email,
        "Peringatan Keamanan: Login Baru di Nusawache",
        html,
        text,
        "new_login_alert",
    )
    .await
}
