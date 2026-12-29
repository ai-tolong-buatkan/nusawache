use laravel::http::client;
use laravel::time::ToSpan;
use serde_json::json;

use crate::config::services::NusawacheIntegrations;
use crate::services::sanitize;

pub async fn dispatch_notification(title: &str, message: &str) -> String {
    dispatch_internal(title, message, true).await
}

/// Sends notifications to Telegram and configured HTTPS webhooks without sending the plain-text alert email.
pub async fn dispatch_external_channels(title: &str, message: &str) -> String {
    dispatch_internal(title, message, false).await
}

async fn dispatch_internal(title: &str, message: &str, include_resend: bool) -> String {
    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let mut statuses: Vec<String> = Vec::new();

    if cfg.has_telegram() {
        let token = cfg.telegram_bot_token.as_deref().unwrap_or_default().trim();
        let chat_id = cfg.telegram_chat_id.as_deref().unwrap_or_default().trim();
        let url = format!("https://api.telegram.org/bot{token}/sendMessage");
        let text = format!("*{title}*\n{message}");
        match client::post(&url)
            .redact_url()
            .timeout(10.seconds())
            .json(json!({
                "chat_id": chat_id,
                "text": text,
                "parse_mode": "Markdown",
            }))
            .await
        {
            Ok(resp) if resp.successful() => statuses.push("telegram:sent".into()),
            Ok(resp) => statuses.push(format!("telegram:http_{}", resp.status().as_u16())),
            Err(_) => statuses.push("telegram:failed".into()),
        }
    }

    if cfg.has_webhook() {
        let url = cfg.webhook_url.as_deref().unwrap_or_default().trim();
        if !sanitize::is_safe_https_url(url) {
            statuses.push("webhook:blocked_unsafe_url".into());
        } else {
            match client::post(url)
                .timeout(10.seconds())
                .json(json!({
                    "source": "Nusawache",
                    "title": title,
                    "message": message,
                    "sent_at": laravel::now().to_string(),
                }))
                .await
            {
                Ok(resp) if resp.successful() => statuses.push("webhook:sent".into()),
                Ok(resp) => statuses.push(format!("webhook:http_{}", resp.status().as_u16())),
                Err(_) => statuses.push("webhook:failed".into()),
            }
        }
    }

    if include_resend && cfg.has_resend() {
        let to_email = cfg.alert_email.as_deref().unwrap_or_default().trim();
        let email_status = crate::services::email::send_plain_email(to_email, title, message, "alert").await;
        if email_status != "logged_local" {
            statuses.push(email_status);
        }
    }

    if statuses.is_empty() {
        tracing::info!(title, message, "Nusawache notification logged locally");
        return "logged_local".into();
    }

    statuses.join(", ")
}
