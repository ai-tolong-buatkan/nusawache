# Konfigurasi Environment, Integrasi, Keamanan, dan Pengujian

<p>
  <img src="https://img.shields.io/badge/dotenv-.env.example-9A5B13?style=flat-square&amp;labelColor=1F3D2B&amp;logo=dotenv&amp;logoColor=white" alt="dotenv" />
  <img src="https://img.shields.io/badge/Resend-Email%20API-18181B?style=flat-square&amp;labelColor=1F3D2B&amp;logo=resend&amp;logoColor=white" alt="Resend" />
  <img src="https://img.shields.io/badge/Cloudflare-DNS%20%26%20TLS-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=cloudflare&amp;logoColor=white" alt="Cloudflare" />
  <img src="https://img.shields.io/badge/Google%20Cloud-OAuth%202.0-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=googlecloud&amp;logoColor=white" alt="Google Cloud OAuth" />
  <img src="https://img.shields.io/badge/Telegram-Bot%20API-0284C7?style=flat-square&amp;labelColor=1F3D2B&amp;logo=telegram&amp;logoColor=white" alt="Telegram" />
  <img src="https://img.shields.io/badge/Discord-Webhook-4338CA?style=flat-square&amp;labelColor=1F3D2B&amp;logo=discord&amp;logoColor=white" alt="Discord" />
  <img src="https://img.shields.io/badge/n8n-Webhook-BE123C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=n8n&amp;logoColor=white" alt="n8n" />
  <img src="https://img.shields.io/badge/Make-Webhook-6D28D9?style=flat-square&amp;labelColor=1F3D2B&amp;logo=make&amp;logoColor=white" alt="Make" />
  <img src="https://img.shields.io/badge/OWASP-CSP%20%26%20TOTP-374151?style=flat-square&amp;labelColor=1F3D2B&amp;logo=owasp&amp;logoColor=white" alt="OWASP" />
  <img src="https://img.shields.io/badge/OpenTelemetry-Opsional-4338CA?style=flat-square&amp;labelColor=1F3D2B&amp;logo=opentelemetry&amp;logoColor=white" alt="OpenTelemetry" />
</p>

Dokumen ini mencakup seluruh variabel di `.env.example` dan `src/config/services.rs`, langkah koneksi layanan eksternal, mekanisme keamanan yang benar-benar aktif di kode, checklist deploy produksi, dan daftar 56 pengujian otomatis.

Jangan pernah memasukkan file `.env` ke Git. File `.env` sudah masuk `.gitignore`.

---

## 1. Referensi lengkap variabel `.env`

### A. Aplikasi, database, sesi, cache, dan antrean

| Variabel | Status | Default di `.env.example` | Keterangan |
| --- | --- | --- | --- |
| `APP_NAME` | Wajib | `Nusawache` | Nama aplikasi (label pengirim email Resend memakai nilai tetap `Nusawache` di `src/services/email.rs` dengan alamat `MAIL_FROM_ADDRESS`) |
| `APP_ENV` | Wajib | `local` | Mode environment (`local` atau `production`) |
| `APP_KEY` | Wajib | kosong (isi via `key:generate`) | Kunci enkripsi `laravel::crypt` untuk payload sesi dan rahasia 2FA TOTP |
| `APP_DEBUG` | Wajib | `true` | Tampilkan detail debug (ubah ke `false` di produksi) |
| `APP_URL` | Wajib | `http://localhost:8000` | URL dasar; bila diawali `https://`, middleware otomatis mengirim header HSTS |
| `APP_LOCALE`, `APP_FALLBACK_LOCALE` | Opsional | `id`, `en` | Locale default dan fallback backend |
| `LOG_CHANNEL`, `LOG_LEVEL` | Opsional | `stderr`, `info` | Kanal dan level logging terstruktur |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | Opsional (dikomentari) | tidak aktif | Tracing OTLP bawaan framework (misalnya ke Sentry) |
| `DB_CONNECTION` | Wajib | `mysql` | Driver database |
| `DATABASE_URL` | Wajib | `mysql://root@127.0.0.1:3306/ai_tolong_buatkan` | String koneksi MySQL 8.x |
| `SESSION_DRIVER`, `SESSION_LIFETIME`, `SESSION_TABLE` | Wajib | `database`, `120`, `sessions` | Penyimpanan sesi di tabel `sessions` (menit idle) |
| `SESSION_ENCRYPT` | Disarankan `true` | `false` di template | Enkripsi payload sesi di database dengan `APP_KEY` |
| `SESSION_CONNECTION` | Opsional | kosong | Override koneksi DB khusus tabel sesi |
| `REDIS_URL`, `REDIS_DB`, `REDIS_CACHE_DB`, `REDIS_QUEUE_CONNECTION`, `REDIS_QUEUE` | Opsional | `redis://127.0.0.1:6379`, `0`, `1`, `default`, `default` | Aktif bila driver cache/queue/session memakai `redis` |
| `CACHE_STORE`, `DB_CACHE_CONNECTION`, `DB_CACHE_TABLE`, `DB_CACHE_LOCK_CONNECTION`, `DB_CACHE_LOCK_TABLE` | Wajib | `database`, kosong, `cache`, kosong, `cache_locks` | Penyimpanan throttle, cache ongkir 24 jam, dan cache resi 15 menit |
| `QUEUE_CONNECTION`, `DB_QUEUE_CONNECTION`, `DB_QUEUE_TABLE`, `DB_QUEUE`, `DB_QUEUE_FAILED_CONNECTION`, `DB_QUEUE_FAILED_TABLE` | Wajib | `database`, kosong, `jobs`, `default`, kosong, `failed_jobs` | Antrean job background |
| `BCRYPT_ROUNDS` | Opsional | `12` | Cost factor bcrypt kata sandi (`4` saat testing otomatis) |
| `FILESYSTEM_DISK` | Opsional | `local` | Disk penyimpanan file lokal |
| `INERTIA_SSR` | Opsional | `false` | Aktifkan hanya bila menjalankan bundle `bootstrap/ssr/app.js` |

### B. Integrasi AI (Google Gemini)

| Variabel | Status | Default | Keterangan |
| --- | --- | --- | --- |
| `AI_PROVIDER` | Opsional | `gemini` | Provider LLM pada konfigurasi framework |
| `GEMINI_API_KEY` | Opsional | kosong | Key utama; jika kosong (dan `GEMINI_API_KEYS` kosong), sistem berjalan di `deterministic_fallback` |
| `GEMINI_API_KEYS` | Opsional | kosong | Daftar key cadangan dipisahkan `,`, `;`, atau baris baru; duplikat dibersihkan otomatis oleh `gemini_key_pool()` |
| `GEMINI_MODEL` | Opsional | `gemini-3.5-flash-lite` | Model default agent dan OCR Vision |
| `GEMINI_CHEAPEST_MODEL` | Opsional | `gemini-3.5-flash-lite` | Model cadangan hemat biaya |
| `GEMINI_SMARTEST_MODEL` | Opsional | `gemini-3-flash-preview` | Model penalaran lanjutan untuk fallback |

### C. Email transaksional, peringatan dini, dan OAuth

| Variabel | Status | Keterangan |
| --- | --- | --- |
| `RESEND_API_KEY` | Opsional | Aktifkan pengiriman email live lewat Resend API (`https://api.resend.com/emails`) untuk verifikasi email, reset password, alert login baru, dan alert SLA/pajak |
| `MAIL_FROM_ADDRESS` | Wajib bila Resend aktif | Alamat pengirim dari domain terverifikasi (misalnya `noreply@nusawache.web.id`). Selama memakai `onboarding@resend.dev`, Resend hanya mengizinkan pengiriman ke email pemilik akun Resend |
| `MAIL_MAILER`, `MAIL_FROM_NAME` | Opsional (framework) | Nilai default mailer bawaan framework (`log`, `${APP_NAME}`) |
| `NUSAWACHE_ALERT_EMAIL` | Opsional | Alamat penerima peringatan dini dari `/audit/alerts/dispatch` (membutuhkan `RESEND_API_KEY`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Opsional | Dispatch peringatan dini ke bot atau grup Telegram |
| `NUSAWACHE_WEBHOOK_URL` | Opsional | Incoming webhook HTTP JSON ke Discord, Slack, n8n, atau Make |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Opsional | Kredensial OAuth 2.0 dari Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | Opsional | Boleh kosong pada development lokal; isi URL penuh `https://domainanda.tld/auth/google/callback` di produksi |

### D. Ongkir dan kontrak marketplace

| Variabel | Status | Keterangan |
| --- | --- | --- |
| `RAJAONGKIR_API_KEY` | Opsional | Prioritas 1 cek ongkir (`POST /api/v1/calculate/domestic-cost`). Paket Starter `Rp 0`, kuota `100` hit/hari |
| `BINDERBYTE_API_KEY` | Opsional | Prioritas 2 cek ongkir (`village_/district_/city_/province_`) dan prioritas 2 lacak resi. Saldo kredit awal `0` |
| `BITESHIP_API_KEY` | Opsional | Prioritas 1 lacak resi dan prioritas 3 cek ongkir (kode pos 5 digit). Order/webhook sandbox `Rp 0`; cek tarif `Rp 5/hit`, tracking publik `Rp 10/hit` |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`, `SHOPEE_API_BASE_URL` | Opsional | Bila kosong, memakai simulator lokal HMAC-SHA256 |
| `TIKTOK_SHOP_APP_KEY`, `TIKTOK_SHOP_APP_SECRET`, `TIKTOK_SHOP_API_BASE_URL` | Opsional | Bila kosong, memakai simulator lokal HMAC-SHA256 |
| `SERPAPI_API_KEY` | Opsional | Pembanding harga pasar Google Shopping pada `/analytics` (cache `24` jam, rate limit `15`/menit per workspace) |
| `MIDTRANS_MERCHANT_ID`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION` | Opsional | Checkout SaaS `/billing` via Midtrans Snap dan verifikasi webhook SHA-512 pada `POST /api/midtrans/notification` (`MIDTRANS_IS_PRODUCTION=false` untuk Sandbox) |
| `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Opsional (`db:seed`) | Kredensial akun pemilik platform awal untuk `database/seeders/super_admin.rs` (ganti nilainya di produksi, jangan memakai nilai default contoh) |

### E. Variabel bawaan framework (tidak dipakai alur inti Nusawache)

Template `.env.example` juga memuat variabel bawaan `laravel-rust` yang tidak dipanggil langsung oleh alur inti audit Nusawache: `BROADCAST_CONNECTION` / `REVERB_*` / `VITE_REVERB_*` (streaming audit memakai SSE, bukan Reverb), `SMS_*` / `TELNYX_*`, `SLACK_*` (webhook Slack bisa lewat `NUSAWACHE_WEBHOOK_URL`), dan `AWS_*` / `SQS_*` (penyimpanan memakai disk lokal).

---

## 2. Panduan setup integrasi eksternal

### A. Verifikasi domain Resend lewat Cloudflare DNS

1. Buka `https://resend.com/domains/add`, tambahkan domain Anda (misalnya region terdekat Tokyo `ap-northeast-1`).
2. Tambahkan 4 record DNS dari Resend ke Cloudflare. Pastikan kedua record CNAME memakai mode DNS Only (awan abu-abu), bukan Proxied:
   - `TXT` pada `resend._domainkey` berisi kunci publik DKIM dari Resend (`TTL: Auto`).
   - `CNAME` pada `rsend` menuju target regional dari Resend (`DNS Only`, `TTL: Auto`).
   - `CNAME` pada `send` menuju `send.forge.rmta.net` (`DNS Only`, `TTL: Auto`).
   - `TXT` pada `_dmarc` berisi `v=DMARC1; p=none;` (`TTL: Auto`).
3. Tunggu status domain di Resend berubah menjadi Verified (`Resend Forge: Ready`).
4. Isi `RESEND_API_KEY` dan `MAIL_FROM_ADDRESS=noreply@domainanda.tld` di `.env`, lalu restart server.

Catatan perilaku kode: `src/services/email.rs` mengirim `from` dengan format `Nusawache <MAIL_FROM_ADDRESS>` untuk email verifikasi, reset kata sandi, dan notifikasi login baru. `src/services/webhook.rs` mengirim `from` memakai `MAIL_FROM_ADDRESS` mentah untuk alert SLA/pajak ke `NUSAWACHE_ALERT_EMAIL`. Saat `RESEND_API_KEY` kosong, seluruh email dicatat sebagai `logged_local` agar aplikasi tetap berjalan di lingkungan offline.

### B. Google OAuth 2.0

1. Buat OAuth Client ID bertipe Web application di Google Cloud Console.
2. Tambahkan Authorized redirect URIs:
   - `http://localhost:8000/auth/google/callback`
   - `http://127.0.0.1:8000/auth/google/callback`
   - `https://domainanda.tld/auth/google/callback` (produksi)
3. Salin client ID dan secret ke `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`. Jika pengguna mengaktifkan 2FA TOTP, login Google tetap mengarahkan pengguna ke `/two-factor-challenge`.

### C. Telegram bot dan incoming webhook

1. Buat bot lewat `@BotFather` di Telegram, salin token ke `TELEGRAM_BOT_TOKEN`.
2. Ambil chat ID tujuan ke `TELEGRAM_CHAT_ID`. URL Telegram otomatis disensor dari log oleh `.redact_url()`.
3. Untuk Discord, Slack, n8n, atau Make, tempelkan URL incoming webhook ke `NUSAWACHE_WEBHOOK_URL`. Payload JSON yang dikirim berisi `source` (`"Nusawache"`), `title`, `message`, dan `sent_at`.

---

## 3. Lapisan keamanan dan angka batas nyata

### A. Sesi, cookie, dan kata sandi

- `SESSION_ENCRYPT=true` mengenkripsi seluruh payload sesi di tabel `sessions` memakai `APP_KEY`.
- Cookie sesi memakai atribut `HttpOnly` dan `SameSite=Lax`; request yang mengubah state dilindungi token CSRF (`XSRF-TOKEN`).
- Kata sandi di-hash dengan `bcrypt` (`BCRYPT_ROUNDS=12` di lokal/produksi).
- Rahasia 2FA TOTP disimpan terenkripsi di database menggunakan `laravel::crypt::encrypt_string`.

### B. Token verifikasi email dan reset kata sandi

| Alur | Panjang token | Penyimpanan DB | Masa berlaku | Cooldown / batas | Efek setelah dipakai |
| --- | --- | --- | --- | --- | --- |
| Verifikasi email | 32 byte CSPRNG (`getrandom`) | Hash SHA-256 di `email_verification_tokens` | `24` jam (`86400` dtk) | Kirim ulang tiap `60` dtk | Mengisi `email_verified_at` dan menghapus token (sekali pakai) |
| Reset kata sandi | 32 byte CSPRNG (`getrandom`) | Hash SHA-256 di `password_reset_tokens` | `60` menit (`3600` dtk) | `60` dtk per email, `10` req / `900` dtk per IP | Mengembalikan respons netral (cegah user enumeration), ganti password, hapus token, cabut semua sesi DB & `remember_token`, bersihkan lockout login |

### C. 2FA TOTP RFC 6238 (`src/services/totp.rs`)

- Implementasi murni Rust dengan HMAC-SHA1 (`sha1`), jendela `[-1, 0, +1]` langkah `30` detik, `6` digit OTP (`8` digit diuji terhadap vektor RFC 6238), dan perbandingan constant-time.
- Anti-replay memakai kolom `two_factor_last_step` sehingga kode OTP pada langkah waktu yang sama atau lebih lama ditolak.
- `8` kode pemulihan acak (`XXXX-XXXX` dari alfabet 32 karakter tanpa karakter ambigu) disimpan sebagai hash SHA-256 dan terhapus satu per satu setelah dipakai.
- Kode QR `otpauth://` digambar lokal di browser memakai paket `qrcode` tanpa mengirim rahasia ke layanan pembuat QR pihak ketiga.
- Sesi pending 2FA setelah password/OAuth valid berlaku `5` menit (`300` detik).

### D. Batas percobaan (rate limiting)

| Endpoint / aksi | Kunci cache | Batas | Durasi lockout / window |
| --- | --- | --- | --- |
| Login (`POST /login`) | `email\|ip` (`nw_login_guard_*`) | `5` gagal | Lockout `60` dtk (riwayat gagal `600` dtk) |
| Login global per IP (`POST /login`) | `ip` (`nw_login_ip_*`) | `15` gagal | Lockout `120` dtk |
| Registrasi (`POST /register`) | `ip` (`nw_reg_ip_*`) | `5` akun | Window `900` dtk |
| Tantangan 2FA (`POST /two-factor-challenge`) | `user_id\|ip` (`nw_2fa_guard_*`) | `5` gagal | Lockout `60` dtk |
| Re-auth 2FA (`/security/2fa/disable` dan `/recovery-codes`) | `user_id\|ip` (`nw_reauth_guard_*`) | `5` gagal | Lockout `60` dtk |
| Forgot password (`POST /forgot-password`) | email & IP | `1` / `60` dtk (email), `10` / `900` dtk (IP) | Cooldown |

### E. Notifikasi email login baru

Setiap login berhasil via password, 2FA/recovery code, atau Google OAuth memanggil `notify_new_login` (dilewati jika `user.is_sandbox == true`). Email dan entri audit log mencatat metode login, waktu UTC, alamat IP, user-agent (HTML-escaped, maksimal 140 karakter), dan tautan menuju `/security`.

### F. HTTP security headers (`src/http/middleware/security_headers.rs`)

Semua respons web dan API menerima header berikut:

- `x-frame-options: SAMEORIGIN`
- `x-content-type-options: nosniff`
- `referrer-policy: strict-origin-when-cross-origin`
- `permissions-policy: camera=(), microphone=(), geolocation=(), payment=()`
- `strict-transport-security: max-age=31536000; includeSubDomains` (dikirim hanya bila `APP_URL` diawali `https://`)
- `content-security-policy`:

```text
default-src 'self';
base-uri 'self';
frame-ancestors 'self';
object-src 'none';
img-src 'self' data: blob: https://*.googleusercontent.com https://lh3.googleusercontent.com;
font-src 'self' data: https://fonts.gstatic.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';
worker-src 'self' blob:;
connect-src 'self' https://tessdata.projectnaptha.com https://cdn.jsdelivr.net;
```

Directive `'wasm-unsafe-eval'`, `worker-src blob:`, dan domain `tessdata.projectnaptha.com` / `cdn.jsdelivr.net` dibuka khusus agar OCR fallback lokal Tesseract.js berjalan di browser.

### G. Integritas data audit dan bukti

- Setiap keputusan agen/manusia tercatat di tabel `audit_logs` bersama hash SHA-256 (`user_id|actor_type|action|entity_ref|stamp|payload_json`).
- Foto bukti pada `evidence_vault` dan berkas hasil ekspor `dispute_packs` diberi hash SHA-256 dan dicantumkan pada footer PDF.
- Simulator kontrak API Shopee dan TikTok/Tokopedia memeriksa tanda tangan HMAC-SHA256 secara constant-time dan menolak request tak valid dengan HTTP `401`.

---

## 4. Checklist deploy produksi

- Ubah `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://domainanda.tld` (mengaktifkan HSTS otomatis).
- Pastikan `SESSION_ENCRYPT=true`, `BCRYPT_ROUNDS=12`, dan `APP_KEY` disimpan di backup terpisah.
- Verifikasi domain pengirim di Resend dan set `MAIL_FROM_ADDRESS=noreply@domainanda.tld`.
- Daftarkan callback HTTPS di Google Cloud Console dan isi `GOOGLE_REDIRECT_URI`.
- Jalankan `cargo run -- migrate` (tanpa `--seed` bila akun demo tidak diperlukan di produksi).
- Jalankan `npm run build` dan `cargo build --release`.
- Pasang reverse proxy TLS di depan `127.0.0.1:8000` dan jadwalkan backup MySQL + folder `storage/app/nusawache/`.

Contoh minimal `Caddyfile`:

```caddyfile
domainanda.tld {
    reverse_proxy 127.0.0.1:8000
}
```

Contoh minimal server block Nginx (pastikan buffering dimatikan agar SSE `/agent/runs/{id}/stream` mengalir langsung):

```nginx
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
}
```

---

## 5. Daftar 56 pengujian otomatis (`cargo test`)

Unit test (`src/services/{email,market_price,midtrans,sanitize,totp}.rs`, 10 tes):
- `formats_wib_time_and_device_summary_cleanly` (`email.rs`)
- `email_shell_escapes_and_includes_brand_icons_and_copyright` (`email.rs`)
- `parses_prices_strips_unsafe_links_and_computes_stats` (`market_price.rs`)
- `verifies_midtrans_sha512_signature_and_maps_statuses` (`midtrans.rs`)
- `resolves_plan_catalog_prices` (`midtrans.rs`)
- `rfc6238_sha1_test_vectors_match` (`totp.rs`)
- `base32_roundtrip_and_replay_guard_work` (`totp.rs`)
- `recovery_codes_are_single_use` (`totp.rs`)
- `sanitizers_block_crlf_unsafe_urls_and_traversal` (`sanitize.rs`)
- `upload_magic_bytes_reject_html_and_svg_scripts` (`sanitize.rs`)

API test (`tests/api.rs`, 1 tes):
- `the_api_reports_laravels_version`

Billing & SaaS test (`tests/billing.rs`, 5 tes):
- `public_pricing_and_landing_expose_saas_catalog_and_register_funnel`
- `owner_can_checkout_via_midtrans_snap_and_staff_cannot_purchase`
- `pull_sync_settles_subscription_and_upgrades_workspace_owner_and_team`
- `midtrans_webhook_verifies_sha512_signature_and_amount_idempotently`
- `spatie_enforces_free_plus_and_pro_tier_boundaries_and_dynamic_super_admin_overrides`

Super Admin & RBAC test (`tests/super_admin.rs`, 7 tes):
- `only_super_admin_can_access_admin_console`
- `seeder_creates_spatie_rbac_and_super_admin_portal_login_works`
- `account_security_middleware_blocks_suspended_locked_and_revoked_permissions`
- `maintenance_mode_blocks_public_and_umkm_with_503_while_super_admin_bypasses`
- `umkm_accounts_cannot_escalate_to_super_admin_or_switch_outside_sandbox`
- `super_admin_manages_user_roles_but_cannot_approve_merchant_hitl_gates`
- `super_admin_can_create_update_and_delete_user_accounts_with_spatie_sync`

Route dan page test (`tests/welcome.rs`, 5 tes):
- `public_pages_render_expected_inertia_components`
- `seo_head_metadata_schemas_sitemap_and_noindex_rules_work`
- `contact_form_submits_and_redirects_back_with_confirmation`
- `guests_are_redirected_from_workspace_pages`
- `authenticated_users_can_view_all_workspace_pages`

End-to-end test (`tests/nusawache_e2e.rs`, 28 tes):
- `csv_parser_normalizes_indonesian_formats_and_builds_coretax_csv`
- `pdf_generator_produces_valid_pdf14_magic_bytes`
- `judge_sandbox_seeds_450_orders_and_computes_forensics_tax_and_drift`
- `rbac_blocks_warehouse_from_agent_and_finance_admin_from_gate_c`
- `hitl_reject_triggers_replan_and_approve_generates_real_files_and_prevents_replay`
- `ai_agent_tool_calling_works_with_faked_gemini_provider`
- `auth_register_logout_and_login_flow_persists_entity_profile`
- `all_authenticated_pages_render_inertia_cleanly`
- `sse_agent_stream_and_early_warning_alert_dispatch_work_end_to_end`
- `custom_column_mapping_bupot_parser_sku_upsert_and_strict_rbac_work`
- `google_oauth_creates_real_user_links_existing_and_handles_cancel`
- `login_locks_out_after_five_failed_attempts`
- `hmac_sha256_matches_rfc4231_and_sandbox_contracts_enforce_signature`
- `claim_status_tracker_updates_pack_and_enforces_rbac`
- `shipping_failover_chain_and_24h_cache_work_end_to_end`
- `ocr_dual_engine_extracts_svg_and_text_verifies_ledger_and_redacts_warehouse_financials`
- `cod_return_inspection_hitl_and_team_workspace_work_end_to_end`
- `expenses_promo_bundling_store_rules_cod_screening_and_recovered_cash_work_end_to_end`
- `security_headers_are_applied_to_web_and_api_without_hsts_on_http`
- `email_verification_token_flow_is_hashed_expiring_and_single_use`
- `two_factor_totp_encrypts_secret_guards_login_prevents_replay_and_supports_recovery_codes`
- `global_ip_login_throttle_and_register_throttle_protect_endpoints`
- `password_reset_token_flow_is_neutral_hashed_expiring_and_single_use`
- `two_factor_reauth_locks_out_after_five_failures_and_logs_event`
- `sandbox_role_switch_and_reset_block_non_sandbox_users`
- `csv_export_neutralizes_formula_injection_and_contact_rate_limits`
- `evidence_upload_rejects_script_payloads_and_unknown_sample_kind`
- `market_price_check_parses_serpapi_caches_24h_and_enforces_rbac`
