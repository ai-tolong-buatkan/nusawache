# Referensi File Pembuatan, Konfigurasi Build, dan Kode Sumber

<p>
  <img src="https://img.shields.io/badge/Rust-1.99%20%7C%20Cargo-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust dan Cargo" />
  <img src="https://img.shields.io/badge/Vite%20Plus-1.8.0-5B21B6?style=flat-square&amp;labelColor=1F3D2B&amp;logo=vite&amp;logoColor=white" alt="Vite Plus" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-19.3-0E7490?style=flat-square&amp;labelColor=1F3D2B&amp;logo=react&amp;logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/Inertia.js-3.11-6D28D9?style=flat-square&amp;labelColor=1F3D2B&amp;logo=inertia&amp;logoColor=white" alt="Inertia.js" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4.3.3-0369A1?style=flat-square&amp;labelColor=1F3D2B&amp;logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/npm-ignore--scripts-A12828?style=flat-square&amp;labelColor=1F3D2B&amp;logo=npm&amp;logoColor=white" alt="npm" />
  <img src="https://img.shields.io/badge/EditorConfig-LF%20%7C%204sp-374151?style=flat-square&amp;labelColor=1F3D2B&amp;logo=editorconfig&amp;logoColor=white" alt="EditorConfig" />
  <img src="https://img.shields.io/badge/Dependabot-Weekly-0284C7?style=flat-square&amp;labelColor=1F3D2B&amp;logo=dependabot&amp;logoColor=white" alt="Dependabot" />
  <img src="https://img.shields.io/badge/Git-LF%20EOL-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=git&amp;logoColor=white" alt="Git" />
</p>

Dokumen ini mendokumentasikan setiap file konfigurasi, skrip build, modul backend Rust, file database, komponen frontend React/TypeScript, stylesheet CSS, template HTML, Service Worker, aset publik, dan file pengujian yang menyusun repositori Nusawache.

---

## 1. Alur kompilasi dan bootstrap aplikasi

```mermaid
flowchart TD
    subgraph Compile["Tahap Build dan Kompilasi"]
        BRS["build.rs (pantau database/migrations dan schema)"]
        CTOML["Cargo.toml + Cargo.lock (rustc 1.99, edition 2024)"]
        VCONF["vite.config.ts + package.json (Vite Plus 1.8 + Tailwind v4)"]
        PBUILD["public/build/ (bundle JS, CSS, manifest Vite)"]
        BIN["Binary Rust ai_tolong_buatkan (allocator mimalloc)"]
    end

    subgraph Runtime["Tahap Runtime Server dan Browser"]
        MAIN["src/main.rs -> src/lib.rs -> src/app.rs"]
        MW["Middleware: apply_security_headers + HandleInertiaRequests"]
        ROUT["src/routes/web.rs dan src/routes/api.rs"]
        HAND["src/http/handlers/* -> actions/* -> services/* -> models/*"]
        VIEW["resources/views/app.html"]
        ATSS["resources/js/app.tsx (Inertia root + Error/A11y/Splash roots + sw.js)"]
    end

    BRS --> CTOML --> BIN
    VCONF --> PBUILD
    BIN --> MAIN --> MW --> ROUT --> HAND --> VIEW
    PBUILD --> VIEW --> ATSS
```

Saat `cargo build` atau `cargo run` dijalankan, `build.rs` memberi tahu Cargo agar mengompilasi ulang crate bila isi `database/migrations` atau `database/schema` berubah, sehingga makro `laravel::db::migrations!` di `src/app.rs` selalu menyertakan daftar migrasi terbaru ke dalam binary. Di sisi frontend, `npm run build` menjalankan `vp build` berdasarkan `vite.config.ts`, memproses `resources/js/app.tsx` dan `resources/css/app.css`, lalu menulis hasil bundle ke `public/build/` yang disisipkan oleh `resources/views/app.html`.

---

## 2. File pembuatan, build, dan konfigurasi di root proyek

| File | Baris | Fungsi teknis dan alasan keberadaan |
| --- | ---: | --- |
| `Cargo.toml` | `30` | Manifest paket Rust (`name = "ai_tolong_buatkan"`, `version = "0.1.0"`, `edition = "2024"`, `rust-version = "1.99"`, `publish = false`). Mendefinisikan target library `[lib] name = "app"` (dipakai oleh `src/main.rs` dan `tests/*.rs`), `11` dependensi crate, serta optimasi `[profile.dev]` dengan `debug = "line-tables-only"` dan `[profile.dev.package."*"] debug = false` agar kompilasi lokal lebih cepat dan ukuran binary debug jauh lebih kecil tanpa menghilangkan nomor baris pada backtrace panic. |
| `Cargo.lock` | otomatis | Mengunci versi dan checksum seluruh pohon dependensi Cargo agar hasil build identik di Windows, macOS, Linux, dan Docker. |
| `build.rs` | `4` | Skrip kompilasi Cargo yang mencetak `cargo::rerun-if-changed=database/migrations` dan `cargo::rerun-if-changed=database/schema`. Tanpa file ini, penambahan file migrasi baru tidak otomatis memicu kompilasi ulang makro `migrations!`. |
| `.cargo/config.toml` | `1` | Memuat `.cargo/config.local.toml` secara opsional (`optional = true`) untuk override lokal developer tanpa mengubah file yang dilacak Git. |
| `package.json` | `50` | Manifest Node.js ESM (`"type": "module"`, `"private": true`) dengan syarat `engines.node` (`^22.18.0 \|\| ^24.11.0 \|\| >=26.0.0`), `10` skrip npm (`dev`, `dev:server`, `dev:queue`, `dev:vite`, `build`, `build:ssr`, `ssr`, `types:check`, `check`, `check:fix`), `19` `dependencies`, `5` `devDependencies`, serta `overrides` yang memetakan `vite` ke `npm:@voidzero-dev/vite-plus-core@8.4.5000`. |
| `package-lock.json` | otomatis | Mengunci pohon paket npm (terverifikasi `npm audit` = `0` kerentanan). |
| `vite.config.ts` | `33` | Konfigurasi `vite-plus` yang menggabungkan bundler, linter, dan formatter: lint memakai `denyWarnings: true`, `typeAware: true`, dan `typeCheck: true` (mengabaikan `public/**`, `bootstrap/ssr/**`, `storage/**`, `target/**`); formatter memakai `printWidth: 120`, `tabWidth: 4`, `singleQuote: true` (mengabaikan `**/*.md` dan `resources/views/**`); plugin memuat `laravel-vite-plugin` (`input: 'resources/js/app.tsx'`, `refresh: ['resources/views/**']`, `detectTls: false`), `@inertiajs/vite`, `@vitejs/plugin-react`, dan `@tailwindcss/vite`; watcher dev mengabaikan `**/storage/**` dan `**/target/**` agar penulisan PDF/WAV/log tidak memicu reload berulang. |
| `tsconfig.json` | `19` | Konfigurasi TypeScript `5.9` dengan `target: "ESNext"`, `module: "ESNext"`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `strict: true`, `noEmit: true`, `isolatedModules: true`, serta path alias `@/*` menuju `./resources/js/*`. |
| `rustfmt.toml` | `1` | Mengatur batas lebar baris kode Rust `max_width = 120` agar selaras dengan lebar format TypeScript di `vite.config.ts`. |
| `.editorconfig` | `13` | Menyamakan aturan editor lintas OS: `charset = utf-8`, `end_of_line = lf`, `indent_size = 4`, `indent_style = space`, `insert_final_newline = true`, dan menjaga trailing whitespace pada `*.md` untuk line break Markdown. |
| `.npmrc` | `2` | Menetapkan `ignore-scripts=true` (mencegah eksekusi skrip `postinstall` berbahaya dari paket pihak ketiga) dan `audit=true`. |
| `.gitattributes` | `9` | Memaksa normalisasi baris `eol=lf` di Git serta menetapkan driver diff untuk `*.css`, `*.html`, `*.md`, dan `*.rs`. |
| `.gitignore` | `21` | Mengabaikan `.env`, `.env.*`, `/.agents`, `.cargo/config.local.toml`, direktori IDE, `/bootstrap/ssr`, `/node_modules`, `/public/build`, `/public/hot`, `/storage/framework/sessions/`, `/target`, dan file log. |
| `.env.example` | `134` | Template variabel konfigurasi aplikasi tanpa kredensial rahasia (termasuk `SERPAPI_API_KEY`, `MIDTRANS_*`, dan `SUPER_ADMIN_*`). |
| `.github/dependabot.yml` | `13` | Jadwal pemeriksaan mingguan pembaruan GitHub Actions dengan masa tunggu keamanan (`cooldown`) `5` hari. |
| `AGENTS.md` & `CLAUDE.md` | `49` & `1` | Panduan konvensi proyek `laravel-rust` bagi asisten coding beserta rujukan lokal ke `.agents/skills/` (folder `.agents/` di-ignore Git). |
| `LICENSE.md` | `51` | MIT License (`SPDX: MIT`) milik Tim Universitas Siliwangi beserta atribusi starter `laravel-rust`, ringkasan Indonesia, dan disclaimer pajak. |

---

## 3. Referensi file backend Rust (`src/`)

### A. Entrypoint dan konfigurasi inti

| File | Baris | Item publik utama | Tanggung jawab |
| --- | ---: | --- | --- |
| `src/main.rs` | `9` | `fn main() -> ExitCode` | Menetapkan `mimalloc::MiMalloc` sebagai `#[global_allocator]` untuk alokasi memori multithread berlatensi rendah, lalu menjalankan `app::configure().run()`. |
| `src/lib.rs` | `16` | `pub use app::{configure, create}` | Mengekspos seluruh modul (`actions`, `ai`, `config`, `events`, `http`, `listeners`, `models`, `routes`, `seeders` via `#[path = "../database/seeders/mod.rs"]`, `services`, `testing`) sebagai library `app` agar dapat diuji langsung dari `tests/*.rs`. |
| `src/app.rs` | `66` | `configure()`, `create()` | Merakit `ApplicationBuilder`: mendaftarkan `migrations!`, `schema!`, autentikasi sesi `Users<User>`, routing (`web`, `api`, `channels`, health `/up`), middleware (`apply_security_headers`, `HandleInertiaRequests`), default SEO/Open Graph (`/images/og/default.png` `1200x630`), aturan `noindex` pada halaman error, dan header `cache-control: no-store` untuk respons error. |
| `src/testing.rs` | `29` | `configure()`, `create()` | Membungkus `crate::configure()` untuk pengujian otomatis dengan `APP_ENV=testing`, `BCRYPT_ROUNDS=4`, `CACHE_STORE=memory`, `SESSION_DRIVER=memory`, `QUEUE_CONNECTION=sync`, `MAIL_MAILER=log`, `OTEL_SDK_DISABLED=true`, dan `.refresh_database()`. |
| `src/config/mod.rs` | `3` | ekspor modul | Menyambungkan `cors`, `database`, dan `services`. |
| `src/config/cors.rs` | `17` | `fn cors() -> Cors` | Mengatur kebijakan CORS pada path `api/*` tanpa kredensial cookie lintas origin (`credentials: false`). |
| `src/config/database.rs` | `16` | `fn database(env: &Env)` | Mendaftarkan koneksi default `mysql` (`mysql://root@127.0.0.1:3306/ai_tolong_buatkan`) yang ditimpa oleh `DATABASE_URL` dari `.env`. |
| `src/config/services.rs` | `173` | `NusawacheIntegrations`, `Sentry` | Membaca seluruh variabel integrasi dari environment, membangun `gemini_key_pool()` yang menggabungkan `GEMINI_API_KEY` dan `GEMINI_API_KEYS` tanpa duplikat, menentukan `engine_mode()` (`gemini_live` vs `deterministic_fallback`), `fallback_models()`, serta helper pemeriksa status tiap integrasi. |
| `src/console/mod.rs` & `inspire.rs` | `8` & `9` | `#[command("inspire")]` | Contoh subcommand CLI `cargo run -- inspire` bawaan framework. |
| `src/events/mod.rs` & `src/listeners/mod.rs` | `6` & `8` | `ExampleEvent`, `handle_example` | Kerangka event-listener terstruktur untuk perluasan event asinkron. |

### B. Actions dan AI Agent

| File | Baris | Item publik utama | Tanggung jawab |
| --- | ---: | --- | --- |
| `src/actions/mod.rs` | `3` | ekspor modul | Menyambungkan `agent_orchestrator`, `billing`, dan `sandbox`. |
| `src/actions/billing.rs` | `101` | `PaymentUpdate`, settle/sync langganan | Memperbarui status `saas_subscriptions` dan `users.plan_tier` secara idempoten saat checkout atau webhook Midtrans diterima. |
| `src/actions/agent_orchestrator.rs` | `1037` | `GateDecisionInput`, `execute_audit_run`, `execute_audit_run_with_scope`, `decide_approval_gate` | Mengorkestrasi siklus hidup audit: rotasi key pool dan model Gemini (`max_tokens = 450`, timeout `25s`), fallback deterministik bila seluruh key gagal, penulisan 4 `AgentStep`, penandaan gate lama menjadi `replanned`, pembuatan `GATE_A` / `GATE_B` / `GATE_C`, Adaptive Re-Plan saat gate ditolak dengan catatan, verifikasi RBAC dan `idempotency_key` (HTTP `409` anti-replay), serta penerbitan PDF banding, CSV Coretax, PDF Surat PMK 37/2025, perubahan harga `SkuCost`, dispatch webhook/email/Telegram, dan pencatatan `AuditLog`. |
| `src/actions/sandbox.rs` | `544` | `seed_sandbox_for_user` | Mengisi atau mereset dataset sintetis Judge Sandbox: 3 toko (`SHP-FN-01`, `TTS-FN-02`, `TKP-FN-03`), 6 SKU, 450 baris `SettlementRow` (60 Nov 2026 + 390 Des 2026), baris `TaxBupotRow`, 3 bukti SVG lokal, 1 inspeksi retur fisik `pending_owner`, 2 biaya operasional, 1 `StoreRule`, 1 `CodRiskReview`, dan 1 run audit awal tanpa menghabiskan kuota LLM. |
| `src/ai/mod.rs` & `src/ai/agents/mod.rs` | `1` & `3` | ekspor modul | Menyambungkan `NusawacheAgent`. |
| `src/ai/agents/nusawache_agent.rs` | `273` | `NusawacheAgent`, `AuditNarrativeOutput` | Mendefinisikan agen `laravel::ai` dengan skema output terstruktur Bahasa Indonesia (`executive_summary`, `orders_audited`, `recommended_actions`, `tax_note`) dan 6 tool (`ingest_settlement_files`, `run_payout_forensics`, `audit_pmk37_tax`, `detect_bleeding_skus`, serta 2 tool Tier 2 bertanda `#[ai::tool(approve)]`: `dispatch_dispute_pack` dan `apply_margin_and_tax`). |

### C. Middleware dan Routing

| File | Baris | Item publik utama | Tanggung jawab |
| --- | ---: | --- | --- |
| `src/http/mod.rs` & `src/http/middleware/mod.rs` | `2` & `11` | ekspor modul | Menyambungkan `handlers` dan 4 modul `middleware`. |
| `src/http/middleware/account_security.rs` | `180` | `ensure_active_account`, `require_permission`, `require_super_admin`, `account_security_headers` | Memblokir akun nonaktif/terkunci, menegakkan izin RBAC Spatie & `min_tier` paket SaaS, serta membatasi konsol `/admin`. |
| `src/http/middleware/maintenance.rs` | `137` | `get_maintenance_state`, `set_maintenance_state`, `maintenance_mode` | Menampilkan halaman `Maintenance.tsx` (HTTP `503`) saat `platform:maintenance` aktif sambil meloloskan Super Admin dan path bypass. |
| `src/http/middleware/handle_inertia_requests.rs` | `73` | `HandleInertiaRequests` | Membagikan props global Inertia ke setiap halaman (`name`, `auth.user`, `pendingGatesCount`, `pendingGatesPreview` dengan redaksi nominal untuk peran Gudang, `storeCount`, `aiEngineMode`, `aiModelName`, `status`) serta menetapkan komponen error Inertia ke `"Error"`. |
| `src/http/middleware/security_headers.rs` | `32` | `apply_security_headers` | Menyuntikkan `x-frame-options`, `x-content-type-options`, `referrer-policy`, `permissions-policy`, `content-security-policy` (termasuk dukungan WASM/worker Tesseract.js), dan `strict-transport-security` kondisional saat `APP_URL` diawali `https://`. |
| `src/routes/mod.rs` | `3` | ekspor modul | Menyambungkan `api`, `channels`, dan `web`. |
| `src/routes/web.rs` | `219` | `routes(route: &mut Router)` | Mendaftarkan seluruh route publik, guest (`RedirectIfAuthenticated`), terautentikasi (`Authenticate`), metadata SEO/Open Graph unik per halaman lewat helper `page_head`, serta fallback `404`. |
| `src/routes/api.rs` | `34` | `routes(route: &mut Router)` | Mendaftarkan `/api/system-status`, `/api/version`, `/api/tts`, dan 3 endpoint sandbox marketplace bertanda tangan HMAC-SHA256. |
| `src/routes/channels.rs` | `5` | `routes(channel: &mut Channels)` | Definisi channel broadcast privat bawaan framework. |

### D. HTTP Handlers (`src/http/handlers/`, 21 modul + `mod.rs`)

| File | Baris | Struct input & fungsi handler | Tanggung jawab |
| --- | ---: | --- | --- |
| `mod.rs` | `21` | `pub mod ...` | Mengekspor ke-21 modul handler (15 inti + `billing`, `blog`, `market`, `midtrans_notifications`, `sitemap`, `super_admin`). |
| `billing.rs` | `286` | `CheckoutInput`; `index`, `store`, `update` | Halaman `/billing`, checkout Midtrans Snap untuk paket `Free`/`Plus`/`Pro`, dan sinkronisasi status langganan. |
| `blog.rs` | `297` | `index`, `show` | Daftar artikel `/blog` dan halaman detail `/blog/{slug}` lengkap dengan metadata SEO. |
| `market.rs` | `57` | `CheckMarketPriceInput`; `check` | Endpoint `POST /analytics/market-price` (blokir `warehouse_admin`, throttle `15`/menit) memanggil SerpApi. |
| `midtrans_notifications.rs` | `87` | `store` | Webhook `POST /api/midtrans/notification` dengan verifikasi signature SHA-512 dan nominal idempoten. |
| `sitemap.rs` | `75` | `show` | Menghasilkan `GET /sitemap.xml` dinamis untuk halaman publik dan artikel blog. |
| `super_admin.rs` | `1332` | `ToggleMaintenanceInput`, `UpdateUserRoleInput`, `ToggleUserStatusInput`, `UpdateRolePermissionInput`, dll. | Portal login `/admin/login`, ringkasan `/admin`, maintenance `503`, CRUD/role/plan/status/reset/unlock user, matriks RBAC/tier, log audit, dan seed sandbox. |
| `landing.rs` | `120` | `ContactInput`; `show`, `features`, `about`, `blog`, `contact`, `submit_contact` | Merender 5 halaman publik beserta statistik produk terukur dan memvalidasi pengiriman form kontak (`POST /contact`). |
| `auth.rs` | `342` | `LoginInput`, `RegisterInput`; `show_login`, `login`, `show_register`, `register`, `logout`, `clear_login_guard` | Menangani login email/password dengan throttle ganda (`5` gagal/`60s` per `email\|ip` dan `15` gagal/`120s` per IP), pengalihan ke tantangan 2FA bila aktif, registrasi entitas UMKM (`5` akun/`900s` per IP) yang otomatis membuat toko pertama + mengirim email verifikasi, serta logout sesi. |
| `social.rs` | `178` | `redirect`, `callback` | Menangani alur Google OAuth 2.0, pemilihan redirect URI otomatis untuk `localhost:8000` / `127.0.0.1:8000`, penautan akun eksisting atau pembuatan akun baru, pemeriksaan 2FA bila aktif, dan pengiriman alert email login baru. |
| `security.rs` | `1058` | `ConfirmTwoFactorInput`, `ReauthActionInput`, `TwoFactorChallengeInput`, `ForgotPasswordInput`, `ResetPasswordInput`; 15 fungsi handler & helper | Mengelola halaman `/security`, kirim ulang dan verifikasi token email SHA-256 (`24` jam, sekali pakai), setup/konfirmasi/pembatalan/penonaktifan 2FA TOTP, regenerasi 8 kode pemulihan dengan throttle re-auth (`5` gagal/`60s`), halaman `/two-factor-challenge`, alur lupa & reset kata sandi (`60` menit, cabut semua sesi DB & `remember_token`), serta `notify_new_login`. |
| `sandbox.rs` | `95` | `SandboxEnterInput`, `SwitchRoleInput`; `enter`, `reset`, `switch_role` | Mengizinkan masuk cepat ke Judge Sandbox dengan peran pilihan, mereset ulang 450 pesanan, dan mengganti peran aktif untuk menguji RBAC. |
| `dashboard.rs` | `397` | `show` | Menghitung KPI pemulihan kas, kas cair aktual (`recovered`), radar batas PMK 37/2025 Rp 500 juta, daftar tugas prioritas, dan grafik distribusi kanal dengan redaksi nominal bagi Admin Gudang. |
| `ingest.rs` | `736` | `UploadCsvInput`, `UploadBupotInput`, `UpsertSkuInput`, `UploadEvidenceInput`; `index`, `store_csv`, `store_bupot`, `store_sku`, `download_sample`, `store_evidence`, `show_evidence_file` | Mengelola impor CSV mutasi (`<= 10 MB`) dengan override pemetaan kolom manual, impor CSV e-Bupot (`<= 10 MB`), tambah/ubah biaya HPP SKU, unduh template CSV contoh, serta unggah dan unduh berkas bukti packing ber-hash SHA-256 (`<= 5 MB`). |
| `sandbox_api.rs` | `279` | `ShopeeEscrowQuery`, `TiktokFinanceQuery`, `CheckOngkirInput`, `TestContractInput`, `CheckTrackingInput`; `mock_shopee_escrow`, `mock_tiktok_finance`, `mock_tiktok_returns`, `check_ongkir`, `check_tracking`, `test_contract` | Menyajikan endpoint kontrak sandbox ber-signature HMAC-SHA256 (HTTP `401` bila signature tidak cocok) serta endpoint penguji failover ongkir, resi, dan kontrak dari halaman `/ingest`. |
| `operations.rs` | `1165` | 10 struct input (`OcrScanInput`, `OcrVerifyTextInput`, `StoreReturnInspectionInput`, `DecideItemInput`, `StoreOperatingExpenseInput`, `StorePromoProposalInput`, `StoreRuleInput`, `StoreCodRiskInput`, `StoreTeamMemberInput`, `UpdateTeamRoleInput`); 15 handler | Menangani OCR resi/nota, pencatatan & keputusan inspeksi retur fisik COD, biaya operasional luar marketplace, simulasi & persetujuan promo bundling, penyimpanan & toggle `StoreRule`, screening risiko pesanan COD pra-kirim, serta manajemen anggota tim workspace. |
| `agent.rs` | `260` | `RunAgentInput`; `index`, `store`, `stream` | Menampilkan riwayat audit `/agent`, memulai eksekusi audit baru (mendukung filter platform dan periode), serta mengalirkan progres langkah demi langkah melalui Server-Sent Events (`text/event-stream`). |
| `approvals.rs` | `292` | `DecideGateInput`; `index`, `decide` | Menyajikan kotak masuk 3 gerbang HITL beserta antrean persetujuan operasional (retur, biaya, promo, aturan toko) dan meneruskan keputusan manusia ke `agent_orchestrator::decide_approval_gate`. |
| `analytics.rs` | `183` | `index` | Merender data unit economics SKU, peta panas retur COD per provinsi, peringatan Tariff Drift, P&L per kanal, daftar biaya operasional, simulasi promo, dan daftar screening COD. |
| `audit.rs` | `340` | `UpdatePackStatusInput`; `index`, `update_pack_status`, `download_pack`, `dispatch_alerts` | Menampilkan arsip berkas `DisputePack`, mengunduh file PDF/CSV dari `storage/app/nusawache/packs/`, memperbarui status tiket klaim & kas cair, mengirim alert dini manual, dan menampilkan 128 entri `AuditLog` terbaru beserta daftar anggota tim. |
| `tts.rs` | `355` | `TtsInput`; `synthesize` | Mengubah teks (`1..=600` karakter) menjadi audio WAV melalui rantai 4 model Gemini TTS dan key pool dengan cache disk `storage/app/nusawache/tts/` serta cooldown per slot `(key, model)` saat kena HTTP `429`. |
| `system.rs` | `40` | `status` | Menjalankan query `SELECT 1` ke MySQL dengan timeout `3` detik dan mengembalikan JSON status kesehatan live (`200` atau `503`) tanpa cache untuk panel diagnostik halaman error dan `/offline.html`. |

### E. Domain Services (`src/services/`, 13 modul + `mod.rs`)

| File | Baris | Fungsi publik utama | Tanggung jawab |
| --- | ---: | --- | --- |
| `market_price.rs` | `376` | `check_competitor_prices` (+ `1` unit test) | Pembanding harga pasar Google Shopping via SerpApi (cache `24` jam, validasi tautan `https://`, redaksi URL API). |
| `midtrans.rs` | `361` | `create_snap_transaction`, `fetch_transaction_status`, `verify_midtrans_signature`, `map_midtrans_status` (+ `2` unit test) | Integrasi Midtrans Snap, verifikasi SHA-512, dan katalog harga paket SaaS `Free`/`Plus`/`Pro`. |
| `sanitize.rs` | `140` | `check_rate_limit`, `clean_single_line`, `digits_only`, `is_safe_https_url`, `detect_safe_image_upload`, `detect_safe_receipt_upload` (+ `2` unit test) | Validasi magic bytes unggahan anti-XSS, pembatasan laju generik, sanitasi CRLF, path traversal, dan URL aman. |
| `audit.rs` | `35` | `record` | Menulis entri append-only ke tabel `audit_logs` lengkap dengan digest SHA-256 atas metadata aktor, waktu, aksi, dan payload JSON. |
| `connectors.rs` | `1064` | `connector_statuses`, `sign_shopee_v2`, `verify_shopee_v2_sign`, `sign_tiktok_v2`, `verify_tiktok_v2_sign`, `check_ongkir_with_failover`, `check_tracking_with_failover`, builder payload mock | Mengimplementasikan penandatanganan HMAC-SHA256 Shopee v2 dan TikTok Shop/Tokopedia, rantai failover ongkir 24 jam (`RajaOngkir -> BinderByte -> Biteship`), serta failover tracking resi 15 menit (`Biteship -> BinderByte`). |
| `crypto.rs` | `100` | `sha256_hex`, `hmac_sha256_hex`, `verify_hmac_sha256_hex`, `short_hash`, `format_idr`, `sign_approval_token`, `verify_approval_token` | Menyediakan primitif SHA-256, HMAC-SHA256 RFC 2104 murni Rust, pembandingan constant-time, pemformat Rupiah, dan penandatanganan token persetujuan gerbang HITL. |
| `csv_parser.rs` | `768` | `parse_settlement_csv_with_overrides`, `parse_bupot_csv`, `build_coretax_csv`, `build_sample_settlement_csv`, `build_sample_bupot_csv` | Mem-parsing CSV RFC 4180 berpemisah `,` atau `;`, membersihkan BOM, menormalisasi angka Rupiah, memetakan alias header 3 marketplace + override manual, dan membangun CSV Coretax 13 kolom. |
| `email.rs` | `177` | `send_verification_email`, `send_password_reset_email`, `send_new_login_alert_email` | Merakit email HTML bergaya kertas kerja Nusawache (dengan HTML-escaping penuh) dan mengirimkannya lewat Resend API atau mencatat `logged_local` bila `RESEND_API_KEY` kosong. |
| `forensics.rs` | `887` | `expected_payout_for_row`, `expected_pph22_idr`, `run_payout_forensics_filtered`, `audit_pmk37_tax`, `detect_bleeding_skus`, `compute_cod_heatmap`, `detect_tariff_drift`, `compute_channel_pnl` | Mesin perhitungan deterministik utama untuk selisih pencairan, pajak PPh 22 PMK 37/2025, unit economics SKU, peta panas COD, deteksi kenaikan tarif, dan laba rugi per kanal. |
| `ocr.rs` | `774` | `extract_svg_text`, `parse_indonesian_ocr_text`, `verify_against_ledger`, `scan_document_image` | Menjalankan OCR 3 tahap (`svg_direct_ocr -> gemini_vision -> fallback flag Tesseract`), mengekstrak field resi/nota Indonesia secara deterministik, mencocokkan nomor pesanan ke `settlement_rows`, dan menyensor angka Rupiah untuk peran Gudang. |
| `pdf_generator.rs` | `218` | `build_pdf_document` | Menyusun dokumen biner `%PDF-1.4` A4 multi-halaman murni dalam Rust lengkap dengan tabel, pembungkus baris ASCII, nomor halaman, dan segel SHA-256 di setiap footer. |
| `totp.rs` | `275` | `generate_secret_base32`, `otpauth_uri`, `verify_totp_with_replay_guard`, `generate_recovery_codes`, `consume_recovery_code`, `random_hex_32` (+ `3` unit test) | Implementasi TOTP RFC 6238 & HOTP RFC 4226 berbasis HMAC-SHA1 murni Rust, Base32 RFC 4648, CSPRNG `getrandom`, penjaga anti-replay, dan 8 kode pemulihan hash SHA-256 sekali pakai. |
| `webhook.rs` | `79` | `dispatch_notification` | Mengirim notifikasi eksekusi gerbang dan peringatan dini ke Telegram Bot API (URL diredaksi dari log), incoming webhook JSON, dan email alert Resend. |

### F. Database Models (`src/models/`, 19 file + `mod.rs`, 23 struct model)

Rincian tipe kolom SQL, indeks, dan relasi setiap tabel tersedia di [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

| File | Baris | Struct yang diekspor | Tabel MySQL |
| --- | ---: | --- | --- |
| `mod.rs` | `35` | Re-export seluruh model dan konstanta peran | tidak ada |
| `agent_run.rs` | `36` | `AgentRun`, `AgentStep` | `agent_runs`, `agent_steps` |
| `approval_gate.rs` | `30` | `ApprovalGate` (`approval_token_hash` di-skip saat serialisasi) | `approval_gates` |
| `audit_log.rs` | `18` | `AuditLog` | `audit_logs` |
| `cod_return_inspection.rs` | `28` | `CodReturnInspection` | `cod_return_inspections` |
| `cod_risk_review.rs` | `27` | `CodRiskReview` | `cod_risk_reviews` |
| `dispute_pack.rs` | `28` | `DisputePack` | `dispute_packs` |
| `email_verification_token.rs` | `12` | `EmailVerificationToken` | `email_verification_tokens` |
| `evidence_item.rs` | `19` | `EvidenceItem` | `evidence_vault` |
| `operating_expense.rs` | `24` | `OperatingExpense` | `operating_expenses` |
| `password_reset_token.rs` | `12` | `PasswordResetToken` | `password_reset_tokens` |
| `promo_proposal.rs` | `32` | `PromoProposal` | `promo_proposals` |
| `rbac.rs` | `576` | `Role`, `Permission`, `RoleHasPermission`, `ModelHasRole` | `roles`, `permissions`, `role_has_permissions`, `model_has_roles` |
| `saas_subscription.rs` | `25` | `SaasSubscription` | `saas_subscriptions` |
| `settlement_row.rs` | `46` | `SettlementRow` | `settlement_rows` |
| `sku_cost.rs` | `20` | `SkuCost` | `sku_costs` |
| `store.rs` | `17` | `Store` | `stores` |
| `store_rule.rs` | `18` | `StoreRule` | `store_rules` |
| `tax_bupot_row.rs` | `21` | `TaxBupotRow` | `tax_bupot_rows` |
| `user.rs` | `168` | `User`, `UserFactory`, `ROLE_*`, `VALID_ROLES` | `users` |

---

## 4. Referensi file database (`database/`) dan pengujian (`tests/`)

- `database/migrations/*.rs` (`31` file): migrasi skema MySQL forward-only dari `0001_01_01_000000_create_users_table.rs` hingga `2026_12_28_000002_add_min_tier_to_permissions_table.rs`. Lihat bedah lengkap per file dan per kolom di [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).
- `database/schema/.gitkeep`: direktori penampung snapshot skema untuk makro `laravel::db::schema!("database/schema")`.
- `database/seeders/` (`mod.rs` `41` baris, `rbac.rs` `70` baris, `super_admin.rs` `62` baris): mengisi peran/permission Spatie beserta `min_tier`, membuat akun pemilik platform (`SUPER_ADMIN_*`), dan membuat akun demo `keuangan@fesyen-nusantara.id` dengan 450 pesanan Sandbox.
- `tests/api.rs` (`1` tes): memverifikasi endpoint `GET /api/version`.
- `tests/billing.rs` (`558` baris, `5` tes): pricing publik, checkout Midtrans Snap & RBAC staf, sinkronisasi & upgrade tier, webhook SHA-512 idempoten, serta batas tier Spatie.
- `tests/super_admin.rs` (`535` baris, `7` tes): akses konsol `/admin`, login portal & seeder Spatie, blokir akun nonaktif/terkunci, mode maintenance `503`, anti-eskalasi sandbox, pemisahan wewenang HITL, dan CRUD user.
- `tests/welcome.rs` (`153` baris, `5` tes): render komponen Inertia publik/guest, metadata SEO/schema/sitemap/`noindex`, form `/contact`, redirect guest, dan akses workspace login.
- `tests/nusawache_e2e.rs` (`2114` baris, `28` tes): rangkaian end-to-end inti ditambah proteksi sandbox non-sandbox, anti-injeksi formula CSV/throttle kontak, penolakan payload skrip pada bukti unggahan, dan cek harga pasar SerpApi.

---

## 5. Referensi file frontend, template HTML, CSS, dan aset publik

### A. Template HTML dan Stylesheet (`resources/views/` & `resources/css/`)

| File | Baris | Fungsi |
| --- | ---: | --- |
| `resources/views/app.html` | `23` | Shell HTML utama Inertia (`lang="id" class="light"`), memuat favicon, preconnect Google Fonts (`Plus Jakarta Sans`, `Manrope`, `Material Symbols Outlined`), tag `vite_react_refresh()`, `vite(...)`, `{{ inertia_head }}`, dan `{{ inertia }}`. |
| `resources/views/errors/4xx.html` | `716` | Fallback HTML statis mandiri untuk kesalahan `4xx` di luar siklus Inertia, dilengkapi navbar yang identik dengan landing page, terjemahan 8 bahasa, dan panel probe `/api/system-status`. |
| `resources/views/errors/5xx.html` | `679` | Fallback HTML statis mandiri untuk kesalahan `5xx` server dengan fitur diagnostik langsung yang sama. |
| `resources/css/app.css` | `1688` | Konfigurasi Tailwind CSS v4 (`@theme`): palet warna Forest Green (`#1f3d2b`), Pine (`#13261b`), Sand Beige (`#e8dcc4`), Alabaster (`#faf8f3`), dan Olive Moss (`#acbd5e` / teks `#4a551f`) yang memenuhi kontras WCAG AA, skala tipografi, animasi transisi sweep antarhalaman (`kc-sweep-curtain`), efek guncangan validasi form (`formExaggerate`), serta aturan CSS atribut aksesibilitas (`data-a11y-*`). |

### B. Bootstrap, Layout, Hooks, Data, dan Library Client (`resources/js/`)

| File | Baris | Ekspor utama | Tanggung jawab |
| --- | ---: | --- | --- |
| `app.tsx` | `234` | bootstrap SPA | Mengimpor font Atkinson Hyperlegible, `app.css`, dan `./i18n`; mengatur animasi transisi sweep antar halaman publik (otomatis mati saat `prefers-reduced-motion` atau `data-a11y-motion="paused"`); me-mount Inertia di dalam `AppErrorBoundary`; memasang `installGlobalFormExaggeration()`; membuat root terpisah untuk `LiveErrorOverlay`, `AccessibilityWidget`, dan `SplashScreen`; serta mendaftarkan Service Worker `/sw.js`. |
| `layouts/AppShell.tsx` | `435` | `AppShell`, `SharedPageProps`, `NavKey` | Kerangka ruang kerja setelah login: sidebar 2 grup (`Operasional`: Dashboard, Ingest, Agent, Approvals; `Kepatuhan`: Analytics, Audit, Security), pengubah peran Sandbox, tombol reset 450 pesanan, lonceng pratinjau gerbang HITL, pengalih bahasa, laci navigasi mobile, dan banner toast. |
| `hooks/useScrollMotion.ts` | `287` | `usePrefersReducedMotion`, `useInViewReveal`, `useScrollScrub`, kurva easing | Hook animasi berbasis IntersectionObserver dan progres scroll yang menghormati pengaturan `prefers-reduced-motion` serta tombol hentikan animasi. |
| `lib/formExaggerate.ts` | `169` | `pulseElement`, `exaggerateFields`, `installGlobalFormExaggeration` | Memberikan umpan balik guncangan terukur dan fokus otomatis saat input HTML tidak valid atau server mengembalikan error validasi form. |
| `lib/ocrClient.ts` | `107` | `scanDocumentWithFallback` | Mengunggah gambar ke `POST /ingest/ocr/scan`; jika server mengembalikan `fallback_local_ocr: true`, otomatis memuat `tesseract.js` (`ind+eng`) secara dinamis di browser lalu mengirim teks hasil baca ke `POST /ingest/ocr/verify-text`. |
| `lib/speechReader.ts` | `299` | `STUDIO_VOICES`, `fetchTtsAudioBlob`, `collectMainReadableQueue`, `pickVoiceForLang`, highlight baca | Mengelola antrean pembacaan elemen halaman utama, pemotongan kalimat, pemanggilan audio WAV `/api/tts` untuk 4 profil suara (`Kore`, `Aoede`, `Charon`, `Puck`), pemilihan suara Web Speech API sesuai bahasa, dan sorotan elemen yang sedang dibacakan. |
| `lib/midtransSnap.ts` | `244` | loader & helper Snap | Memuat script Midtrans Snap dan membuka dialog pembayaran dari `/billing`. |
| `lib/systemHealth.ts` | `118` | `probeSystemStatus`, `parseRetryAfterSeconds` | Menjalankan probe `fetch('/api/system-status')` dengan `AbortController` timeout untuk mendeteksi status perangkat offline, server mati, MySQL terputus, atau layanan pulih. |
| `data/nusawacheSample.ts` & `nusawacheStatic.ts` | `236` & `375` | Konstanta pratinjau interaktif | Menyediakan data contoh sintetis yang dipakai oleh pratinjau interaktif di halaman publik (`HeroSandboxPreview`, `Features`, `Login`) tanpa memanggil database pengguna lain. |

### C. Komponen UI (`resources/js/components/`, 28 file)

Selain 17 komponen inti di bawah, PR #2/#3 menambahkan 11 komponen UI dan SaaS/Super Admin: `ActionMenu.tsx`, `DataTable.tsx`, `FeatureGate.tsx`, `IconTabs.tsx`, `Modal.tsx`, `PageHeader.tsx`, `Pagination.tsx`, `SaasPricingSection.tsx`, `StatCard.tsx`, `StatusBadge.tsx`, dan `SuperAdminSubnav.tsx`.

| File | Baris | Peran komponen |
| --- | ---: | --- |
| `AccessibilityWidget.tsx` | `1286` | Panel mengambang 14 pengaturan aksesibilitas dan kontrol penuh TTS Studio (otomatis berpindah ke kanan bawah di halaman ruang kerja termasuk `/security` agar tidak menutupi profil akun di sidebar kiri bawah). |
| `AppErrorBoundary.tsx` | `46` | React Error Boundary tingkat aplikasi yang menangkap crash render client dan menampilkan `ErrorView` berkode `client_crash`. |
| `CountUpNumber.tsx` | `131` | Animasi hitung angka metrik menggunakan `requestAnimationFrame` 60fps yang langsung menampilkan nilai akhir saat mode kurangi animasi aktif. |
| `CredixCtaBanner.tsx` | `89` | Seksi ajakan bertindak di bagian bawah halaman publik menuju ruang kerja atau halaman kontak. |
| `CredixFooter.tsx` | `162` | Footer halaman publik dengan tautan navigasi nyata, tagline, dan ringkasan kepatuhan. |
| `CredixNavbar.tsx` | `195` | Navbar `70px` halaman publik (`#FAF8F3`) berisi `NusawacheLogo`, 5 tautan publik, `LanguageSwitcher`, tombol masuk/dashboard, dan drawer mobile. |
| `ErrorView.tsx` | `860` | Tampilan error terpadu untuk 18 kondisi HTTP/jaringan lengkap dengan navbar bergaya landing page, kartu Status Sistem Langsung, hitungan mundur retry, dan rincian teknis. |
| `FaqStackingCards.tsx` | `362` | Komponen daftar dan kartu akordeon FAQ dengan paginasi (`10` pertanyaan per halaman). |
| `FormError.tsx` | `33` | Pesan kesalahan field form dengan atribut `role="alert"` dan pemicu animasi perhatian saat pesan error berubah. |
| `HeroSandboxPreview.tsx` | `683` | Simulasi ruang kerja interaktif di halaman beranda publik agar pengunjung dapat mencoba alur 3 gerbang HITL sebelum login. |
| `LanguageSwitcher.tsx` | `181` | Dropdown pemilih 8 bahasa yang memanggil `switchLanguage()` dan memperbarui atribut `lang` serta `dir` (`ltr`/`rtl`). |
| `LiveErrorOverlay.tsx` | `136` | Overlay layar penuh yang muncul otomatis saat browser kehilangan jaringan atau server gagal dihubungi pada navigasi Inertia. |
| `NusawacheLogo.tsx` | `62` | Komponen identitas visual logo perisai elang Nusawache beserta tipografi merek dan opsi tagline. |
| `PreviewSkeletons.tsx` | `153` | Kerangka loading terstruktur saat bagian pratinjau atau bundle bahasa sedang dimuat. |
| `RotatingWord.tsx` | `220` | Animasi pergantian kata kunci terjadwal pada headline (mendukung jeda otomatis saat `pauseMotion` aktif dan penyelarasan jeda antarbaris). |
| `SplashScreen.tsx` | `226` | Layar pembuka animasi letter-stagger dengan logo, tagline terlokalisasi sesuai `INITIAL_LOCALE`, serta pintasan lewati menggunakan klik atau tombol `Esc`. |
| `SpringSlider.tsx` | `297` | Slider interaktif berfisika pegas untuk simulasi parameter dan perbandingan visual di halaman publik. |

### D. Modul Internasionalisasi (`resources/js/i18n/`, 19 file)

- `index.ts` (`133` baris): daftar `SUPPORTED_LANGUAGES` (`id`, `en`, `zh`, `hi`, `es`, `fr`, `ar`, `pt`), pembacaan `INITIAL_LOCALE` sebelum inisialisasi i18next, lazy-loader `LOCALE_LOADERS` untuk 7 bahasa selain Indonesia, dan sinkronisasi `document.documentElement.dir`.
- `locales/id.ts` (`463` baris, sumber `TranslationSchema`) beserta `en.ts` (`444`), `es.ts` (`435`), `fr.ts` (`435`), `pt.ts` (`434`), `hi.ts` (`432`), `ar.ts` (`431`), dan `zh.ts` (`429`): kamus teks lengkap seluruh antarmuka publik dan ruang kerja.
- `contactFaqs.ts` (`34` baris) dan `faqs/{id,en,zh,hi,es,fr,ar,pt}.ts` (masing-masing `124` baris): lazy-loader dan isi `30` pertanyaan jawab spesifik produk dalam 8 bahasa.
- `errorCopy.ts` (`1072` baris): kamus 8 bahasa untuk `18` jenis error (`400` sampai `504`, `offline`, `server_down`, `timeout`, `client_crash`) serta label kartu diagnostik live.

### E. Halaman Inertia React (`resources/js/pages/`, 27 file)

| File halaman | Baris | Route utama |
| --- | ---: | --- |
| `Pricing.tsx` | - | `GET /pricing` |
| `Blog/Show.tsx` | - | `GET /blog/{slug}` |
| `Auth/AdminLogin.tsx` | - | `GET /admin/login` |
| `Billing/Index.tsx` | - | `GET /billing` |
| `SuperAdmin/{Index,Users,Rbac,Audits}.tsx` | - | `GET /admin`, `/admin/{users,rbac,audits}` |
| `Maintenance.tsx` | - | Halaman pemeliharaan HTTP `503` |
| `Landing.tsx` | `1688` | `GET /` |
| `Features.tsx` | `1258` | `GET /features` |
| `About.tsx` | `759` | `GET /about` |
| `Blog.tsx` | `432` | `GET /blog` |
| `Contact.tsx` | `383` | `GET /contact` |
| `Auth/Login.tsx` | `500` | `GET /login` |
| `Auth/Register.tsx` | `373` | `GET /register` |
| `Auth/ForgotPassword.tsx` | `98` | `GET /forgot-password` |
| `Auth/ResetPassword.tsx` | `152` | `GET /reset-password/{token}` |
| `Auth/TwoFactorChallenge.tsx` | `119` | `GET /two-factor-challenge` |
| `Dashboard.tsx` | `572` | `GET /dashboard` |
| `Ingest/Index.tsx` | `1922` | `GET /ingest` |
| `Agent/Index.tsx` | `618` | `GET /agent` |
| `Approvals/Index.tsx` | `1332` | `GET /approvals` |
| `Analytics/Index.tsx` | `1294` | `GET /analytics` |
| `Audit/Index.tsx` | `709` | `GET /audit` |
| `Security/Index.tsx` | `591` | `GET /security` |
| `Error.tsx` | `31` | Halaman error Inertia (`HandleInertiaRequests::error_page`) |

### F. Webroot Publik (`public/`) dan Penyimpanan Runtime (`storage/`)

- `public/sw.js` (`87` baris): Service Worker dengan cache `nw-offline-fallback-v6` yang mem-precache `/offline.html` dan `/images/brand/nusawache-icon-256.png`, menghapus cache versi lama saat `activate`, menyajikan ikon logo precache saat offline, dan menyajikan halaman offline ketika navigasi HTML gagal karena jaringan/server mati.
- `public/offline.html` (`1205` baris): halaman pemulihan mandiri 8 bahasa dengan navbar identik landing page, polling `/api/system-status`, opsi muat ulang otomatis saat pulih, dan emblem yang berubah hijau ketika server kembali merespons HTTP `200`.
- `public/robots.txt`, `public/apple-touch-icon.png`, `public/site.webmanifest`, `public/favicon.ico`, `public/favicon.png`.
- `public/images/brand/` (`4` file PNG): `nusawache-emblem-512.png`, `nusawache-icon-192.png`, `nusawache-icon-256.png`, `nusawache-icon-512.png` (file master `1518x1518` disimpan di `docs/brand/nusawache-logo.png`).
- `public/images/credix/` (`13` file JPG + `13` file WebP): fotografi dokumentasi operasional gudang, timbangan, pengemasan, kurir COD, dan rekonsiliasi UMKM.
- Arsip dokumen tambahan di `docs/`: `KawalCair-Spesifikasi-Formal-Lengkap.pdf` dan `prototypes/index.html` (tidak dipakai runtime).
- `public/images/evidence/` (`3` file SVG): `shp-8841.svg`, `tik-3092.svg`, `tkp-1174.svg` untuk dataset Judge Sandbox dan uji cepat `svg_direct_ocr`.
- `public/images/og/` (`14` file PNG `1200x630`): `home.png`, `features.png`, `about.png`, `blog.png`, `contact.png`, `login.png`, `register.png`, `dashboard.png`, `ingest.png`, `agent.png`, `approvals.png`, `analytics.png`, `audit.png`, dan `default.png`.
- `storage/app/nusawache/`: direktori penyimpanan runtime lokal yang terbagi menjadi `evidence/` (bukti foto unggahan pengguna), `packs/` (berkas PDF banding, PDF Surat PMK 37/2025, dan CSV Coretax), `samples/` (`Contoh_Mutasi_Settlement_Nusawache.csv` serta contoh e-Bupot saat diunduh), dan `tts/` (cache file audio `.wav` hasil sintesis Gemini TTS).
