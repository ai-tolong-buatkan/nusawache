use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
    #[env("SENTRY_DSN")]
    pub dsn: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct NusawacheIntegrations {
    #[env("GEMINI_API_KEY")]
    pub gemini_api_key: Option<String>,
    #[env("GEMINI_API_KEYS")]
    pub gemini_api_keys: Option<String>,
    #[env("GEMINI_MODEL")]
    pub gemini_model: Option<String>,
    #[env("GEMINI_CHEAPEST_MODEL")]
    pub gemini_cheapest_model: Option<String>,
    #[env("GEMINI_SMARTEST_MODEL")]
    pub gemini_smartest_model: Option<String>,
    #[env("TELEGRAM_BOT_TOKEN")]
    pub telegram_bot_token: Option<String>,
    #[env("TELEGRAM_CHAT_ID")]
    pub telegram_chat_id: Option<String>,
    #[env("RESEND_API_KEY")]
    pub resend_api_key: Option<String>,
    #[env("BREVO_API_KEY")]
    pub brevo_api_key: Option<String>,
    #[env("PLUNK_API_KEY")]
    pub plunk_api_key: Option<String>,
    #[env("ZOHO_CPAAS_API_KEY")]
    pub zoho_cpaas_api_key: Option<String>,
    #[env("NUSAWACHE_ALERT_EMAIL")]
    pub alert_email: Option<String>,
    #[env("MAIL_FROM_ADDRESS")]
    pub mail_from_address: Option<String>,
    #[env("NUSAWACHE_WEBHOOK_URL")]
    pub webhook_url: Option<String>,
    #[env("GOOGLE_CLIENT_ID")]
    pub google_client_id: Option<String>,
    #[env("GOOGLE_CLIENT_SECRET")]
    pub google_client_secret: Option<String>,
    #[env("GOOGLE_REDIRECT_URI")]
    pub google_redirect_uri: Option<String>,
    #[env("RAJAONGKIR_API_KEY")]
    pub rajaongkir_api_key: Option<String>,
    #[env("BITESHIP_API_KEY")]
    pub biteship_api_key: Option<String>,
    #[env("BINDERBYTE_API_KEY")]
    pub binderbyte_api_key: Option<String>,
    #[env("SHOPEE_PARTNER_ID")]
    pub shopee_partner_id: Option<String>,
    #[env("SHOPEE_PARTNER_KEY")]
    pub shopee_partner_key: Option<String>,
    #[env("SHOPEE_API_BASE_URL")]
    pub shopee_api_base_url: Option<String>,
    #[env("TIKTOK_SHOP_APP_KEY")]
    pub tiktok_shop_app_key: Option<String>,
    #[env("TIKTOK_SHOP_APP_SECRET")]
    pub tiktok_shop_app_secret: Option<String>,
    #[env("TIKTOK_SHOP_API_BASE_URL")]
    pub tiktok_shop_api_base_url: Option<String>,
    #[env("SERPAPI_API_KEY")]
    pub serpapi_api_key: Option<String>,
}

impl NusawacheIntegrations {
    /// Returns primary GEMINI_API_KEY followed by deduplicated backup keys from GEMINI_API_KEYS.
    pub fn gemini_key_pool(&self) -> Vec<String> {
        let mut keys = Vec::new();
        if let Some(primary) = self.gemini_api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
            keys.push(primary.to_string());
        }
        if let Some(backups) = self.gemini_api_keys.as_deref() {
            for raw in backups.split([',', ';', '\n']) {
                let candidate = raw.trim();
                if !candidate.is_empty() && !keys.iter().any(|existing| existing == candidate) {
                    keys.push(candidate.to_string());
                }
            }
        }
        keys
    }

    pub fn has_gemini_key(&self) -> bool {
        !self.gemini_key_pool().is_empty()
    }

    pub fn engine_mode(&self) -> &'static str {
        if self.has_gemini_key() {
            "gemini_live"
        } else {
            "deterministic_fallback"
        }
    }

    pub fn model_name(&self) -> &str {
        self.gemini_model
            .as_deref()
            .filter(|m| !m.trim().is_empty())
            .unwrap_or("gemini-3.5-flash-lite")
    }

    pub fn fallback_models(&self) -> Vec<String> {
        let mut models = Vec::new();
        for candidate in [
            Some(self.model_name()),
            self.gemini_cheapest_model.as_deref(),
            Some("gemini-3.1-flash-lite"),
            self.gemini_smartest_model.as_deref(),
            Some("gemini-3-flash-preview"),
        ] {
            if let Some(m) = candidate.map(str::trim).filter(|m| !m.is_empty())
                && !models.iter().any(|existing: &String| existing == m)
            {
                models.push(m.to_string());
            }
        }
        models
    }

    pub fn has_telegram(&self) -> bool {
        self.telegram_bot_token.as_deref().is_some_and(|v| !v.trim().is_empty())
            && self.telegram_chat_id.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_webhook(&self) -> bool {
        self.webhook_url.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_email_provider(&self) -> bool {
        [
            self.resend_api_key.as_deref(),
            self.brevo_api_key.as_deref(),
            self.plunk_api_key.as_deref(),
            self.zoho_cpaas_api_key.as_deref(),
        ]
        .into_iter()
        .flatten()
        .any(|v| !v.trim().is_empty())
    }

    pub fn has_resend(&self) -> bool {
        self.has_email_provider() && self.alert_email.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_google_oauth(&self) -> bool {
        self.google_client_id.as_deref().is_some_and(|v| !v.trim().is_empty())
            && self
                .google_client_secret
                .as_deref()
                .is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_rajaongkir(&self) -> bool {
        self.rajaongkir_api_key.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_biteship(&self) -> bool {
        self.biteship_api_key.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_binderbyte(&self) -> bool {
        self.binderbyte_api_key.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_shopee_live(&self) -> bool {
        self.shopee_partner_id.as_deref().is_some_and(|v| !v.trim().is_empty())
            && self.shopee_partner_key.as_deref().is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_tiktok_live(&self) -> bool {
        self.tiktok_shop_app_key
            .as_deref()
            .is_some_and(|v| !v.trim().is_empty())
            && self
                .tiktok_shop_app_secret
                .as_deref()
                .is_some_and(|v| !v.trim().is_empty())
    }

    pub fn has_serpapi(&self) -> bool {
        self.serpapi_api_key.as_deref().is_some_and(|v| !v.trim().is_empty())
    }
}

#[derive(Debug, Clone, Section)]
pub struct SuperAdminConfig {
    #[env("SUPER_ADMIN_NAME", default = "Super Admin Nusawache")]
    pub name: String,
    #[env("SUPER_ADMIN_EMAIL", default = "root@nusawache.id")]
    pub email: String,
    #[env("SUPER_ADMIN_PASSWORD", default = "SuperAdmin#2026")]
    pub password: String,
}

#[derive(Debug, Clone, Section)]
pub struct MidtransConfig {
    #[env("MIDTRANS_MERCHANT_ID")]
    pub merchant_id: Option<String>,
    #[env("MIDTRANS_CLIENT_KEY")]
    pub client_key: Option<String>,
    #[env("MIDTRANS_SERVER_KEY")]
    pub server_key: Option<String>,
    #[env("MIDTRANS_IS_PRODUCTION", default = false)]
    pub is_production: bool,
    #[env("VITE_MIDTRANS_SNAP_URL")]
    pub snap_url: Option<String>,
}

impl MidtransConfig {
    pub fn trimmed_client_key(&self) -> Option<&str> {
        self.client_key.as_deref().map(str::trim).filter(|k| !k.is_empty())
    }

    pub fn trimmed_server_key(&self) -> Option<&str> {
        self.server_key.as_deref().map(str::trim).filter(|k| !k.is_empty())
    }

    pub fn is_configured(&self) -> bool {
        self.trimmed_client_key().is_some() && self.trimmed_server_key().is_some()
    }

    pub fn snap_js_url(&self) -> &str {
        if let Some(custom) = self.snap_url.as_deref().map(str::trim).filter(|u| !u.is_empty()) {
            return custom;
        }
        if self.is_production {
            "https://app.midtrans.com/snap/snap.js"
        } else {
            "https://app.sandbox.midtrans.com/snap/snap.js"
        }
    }

    pub fn snap_api_url(&self) -> &'static str {
        if self.is_production {
            "https://app.midtrans.com/snap/v1/transactions"
        } else {
            "https://app.sandbox.midtrans.com/snap/v1/transactions"
        }
    }

    pub fn core_status_url(&self, order_code: &str) -> String {
        if self.is_production {
            format!("https://api.midtrans.com/v2/{order_code}/status")
        } else {
            format!("https://api.sandbox.midtrans.com/v2/{order_code}/status")
        }
    }

    pub fn core_cancel_url(&self, order_code: &str) -> String {
        if self.is_production {
            format!("https://api.midtrans.com/v2/{order_code}/cancel")
        } else {
            format!("https://api.sandbox.midtrans.com/v2/{order_code}/cancel")
        }
    }
}
