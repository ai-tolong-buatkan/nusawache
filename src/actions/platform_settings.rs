use laravel::cache;
use laravel::model::{create, update};
use laravel::time::civil;
use laravel::time::{Dates, Timestamp, ToSpan};
use serde::{Deserialize, Serialize};

use crate::models::PlatformSetting;
use crate::services::crypto::sha256_hex;
use crate::services::totp::random_bytes;

pub const SETTING_KEY_MAINTENANCE: &str = "maintenance";
pub const SETTING_KEY_WEBSITE_SERVER: &str = "website_server";

const CACHE_KEY_MAINTENANCE: &str = "platform:settings:maintenance";
const CACHE_KEY_WEBSITE_SERVER: &str = "platform:settings:website_server";

pub const DEFAULT_MAINTENANCE_MESSAGE: &str = "Platform Nusawache sedang dalam pemeliharaan terjadwal oleh Super Admin. Data transaksi, bukti gudang, dan arsip pajak tetap aman.";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaintenanceConfig {
    pub enabled: bool,
    pub auto_enable: bool,
    pub message: String,
    pub estimated_duration: String,
    pub scheduled_start_epoch: Option<i64>,
    pub scheduled_end_epoch: Option<i64>,
    pub bypass_secret: String,
    pub updated_by: Option<String>,
    pub updated_at: Option<String>,
}

impl Default for MaintenanceConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            auto_enable: false,
            message: DEFAULT_MAINTENANCE_MESSAGE.to_string(),
            estimated_duration: String::new(),
            scheduled_start_epoch: None,
            scheduled_end_epoch: None,
            bypass_secret: String::new(),
            updated_by: None,
            updated_at: None,
        }
    }
}

impl MaintenanceConfig {
    pub fn is_effectively_active(&self, now_sec: i64) -> bool {
        if self.enabled {
            return true;
        }
        self.auto_enable
            && self.scheduled_start_epoch.is_some_and(|start| now_sec >= start)
            && self.scheduled_end_epoch.is_none_or(|end| now_sec < end)
    }

    pub fn is_upcoming(&self, now_sec: i64) -> bool {
        !self.enabled && self.auto_enable && self.scheduled_start_epoch.is_some_and(|start| now_sec < start)
    }

    pub fn bypass_digest(&self) -> Option<String> {
        let trimmed = self.bypass_secret.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(sha256_hex(format!("nw-maint-bypass:{trimmed}").as_bytes()))
        }
    }

    pub fn to_public_snapshot(&self, now_sec: i64, bypass_active: bool, tz: &str) -> PublicMaintenanceSnapshot {
        PublicMaintenanceSnapshot {
            enabled: self.is_effectively_active(now_sec),
            manual_enabled: self.enabled,
            auto_enable: self.auto_enable,
            is_upcoming: self.is_upcoming(now_sec),
            bypass_active,
            message: self.message.clone(),
            estimated_duration: self.estimated_duration.clone(),
            scheduled_start_wib: format_epoch_tz(self.scheduled_start_epoch, tz),
            scheduled_end_wib: format_epoch_tz(self.scheduled_end_epoch, tz),
            scheduled_start_input: format_epoch_input(self.scheduled_start_epoch, tz),
            scheduled_end_input: format_epoch_input(self.scheduled_end_epoch, tz),
            updated_by: self.updated_by.clone(),
            updated_at: self.updated_at.clone(),
        }
    }
}

/// Safe maintenance snapshot shared to Inertia/API responses (never exposes `bypass_secret`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicMaintenanceSnapshot {
    pub enabled: bool,
    pub manual_enabled: bool,
    pub auto_enable: bool,
    pub is_upcoming: bool,
    pub bypass_active: bool,
    pub message: String,
    pub estimated_duration: String,
    pub scheduled_start_wib: Option<String>,
    pub scheduled_end_wib: Option<String>,
    pub scheduled_start_input: String,
    pub scheduled_end_input: String,
    pub updated_by: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteServerSettings {
    pub site_name: String,
    pub site_tagline: String,
    pub support_email: String,
    pub contact_whatsapp: String,
    pub footer_copyright: String,
    pub announcement_enabled: bool,
    pub announcement_text: String,
    pub registration_enabled: bool,
    pub sandbox_enabled: bool,
    pub google_oauth_enabled: bool,
    pub enforce_email_verification: bool,
    pub max_upload_mb: i32,
    pub login_max_attempts: i32,
    pub login_lockout_minutes: i32,
    pub api_rate_limit_per_minute: i32,
    pub timezone_display: String,
    pub log_retention_days: i32,
    pub maintenance_retry_after_secs: i32,
    pub updated_by: Option<String>,
    pub updated_at: Option<String>,
}

impl Default for SiteServerSettings {
    fn default() -> Self {
        Self {
            site_name: "Nusawache".to_string(),
            site_tagline: "Kawal Dana, Oleh Nusantara".to_string(),
            support_email: "support@nusawache.web.id".to_string(),
            contact_whatsapp: String::new(),
            footer_copyright: "Nusawache · Audit Pencairan & Kepatuhan Pajak UMKM PMK 37/2025".to_string(),
            announcement_enabled: false,
            announcement_text: String::new(),
            registration_enabled: true,
            sandbox_enabled: true,
            google_oauth_enabled: true,
            enforce_email_verification: false,
            max_upload_mb: 10,
            login_max_attempts: 5,
            login_lockout_minutes: 15,
            api_rate_limit_per_minute: 60,
            timezone_display: "Asia/Jakarta".to_string(),
            log_retention_days: 90,
            maintenance_retry_after_secs: 3600,
            updated_by: None,
            updated_at: None,
        }
    }
}

impl SiteServerSettings {
    pub fn normalized_timezone(&self) -> &'static str {
        match self.timezone_display.trim() {
            "Asia/Makassar" => "Asia/Makassar",
            "Asia/Jayapura" => "Asia/Jayapura",
            _ => "Asia/Jakarta",
        }
    }

    pub fn max_upload_bytes(&self) -> usize {
        usize::try_from(self.max_upload_mb.clamp(1, 50)).unwrap_or(10) * 1024 * 1024
    }
}

pub fn format_now_tz(tz: &str) -> String {
    let now = laravel::now();
    let tz_label = match tz {
        "Asia/Makassar" => "WITA",
        "Asia/Jayapura" => "WIT",
        _ => "WIB",
    };
    now.in_tz(tz)
        .map(|dt| format!("{} {tz_label}", dt.format("%d %b %Y %H:%M")))
        .unwrap_or_else(|_| now.format("%d %b %Y %H:%M UTC"))
}

pub fn format_epoch_tz(epoch: Option<i64>, tz: &str) -> Option<String> {
    let secs = epoch?;
    let ts = Timestamp::from_second(secs).ok()?;
    let tz_label = match tz {
        "Asia/Makassar" => "WITA",
        "Asia/Jayapura" => "WIT",
        _ => "WIB",
    };
    Some(
        ts.in_tz(tz)
            .map(|dt| format!("{} {tz_label}", dt.format("%d %b %Y %H:%M")))
            .unwrap_or_else(|_| ts.format("%d %b %Y %H:%M UTC")),
    )
}

pub fn format_epoch_input(epoch: Option<i64>, tz: &str) -> String {
    let Some(secs) = epoch else {
        return String::new();
    };
    let Ok(ts) = Timestamp::from_second(secs) else {
        return String::new();
    };
    ts.in_tz(tz).map(|dt| dt.format("%Y-%m-%dT%H:%M")).unwrap_or_default()
}

pub fn parse_local_datetime_to_epoch(raw: Option<&str>, tz: &str) -> Result<Option<i64>, &'static str> {
    let Some(text) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };

    let normalized = text.replace(' ', "T");
    let Some((date_part, time_part)) = normalized.split_once('T') else {
        return Err("Format tanggal & waktu harus YYYY-MM-DD HH:MM.");
    };
    let d: Vec<&str> = date_part.split('-').collect();
    let t: Vec<&str> = time_part.split(':').collect();
    if d.len() != 3 || t.len() < 2 {
        return Err("Format tanggal & waktu tidak valid.");
    }

    let year = d[0].parse::<i16>().map_err(|_| "Tahun jadwal tidak valid.")?;
    let month = d[1].parse::<i8>().map_err(|_| "Bulan jadwal tidak valid.")?;
    let day = d[2].parse::<i8>().map_err(|_| "Tanggal jadwal tidak valid.")?;
    let hour = t[0].parse::<i8>().map_err(|_| "Jam jadwal tidak valid.")?;
    let min = t[1].parse::<i8>().map_err(|_| "Menit jadwal tidak valid.")?;

    let dt = civil::Date::new(year, month, day)
        .map_err(|_| "Kalender jadwal tidak valid.")?
        .at(hour, min, 0, 0);
    let zoned = dt.in_tz(tz).map_err(|_| "Zona waktu tidak dikenali.")?;
    Ok(Some(zoned.timestamp().as_second()))
}

pub fn generate_bypass_secret() -> laravel::Result<String> {
    Ok(hex::encode(random_bytes::<16>()?))
}

async fn load_setting_json<T>(setting_key: &str, cache_key: &str) -> T
where
    T: Default + Serialize + for<'de> Deserialize<'de> + Clone + Send + Sync + 'static,
{
    if let Ok(Some(cached)) = cache::get::<T>(cache_key).await {
        return cached;
    }

    if let Ok(Some(row)) = PlatformSetting::query()
        .filter(PlatformSetting::setting_key.eq(setting_key))
        .first()
        .await
        && let Ok(parsed) = serde_json::from_str::<T>(&row.value_json)
    {
        let _ = cache::put(cache_key, parsed.clone(), 10.minutes()).await;
        return parsed;
    }

    let default_val = T::default();
    let _ = cache::put(cache_key, default_val.clone(), 10.minutes()).await;
    default_val
}

async fn upsert_setting_json<T>(
    setting_key: &str,
    cache_key: &str,
    value: &T,
    updated_by: Option<&str>,
) -> laravel::Result<()>
where
    T: Serialize + Sync,
{
    let serialized = serde_json::to_string(value).unwrap_or_else(|_| "{}".to_string());
    if let Some(mut existing) = PlatformSetting::query()
        .filter(PlatformSetting::setting_key.eq(setting_key))
        .first()
        .await?
    {
        update!(existing {
            value_json: serialized,
            updated_by: updated_by.map(ToString::to_string),
        })
        .await?;
    } else {
        create!(PlatformSetting {
            setting_key: setting_key,
            value_json: &serialized,
            updated_by: updated_by,
        })
        .await?;
    }

    cache::put(cache_key, value, 10.minutes()).await?;
    Ok(())
}

pub async fn get_maintenance_config() -> MaintenanceConfig {
    load_setting_json(SETTING_KEY_MAINTENANCE, CACHE_KEY_MAINTENANCE).await
}

pub async fn ensure_maintenance_bypass_secret(actor: Option<&str>) -> laravel::Result<MaintenanceConfig> {
    let mut cfg = get_maintenance_config().await;
    if cfg.bypass_secret.trim().is_empty() {
        cfg.bypass_secret = generate_bypass_secret()?;
        upsert_setting_json(SETTING_KEY_MAINTENANCE, CACHE_KEY_MAINTENANCE, &cfg, actor).await?;
    }
    Ok(cfg)
}

pub async fn save_maintenance_config(
    mut config: MaintenanceConfig,
    actor: Option<&str>,
) -> laravel::Result<MaintenanceConfig> {
    if config.bypass_secret.trim().is_empty() {
        config.bypass_secret = generate_bypass_secret()?;
    }
    let site_cfg = get_site_server_settings().await;
    config.updated_by = actor.map(ToString::to_string);
    config.updated_at = Some(format_now_tz(site_cfg.normalized_timezone()));
    upsert_setting_json(SETTING_KEY_MAINTENANCE, CACHE_KEY_MAINTENANCE, &config, actor).await?;
    Ok(config)
}

pub async fn rotate_maintenance_bypass_secret(actor: Option<&str>) -> laravel::Result<MaintenanceConfig> {
    let mut cfg = get_maintenance_config().await;
    cfg.bypass_secret = generate_bypass_secret()?;
    let site_cfg = get_site_server_settings().await;
    cfg.updated_by = actor.map(ToString::to_string);
    cfg.updated_at = Some(format_now_tz(site_cfg.normalized_timezone()));
    upsert_setting_json(SETTING_KEY_MAINTENANCE, CACHE_KEY_MAINTENANCE, &cfg, actor).await?;
    Ok(cfg)
}

pub async fn get_site_server_settings() -> SiteServerSettings {
    load_setting_json(SETTING_KEY_WEBSITE_SERVER, CACHE_KEY_WEBSITE_SERVER).await
}

pub async fn save_site_server_settings(
    mut settings: SiteServerSettings,
    actor: Option<&str>,
) -> laravel::Result<SiteServerSettings> {
    settings.site_name = {
        let s = settings.site_name.trim();
        if s.is_empty() {
            "Nusawache".to_string()
        } else {
            s.chars().take(64).collect()
        }
    };
    settings.site_tagline = settings.site_tagline.trim().chars().take(120).collect();
    settings.support_email = settings.support_email.trim().chars().take(160).collect();
    settings.contact_whatsapp = settings.contact_whatsapp.trim().chars().take(32).collect();
    settings.footer_copyright = settings.footer_copyright.trim().chars().take(200).collect();
    settings.announcement_text = settings.announcement_text.trim().chars().take(300).collect();
    settings.timezone_display = settings.normalized_timezone().to_string();
    settings.max_upload_mb = settings.max_upload_mb.clamp(1, 50);
    settings.login_max_attempts = settings.login_max_attempts.clamp(3, 15);
    settings.login_lockout_minutes = settings.login_lockout_minutes.clamp(1, 120);
    settings.api_rate_limit_per_minute = settings.api_rate_limit_per_minute.clamp(10, 600);
    settings.log_retention_days = settings.log_retention_days.clamp(30, 3650);
    settings.maintenance_retry_after_secs = settings.maintenance_retry_after_secs.clamp(60, 86_400);
    settings.updated_by = actor.map(ToString::to_string);
    settings.updated_at = Some(format_now_tz(settings.normalized_timezone()));

    upsert_setting_json(SETTING_KEY_WEBSITE_SERVER, CACHE_KEY_WEBSITE_SERVER, &settings, actor).await?;
    Ok(settings)
}

pub async fn refresh_settings_cache() -> laravel::Result<()> {
    let _ = cache::forget(CACHE_KEY_MAINTENANCE).await;
    let _ = cache::forget(CACHE_KEY_WEBSITE_SERVER).await;
    let _ = get_maintenance_config().await;
    let _ = get_site_server_settings().await;
    Ok(())
}
