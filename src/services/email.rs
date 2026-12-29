use laravel::http::client;
use laravel::time::ToSpan;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;

const BRAND_EMBLEM_URL: &str =
    "https://raw.githubusercontent.com/ai-tolong-buatkan/nusawache/main/public/images/brand/nusawache-emblem-512.png";
const ICON_SHIELD_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/shield.png";
const ICON_KEY_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/key.png";
const ICON_CLOCK_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/clock.png";
const ICON_GLOBE_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/globe.png";
const ICON_MONITOR_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/monitor.png";
const ICON_MAIL_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/new-post.png";
const ICON_LOCK_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/1f3d2b/lock.png";
const ICON_WARN_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/7a1f1a/error.png";
const ICON_CHECK_URL: &str = "https://img.icons8.com/fluency-systems-regular/48/4a551f/checkmark--v1.png";

fn escape_html(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Inserts zero-width spaces after dots in IP/version strings so Gmail stops auto-linking them as phone numbers.
fn prevent_gmail_autolink(escaped: &str) -> String {
    escaped.replace('.', ".&#8203;")
}

fn extract_origin(url: &str) -> String {
    if let Some(pos) = url.find("://") {
        let rest = &url[pos + 3..];
        let end = rest.find('/').unwrap_or(rest.len());
        return url[..pos + 3 + end].to_string();
    }
    laravel::config().app.url.trim_end_matches('/').to_string()
}

fn is_leap_year(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap_year(year) {
                29
            } else {
                28
            }
        }
        _ => 30,
    }
}

fn month_name_id(month: u32) -> &'static str {
    match month {
        1 => "Jan",
        2 => "Feb",
        3 => "Mar",
        4 => "Apr",
        5 => "Mei",
        6 => "Jun",
        7 => "Jul",
        8 => "Agu",
        9 => "Sep",
        10 => "Okt",
        11 => "Nov",
        12 => "Des",
        _ => "Jan",
    }
}

/// Formats `YYYY-MM-DD HH:MM:SS` UTC into `(WIB display, UTC display)`.
pub fn format_login_time_pair(occurred_at_utc: &str) -> (String, String) {
    let trimmed = occurred_at_utc.trim().replace('T', " ");
    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    if parts.len() >= 2 {
        let d: Vec<&str> = parts[0].split('-').collect();
        let t: Vec<&str> = parts[1].split(':').collect();
        if d.len() == 3
            && t.len() >= 3
            && let (Ok(mut year), Ok(mut month), Ok(mut day), Ok(mut hour), Ok(min), Ok(sec)) = (
                d[0].parse::<i32>(),
                d[1].parse::<u32>(),
                d[2].parse::<u32>(),
                t[0].parse::<u32>(),
                t[1].parse::<u32>(),
                t[2].chars().take(2).collect::<String>().parse::<u32>(),
            )
        {
            hour += 7;
            if hour >= 24 {
                hour -= 24;
                day += 1;
                if day > days_in_month(year, month) {
                    day = 1;
                    month += 1;
                    if month > 12 {
                        month = 1;
                        year += 1;
                    }
                }
            }
            let wib = format!(
                "{day:02} {} {year}, {hour:02}:{min:02}:{sec:02} WIB",
                month_name_id(month)
            );
            let utc = format!("{} {} UTC", parts[0], parts[1].chars().take(8).collect::<String>());
            return (wib, utc);
        }
    }
    (format!("{trimmed} UTC"), String::new())
}

fn extract_major_version(ua: &str, token: &str) -> Option<String> {
    let idx = ua.find(token)?;
    let tail = &ua[idx + token.len()..];
    let ver: String = tail.chars().take_while(|c| c.is_ascii_digit()).collect();
    (!ver.is_empty()).then_some(ver)
}

/// Converts a raw User-Agent string into a concise human-readable summary.
pub fn summarize_device(user_agent: &str) -> String {
    let ua = user_agent.trim();
    if ua.is_empty() || ua.eq_ignore_ascii_case("Perangkat tidak diketahui") {
        return "Perangkat tidak diketahui".into();
    }

    let browser = if let Some(v) = extract_major_version(ua, "Edg/") {
        format!("Microsoft Edge {v}")
    } else if let Some(v) = extract_major_version(ua, "OPR/") {
        format!("Opera {v}")
    } else if let Some(v) = extract_major_version(ua, "Firefox/") {
        format!("Mozilla Firefox {v}")
    } else if let Some(v) = extract_major_version(ua, "Chrome/") {
        format!("Google Chrome {v}")
    } else if ua.contains("Safari/") && ua.contains("Version/") {
        let v = extract_major_version(ua, "Version/").unwrap_or_default();
        if v.is_empty() {
            "Safari".into()
        } else {
            format!("Safari {v}")
        }
    } else {
        "Browser web".into()
    };

    let os = if ua.contains("Windows NT 10.0") {
        if ua.contains("Win64") || ua.contains("x64") {
            "Windows 10/11 (64-bit)"
        } else {
            "Windows 10/11"
        }
    } else if ua.contains("Android") {
        "Android"
    } else if ua.contains("iPhone") {
        "iPhone (iOS)"
    } else if ua.contains("iPad") {
        "iPad (iPadOS)"
    } else if ua.contains("Mac OS X") || ua.contains("Macintosh") {
        "macOS"
    } else if ua.contains("Linux") {
        "Linux"
    } else {
        ""
    };

    if os.is_empty() {
        browser
    } else {
        format!("{browser} · {os}")
    }
}

fn sender_address() -> String {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    cfg.mail_from_address
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .unwrap_or("noreply@nusawache.web.id")
        .to_string()
}

fn detail_card(rows_html: String) -> String {
    format!(
        r#"<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;background-color:#faf8f3;border:1px solid #e8dcc4;border-radius:14px;border-collapse:separate;">
          <tr>
            <td style="padding:4px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                {rows_html}
              </table>
            </td>
          </tr>
        </table>"#
    )
}

fn detail_row(icon_url: &str, label: &str, value_html: &str, is_last: bool) -> String {
    let border = if is_last { "none" } else { "1px solid #e8dcc4" };
    format!(
        r#"<tr>
          <td width="28" valign="top" style="padding:12px 10px 12px 0;border-bottom:{border};">
            <img src="{icon_url}" alt="" width="18" height="18" style="display:block;border:0;width:18px;height:18px;margin-top:1px;" />
          </td>
          <td width="108" valign="top" style="padding:12px 10px 12px 0;border-bottom:{border};font-size:13px;line-height:1.45;color:#4a6354;text-align:left;">{label}</td>
          <td valign="top" style="padding:12px 0;border-bottom:{border};font-size:13.5px;line-height:1.45;color:#1f3d2b;word-break:break-word;text-align:left;">{value_html}</td>
        </tr>"#
    )
}

fn cta_button(label: &str, safe_url: &str) -> String {
    format!(
        r##"<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 22px;">
        <tr>
          <td align="center" bgcolor="#1f3d2b" style="border-radius:999px;background-color:#1f3d2b;">
            <a href="{safe_url}" style="display:inline-block;padding:13px 30px;font-size:14.5px;font-weight:700;line-height:1.2;color:#faf8f3;text-decoration:none;border-radius:999px;">{label}</a>
          </td>
        </tr>
      </table>"##
    )
}

fn fallback_link_box(prompt: &str, safe_url: &str) -> String {
    format!(
        r#"<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#4a6354;text-align:center;">{prompt}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;background-color:#faf8f3;border:1px solid #e8dcc4;border-radius:10px;border-collapse:separate;">
        <tr>
          <td align="center" style="padding:10px 14px;font-size:12px;line-height:1.45;word-break:break-all;text-align:center;">
            <a href="{safe_url}" style="color:#4a551f;text-decoration:underline;font-weight:600;">{safe_url}</a>
          </td>
        </tr>
      </table>"#
    )
}

fn warning_step_row(step_num: &str, text: &str, is_last: bool) -> String {
    let pb = if is_last { "0" } else { "4px" };
    format!(
        r#"<tr>
          <td width="16" valign="top" style="padding:0 0 {pb};font-size:12.5px;line-height:1.55;font-weight:700;color:#7a1f1a;text-align:left;">{step_num}.</td>
          <td valign="top" style="padding:0 0 {pb};font-size:12.5px;line-height:1.55;color:#5f2c28;text-align:left;">{text}</td>
        </tr>"#
    )
}

fn email_shell(
    hero_icon_url: &str,
    heading: &str,
    body_html: &str,
    footer_note: &str,
    origin_url: &str,
    sender_email: &str,
) -> String {
    let safe_origin = escape_html(origin_url.trim_end_matches('/'));
    let safe_sender = escape_html(sender_email);
    format!(
        r##"<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>{heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3efe6;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f3d2b;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f3efe6" style="width:100%;background-color:#f3efe6;">
    <tr>
      <td align="center" valign="top" style="padding:24px 12px;">
        <!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
        <table role="presentation" align="center" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #d9d1bf;border-radius:18px;overflow:hidden;border-collapse:separate;">
          <!-- Header Banner -->
          <tr>
            <td align="center" bgcolor="#1f3d2b" style="background-color:#1f3d2b;padding:24px 24px 22px;border-bottom:3px solid #acbd5e;text-align:center;">
              <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
                <tr>
                  <td valign="middle" style="padding-right:11px;" width="42">
                    <img src="{BRAND_EMBLEM_URL}" alt="Logo Nusawache" width="42" height="42" style="display:block;border:0;width:42px;height:42px;" />
                  </td>
                  <td valign="middle" align="left">
                    <p style="margin:0;font-size:19px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;line-height:1.15;color:#faf8f3;">NUSA<span style="color:#acbd5e;">WACHE</span></p>
                    <p style="margin:2px 0 0;font-size:11.5px;letter-spacing:0.02em;color:#e8dcc4;">Kawal Dana, Oleh Nusantara</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td align="center" style="padding:32px 28px 28px;background-color:#ffffff;text-align:center;">
              <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 16px;">
                <tr>
                  <td width="48" height="48" align="center" valign="middle" bgcolor="#edf1dc" style="background-color:#edf1dc;border-radius:14px;border:1px solid #dce2c7;">
                    <img src="{hero_icon_url}" alt="" width="24" height="24" style="display:block;border:0;width:24px;height:24px;margin:0 auto;" />
                  </td>
                </tr>
              </table>
              <h1 style="margin:0 auto 12px;max-width:480px;font-size:22px;font-weight:700;line-height:1.3;letter-spacing:-0.01em;color:#1f3d2b;text-align:center;">{heading}</h1>
              {body_html}
            </td>
          </tr>

          <!-- Footer & Copyright -->
          <tr>
            <td align="center" bgcolor="#faf8f3" style="background-color:#faf8f3;border-top:1px solid #e8dcc4;padding:22px 28px 26px;text-align:center;">
              <p style="margin:0 auto 10px;max-width:480px;font-size:12.5px;line-height:1.55;color:#355240;text-align:center;">{footer_note}</p>
              <p style="margin:0 auto 14px;max-width:480px;font-size:12px;line-height:1.5;color:#4a6354;text-align:center;">
                Pengirim: <a href="mailto:{safe_sender}" style="color:#1f3d2b;font-weight:600;text-decoration:none;">{safe_sender}</a> &middot; Email ini tidak dapat menerima balasan langsung.
              </p>
              <p style="margin:0 0 16px;font-size:12px;line-height:1.9;color:#4a551f;text-align:center;">
                <a href="{safe_origin}" style="color:#1f3d2b;text-decoration:underline;font-weight:600;white-space:nowrap;">Beranda</a>
                &nbsp;&nbsp;&bull;&nbsp;&nbsp;
                <a href="{safe_origin}/security" style="color:#1f3d2b;text-decoration:underline;font-weight:600;white-space:nowrap;">Pengaturan Keamanan</a>
                &nbsp;&nbsp;&bull;&nbsp;&nbsp;
                <a href="{safe_origin}/contact" style="color:#1f3d2b;text-decoration:underline;font-weight:600;white-space:nowrap;">Bantuan &amp; FAQ</a>
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #e8dcc4;">
                <tr>
                  <td align="center" style="padding-top:14px;font-size:11.5px;line-height:1.6;color:#526b5c;text-align:center;">
                    &copy; 2026 Nusawache &middot; Tim Universitas Siliwangi. Seluruh hak cipta dilindungi.<br />
                    Platform audit pencairan marketplace &amp; kepatuhan PPh 22 PMK 37/2025.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>"##
    )
}

fn non_empty(opt: &Option<String>) -> Option<&str> {
    opt.as_deref().map(str::trim).filter(|v| !v.is_empty())
}

pub(crate) async fn send_plain_email(to_email: &str, subject: &str, text: &str, kind_label: &str) -> String {
    let html = format!(
        "<p style=\"font-family:sans-serif;white-space:pre-line;\">{}</p>",
        escape_html(text)
    );
    send_email(to_email, subject, html, text.to_string(), kind_label).await
}

async fn send_email(to_email: &str, subject: &str, html: String, text: String, kind_label: &str) -> String {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let from_email = sender_address();
    send_email_with_config(cfg, &from_email, to_email, subject, &html, &text, kind_label).await
}

pub fn is_sent(delivery: &str) -> bool {
    delivery.ends_with(":sent")
}

/// Sends transactional mail with automatic failover: Resend -> Brevo -> Plunk -> Zoho CPaaS.
pub async fn send_email_with_config(
    cfg: &NusawacheIntegrations,
    from_email: &str,
    to_email: &str,
    subject: &str,
    html: &str,
    text: &str,
    kind_label: &str,
) -> String {
    let mut attempts: Vec<String> = Vec::new();
    let from_display = format!("Nusawache <{from_email}>");

    if let Some(api_key) = non_empty(&cfg.resend_api_key) {
        match client::post("https://api.resend.com/emails")
            .token(api_key)
            .timeout(10.seconds())
            .json(json!({
                "from": from_display,
                "to": [to_email],
                "subject": subject,
                "html": html,
                "text": text,
            }))
            .await
        {
            Ok(resp) if resp.successful() => return "resend:sent".into(),
            Ok(resp) => {
                let status = resp.status().as_u16();
                tracing::warn!(status, kind_label, "Resend failed; trying backup email provider");
                attempts.push(format!("resend:http_{status}"));
            }
            Err(_) => {
                tracing::warn!(kind_label, "Resend request failed; trying backup email provider");
                attempts.push("resend:failed".into());
            }
        }
    }

    if let Some(api_key) = non_empty(&cfg.brevo_api_key) {
        match client::post("https://api.brevo.com/v3/smtp/email")
            .header("api-key", api_key)
            .timeout(10.seconds())
            .json(json!({
                "sender": { "name": "Nusawache", "email": from_email },
                "to": [{ "email": to_email }],
                "subject": subject,
                "htmlContent": html,
                "textContent": text,
            }))
            .await
        {
            Ok(resp) if resp.successful() => return "brevo:sent".into(),
            Ok(resp) => {
                let status = resp.status().as_u16();
                tracing::warn!(status, kind_label, "Brevo failed; trying next backup email provider");
                attempts.push(format!("brevo:http_{status}"));
            }
            Err(_) => {
                tracing::warn!(kind_label, "Brevo request failed; trying next backup email provider");
                attempts.push("brevo:failed".into());
            }
        }
    }

    if let Some(api_key) = non_empty(&cfg.plunk_api_key) {
        match client::post("https://next-api.useplunk.com/v1/send")
            .token(api_key)
            .timeout(10.seconds())
            .json(json!({
                "to": to_email,
                "from": from_email,
                "name": "Nusawache",
                "subject": subject,
                "body": html,
            }))
            .await
        {
            Ok(resp) if resp.successful() => return "plunk:sent".into(),
            Ok(resp) => {
                let status = resp.status().as_u16();
                tracing::warn!(status, kind_label, "Plunk failed");
                attempts.push(format!("plunk:http_{status}"));
            }
            Err(_) => {
                tracing::warn!(kind_label, "Plunk request failed; trying next backup email provider");
                attempts.push("plunk:failed".into());
            }
        }
    }

    if let Some(raw_key) = non_empty(&cfg.zoho_cpaas_api_key) {
        let token = raw_key
            .strip_prefix("Zoho-enczapikey ")
            .map(str::trim)
            .unwrap_or(raw_key);
        match client::post("https://cpaas.zoho.com/v1.1/email")
            .header("Accept", "application/json")
            .header("Authorization", format!("Zoho-enczapikey {token}"))
            .timeout(10.seconds())
            .json(json!({
                "from": { "address": from_email, "name": "Nusawache" },
                "to": [{ "email_address": { "address": to_email } }],
                "subject": subject,
                "htmlbody": html,
                "textbody": text,
            }))
            .await
        {
            Ok(resp) if resp.successful() => return "zoho:sent".into(),
            Ok(resp) => {
                let status = resp.status().as_u16();
                tracing::warn!(status, kind_label, "Zoho CPaaS failed");
                attempts.push(format!("zoho:http_{status}"));
            }
            Err(_) => {
                tracing::warn!(kind_label, "Zoho CPaaS request failed");
                attempts.push("zoho:failed".into());
            }
        }
    }

    if attempts.is_empty() {
        tracing::info!(
            to_email,
            kind_label,
            "Email logged locally because no email provider key is configured"
        );
        return "logged_local".into();
    }

    attempts.join(", ")
}

pub async fn send_verification_email(to_email: &str, recipient_name: &str, verify_url: &str) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_url = escape_html(verify_url);
    let origin = extract_origin(verify_url);

    let details = detail_card(format!(
        "{}{}",
        detail_row(
            ICON_CLOCK_URL,
            "Masa berlaku",
            "<strong>24 jam</strong> sejak email ini dikirim",
            false
        ),
        detail_row(
            ICON_CHECK_URL,
            "Penggunaan",
            "<strong>Satu kali pakai</strong> (token di-hash SHA-256)",
            true
        ),
    ));

    let cta = cta_button("Verifikasi Email Sekarang", &safe_url);
    let fallback = fallback_link_box(
        "Jika tombol tidak bisa diklik, salin dan tempel tautan berikut ke browser:",
        &safe_url,
    );
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, klik tombol di bawah untuk mengonfirmasi bahwa alamat email ini milik akun toko Nusawache Anda.</p>
      {details}
      {cta}
      {fallback}"#
    );
    let html = email_shell(
        ICON_MAIL_URL,
        "Verifikasi alamat email Anda",
        &body,
        "Jika Anda tidak merasa mendaftar di Nusawache, abaikan email ini. Akun Anda tidak akan diverifikasi tanpa tindakan dari Anda.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Halo {recipient_name},\n\nKonfirmasi alamat email akun toko Nusawache Anda melalui tautan berikut (berlaku 24 jam, sekali pakai):\n{verify_url}\n\nJika Anda tidak merasa mendaftar, abaikan email ini.\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi."
    );
    send_email(to_email, "Verifikasi Email Akun Nusawache", html, text, "verify_email").await
}

pub async fn send_password_reset_email(to_email: &str, recipient_name: &str, reset_url: &str) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_url = escape_html(reset_url);
    let origin = extract_origin(reset_url);

    let details = detail_card(format!(
        "{}{}",
        detail_row(
            ICON_CLOCK_URL,
            "Masa berlaku",
            "<strong>60 menit</strong> sejak permintaan diterima",
            false
        ),
        detail_row(
            ICON_SHIELD_URL,
            "Perlindungan",
            "Seluruh sesi lama dicabut otomatis setelah sandi diubah",
            true
        ),
    ));

    let cta = cta_button("Atur Ulang Kata Sandi", &safe_url);
    let fallback = fallback_link_box(
        "Jika tombol tidak bisa diklik, salin dan tempel tautan berikut ke browser:",
        &safe_url,
    );
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, kami menerima permintaan untuk mengatur ulang kata sandi akun Nusawache Anda.</p>
      {details}
      {cta}
      {fallback}"#
    );
    let html = email_shell(
        ICON_LOCK_URL,
        "Permintaan atur ulang kata sandi",
        &body,
        "Jika Anda tidak meminta pengaturan ulang kata sandi, abaikan email ini. Kata sandi akun Anda tetap aman dan tidak berubah.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Halo {recipient_name},\n\nAtur ulang kata sandi akun Nusawache Anda melalui tautan berikut (berlaku 60 menit, sekali pakai):\n{reset_url}\n\nJika Anda tidak meminta reset ini, abaikan email ini.\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi."
    );
    send_email(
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
    let safe_ip = prevent_gmail_autolink(&escape_html(ip_address));
    let device_summary = escape_html(&summarize_device(user_agent));
    let safe_ua = prevent_gmail_autolink(&escape_html(user_agent));
    let (wib_display, utc_display) = format_login_time_pair(occurred_at_utc);
    let safe_wib = escape_html(&wib_display);
    let safe_utc = escape_html(&utc_display);
    let safe_url = escape_html(security_url);
    let origin = extract_origin(security_url);

    let time_html = if safe_utc.is_empty() {
        format!("<strong>{safe_wib}</strong>")
    } else {
        format!("<strong>{safe_wib}</strong><br /><span style=\"font-size:11.5px;color:#526b5c;\">{safe_utc}</span>")
    };
    let device_html = format!(
        "<strong>{device_summary}</strong><br /><span style=\"font-size:11.5px;line-height:1.45;color:#526b5c;\">{safe_ua}</span>"
    );

    let details = detail_card(format!(
        "{}{}{}{}{}",
        detail_row(
            ICON_KEY_URL,
            "Metode masuk",
            &format!("<strong>{safe_method}</strong>"),
            false
        ),
        detail_row(ICON_CLOCK_URL, "Waktu login", &time_html, false),
        detail_row(
            ICON_GLOBE_URL,
            "Jaringan / IP",
            &format!("<strong style=\"color:#1f3d2b;\">{safe_ip}</strong>"),
            false
        ),
        detail_row(ICON_MONITOR_URL, "Perangkat", &device_html, false),
        detail_row(
            ICON_CHECK_URL,
            "Status proteksi",
            "<strong style=\"color:#4a551f;\">Notifikasi login aktif</strong>",
            true
        ),
    ));

    let warning_steps = format!(
        "{}{}{}",
        warning_step_row(
            "1",
            "Buka Pengaturan Keamanan lalu periksa status 2FA dan kode pemulihan.",
            false
        ),
        warning_step_row(
            "2",
            "Segera ganti kata sandi akun Nusawache (serta akun Google bila memakai Google OAuth).",
            false
        ),
        warning_step_row(
            "3",
            "Gunakan menu Lupa Kata Sandi dari halaman Login agar seluruh sesi lama dicabut otomatis.",
            true
        ),
    );
    let warning_box = format!(
        r##"<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fdf6f4" style="margin:0 auto 24px;background-color:#fdf6f4;border:1px solid #e8c7c3;border-radius:12px;border-collapse:separate;">
          <tr>
            <td style="padding:15px 18px;text-align:left;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="26" valign="top" style="padding-right:8px;">
                    <img src="{ICON_WARN_URL}" alt="" width="18" height="18" style="display:block;border:0;width:18px;height:18px;margin-top:1px;" />
                  </td>
                  <td valign="top" align="left">
                    <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#7a1f1a;text-align:left;">Bukan Anda yang melakukan login ini?</p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      {warning_steps}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>"##
    );

    let cta = cta_button("Buka Pengaturan Keamanan", &safe_url);
    let fallback = fallback_link_box(
        "Jika tombol tidak tampil dengan benar, salin tautan berikut ke browser:",
        &safe_url,
    );
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, kami mendeteksi login baru ke akun toko Nusawache Anda. Periksa rincian aktivitas berikut:</p>
      {details}
      <p style="margin:0 auto 20px;max-width:460px;font-size:14px;line-height:1.6;color:#355240;text-align:center;">Jika aktivitas ini memang dilakukan oleh Anda, tidak ada tindakan lanjutan yang diperlukan.</p>
      {warning_box}
      {cta}
      {fallback}"#
    );
    let html = email_shell(
        ICON_SHIELD_URL,
        "Login baru terdeteksi pada akun Anda",
        &body,
        "Pemberitahuan ini dikirim otomatis untuk melindungi akses akun toko Nusawache Anda dari aktivitas tanpa izin.",
        &origin,
        &sender_address(),
    );
    let utc_line = if utc_display.is_empty() {
        String::new()
    } else {
        format!("\n- Waktu (UTC): {utc_display}")
    };
    let text = format!(
        "Halo {recipient_name},\n\nLogin baru terdeteksi pada akun Nusawache Anda:\n- Metode: {method}\n- Waktu (WIB): {wib_display}{utc_line}\n- Jaringan / IP: {ip_address}\n- Perangkat: {}\n- User-Agent: {user_agent}\n\nJika bukan Anda, segera buka {security_url} untuk mengganti kata sandi dan memeriksa 2FA.\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi.",
        summarize_device(user_agent)
    );
    send_email(
        to_email,
        "Peringatan Keamanan: Login Baru di Nusawache",
        html,
        text,
        "new_login_alert",
    )
    .await
}

pub async fn send_security_otp_email(
    to_email: &str,
    recipient_name: &str,
    purpose_title: &str,
    otp_code: &str,
    detail_note: &str,
    security_url: &str,
) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_purpose = escape_html(purpose_title);
    let safe_otp = escape_html(otp_code);
    let safe_note = escape_html(detail_note);
    let origin = extract_origin(security_url);

    let otp_box = format!(
        r#"<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 22px;background-color:#faf8f3;border:1.5px solid #1f3d2b;border-radius:14px;border-collapse:separate;">
          <tr>
            <td align="center" style="padding:18px 34px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#1f3d2b;text-align:center;">{safe_otp}</td>
          </tr>
        </table>"#
    );

    let details = detail_card(format!(
        "{}{}",
        detail_row(
            ICON_CLOCK_URL,
            "Masa berlaku",
            "<strong>10 menit</strong> sejak email ini dikirim",
            false
        ),
        detail_row(
            ICON_SHIELD_URL,
            "Penggunaan",
            "<strong>Sekali pakai</strong> (maksimal 5 percobaan)",
            true
        ),
    ));

    let body = format!(
        r#"<p style="margin:0 auto 18px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, {safe_note}</p>
      {otp_box}
      {details}
      <p style="margin:0 auto;max-width:460px;font-size:12.5px;line-height:1.55;color:#7a1f1a;text-align:center;">Jangan bagikan kode OTP ini kepada siapa pun, termasuk pihak yang mengatasnamakan Nusawache.</p>"#
    );

    let html = email_shell(
        ICON_KEY_URL,
        &safe_purpose,
        &body,
        "Jika Anda tidak meminta perubahan ini, segera masuk ke Pengaturan Keamanan dan ganti kata sandi akun Anda.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Halo {recipient_name},\n\n{detail_note}\n\nKode OTP (berlaku 10 menit, sekali pakai):\n{otp_code}\n\nJangan bagikan kode ini kepada siapa pun. Jika bukan Anda yang meminta perubahan ini, segera periksa {security_url}.\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi."
    );
    send_email(
        to_email,
        &format!("Kode OTP Nusawache: {purpose_title}"),
        html,
        text,
        "security_otp",
    )
    .await
}

pub async fn send_security_notice_email(
    to_email: &str,
    recipient_name: &str,
    heading: &str,
    summary: &str,
    security_url: &str,
) -> String {
    let safe_name = escape_html(recipient_name);
    let safe_heading = escape_html(heading);
    let safe_summary = escape_html(summary);
    let safe_url = escape_html(security_url);
    let origin = extract_origin(security_url);

    let cta = cta_button("Buka Pengaturan Keamanan", &safe_url);
    let body = format!(
        r#"<p style="margin:0 auto 20px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, {safe_summary}</p>
      {cta}"#
    );
    let html = email_shell(
        ICON_SHIELD_URL,
        &safe_heading,
        &body,
        "Jika Anda tidak melakukan tindakan ini, segera amankan akun Anda melalui halaman Pengaturan Keamanan atau Lupa Kata Sandi.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Halo {recipient_name},\n\n{summary}\n\nBuka Pengaturan Keamanan: {security_url}\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi."
    );
    send_email(
        to_email,
        &format!("Pemberitahuan Keamanan: {heading}"),
        html,
        text,
        "security_notice",
    )
    .await
}

pub async fn send_contact_inquiry_email(
    to_email: &str,
    full_name: &str,
    sender_email: &str,
    message: &str,
    ip_network: &str,
    admin_url: &str,
) -> String {
    let safe_name = escape_html(full_name);
    let safe_sender = escape_html(sender_email);
    let safe_ip = prevent_gmail_autolink(&escape_html(ip_network));
    let safe_message = escape_html(message).replace('\n', "<br />");
    let origin = extract_origin(admin_url);
    let safe_admin_url = escape_html(admin_url);

    let details = detail_card(format!(
        "{}{}{}",
        detail_row(
            ICON_MONITOR_URL,
            "Pengirim",
            &format!("<strong>{safe_name}</strong>"),
            false
        ),
        detail_row(
            ICON_MAIL_URL,
            "Email balas",
            &format!(
                "<a href=\"mailto:{safe_sender}\" style=\"color:#1f3d2b;font-weight:600;text-decoration:underline;\">{safe_sender}</a>"
            ),
            false
        ),
        detail_row(
            ICON_GLOBE_URL,
            "Jaringan / IP",
            &format!("<strong>{safe_ip}</strong>"),
            true
        ),
    ));
    let message_box = format!(
        r#"<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;background-color:#faf8f3;border:1px solid #e8dcc4;border-radius:14px;border-collapse:separate;">
          <tr>
            <td style="padding:16px 18px;font-size:14px;line-height:1.65;color:#1f3d2b;text-align:left;word-break:break-word;">{safe_message}</td>
          </tr>
        </table>"#
    );
    let cta = cta_button("Buka Log Admin", &safe_admin_url);
    let body = format!(
        r#"<p style="margin:0 auto 18px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Ada pesan baru masuk dari formulir kontak publik Nusawache.</p>
      {details}
      {message_box}
      {cta}"#
    );
    let html = email_shell(
        ICON_MAIL_URL,
        "Pesan baru dari halaman Kontak",
        &body,
        "Pesan ini juga dicatat pada audit log internal untuk mencegah kehilangan inquiry.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Pesan baru dari formulir Kontak Nusawache\n\nNama: {full_name}\nEmail: {sender_email}\nIP: {ip_network}\n\nPesan:\n{message}\n\nLog admin: {admin_url}"
    );
    send_email(
        to_email,
        &format!("Pesan Kontak Baru dari {full_name}"),
        html,
        text,
        "contact_inquiry",
    )
    .await
}

pub async fn send_contact_autoreply_email(to_email: &str, first_name: &str, site_url: &str) -> String {
    let safe_name = escape_html(first_name);
    let origin = extract_origin(site_url);
    let safe_url = escape_html(site_url);
    let cta = cta_button("Kembali ke Nusawache", &safe_url);
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{safe_name}</strong>, terima kasih telah menghubungi tim Nusawache. Pesan Anda sudah kami terima dan akan segera kami balas melalui email ini.</p>
      {cta}"#
    );
    let html = email_shell(
        ICON_CHECK_URL,
        "Pesan Anda sudah kami terima",
        &body,
        "Jika Anda tidak mengirim pesan ini melalui halaman Kontak Nusawache, abaikan email ini.",
        &origin,
        &sender_address(),
    );
    let text = format!(
        "Halo {first_name},\n\nTerima kasih telah menghubungi tim Nusawache. Pesan Anda sudah kami terima dan akan segera kami balas melalui email ini.\n\n{site_url}\n\n© 2026 Nusawache · Tim Universitas Siliwangi. Seluruh hak cipta dilindungi."
    );
    send_email(
        to_email,
        "Konfirmasi: Pesan Anda Diterima Nusawache",
        html,
        text,
        "contact_autoreply",
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn send_saas_payment_paid_email(
    to_email: &str,
    recipient_name: &str,
    entity_name: &str,
    order_code: &str,
    plan_label: &str,
    cycle_label: &str,
    amount_formatted: &str,
    payment_method: &str,
    active_until_wib: &str,
) -> String {
    let origin = laravel::config().app.url.trim_end_matches('/').to_string();
    let billing_url = format!("{origin}/billing");
    let receipt_url = format!("{origin}/billing/subscriptions/{order_code}/receipt");

    let details = detail_card(format!(
        "{}{}{}{}{}",
        detail_row(
            ICON_CHECK_URL,
            "No. Order",
            &format!("<strong>{}</strong>", escape_html(order_code)),
            false
        ),
        detail_row(
            ICON_MONITOR_URL,
            "Paket & Usaha",
            &format!(
                "<strong>Paket {} ({})</strong> &middot; {}",
                escape_html(plan_label),
                escape_html(cycle_label),
                escape_html(entity_name)
            ),
            false
        ),
        detail_row(
            ICON_SHIELD_URL,
            "Total Dibayar",
            &format!(
                "<strong>{}</strong> ({})",
                escape_html(amount_formatted),
                escape_html(payment_method)
            ),
            false
        ),
        detail_row(
            ICON_CLOCK_URL,
            "Aktif Hingga",
            &format!("<strong>{}</strong>", escape_html(active_until_wib)),
            false
        ),
        detail_row(
            ICON_MAIL_URL,
            "Kwitansi Resmi PDF",
            &format!(
                "<a href=\"{}\" style=\"color:#1f3d2b;font-weight:600;\">Unduh Kwitansi SaaS</a>",
                escape_html(&receipt_url)
            ),
            true
        ),
    ));

    let cta = cta_button("Buka Paket & Tagihan", &escape_html(&billing_url));
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{}</strong>, pembayaran langganan Nusawache untuk toko Anda telah berhasil diverifikasi dan seluruh fitur paket sudah aktif.</p>
      {details}
      {cta}"#,
        escape_html(recipient_name)
    );

    let html = email_shell(
        ICON_CHECK_URL,
        &format!(
            "Paket {} aktif untuk {}",
            escape_html(plan_label),
            escape_html(entity_name)
        ),
        &body,
        "Email ini merupakan bukti konfirmasi transaksi resmi dari Nusawache. Simpan untuk arsip pembukuan UMKM Anda.",
        &origin,
        &sender_address(),
    );

    let text = format!(
        "Halo {recipient_name},\n\nPembayaran langganan Nusawache untuk {entity_name} telah lunas.\n- Order: {order_code}\n- Paket: {plan_label} ({cycle_label})\n- Nominal: {amount_formatted} ({payment_method})\n- Aktif hingga: {active_until_wib}\n- Kwitansi PDF: {receipt_url}\n\n© 2026 Nusawache."
    );

    send_email(
        to_email,
        &format!("Bukti Pembayaran & Aktivasi Paket {plan_label} ({order_code})"),
        html,
        text,
        "saas_payment_paid",
    )
    .await
}

pub async fn send_saas_expiry_reminder_email(
    to_email: &str,
    recipient_name: &str,
    entity_name: &str,
    plan_label: &str,
    days_left: i64,
    active_until_wib: &str,
) -> String {
    let origin = laravel::config().app.url.trim_end_matches('/').to_string();
    let billing_url = format!("{origin}/billing");
    let day_text = if days_left <= 1 {
        "kurang dari 24 jam".to_string()
    } else {
        format!("{days_left} hari lagi")
    };

    let details = detail_card(format!(
        "{}{}",
        detail_row(
            ICON_CLOCK_URL,
            "Sisa Masa Aktif",
            &format!(
                "<strong>{}</strong> (berakhir {})",
                escape_html(&day_text),
                escape_html(active_until_wib)
            ),
            false
        ),
        detail_row(
            ICON_WARN_URL,
            "Dampak Jika Berakhir",
            "Paket otomatis turun ke <strong>Free</strong>; data lama tetap aman, fitur Plus/Pro dan tambahan kuota toko akan terkunci.",
            true
        ),
    ));

    let cta = cta_button("Perpanjang Paket Sekarang", &escape_html(&billing_url));
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{}</strong>, masa aktif paket <strong style="color:#1f3d2b;">{}</strong> untuk <strong>{}</strong> segera berakhir.</p>
      {details}
      {cta}"#,
        escape_html(recipient_name),
        escape_html(plan_label),
        escape_html(entity_name)
    );

    let html = email_shell(
        ICON_CLOCK_URL,
        &format!("Pengingat Masa Aktif Paket {}", escape_html(plan_label)),
        &body,
        "Perpanjangan sebelum jatuh tempo akan langsung menambah durasi dari sisa hari aktif Anda saat ini.",
        &origin,
        &sender_address(),
    );

    let text = format!(
        "Halo {recipient_name},\n\nMasa aktif paket {plan_label} untuk {entity_name} tinggal {day_text} (berakhir {active_until_wib}).\nPerpanjang sebelum jatuh tempo di {billing_url} agar tidak turun ke paket Free.\n\n© 2026 Nusawache."
    );

    send_email(
        to_email,
        &format!("Pengingat: Paket {plan_label} {entity_name} Berakhir Dalam {day_text}"),
        html,
        text,
        "saas_expiry_reminder",
    )
    .await
}

pub async fn send_saas_status_notice_email(
    to_email: &str,
    recipient_name: &str,
    entity_name: &str,
    order_code: &str,
    plan_label: &str,
    heading: &str,
    message_text: &str,
) -> String {
    let origin = laravel::config().app.url.trim_end_matches('/').to_string();
    let billing_url = format!("{origin}/billing");

    let details = detail_card(format!(
        "{}{}",
        detail_row(
            ICON_MONITOR_URL,
            "Entitas & Paket",
            &format!(
                "<strong>{}</strong> &middot; {} ({})",
                escape_html(entity_name),
                escape_html(plan_label),
                escape_html(order_code)
            ),
            false
        ),
        detail_row(ICON_SHIELD_URL, "Keterangan", &escape_html(message_text), true),
    ));

    let cta = cta_button("Kelola Paket di Nusawache", &escape_html(&billing_url));
    let body = format!(
        r#"<p style="margin:0 auto 22px;max-width:460px;font-size:15px;line-height:1.65;color:#355240;text-align:center;">Halo <strong style="color:#1f3d2b;">{}</strong>, ada pembaruan status langganan untuk workspace toko Anda.</p>
      {details}
      {cta}"#,
        escape_html(recipient_name)
    );

    let html = email_shell(
        ICON_SHIELD_URL,
        &escape_html(heading),
        &body,
        "Seluruh riwayat mutasi penjualan, foto bukti SHA-256, dan arsip audit toko tetap tersimpan aman.",
        &origin,
        &sender_address(),
    );

    let text = format!(
        "Halo {recipient_name},\n\n{heading} ({entity_name} · {plan_label} · {order_code}):\n{message_text}\n\nKelola di {billing_url}\n\n© 2026 Nusawache."
    );

    send_email(to_email, heading, html, text, "saas_status_notice").await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_wib_time_and_device_summary_cleanly() {
        let (wib, utc) = format_login_time_pair("2026-12-27 08:30:03");
        assert_eq!(wib, "27 Des 2026, 15:30:03 WIB");
        assert_eq!(utc, "2026-12-27 08:30:03 UTC");

        let (wib_roll, _) = format_login_time_pair("2026-12-31 20:15:00");
        assert_eq!(wib_roll, "01 Jan 2027, 03:15:00 WIB");

        let dev = summarize_device(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
        );
        assert_eq!(dev, "Google Chrome 159 · Windows 10/11 (64-bit)");
    }

    #[test]
    fn email_shell_escapes_and_includes_brand_icons_and_copyright() {
        let html = email_shell(
            ICON_SHIELD_URL,
            "Judul Uji",
            "<p>Isi</p>",
            "Catatan",
            "https://nusawache.web.id",
            "noreply@nusawache.web.id",
        );
        assert!(html.contains(BRAND_EMBLEM_URL));
        assert!(html.contains(ICON_SHIELD_URL));
        assert!(html.contains("&copy; 2026 Nusawache"));
        assert!(html.contains("Kawal Dana, Oleh Nusantara"));
        assert!(html.contains("https://nusawache.web.id/security"));
        assert!(html.contains("noreply@nusawache.web.id"));
        assert!(!html.contains("KEAMANAN AKUN"));
        assert!(!html.contains("Keamanan Akun"));
        assert!(html.contains("margin:0 auto;background-color:#ffffff"));
        assert!(html.contains("text-align:center"));
        assert!(cta_button("Uji Tombol", "https://nusawache.web.id/security").contains("align=\"center\""));
        assert!(fallback_link_box("Salin tautan:", "https://nusawache.web.id/security").contains("color:#4a551f"));
        assert!(warning_step_row("1", "Langkah satu.", true).contains("width=\"16\""));
        assert_eq!(
            escape_html("<script>\"x\"</script>"),
            "&lt;script&gt;&quot;x&quot;&lt;/script&gt;"
        );
        assert!(prevent_gmail_autolink("127.0.0.1").contains("&#8203;"));
        assert!(!html.contains('\u{2014}'));
        assert!(is_sent("resend:sent"));
        assert!(is_sent("brevo:sent"));
        assert!(is_sent("plunk:sent"));
        assert!(is_sent("zoho:sent"));
        assert!(!is_sent("logged_local"));
        assert!(!is_sent("resend:http_429, brevo:http_500"));
    }
}
