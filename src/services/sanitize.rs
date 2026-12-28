use laravel::cache;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ThrottleState {
    pub fails: u32,
    pub locked_until: i64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct WindowState {
    hits: u32,
    reset_at: i64,
}

/// Fixed-window cache rate limiter. Returns `Err(retry_after_secs)` once `max_hits` is exceeded.
pub async fn check_rate_limit(key: &str, max_hits: u32, window_secs: i64) -> Result<(), i64> {
    let now = laravel::now().timestamp().as_second();
    let mut state = cache::get::<WindowState>(key).await.ok().flatten().unwrap_or_default();

    if state.reset_at <= now {
        state = WindowState {
            hits: 0,
            reset_at: now + window_secs,
        };
    }

    if state.hits >= max_hits {
        return Err((state.reset_at - now).max(1));
    }

    state.hits = state.hits.saturating_add(1);
    let ttl = (state.reset_at - now).max(1);
    let _ = cache::put(key, &state, (ttl + 10).seconds()).await;
    Ok(())
}

/// Removes CR, LF, tab, null, and ASCII control characters to prevent CRLF/log/header injection.
pub fn clean_single_line(raw: &str, max_chars: usize) -> String {
    raw.chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(max_chars)
        .collect()
}

/// Keeps ASCII digits only (safe for phone numbers embedded in `https://wa.me/<digits>`).
pub fn digits_only(raw: &str, max_len: usize) -> String {
    raw.chars().filter(char::is_ascii_digit).take(max_len).collect()
}

/// Allows only strict `https://` URLs with no whitespace or control characters (blocks `javascript:` / `data:`).
pub fn is_safe_https_url(raw: &str) -> bool {
    let trimmed = raw.trim();
    trimmed.starts_with("https://")
        && trimmed.len() <= 500
        && !trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
}

/// Ensures a marketplace platform slug matches the supported allowlist.
pub fn normalize_platform(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "tiktok" | "tiktok_shop" => "tiktok",
        "tokopedia" => "tokopedia",
        _ => "shopee",
    }
}

/// Verifies storage paths have no traversal segments and remain inside an allowed prefix.
pub fn is_safe_storage_path(raw: &str, allowed_prefixes: &[&str]) -> bool {
    if raw.is_empty() || raw.contains('\0') || raw.contains('\\') || raw.contains("..") {
        return false;
    }
    allowed_prefixes.iter().any(|prefix| raw.starts_with(prefix))
}

/// Detects safe raster image uploads via magic bytes (never trusts client MIME or HTML/SVG scripts).
pub fn detect_safe_image_upload(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 8 && bytes[..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        return Some(("png", "image/png"));
    }
    if bytes.len() >= 3 && bytes[..3] == [0xFF, 0xD8, 0xFF] {
        return Some(("jpg", "image/jpeg"));
    }
    if bytes.len() >= 6 && (&bytes[..6] == b"GIF87a" || &bytes[..6] == b"GIF89a") {
        return Some(("gif", "image/gif"));
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("webp", "image/webp"));
    }
    None
}

/// Detects safe receipt uploads (raster images or PDF) via magic bytes.
pub fn detect_safe_receipt_upload(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if let Some(img) = detect_safe_image_upload(bytes) {
        return Some(img);
    }
    if bytes.len() >= 5 && &bytes[..5] == b"%PDF-" {
        return Some(("pdf", "application/pdf"));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizers_block_crlf_unsafe_urls_and_traversal() {
        assert_eq!(clean_single_line("Budi\r\nFAKE LOG\t!\0", 50), "BudiFAKE LOG!");
        assert_eq!(digits_only("+62 812-3456/evil?x=1", 20), "6281234561");
        assert!(is_safe_https_url("https://lh3.googleusercontent.com/a/avatar"));
        assert!(!is_safe_https_url("javascript:alert(1)"));
        assert!(!is_safe_https_url("data:text/html,<script>alert(1)</script>"));
        assert!(is_safe_storage_path(
            "storage/app/nusawache/evidence/abc.png",
            &["storage/app/nusawache/evidence/"]
        ));
        assert!(!is_safe_storage_path(
            "storage/app/nusawache/evidence/../../.env",
            &["storage/app/nusawache/evidence/"]
        ));
    }

    #[test]
    fn upload_magic_bytes_reject_html_and_svg_scripts() {
        assert_eq!(
            detect_safe_image_upload(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0x00]),
            Some(("png", "image/png"))
        );
        assert_eq!(
            detect_safe_image_upload(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(("jpg", "image/jpeg"))
        );
        assert_eq!(detect_safe_image_upload(b"<svg><script>alert(1)</script></svg>"), None);
        assert_eq!(detect_safe_image_upload(b"<html><body>xss</body></html>"), None);
        assert_eq!(
            detect_safe_receipt_upload(b"%PDF-1.4\n1 0 obj"),
            Some(("pdf", "application/pdf"))
        );
    }
}
