# Fitur, Arsitektur, RBAC, Data Sandbox, dan Katalog Endpoint

<p>
  <img src="https://img.shields.io/badge/Rust-Deterministik-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/laravel--rust-0.5-B91C1C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=laravel&amp;logoColor=white" alt="laravel-rust" />
  <img src="https://img.shields.io/badge/Google%20Gemini-6%20Core%20Tools-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=googlegemini&amp;logoColor=white" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/Shopee-v2%20HMAC-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=shopee&amp;logoColor=white" alt="Shopee v2" />
  <img src="https://img.shields.io/badge/TikTok%20Shop-202501%20%26%20202309-18181B?style=flat-square&amp;labelColor=1F3D2B&amp;logo=tiktok&amp;logoColor=white" alt="TikTok Shop" />
  <img src="https://img.shields.io/badge/WhatsApp-Konfirmasi%20COD-15803D?style=flat-square&amp;labelColor=1F3D2B&amp;logo=whatsapp&amp;logoColor=white" alt="WhatsApp" />
  <img src="https://img.shields.io/badge/i18next-8%20Bahasa%20%26%20RTL-0F766E?style=flat-square&amp;labelColor=1F3D2B&amp;logo=i18next&amp;logoColor=white" alt="i18next" />
  <img src="https://img.shields.io/badge/Service%20Worker-Offline%20v5-4A551F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=pwa&amp;logoColor=white" alt="Service Worker Offline" />
</p>

Dokumen ini menguraikan cara kerja internal Nusawache berdasarkan kode sumber aktual: arsitektur Neuro-Symbolic dengan 3 gerbang Human-in-the-Loop, matriks izin RBAC bergaya Spatie, cetak biru dataset Judge Sandbox, panduan 27 halaman web, subsistem OCR, failover ongkir, harga pasar SerpApi, billing Midtrans Snap, konsol Super Admin, multibahasa, TTS, penanganan error langsung, katalog route, model, dan migrasi.

---

## 1. Arsitektur Neuro-Symbolic dan 6 Core AI Tools

Nusawache memisahkan perhitungan angka dari narasi bahasa alami. Seluruh kalkulasi selisih payout, DPP PMK 37/2025, PPh 22, batas Rp 500 juta, laba bersih SKU, peta panas COD, dan hash SHA-256 dijalankan oleh kode Rust deterministik (`src/services/forensics.rs` dan `src/services/crypto.rs`). Model Google Gemini melalui `laravel::ai` (`src/ai/agents/nusawache_agent.rs`) hanya memanggil tool deterministik dan menyusun output terstruktur `AuditNarrativeOutput` (`executive_summary`, `orders_audited`, `recommended_actions`, `tax_note`).

Saat menjalankan audit live, `src/actions/agent_orchestrator.rs` merotasi key pool (`GEMINI_API_KEY` lalu key unik dari `GEMINI_API_KEYS`) melintasi daftar model fallback (`GEMINI_MODEL`, `GEMINI_CHEAPEST_MODEL`, `GEMINI_SMARTEST_MODEL`) dengan batas `max_tokens = 450` dan timeout `25` detik per panggilan. Key yang membalas `API_KEY_INVALID`, `401`, atau `403` langsung dilewati untuk percobaan berikutnya. Jika seluruh key tidak tersedia atau gagal, orchestrator otomatis beralih ke mode `deterministic_fallback` sehingga `AgentRun`, `AgentStep`, dan 3 `ApprovalGate` tetap tercipta lengkap.

| Tool | Tier | Fungsi |
| --- | --- | --- |
| `ingest_settlement_files` | Tier 0 (baca) | Menghitung jumlah toko aktif dan baris mutasi milik `owner_id` di MySQL |
| `run_payout_forensics` | Tier 0 (baca/hitung) | Mendeteksi selisih payout di atas `Rp 500` (atau aturan toko), SLA `<= 48` jam, dan menempelkan bukti SHA-256 |
| `audit_pmk37_tax` | Tier 0 (baca/hitung) | Memeriksa DPP valid, PPh 22 `0,5%`, pesanan retur/batal, dan utilisasi batas Rp 500 juta lintas toko |
| `detect_bleeding_skus` | Tier 0 (baca/hitung) | Menghitung margin bersih per SKU, rekomendasi harga aman, dan menerapkan aturan `StoreRule` |
| `dispatch_dispute_pack` | Tier 2 (`#[ai::tool(approve)]`) | Terkunci `approval_token` + `idempotency_key`; menerbitkan PDF banding dan dispatch notifikasi |
| `apply_margin_and_tax` | Tier 2 (`#[ai::tool(approve)]`) | Terkunci `approval_token` + `idempotency_key`; memperbarui harga SKU dan menerbitkan CSV Coretax |

### Alur Adaptive Re-Plan pada 3 gerbang HITL

```mermaid
sequenceDiagram
    participant U as Pemilik atau Admin Keuangan
    participant W as Antarmuka Web (/agent, /approvals)
    participant A as NusawacheAgent dan Orchestrator
    participant D as MySQL, Storage, dan Audit Log

    U->>W: Mulai audit (/agent)
    W->>A: Streaming progres SSE (/agent/runs/{id}/stream)
    A->>D: Tandai gate pending lama sebagai replanned, buat Gate A, Gate B, Gate C baru
    U->>W: Tolak Gate B dengan catatan batas kenaikan harga
    W->>A: Jalankan Adaptive Re-Plan
    A->>D: Revisi proposal Gate B tanpa mengubah status ke approved
    U->>W: Setujui Gate A, Gate B, atau Gate C
    W->>D: Cek RBAC dan idempotency_key (HTTP 409 jika sudah diproses)
    D-->>W: Buat PDF banding / CSV Coretax / Surat PMK 37 + audit log SHA-256
```

Setiap `ApprovalGate` baru otomatis menandai gate `pending` lama dari run sebelumnya menjadi `replanned` agar kotak masuk `/approvals` selalu menampilkan proposal dari audit terbaru.

---

## 2. Matriks RBAC 4 peran (`src/models/user.rs`)

Semua pembatasan dicek ulang di backend Rust, bukan hanya disembunyikan di tampilan React. Akun staf yang diundang menggunakan `team_owner_id` sehingga method `user.owner_id()` mengembalikan ID pemilik workspace.

| Kemampuan | `owner` (Pemilik Toko) | `finance_admin` (Admin Keuangan) | `warehouse_admin` (Admin Gudang) | `accountant` (Akuntan Eksternal) |
| --- | :---: | :---: | :---: | :---: |
| Melihat nominal Rupiah dan laporan | Ya | Ya | Tidak (diredaksi backend) | Ya |
| Impor CSV mutasi, e-Bupot, dan SKU | Ya | Ya | Tidak (`403`) | Tidak (`403`) |
| Unggah foto bukti dan inspeksi retur fisik | Ya | Ya | Ya (`pending_owner`) | Tidak (`403`) |
| Menjalankan OCR resi/nota | Ya | Ya | Ya (tanpa nominal/klaim) | Tidak (`403`) |
| Menjalankan audit otomatis (`/agent`) | Ya | Ya | Tidak (`403`) | Tidak (`403`) |
| Menyetujui Gate A (banding payout dan COD) | Ya | Ya | Tidak (`403`) | Tidak (`403`) |
| Menyetujui Gate B (ubah harga dan blokir COD) | Ya | Ya bila kenaikan `<= 10%` | Tidak (`403`) | Tidak (`403`) |
| Menyetujui Gate C (kunci pajak PMK 37/2025) | Ya | Tidak (`403`) | Tidak (`403`) | Tidak (`403`) |
| Ekspor CSV Coretax dan unduh arsip pajak | Ya | Ya | Tidak (`403`) | Ya (baca/unduh) |
| Kirim alert manual (`/audit/alerts/dispatch`) | Ya | Ya | Tidak (`403`) | Tidak (`403`) |
| Kelola anggota tim dan ubah peran (`/audit/team`) | Ya (`team_owner_id` kosong) | Tidak (`403`) | Tidak (`403`) | Tidak (`403`) |

---

## 3. Cetak biru data sintetis Judge Sandbox (`src/actions/sandbox.rs`)

Tombol Judge Sandbox mengisi dataset sintetis berikut untuk pengguna (atau saat `migrate --seed` dijalankan):

### 3 toko marketplace

| Nama toko | Platform | Kode toko | Biaya admin kontrak |
| --- | --- | --- | --- |
| Fesyen Nusantara Official | `shopee` | `SHP-FN-01` | `6,0%` (`600` bps) |
| Fesyen Nusantara Live | `tiktok` | `TTS-FN-02` | `6,5%` (`650` bps) |
| Fesyen Nusantara Mall | `tokopedia` | `TKP-FN-03` | `5,5%` (`550` bps) |

### 6 SKU (3 merugi/tipis dan 3 sehat)

| Kode SKU | Harga jual | HPP | Kemasan | Target margin |
| --- | --- | --- | --- | --- |
| `Kamis-Batik-M` | `Rp 129.000` | `Rp 96.000` | `Rp 4.000` | `10%` |
| `Tunik-Linen-Cream` | `Rp 158.000` | `Rp 118.000` | `Rp 4.500` | `10%` |
| `Rok-Plisket-Navy` | `Rp 89.000` | `Rp 64.000` | `Rp 3.500` | `10%` |
| `Outer-Tenun-Sage` | `Rp 215.000` | `Rp 128.000` | `Rp 5.000` | `12%` |
| `Pashmina-Ceruty-Bundle` | `Rp 125.000` | `Rp 70.000` | `Rp 3.000` | `12%` |
| `Kemeja-Linen-Putih` | `Rp 175.000` | `Rp 98.000` | `Rp 4.000` | `12%` |

### 450 pesanan dan anomali deterministik

- Indeks `0..59` (`60` pesanan): periode `2026-11` (biaya layanan Shopee `2,0%`).
- Indeks `60..449` (`390` pesanan): periode `2026-12` (biaya layanan Shopee `3,5%`, memicu peringatan Tariff Drift `+1,5%`).
- Indeks `60..73` (`14` pesanan): anomali forensik payout, termasuk 3 pesanan unggulan yang terhubung ke bukti SVG (`#SHP-2612-8841`, `#TIK-2612-3092`, `#TKP-2612-1174`) serta 2 paket hilang (`lost_parcel`, indeks `66` dan `71`).
- Indeks `100..137`: hingga `38` kasus DPP salah (voucher toko `18%` ikut dihitung ke DPP PPh 22 `0,5%`, berlaku hanya untuk pesanan berstatus `completed`).
- Indeks `138..141` (`4` pesanan): potongan PPh 22 pada pesanan `returned_cod` yang belum dikembalikan.
- Sebaran provinsi COD memakai bobot `Jabodetabek` (`28`), `Jawa Barat` (`24`), `Jawa Timur` (`18`), `Kalimantan Timur` (`10`), `Sulawesi Selatan` (`10`), dan `Sumatera Utara` (`10`).
- Data operasional pendukung: `3` bukti SVG di `public/images/evidence/`, `1` inspeksi retur fisik `pending_owner` (`#TIK-2612-3092`), `2` biaya operasional (kemasan `Rp 1.450.000` disetujui, Meta Ads `Rp 2.200.000` pending), `1` `StoreRule` aktif (`min_claim_amount_idr = 500`), dan `1` screening COD risiko tinggi (`#SHP-COD-9921`, `Rp 387.000` ke Sumatera Utara).

---

## 4. Panduan 27 halaman antarmuka

- Halaman publik (`Landing`, `Pricing`, `Features`, `About`, `Blog`, `Blog/Show`, `Contact`) menyajikan penjelasan masalah seller, katalog paket SaaS `Free`/`Plus`/`Pro`, demo pratinjau sandbox, profil tim, artikel panduan operasional beserta halaman detail (`/blog/{slug}`), form kontak (`POST /contact`), `GET /sitemap.xml`, dan `30` FAQ berhalaman (`10` item per halaman) dalam 8 bahasa.
- Halaman autentikasi (`Auth/Login`, `Auth/AdminLogin`, `Auth/Register`, `Auth/ForgotPassword`, `Auth/ResetPassword`, `Auth/TwoFactorChallenge`) menangani login email/password, portal login Super Admin, tombol Judge Sandbox dengan pilihan peran, login Google OAuth, reset kata sandi token SHA-256, dan verifikasi kode 2FA TOTP atau recovery code.
- `Dashboard` merangkum potensi pemulihan kas, kas yang sudah benar-benar cair (`recovered`), status batas PMK 37/2025 gabungan lintas toko, pratinjau 3 gerbang pending, dan peringatan SLA mendesak.
- `Ingest/Index` memuat form unggah CSV mutasi dan e-Bupot (maksimal `10 MB`) dengan opsi pemetaan kolom manual, katalog SKU, unggah bukti packing SHA-256 (maksimal `5 MB`), OCR 3 tahap resi/timbangan, form inspeksi retur fisik COD, serta panel uji cek ongkir failover, lacak resi, dan kontrak HMAC-SHA256.
- `Agent/Index` menjalankan audit toko otomatis (opsional filter platform/periode), menampilkan log langkah secara langsung lewat SSE (`/agent/runs/{id}/stream`), serta menandai apakah run berjalan di `gemini_live` atau `deterministic_fallback`.
- `Approvals/Index` menampung 3 gerbang HITL (Gate A, Gate B, Gate C) dengan editor nilai proposal, penolakan disertai catatan (Adaptive Re-Plan), persetujuan retur fisik/biaya operasional/promo bundling, dan pengelolaan `StoreRule` (`max_price_increase_pct`, `sku_price_lock`, `min_claim_amount_idr`, `owner_replan_note`).
- `Analytics/Index` menampilkan margin bersih per SKU, rekomendasi harga aman, pembanding harga pasar Google Shopping opsional via SerpApi (`POST /analytics/market-price`, cache `24` jam), peta panas retur COD per provinsi, peringatan Tariff Drift, laba rugi per kanal, nota biaya operasional, simulasi promo bundling, dan screening risiko COD pra-kirim.
- `Audit/Index` menyimpan arsip PDF banding, PDF Surat PMK 37/2025, dan CSV Coretax beserta hash SHA-256, pelacakan status klaim, pengiriman alert manual (Telegram/webhook/Resend), audit log append-only (128 entri terbaru), dan manajemen anggota tim.
- `Security/Index` menampilkan status verifikasi email (cooldown `60` detik), pengelolaan 2FA TOTP (QR dibuat lokal via `qrcode`), regenerasi 8 kode pemulihan, dan status perlindungan login.
- `Billing/Index` menampilkan paket aktif (`Free`/`Plus`/`Pro`), checkout Midtrans Snap (`POST /billing/checkout`), sinkronisasi status langganan (`PATCH /billing/subscriptions/{order}`), dan riwayat transaksi.
- Konsol Super Admin (`SuperAdmin/Index`, `SuperAdmin/Users`, `SuperAdmin/Rbac`, `SuperAdmin/Audits`) mengatur mode maintenance `503`, CRUD/status/role/plan/reset/unlock pengguna, matriks permission Spatie & `min_tier`, seed sandbox, serta log keamanan platform.
- `Maintenance` menampilkan halaman HTTP `503` saat mode pemeliharaan aktif (di-bypass oleh Super Admin), sedangkan `Error` merender seluruh kondisi error melalui `ErrorView.tsx` untuk `18` jenis kesalahan.

---

## 5. Subsistem pendukung

### A. OCR 3 tahap (`src/services/ocr.rs` dan `resources/js/lib/ocrClient.ts`)

1. File SVG dibaca langsung (`svg_direct_ocr`) dengan mengekstrak node `<text>` tanpa memakai kuota API eksternal.
2. Gambar raster dikirim ke Gemini Vision (`gemini_vision:<model>`) memakai pool key dengan cooldown `300` detik per kombinasi `(key_idx, model)` saat kena HTTP `429`.
3. Jika API key tidak tersedia atau semua slot penuh/gagal, server mengembalikan `fallback_local_ocr: true`. Browser lalu menjalankan Tesseract.js (`ind+eng`) dan mengirim teks mentah ke `POST /ingest/ocr/verify-text`.

Parser deterministik `parse_indonesian_ocr_text` mengenali:

- Nomor pesanan format `#SHP-...`, `#TIK-...`, `#TTS-...`, `#TKP-...`, Order SN Shopee 14 karakter diawali `25`/`26`/`27`, serta Order ID TikTok Shop 18 digit diawali `57`/`58`.
- Nomor resi AWB (`JP`/`JX`/`JD`, `SPXID`/`IDS`/`TKP`, dan format SiCepat `00...` 12 sampai 16 digit).
- Kurir (`jnt`, `sicepat`, `jne`, `pos`, `anteraja`).
- Berat paket (`kg`, `kilogram`, `g`, `gr`, `gram`) dinormalisasi ke gram (`10` sampai `100.000` gram).
- Kondisi fisik paket (`good_restock`, `damaged_or_swapped`, `lost_in_transit`).
- Nominal Rupiah (memprioritaskan baris `total`, `jumlah`, `tagihan`, `bayar`, `tunai`), periode (`YYYY-MM` atau `DD/MM/YYYY`), vendor, dan kategori biaya (`packaging`, `external_ads`, `payroll`, `utilities`, `other`).

### B. Failover ongkir, tracking resi, dan kontrak marketplace (`src/services/connectors.rs`)

- Cek ongkir (cache `24` jam, key `nw:ongkir:<sha256>`): `RajaOngkir by Komerce` -> `BinderByte` -> `Biteship`.
- Lacak resi (cache `15` menit, key `nw:track:<sha256>`): `Biteship` -> `BinderByte`.
- Opsi `bypass_cache` tersedia untuk pengujian langsung pada form konektor.
- Simulator kontrak resmi bertanda tangan HMAC-SHA256 selalu aktif untuk pengujian developer dan menolak tanda tangan salah dengan HTTP `401`. Detail rumus signature dan payload ada di [FORMULAS_AND_DATA_FORMATS.md](FORMULAS_AND_DATA_FORMATS.md).

### C. Internasionalisasi 8 bahasa, aksesibilitas 14 preferensi, dan TTS Studio

Delapan locale (`resources/js/i18n/index.ts`): `id` (utama, dimuat awal), `en` (utama), `zh`, `hi`, `es`, `fr`, `ar` (`dir="rtl"` penuh), dan `pt`. Semua locale non-ID dimuat lazy-load agar bundle awal tetap kecil. Preferensi bahasa disimpan di `localStorage` (`nusawache_lang`) dan dipakai ulang oleh `SplashScreen` saat refresh halaman.

`AccessibilityWidget.tsx` menyimpan `14` preferensi di `localStorage` (`nusawache-a11y-prefs`): `textScale` (`90`, `100`, `112`, `125`, `140`, `155`), `dyslexiaFont` (Atkinson Hyperlegible), `textSpacing`, `alignLeft`, `colorMode` (`default`, `high-contrast`, `grayscale`, `warm`), `highlightLinks`, `largeCursor`, `readingGuide`, `readingMask`, `pauseMotion`, `hideImages`, `speechRate` (`0.85`, `1`, `1.2`, `1.4`), `voiceId` (`Kore`, `Aoede`, `Charon`, `Puck`), dan `voiceLang` (`auto` atau salah satu dari 8 locale).

Endpoint `POST /api/tts` (`src/http/handlers/tts.rs`) membatasi teks maksimal `600` karakter, memakai rantai model `gemini-3.8-flash-lite-tts` -> `gemini-3.8-flash-tts` -> `gemini-3.1-flash-tts-preview` -> `gemini-2.5-flash-preview-tts`, menyimpan cache WAV lintas key dan model di `storage/app/nusawache/tts/` (prefix hash `nw-tts-v3|`), serta mengatur cooldown HTTP `429` dinamis dari `retryDelay` (minimum `60` detik, default `900` detik, maksimum `3600` detik). Jika server TTS gagal, frontend jatuh ke Web Speech API browser.

### D. Live error handling dan mode offline

`resources/js/i18n/errorCopy.ts` memuat terjemahan 8 bahasa untuk `18` `ErrorKind`: `400`, `401`, `403`, `404`, `405`, `408`, `413`, `419`, `422`, `429`, `500`, `502`, `503`, `504`, `offline`, `server_down`, `timeout`, dan `client_crash`. Komponen `AppErrorBoundary.tsx`, `LiveErrorOverlay.tsx`, dan `ErrorView.tsx` memeriksa kesehatan langsung lewat `GET /api/system-status`.

Halaman statis `resources/views/errors/4xx.html`, `resources/views/errors/5xx.html`, dan `public/offline.html` memakai navbar yang sama dengan landing page. Service Worker (`public/sw.js`, cache `nw-offline-fallback-v6`) melakukan precache `/offline.html` dan `/images/brand/nusawache-icon-256.png` lalu menyajikan keduanya saat offline atau server mati. Ketika koneksi pulih dan server kembali menjawab `200`, emblem `/offline.html` berubah hijau dengan tanda centang.

---

## 6. Katalog lengkap endpoint

### Web routes (`src/routes/web.rs`)

| Method dan path | Handler | Middleware | Fungsi |
| --- | --- | --- | --- |
| `GET /sitemap.xml`, `GET /`, `/features`, `/pricing`, `/about`, `/blog`, `/blog/{slug}`, `/contact` | `sitemap::show`, `landing::*`, `blog::*` | `web` | Sitemap XML & halaman publik |
| `POST /contact` | `landing::submit_contact` | `web` | Kirim form kontak |
| `POST /sandbox/enter` | `sandbox::enter` | `web` | Masuk Judge Sandbox 450 pesanan |
| `GET /email/verify/{token}` | `security::verify_email` | `web` | Konsumsi token verifikasi email sekali pakai |
| `GET/POST /login`, `GET/POST /admin/login`, `GET/POST /register` | `auth::*`, `super_admin::*` | `RedirectIfAuthenticated` | Login UMKM, portal Super Admin, dan registrasi dengan throttle |
| `GET/POST /two-factor-challenge`, `POST /two-factor-challenge/cancel` | `security::*` | `RedirectIfAuthenticated` | Verifikasi TOTP atau recovery code saat login |
| `GET/POST /forgot-password`, `GET /reset-password/{token}`, `POST /reset-password` | `security::*` | `RedirectIfAuthenticated` | Alur lupa/reset kata sandi SHA-256 |
| `GET /auth/{provider}/redirect`, `/auth/{provider}/callback` | `social::*` | `RedirectIfAuthenticated` | Google OAuth 2.0 (mendukung gerbang 2FA) |
| `POST /logout` | `auth::logout` | `Authenticate` | Keluar sesi |
| `POST /sandbox/reset`, `PATCH /sandbox/role` | `sandbox::*` | `Authenticate` | Reset 450 pesanan atau ganti peran Sandbox |
| `GET /dashboard` | `dashboard::show` | `Authenticate` | Ringkasan KPI, tugas, dan batas PMK 37/2025 |
| `GET /ingest` | `ingest::index` | `Authenticate` | Workspace impor, bukti, OCR, dan konektor |
| `POST /ingest/csv`, `/ingest/bupot`, `/ingest/skus`, `/ingest/evidence` | `ingest::*` | `Authenticate` | Unggah CSV, e-Bupot, SKU, dan bukti SHA-256 |
| `GET /ingest/evidence/{id}/file`, `/ingest/samples/{kind}` | `ingest::*` | `Authenticate` | Unduh bukti atau contoh CSV (`settlement`/`bupot`) |
| `POST /ingest/connectors/{check-ongkir,check-tracking,test-contract}` | `sandbox_api::*` | `Authenticate` | Cek ongkir failover, tracking, dan uji kontrak HMAC |
| `POST /ingest/ocr/{scan,verify-text}`, `POST /ingest/returns` | `operations::*` | `Authenticate` | OCR 3 tahap dan inspeksi retur fisik COD |
| `GET /agent`, `POST /agent/runs`, `GET /agent/runs/{id}/stream` | `agent::*` | `Authenticate` | Jalankan audit otomatis dan streaming SSE |
| `GET /approvals`, `POST /approvals/{id}/decide` | `approvals::*` | `Authenticate` | Keputusan Gate A/B/C dan Adaptive Re-Plan |
| `POST /approvals/{returns,expenses,promos}/{id}/decide` | `operations::*` | `Authenticate` | Keputusan atas retur fisik, biaya, dan promo |
| `POST /approvals/rules`, `POST /approvals/rules/{id}/toggle` | `operations::*` | `Authenticate` | Tambah atau aktif/nonaktifkan `StoreRule` |
| `GET /analytics` | `analytics::index` | `Authenticate` | Margin SKU, heatmap COD, tariff drift, P&L kanal |
| `POST /analytics/{expenses,promos,cod-reviews}`, `POST /analytics/cod-reviews/{id}/decide` | `operations::*` | `Authenticate` | Nota biaya, simulasi promo, dan screening COD |
| `POST /analytics/market-price` | `market::check` | `Authenticate` + `require_permission` | Pembanding harga pasar SerpApi (cache `24` jam, `15`/menit) |
| `GET /billing`, `POST /billing/checkout`, `PATCH /billing/subscriptions/{order}` | `billing::*` | `Authenticate` | Langganan Free/Plus/Pro via Midtrans Snap |
| `GET /admin`, `/admin/{users,rbac,audits}` (+ CRUD/role/plan/status/unlock/permission/tier/maintenance/seed) | `super_admin::*` | `require_super_admin` + `require_permission` | Konsol platform Super Admin, RBAC Spatie, dan mode maintenance `503` |
| `GET /audit`, `GET /audit/packs/{id}/download`, `PATCH /audit/packs/{id}/status` | `audit::*` | `Authenticate` | Arsip PDF/CSV, audit log, dan pelacakan klaim |
| `POST /audit/alerts/dispatch` | `audit::dispatch_alerts` | `Authenticate` | Dispatch peringatan dini SLA/pajak |
| `POST /audit/team`, `PATCH /audit/team/{id}/role`, `DELETE /audit/team/{id}` | `operations::*` | `Authenticate` | Tambah, ubah peran, dan hapus staf workspace |
| `GET /security` | `security::show` | `Authenticate` | Panel verifikasi email dan pengelolaan 2FA |
| `POST /security/email/resend` | `security::resend_verification` | `Authenticate` | Kirim ulang verifikasi email (cooldown `60` dtk) |
| `POST /security/2fa/{enable,cancel,confirm,recovery-codes,disable}` | `security::*` | `Authenticate` | Siklus hidup 2FA TOTP dan recovery code |

### API routes (`src/routes/api.rs`)

| Method dan path | Handler | Fungsi |
| --- | --- | --- |
| `GET /up` | Health framework | Health check ringan server |
| `GET /api/system-status` | `system::status` | Probe live server dan MySQL (`SELECT 1`, `no-store`) |
| `GET /api/version` | Inline closure | Versi Laravel for Rust dan `ai_engine_mode` |
| `POST /api/tts` | `tts::synthesize` | Sintesis suara WAV Gemini TTS dengan cache lokal |
| `POST /api/midtrans/notification` | `midtrans_notifications::store` | Webhook Midtrans (verifikasi signature SHA-512 & update langganan) |
| `GET /api/sandbox/shopee/v2/payment/get_escrow_detail` | `sandbox_api::mock_shopee_escrow` | Mock kontrak Shopee v2 (wajib HMAC-SHA256) |
| `GET /api/sandbox/tiktok/finance/202501/statements/{statement_id}/statement_transactions` | `sandbox_api::mock_tiktok_finance` | Mock kontrak TikTok/Tokopedia Finance (wajib HMAC-SHA256) |
| `POST /api/sandbox/tiktok/return_refund/202309/returns/search` | `sandbox_api::mock_tiktok_returns` | Mock kontrak TikTok Returns (wajib HMAC-SHA256) |

---

## 7. Daftar 19 file model (23 struct) dan 31 migrasi

File model di `src/models/` (19 file `.rs` non-`mod.rs`, mengekspor 23 struct model ditambah `UserFactory`):

`agent_run.rs` (`AgentRun`, `AgentStep`), `approval_gate.rs` (`ApprovalGate`), `audit_log.rs` (`AuditLog`), `cod_return_inspection.rs` (`CodReturnInspection`), `cod_risk_review.rs` (`CodRiskReview`), `dispute_pack.rs` (`DisputePack`), `email_verification_token.rs` (`EmailVerificationToken`), `evidence_item.rs` (`EvidenceItem`), `operating_expense.rs` (`OperatingExpense`), `password_reset_token.rs` (`PasswordResetToken`), `promo_proposal.rs` (`PromoProposal`), `rbac.rs` (`Role`, `Permission`, `RoleHasPermission`, `ModelHasRole`), `saas_subscription.rs` (`SaasSubscription`), `settlement_row.rs` (`SettlementRow`), `sku_cost.rs` (`SkuCost`), `store.rs` (`Store`), `store_rule.rs` (`StoreRule`), `tax_bupot_row.rs` (`TaxBupotRow`), dan `user.rs` (`User`, `UserFactory`).

31 migrasi forward-only di `database/migrations/` (rincian setiap kolom, tipe SQL, indeks, unique key, dan ERD tersedia di [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md); penjelasan setiap file `.rs` dan `.tsx` tersedia di [CODEBASE_AND_BUILD_FILES.md](CODEBASE_AND_BUILD_FILES.md)):

1. `0001_01_01_000000_create_users_table.rs`
2. `0001_01_01_000001_create_sessions_table.rs`
3. `0001_01_01_000002_create_cache_table.rs`
4. `0001_01_01_000003_create_jobs_table.rs`
5. `2026_12_25_000001_add_kawalcair_fields_to_users_table.rs`
6. `2026_12_25_000002_create_ai_tables.rs`
7. `2026_12_25_000003_create_stores_table.rs`
8. `2026_12_25_000004_create_sku_costs_table.rs`
9. `2026_12_25_000005_create_settlement_rows_table.rs`
10. `2026_12_25_000006_create_tax_bupot_rows_table.rs`
11. `2026_12_25_000007_create_evidence_vault_table.rs`
12. `2026_12_25_000008_create_agent_runs_table.rs`
13. `2026_12_25_000009_create_agent_steps_table.rs`
14. `2026_12_25_000010_create_approval_gates_table.rs`
15. `2026_12_25_000011_create_dispute_packs_table.rs`
16. `2026_12_25_000012_create_audit_logs_table.rs`
17. `2026_12_25_000013_create_agent_conversation_messages_table.rs`
18. `2026_12_26_000001_add_google_social_login_to_users_table.rs`
19. `2026_12_27_000001_add_claim_tracking_to_dispute_packs.rs`
20. `2026_12_27_000002_create_tier1_and_ocr_hitl_tables.rs`
21. `2026_12_27_000003_create_security_hardening_tables.rs`
22. `2026_12_27_000004_create_password_reset_tokens_table.rs`
23. `2026_12_26_000001_add_security_columns_to_users_table.rs`
24. `2026_12_26_000002_create_roles_table.rs`
25. `2026_12_26_000003_create_permissions_table.rs`
26. `2026_12_26_000004_create_role_has_permissions_table.rs`
27. `2026_12_26_000005_create_model_has_roles_table.rs`
28. `2026_12_27_000005_add_plan_tier_to_users_table.rs`
29. `2026_12_27_000006_create_saas_subscriptions_table.rs`
30. `2026_12_28_000001_backfill_registered_users_free_plan.rs`
31. `2026_12_28_000002_add_min_tier_to_permissions_table.rs`
