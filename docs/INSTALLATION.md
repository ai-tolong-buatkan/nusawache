# Indeks Panduan Instalasi Lintas Platform

<p>
  <a href="INSTALLATION_WINDOWS.md"><img src="https://img.shields.io/badge/Windows-Laragon%20%26%20Winget-0067B8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cGF0aCBmaWxsPSIjRkZGRkZGIiBkPSJNNjcuMzI4IDY3LjMzMWg2MC42NjlWMTI4SDY3LjMyOHptLTY3LjMyNSAwaDYwLjY2OVYxMjhILjAwM3pNNjcuMzI4IDBoNjAuNjY5djYwLjY2OUg2Ny4zMjh6TS4wMDMgMGg2MC42Njl2NjAuNjY5SC4wMDN6Ii8%2BPC9zdmc%2B" alt="Windows" /></a>
  <a href="INSTALLATION_MACOS.md"><img src="https://img.shields.io/badge/macOS-Homebrew-9A5B13?style=flat-square&amp;labelColor=1F3D2B&amp;logo=homebrew&amp;logoColor=FBB040" alt="macOS Homebrew" /></a>
  <a href="INSTALLATION_LINUX.md"><img src="https://img.shields.io/badge/Linux-Ubuntu%20%7C%20Debian%20%7C%20Fedora-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=linux&amp;logoColor=white" alt="Linux" /></a>
  <a href="INSTALLATION_DOCKER.md"><img src="https://img.shields.io/badge/Docker-Compose%20v2-0369A1?style=flat-square&amp;labelColor=1F3D2B&amp;logo=docker&amp;logoColor=white" alt="Docker Compose" /></a>
</p>

Dokumen ini menjadi pintu masuk seluruh panduan instalasi Nusawache berdasarkan sistem operasi dan metode deployment, dilengkapi referensi perintah CLI, pemeriksaan pascainstalasi, prosedur pembaruan, backup, dan troubleshooting umum.

## 1. Pilih panduan sesuai lingkungan Anda

| Lingkungan | Dokumen khusus | Cakupan utama |
| --- | --- | --- |
| Windows 10 / 11 | [INSTALLATION_WINDOWS.md](INSTALLATION_WINDOWS.md) | Laragon (direkomendasikan), instalasi manual via Winget + MySQL Community + Visual Studio Build Tools C++, contoh virtual host reverse proxy Laragon, sintaks PowerShell 5.1, backup `.zip`, dan troubleshooting Windows |
| macOS (`arm64` & `x86_64`) | [INSTALLATION_MACOS.md](INSTALLATION_MACOS.md) | Homebrew, Xcode Command Line Tools, konfigurasi `openssl-sys` dan konsistensi Apple Silicon `/opt/homebrew`, `brew services`, backup `.tar.gz`, dan troubleshooting macOS |
| Linux (Ubuntu, Debian, Fedora/RHEL) | [INSTALLATION_LINUX.md](INSTALLATION_LINUX.md) | Paket kompilasi C/OpenSSL, user MySQL terpisah, `chmod 600 .env`, deploy produksi dengan unit `systemd`, contoh reverse proxy Caddy dan Nginx (`proxy_buffering off` untuk SSE), firewall `ufw`, dan backup harian |
| Docker & Docker Compose | [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md) | Mode hibrida (`compose.db.yaml` MySQL 8.4 + Redis 7), `.dockerignore`, multi-stage `Dockerfile` 3 tahap (`node:24-alpine` -> `rust:1.99-bookworm` -> `debian:bookworm-slim`), `compose.full.yaml` dengan healthcheck & named volume, dan operasi backup container |

---

## 2. Prasyarat umum seluruh platform

| Komponen | Versi yang dibutuhkan | Acuan file pembuatan |
| --- | --- | --- |
| <img src="https://cdn.simpleicons.org/git/F05032" alt="Git" width="16" height="16" /> Git | Versi stabil terbaru | Clone repositori |
| <img src="https://cdn.simpleicons.org/rust/CE412B" alt="Rust" width="16" height="16" /> Rust (`rustup` + `cargo`) | Edition `2024`, `rust-version = "1.99"` | `Cargo.toml` dan `build.rs` |
| <img src="https://cdn.simpleicons.org/nodedotjs/339933" alt="Node.js" width="16" height="16" /> Node.js dan npm | `^22.18.0`, `^24.11.0`, atau `>=26.0.0` | `package.json` (`engines.node`) dan `vite.config.ts` |
| <img src="https://cdn.simpleicons.org/mysql/4479A1" alt="MySQL" width="16" height="16" /> MySQL | `8.0` atau `8.4` (`utf8mb4_unicode_ci`) | `src/config/database.rs` dan `22` migrasi di `database/migrations/` |
| <img src="https://cdn.simpleicons.org/redis/DC382D" alt="Redis" width="16" height="16" /> Redis (opsional) | `7.x` | Hanya diperlukan bila driver `CACHE_STORE`, `QUEUE_CONNECTION`, atau `SESSION_DRIVER` diganti dari `database` ke `redis` |

Untuk penjelasan fungsi setiap file konfigurasi build (`Cargo.toml`, `build.rs`, `vite.config.ts`, `tsconfig.json`, `.npmrc`, `rustfmt.toml`), buka [CODEBASE_AND_BUILD_FILES.md](CODEBASE_AND_BUILD_FILES.md).

---

## 3. Referensi lengkap skrip npm dan perintah Cargo

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan `dev:server`, `dev:queue`, dan `dev:vite` sekaligus memakai `concurrently` |
| `npm run dev:server` | Menjalankan `nodemon` yang memantau `src`, `database/migrations`, `database/schema`, `Cargo.toml`, `Cargo.lock`, dan `.env` lalu me-restart `cargo run` |
| `npm run dev:queue` | Menjalankan `cargo run --quiet -- queue:work` melalui `nodemon` |
| `npm run dev:vite` | Menjalankan server HMR Vite Plus (`vp dev`) pada `localhost` |
| `npm run build` | Mem-bundle aset produksi ke `public/build/` (`vp build`) |
| `npm run build:ssr` | Mem-bundle aset client beserta bundle SSR `bootstrap/ssr/app.js` (hanya bila `INERTIA_SSR=true`) |
| `npm run ssr` | Menjalankan server Node SSR `bootstrap/ssr/app.js` |
| `npm run types:check` | Pemeriksaan tipe TypeScript strict tanpa menghasilkan file (`tsc --noEmit`) |
| `npm run check` / `npm run check:fix` | Menjalankan linter dan formatter `vite-plus` (`vp check` / `vp check --fix`) |
| `cargo run -- key:generate` | Mengisi `APP_KEY=base64:...` di `.env` untuk enkripsi sesi dan rahasia 2FA |
| `cargo run -- migrate` | Menjalankan seluruh migrasi MySQL yang belum diterapkan |
| `cargo run -- migrate --seed` | Menjalankan migrasi diikuti `database/seeders/mod.rs` (akun demo + 450 pesanan Sandbox) |
| `cargo run -- serve --port 8000` | Menjalankan server web HTTP pada port `8000` |
| `cargo run -- queue:work` | Menjalankan worker antrean pekerjaan background |
| `cargo clippy --all-targets -- -D warnings` | Pemeriksaan statis Rust dengan nol toleransi terhadap warning |
| `cargo test` | Menjalankan 32 pengujian otomatis (menggunakan konfigurasi terisolasi di `src/testing.rs`) |

---

## 4. Pemeriksaan pascainstalasi

Setelah server berjalan di `http://127.0.0.1:8000`, pastikan keempat pemeriksaan berikut berhasil:

1. `GET http://127.0.0.1:8000/up` mengembalikan HTTP `200`.
2. `GET http://127.0.0.1:8000/api/system-status` mengembalikan JSON `{"status":"ok","server":"ok","database":"ok",...}` (menjalankan `SELECT 1` ke MySQL dengan timeout `3` detik dan header `Cache-Control: no-store`).
3. `GET http://127.0.0.1:8000/api/version` mengembalikan nama aplikasi, versi framework, dan `ai_engine_mode` (`gemini_live` bila `GEMINI_API_KEY` terisi, `deterministic_fallback` bila kosong).
4. Buka `/login`, masuk melalui tombol Judge Sandbox (pilih peran `Pemilik`, `Keuangan`, `Gudang`, atau `Akuntan`) atau login dengan akun seeder `keuangan@fesyen-nusantara.id` / `password123`, lalu pastikan `/dashboard` menampilkan 450 pesanan dan 3 gerbang persetujuan berstatus pending.

---

## 5. Pembaruan proyek dan pencadangan data

Urutan aman saat menarik perubahan terbaru dari Git:

```bash
git pull origin main
npm install
npm run build
cargo run -- migrate
cargo test
```

Tiga artefak di luar Git yang wajib dicadangkan secara berkala pada server aktif:

1. Dump database MySQL `ai_tolong_buatkan` (memuat seluruh tabel bisnis, audit log SHA-256, aturan toko, dan pengguna).
2. Direktori `storage/app/nusawache/` (memuat foto bukti unggahan di `evidence/`, berkas PDF banding & CSV Coretax di `packs/`, serta cache audio WAV di `tts/`).
3. Nilai `APP_KEY` dari `.env` (tanpa kunci yang sama, sesi terenkripsi dan `two_factor_secret` TOTP pengguna tidak dapat dibuka kembali).

---

## 6. Troubleshooting lintas platform

| Gejala | Penyebab yang sering terjadi | Solusi |
| --- | --- | --- |
| `failed to connect to MySQL` | Layanan MySQL belum aktif atau `DATABASE_URL` salah kredensial/database | Pastikan MySQL berjalan di port `3306`, database `ai_tolong_buatkan` sudah dibuat, dan karakter khusus pada password sudah di-URL-encode |
| Error enkripsi sesi atau rahasia 2FA | `APP_KEY` di `.env` masih kosong | Jalankan `cargo run -- key:generate` lalu restart server |
| `Resend` membalas HTTP `403` | Pengirim masih `onboarding@resend.dev` saat mengirim ke email selain pemilik akun Resend | Verifikasi domain di Resend dan ganti `MAIL_FROM_ADDRESS` ke alamat domain terverifikasi (lihat [CONFIGURATION_AND_SECURITY.md](CONFIGURATION_AND_SECURITY.md)) |
| Google OAuth `redirect_uri_mismatch` | Callback URL belum didaftarkan di Google Cloud Console | Daftarkan `http://localhost:8000/auth/google/callback` dan `http://127.0.0.1:8000/auth/google/callback` (atau isi `GOOGLE_REDIRECT_URI` di produksi) |
| OCR lokal Tesseract.js gagal mengunduh bahasa | Jaringan memblokir `tessdata.projectnaptha.com` atau `cdn.jsdelivr.net` | Buka akses kedua domain tersebut atau isi `GEMINI_API_KEY` agar OCR memakai Gemini Vision |
| `/offline.html` masih menampilkan aset lama | Cache Service Worker browser | Lakukan hard refresh (`Ctrl+Shift+R` / `Cmd+Shift+R`) atau hapus cache `nw-offline-fallback-*` lewat DevTools (Application, Storage) |
