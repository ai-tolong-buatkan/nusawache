use std::path::{Path, PathBuf};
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
const MAX_CACHE_FILES: usize = 200;
const MAX_CACHE_BYTES: u64 = 64 * 1024 * 1024;
const CACHE_MAX_AGE_SECS: u64 = 7 * 86_400;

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
        if (is_tmp && now.duration_since(modified).is_ok_and(|age| age > Duration::from_secs(300))) || expired {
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

fn normalize_lang(raw: Option<&str>) -> &'static str {
    let base = raw
        .unwrap_or("id")
        .trim()
        .to_lowercase()
        .split(['-', '_'])
        .next()
        .unwrap_or("id")
        .to_string();

    match base.as_str() {
        "en" => "en",
        "zh" => "zh",
        "hi" => "hi",
        "es" => "es",
        "fr" => "fr",
        "ar" => "ar",
        "pt" => "pt",
        _ => "id",
    }
}

fn normalize_voice(raw: Option<&str>) -> &'static str {
    let candidate = raw.unwrap_or("Kore").trim();
    ALLOWED_VOICES
        .iter()
        .copied()
        .find(|v| v.eq_ignore_ascii_case(candidate))
        .unwrap_or("Kore")
}

// Model name and key index are excluded so cached audio is reused across all keys and tiers.
fn cache_key(lang: &str, voice: &str, text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"nw-tts-v3|");
    hasher.update(lang.as_bytes());
    hasher.update(b"|");
    hasher.update(voice.as_bytes());
    hasher.update(b"|");
    hasher.update(text.as_bytes());
    hex::encode(hasher.finalize())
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
    let text = payload.text.trim();
    let char_count = text.chars().count();
    if char_count == 0 || char_count > MAX_TEXT_CHARS {
        return Err(laravel::abort_with(
            422,
            "Teks pembaca suara harus 1 sampai 600 karakter.",
        ));
    }

    let lang = normalize_lang(payload.lang.as_deref());
    let voice = normalize_voice(payload.voice.as_deref());
    let cache_dir = PathBuf::from("storage/app/nusawache/tts");
    let hash = cache_key(lang, voice, text);
    let cache_path = cache_dir.join(format!("{hash}.wav"));

    if tokio::fs::metadata(&cache_path).await.is_ok_and(|meta| meta.len() > 44) {
        return Ok(File::new(cache_path).content_type("audio/wav"));
    }

    let rl_key = format!("nw_rl_tts_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, TTS_UNCACHED_MAX_PER_MIN, 60).await {
        return Err(laravel::abort_with(
            429,
            format!("Terlalu banyak permintaan sintesis suara baru. Tunggu {wait_secs} detik."),
        ));
    }

    let app_cfg = laravel::config();
    let cfg = app_cfg.section::<NusawacheIntegrations>();
    let key_pool = cfg.gemini_key_pool();
    let path = synthesize_to_cache(text, payload.lang.as_deref(), payload.voice.as_deref(), &key_pool).await?;
    Ok(File::new(path).content_type("audio/wav"))
}

pub async fn synthesize_to_cache(
    raw_text: &str,
    lang: Option<&str>,
    voice: Option<&str>,
    key_pool: &[String],
) -> laravel::Result<PathBuf> {
    let text = raw_text.trim();
    let char_count = text.chars().count();
    if char_count == 0 || char_count > MAX_TEXT_CHARS {
        return Err(laravel::abort_with(
            422,
            "Teks pembaca suara harus 1 sampai 600 karakter.",
        ));
    }

    let lang = normalize_lang(lang);
    let voice = normalize_voice(voice);
    let cache_dir = PathBuf::from("storage/app/nusawache/tts");
    let hash = cache_key(lang, voice, text);
    let cache_path = cache_dir.join(format!("{hash}.wav"));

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

    for model in TTS_MODELS {
        for (key_idx, api_key) in key_pool.iter().enumerate() {
            if is_slot_in_cooldown(key_idx, model).await {
                continue;
            }

            let url = format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            );
            let resp = match client::post(&url)
                .redact_url()
                .timeout(20.seconds())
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
                        prune_tts_cache(&cache_dir).await;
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
