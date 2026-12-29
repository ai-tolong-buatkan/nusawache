use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};

use laravel::cache;
use laravel::http::{File, client};
use laravel::str;
use laravel::time::ToSpan;
use laravel::validation::ValidRequest;
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::config::services::NusawacheIntegrations;
use crate::services::crypto::sha256_hex;
use crate::services::sanitize;

const TTS_UNCACHED_MAX_PER_MIN: u32 = 30;
const TTS_GLOBAL_MAX_PER_MIN: u32 = 90;
const MAX_CACHE_FILES: usize = 400;
const MAX_CACHE_BYTES: u64 = 64 * 1024 * 1024;
const CACHE_MAX_AGE_SECS: u64 = 7 * 86_400;
const PRUNE_EVERY_WRITES: u32 = 20;
// Keep per-attempt timeout at 4s so at least 3 key/model slots fit inside the 15s budget on hangs.
const ATTEMPT_TIMEOUT_SECS: u64 = 4;
const REQUEST_BUDGET_SECS: u64 = 15;

static WRITES_SINCE_PRUNE: AtomicU32 = AtomicU32::new(0);
static INFLIGHT_TTS: OnceLock<Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>> = OnceLock::new();

fn should_prune_after_write(prev: u32) -> bool {
    prev.saturating_add(1) >= PRUNE_EVERY_WRITES
}

fn inflight_lock(hash: &str) -> Arc<tokio::sync::Mutex<()>> {
    let map = INFLIGHT_TTS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = map.lock().unwrap_or_else(|e| e.into_inner());
    if guard.len() > 64 {
        guard.retain(|_, lock| Arc::strong_count(lock) > 1);
    }
    guard
        .entry(hash.to_owned())
        .or_insert_with(|| Arc::new(tokio::sync::Mutex::new(())))
        .clone()
}

const ALLOWED_VOICES: &[&str] = &["Kore", "Aoede", "Charon", "Puck"];
// Try cheapest/fastest model across primary + backup keys first, then step up to next TTS tier.
const TTS_MODELS: &[&str] = &[
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
    "gemini-3.1-flash-tts-preview",
    "gemini-2.5-flash-preview-tts",
];
const MAX_TEXT_CHARS: usize = 600;
const MIN_COOLDOWN_SECS: u64 = 60;
const DEFAULT_429_COOLDOWN_SECS: u64 = 900;
const MAX_COOLDOWN_SECS: u64 = 3600;

fn cooldown_cache_key(key_idx: usize, model: &'static str) -> String {
    format!("nw_tts_cd_{key_idx}_{model}")
}

async fn is_slot_in_cooldown(key_idx: usize, model: &'static str) -> bool {
    cache::get::<bool>(&cooldown_cache_key(key_idx, model))
        .await
        .ok()
        .flatten()
        .unwrap_or(false)
}

async fn set_slot_cooldown(key_idx: usize, model: &'static str, secs: u64) {
    let _ = cache::put(&cooldown_cache_key(key_idx, model), &true, (secs as i64).seconds()).await;
}

async fn set_key_cooldown_all_models(key_idx: usize, secs: u64) {
    for model in TTS_MODELS {
        set_slot_cooldown(key_idx, model, secs).await;
    }
}

async fn prune_tts_cache(cache_dir: &Path) {
    let Ok(mut rd) = tokio::fs::read_dir(cache_dir).await else {
        return;
    };
    let now = SystemTime::now();
    let max_age = Duration::from_secs(CACHE_MAX_AGE_SECS);
    let mut entries: Vec<(PathBuf, u64, SystemTime)> = Vec::new();
    let mut total_bytes: u64 = 0;

    while let Ok(Some(entry)) = rd.next_entry().await {
        let path = entry.path();
        let Ok(meta) = entry.metadata().await else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        let modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        let expired = now.duration_since(modified).is_ok_and(|age| age > max_age);
        let is_tmp = path.extension().and_then(|s| s.to_str()) == Some("tmp");
        if (is_tmp
            && now
                .duration_since(modified)
                .is_ok_and(|age| age > Duration::from_secs(300)))
            || expired
        {
            let _ = tokio::fs::remove_file(&path).await;
            continue;
        }
        if !is_tmp {
            total_bytes = total_bytes.saturating_add(meta.len());
            entries.push((path, meta.len(), modified));
        }
    }

    if entries.len() <= MAX_CACHE_FILES && total_bytes <= MAX_CACHE_BYTES {
        return;
    }
    entries.sort_by_key(|(_, _, modified)| *modified);
    let mut remaining = entries.len();
    for (path, size, _) in entries {
        if remaining <= MAX_CACHE_FILES && total_bytes <= MAX_CACHE_BYTES {
            break;
        }
        if tokio::fs::remove_file(&path).await.is_ok() {
            remaining = remaining.saturating_sub(1);
            total_bytes = total_bytes.saturating_sub(size);
        }
    }
}

fn parse_retry_delay_secs(body_text: &str) -> u64 {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(body_text) else {
        return DEFAULT_429_COOLDOWN_SECS;
    };
    let Some(details) = val["error"]["details"].as_array() else {
        return DEFAULT_429_COOLDOWN_SECS;
    };
    for detail in details {
        if let Some(delay_str) = detail["retryDelay"].as_str()
            && let Some(num) = delay_str.trim().strip_suffix('s')
            && let Ok(secs) = num.parse::<f64>()
            && secs.is_finite()
            && secs > 0.0
        {
            return (secs.ceil() as u64).clamp(MIN_COOLDOWN_SECS, MAX_COOLDOWN_SECS);
        }
    }
    DEFAULT_429_COOLDOWN_SECS
}

#[laravel::input]
#[validate(anyone)]
pub struct TtsInput {
    #[validate(required, min_length(1), max_length(600))]
    pub text: String,
    pub lang: Option<String>,
    pub voice: Option<String>,
}

fn normalize_voice(raw: Option<&str>) -> &'static str {
    let candidate = raw.unwrap_or("Kore").trim();
    ALLOWED_VOICES
        .iter()
        .copied()
        .find(|v| v.eq_ignore_ascii_case(candidate))
        .unwrap_or("Kore")
}

// Model name, key index, and `lang` are excluded because Gemini TTS only receives `voice` and `text`.
fn cache_key(voice: &str, text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"nw-tts-v4|");
    hasher.update(voice.as_bytes());
    hasher.update(b"|");
    hasher.update(text.as_bytes());
    hex::encode(hasher.finalize())
}

struct TtsTarget<'a> {
    text: &'a str,
    voice: &'static str,
    cache_dir: PathBuf,
    hash: String,
    cache_path: PathBuf,
}

fn resolve_tts_target<'a>(raw_text: &'a str, voice: Option<&str>) -> laravel::Result<TtsTarget<'a>> {
    let text = raw_text.trim();
    let char_count = text.chars().count();
    if char_count == 0 || char_count > MAX_TEXT_CHARS {
        return Err(laravel::abort_with(
            422,
            "Teks pembaca suara harus 1 sampai 600 karakter.",
        ));
    }

    let voice = normalize_voice(voice);
    let cache_dir = PathBuf::from("storage/app/nusawache/tts");
    let hash = cache_key(voice, text);
    let cache_path = cache_dir.join(format!("{hash}.wav"));
    Ok(TtsTarget {
        text,
        voice,
        cache_dir,
        hash,
        cache_path,
    })
}

fn decode_base64(input: &str) -> Option<Vec<u8>> {
    fn val(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' | b'-' => Some(62),
            b'/' | b'_' => Some(63),
            _ => None,
        }
    }

    let cleaned: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace() && *b != b'=')
        .collect();
    if cleaned.is_empty() {
        return None;
    }

    let mut out = Vec::with_capacity((cleaned.len() * 3) / 4);
    let (chunks, rem) = cleaned.as_chunks::<4>();
    for c in chunks {
        let a = val(c[0])?;
        let b = val(c[1])?;
        let cc = val(c[2])?;
        let d = val(c[3])?;
        out.push((a << 2) | (b >> 4));
        out.push((b << 4) | (cc >> 2));
        out.push((cc << 6) | d);
    }

    match rem.len() {
        0 => {}
        2 => {
            let a = val(rem[0])?;
            let b = val(rem[1])?;
            out.push((a << 2) | (b >> 4));
        }
        3 => {
            let a = val(rem[0])?;
            let b = val(rem[1])?;
            let cc = val(rem[2])?;
            out.push((a << 2) | (b >> 4));
            out.push((b << 4) | (cc >> 2));
        }
        _ => return None,
    }

    Some(out)
}

fn ensure_wav_bytes(bytes: Vec<u8>, mime_type: &str) -> Vec<u8> {
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WAVE" {
        return bytes;
    }
    if !mime_type.to_ascii_lowercase().contains("l16") && !mime_type.to_ascii_lowercase().contains("pcm") {
        return bytes;
    }

    let sample_rate: u32 = mime_type
        .split(';')
        .find_map(|part| {
            let kv = part.trim().strip_prefix("rate=")?;
            kv.parse::<u32>().ok()
        })
        .unwrap_or(24_000);

    let data_len = bytes.len() as u32;
    let byte_rate = sample_rate * 2;
    let mut wav = Vec::with_capacity(44 + bytes.len());
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_len).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&byte_rate.to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    wav.extend_from_slice(&bytes);
    wav
}

pub async fn synthesize(input: ValidRequest<TtsInput>) -> laravel::Result<File> {
    let (payload, request) = input.into_parts();
    let target = resolve_tts_target(&payload.text, payload.voice.as_deref())?;

    if tokio::fs::metadata(&target.cache_path)
        .await
        .is_ok_and(|meta| meta.len() > 44)
    {
        return Ok(File::new(target.cache_path).content_type("audio/wav"));
    }

    let ip_rl_key = format!("nw_rl_tts_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&ip_rl_key, TTS_UNCACHED_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan sintesis suara baru. Tunggu {wait_secs} detik."),
        ));
    }
    if let Err(wait_secs) = sanitize::check_rate_limit("nw_rl_tts_global", TTS_GLOBAL_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Layanan suara sedang sibuk. Coba lagi dalam {wait_secs} detik."),
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let key_pool = cfg.gemini_key_pool();
    let path = synthesize_resolved(target, &key_pool).await?;
    Ok(File::new(path).content_type("audio/wav"))
}

pub async fn synthesize_to_cache(
    raw_text: &str,
    _lang: Option<&str>,
    voice: Option<&str>,
    key_pool: &[String],
) -> laravel::Result<PathBuf> {
    let target = resolve_tts_target(raw_text, voice)?;
    if tokio::fs::metadata(&target.cache_path)
        .await
        .is_ok_and(|meta| meta.len() > 44)
    {
        return Ok(target.cache_path);
    }
    synthesize_resolved(target, key_pool).await
}

async fn synthesize_resolved(target: TtsTarget<'_>, key_pool: &[String]) -> laravel::Result<PathBuf> {
    let TtsTarget {
        text,
        voice,
        cache_dir,
        hash,
        cache_path,
    } = target;

    // Deduplicate concurrent misses for the same voice+text hash before calling Gemini.
    let lock = inflight_lock(&hash);
    let _inflight = lock.lock().await;
    if tokio::fs::metadata(&cache_path).await.is_ok_and(|meta| meta.len() > 44) {
        return Ok(cache_path);
    }

    if key_pool.is_empty() {
        return Err(laravel::abort_with(503, "Layanan suara belum tersedia."));
    }

    // Send only the target text verbatim because Gemini TTS speaks every word in parts[0].text.
    let body = json!({
        "contents": [{ "parts": [{ "text": text }] }],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": {
                        "voiceName": voice
                    }
                }
            }
        }
    });

    let deadline = tokio::time::Instant::now() + Duration::from_secs(REQUEST_BUDGET_SECS);
    'models: for model in TTS_MODELS {
        for (key_idx, api_key) in key_pool.iter().enumerate() {
            let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
            if remaining < Duration::from_secs(1) {
                break 'models;
            }
            if is_slot_in_cooldown(key_idx, model).await {
                continue;
            }

            let timeout_secs = remaining.as_secs().clamp(1, ATTEMPT_TIMEOUT_SECS) as i64;
            let url = format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            );
            let resp = match client::post(&url)
                .redact_url()
                .timeout(timeout_secs.seconds())
                .json(body.clone())
                .await
            {
                Ok(r) if r.successful() => r,
                Ok(r) => {
                    let status = r.status().as_u16();
                    let key_slot = key_idx + 1;
                    if status == 429 {
                        let body_text = r.text();
                        let wait_secs = parse_retry_delay_secs(&body_text);
                        set_slot_cooldown(key_idx, model, wait_secs).await;
                        tracing::warn!(
                            model,
                            key_slot,
                            status,
                            cooldown_secs = wait_secs,
                            "Gemini TTS quota hit; rotating to next key/model"
                        );
                    } else if status == 401 || status == 403 {
                        set_key_cooldown_all_models(key_idx, MAX_COOLDOWN_SECS).await;
                        tracing::warn!(
                            model,
                            key_slot,
                            status,
                            "Gemini TTS key rejected; cooling down key across all models"
                        );
                    } else if status == 404 {
                        set_slot_cooldown(key_idx, model, MAX_COOLDOWN_SECS).await;
                        tracing::warn!(model, key_slot, status, "Gemini TTS model unavailable on key");
                    } else if status >= 500 {
                        set_slot_cooldown(key_idx, model, 30).await;
                        tracing::warn!(model, key_slot, status, "Gemini TTS upstream 5xx");
                    } else {
                        tracing::warn!(model, key_slot, status, "Gemini TTS upstream HTTP error");
                    }
                    continue;
                }
                Err(err) => {
                    tracing::warn!(model, key_slot = key_idx + 1, error = %err, "Gemini TTS upstream request failed");
                    continue;
                }
            };

            let parsed: serde_json::Value = match resp.json() {
                Ok(v) => v,
                Err(_) => continue,
            };

            let inline = &parsed["candidates"][0]["content"]["parts"][0]["inlineData"];
            let Some(b64) = inline["data"].as_str() else {
                continue;
            };
            let mime = inline["mimeType"].as_str().unwrap_or("audio/wav");
            let Some(raw_bytes) = decode_base64(b64) else {
                continue;
            };

            let wav_bytes = ensure_wav_bytes(raw_bytes, mime);
            if wav_bytes.len() <= 44 {
                continue;
            }

            if let Err(err) = tokio::fs::create_dir_all(&cache_dir).await {
                tracing::warn!(error = %err, "Could not create TTS cache directory");
            } else {
                let tmp_path = cache_dir.join(format!("{hash}.{}.tmp", str::uuid7()));
                if tokio::fs::write(&tmp_path, &wav_bytes).await.is_ok() {
                    if tokio::fs::rename(&tmp_path, &cache_path).await.is_err() {
                        let _ = tokio::fs::remove_file(&tmp_path).await;
                    } else {
                        let prev = WRITES_SINCE_PRUNE.fetch_add(1, Ordering::Relaxed);
                        if should_prune_after_write(prev) {
                            WRITES_SINCE_PRUNE.store(0, Ordering::Relaxed);
                            prune_tts_cache(&cache_dir).await;
                        }
                    }
                }
            }

            if tokio::fs::metadata(&cache_path).await.is_ok_and(|meta| meta.len() > 44) {
                return Ok(cache_path);
            }
        }
    }

    Err(laravel::abort_with(503, "Layanan suara sedang tidak tersedia."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decode_base64_handles_standard_urlsafe_and_rejects_invalid() {
        assert_eq!(decode_base64("aGVsbG8=").as_deref(), Some(b"hello".as_slice()));
        assert_eq!(decode_base64("aGVsbG8").as_deref(), Some(b"hello".as_slice()));
        assert_eq!(decode_base64("-_8").as_deref(), Some([0xfb, 0xff].as_slice()));
        assert_eq!(decode_base64(" \n ").as_deref(), None);
        assert_eq!(decode_base64("abcde").as_deref(), None);
        assert_eq!(decode_base64("a*cd").as_deref(), None);
    }

    #[test]
    fn ensure_wav_bytes_wraps_pcm_and_preserves_wav_header() {
        let pcm = vec![1u8, 2, 3, 4];
        let wrapped = ensure_wav_bytes(pcm.clone(), "audio/L16;rate=16000");
        assert_eq!(wrapped.len(), 48);
        assert_eq!(&wrapped[0..4], b"RIFF");
        assert_eq!(&wrapped[8..12], b"WAVE");
        assert_eq!(u32::from_le_bytes(wrapped[24..28].try_into().unwrap()), 16_000);
        assert_eq!(&wrapped[44..], pcm.as_slice());

        let default_rate = ensure_wav_bytes(pcm, "audio/pcm");
        assert_eq!(u32::from_le_bytes(default_rate[24..28].try_into().unwrap()), 24_000);

        let passthrough = ensure_wav_bytes(wrapped.clone(), "audio/L16;rate=8000");
        assert_eq!(passthrough, wrapped);
    }

    #[test]
    fn parse_retry_delay_clamps_and_defaults_safely() {
        assert_eq!(
            parse_retry_delay_secs(r#"{"error":{"details":[{"retryDelay":"120s"}]}}"#),
            120
        );
        assert_eq!(
            parse_retry_delay_secs(r#"{"error":{"details":[{"retryDelay":"5s"}]}}"#),
            MIN_COOLDOWN_SECS
        );
        assert_eq!(
            parse_retry_delay_secs(r#"{"error":{"details":[{"retryDelay":"99999s"}]}}"#),
            MAX_COOLDOWN_SECS
        );
        assert_eq!(parse_retry_delay_secs("not-json"), DEFAULT_429_COOLDOWN_SECS);
        assert_eq!(parse_retry_delay_secs(r#"{"error":{}}"#), DEFAULT_429_COOLDOWN_SECS);
    }

    #[test]
    fn resolve_tts_target_ignores_lang_and_rejects_out_of_bounds() {
        let a = resolve_tts_target("  Halo dunia  ", Some("charon")).unwrap();
        let b = resolve_tts_target("Halo dunia", Some("Charon")).unwrap();
        assert_eq!(a.text, "Halo dunia");
        assert_eq!(a.voice, "Charon");
        assert_eq!(a.hash, b.hash);
        assert_eq!(a.hash, cache_key("Charon", "Halo dunia"));
        assert!(resolve_tts_target("   ", Some("Kore")).is_err());
        assert!(resolve_tts_target(&"a".repeat(601), Some("Kore")).is_err());
    }

    #[test]
    fn should_prune_only_on_interval() {
        assert!(!should_prune_after_write(0));
        assert!(!should_prune_after_write(PRUNE_EVERY_WRITES - 2));
        assert!(should_prune_after_write(PRUNE_EVERY_WRITES - 1));
    }
}
