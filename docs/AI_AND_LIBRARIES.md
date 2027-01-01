# Deklarasi Penggunaan AI dan Pustaka Pihak Ketiga

<p>
  <img src="https://img.shields.io/badge/Google%20Gemini-AI%20%26%20TTS-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=googlegemini&amp;logoColor=white" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/Rust-Cargo.toml-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/laravel--rust-0.5-B91C1C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=laravel&amp;logoColor=white" alt="laravel-rust" />
  <img src="https://img.shields.io/badge/React-19.3-0E7490?style=flat-square&amp;labelColor=1F3D2B&amp;logo=react&amp;logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/Inertia.js-3.11-6D28D9?style=flat-square&amp;labelColor=1F3D2B&amp;logo=inertia&amp;logoColor=white" alt="Inertia.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4.3.3-0369A1?style=flat-square&amp;labelColor=1F3D2B&amp;logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Vite%20Plus-1.8.0-5B21B6?style=flat-square&amp;labelColor=1F3D2B&amp;logo=vite&amp;logoColor=white" alt="Vite Plus" />
  <img src="https://img.shields.io/badge/i18next-27.2.17-0F766E?style=flat-square&amp;labelColor=1F3D2B&amp;logo=i18next&amp;logoColor=white" alt="i18next" />
  <img src="https://img.shields.io/badge/Phosphor%20Icons-2.1.10-4A551F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=phosphoricons&amp;logoColor=white" alt="Phosphor Icons" />
</p>

Dokumen ini memenuhi kewajiban transparansi penggunaan AI dan pustaka pihak ketiga untuk Tech League 2026 (GDGoC IPB University), cabang Software Development.

## 1. Model dan alat AI

| Model / alat | Peran dalam proyek | Mode cadangan |
| --- | --- | --- |
| Google Gemini API (`gemini-3.5-flash-lite` default, fallback `gemini-3.1-flash-lite`, `gemini-3-flash-preview`) | Pemanggilan 6 core tool melalui `laravel::ai` untuk menyusun narasi audit terstruktur (`AuditNarrativeOutput`) serta OCR Vision gambar resi/timbangan/nota | `deterministic_fallback` untuk audit; `tesseract_browser` (`ind+eng`) untuk OCR |
| Google Gemini TTS (`gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`, `gemini-3.1-flash-tts-preview`, `gemini-2.5-flash-preview-tts`) | Sintesis suara pembacaan layar aksesibilitas (`Kore`, `Aoede`, `Charon`, `Puck`) melalui `POST /api/tts` dengan cache WAV lokal | Web Speech API bawaan browser |
| Google Antigravity (Gemini) | Alat bantu pengembangan untuk riset masalah, peninjauan kode, perancangan antarmuka, dan penyusunan dokumentasi; keputusan arsitektur, validasi rumus, dan pengujian tetap diverifikasi oleh tim | Tidak berlaku saat runtime aplikasi |

## 2. Dependensi backend (Rust, `Cargo.toml`)

| Crate | Versi | Kegunaan |
| --- | --- | --- |
| `laravel-rust` (`database-mysql`, `redis`, `sqs`, `ai`) | `0.5` | Framework HTTP, ORM, migrasi, sesi, OAuth, validasi, Inertia v3, enkripsi `APP_KEY`, HTTP client, cache, dan SDK AI |
| `getrandom` | `0.3` | Sumber angka acak kriptografis OS untuk rahasia TOTP, recovery code, dan token verifikasi/reset |
| `hex` | `0.4` | Encoding hex untuk hash SHA-256, HMAC, dan token |
| `mimalloc` | `0.1` | Allocator memori aplikasi |
| `serde`, `serde_json` | `1` | Serialisasi dan deserialisasi data serta skema JSON tool |
| `sha1` | `0.10` | HMAC-SHA1 murni Rust untuk TOTP RFC 6238 |
| `sha2` | `0.10` | SHA-256 dan HMAC-SHA256 untuk audit trail, bukti packing, token, recovery code, dan kontrak API |
| `thiserror` | `2` | Definisi tipe error terstruktur |
| `tokio` (`fs`, `io-util`, `macros`) | `1` | Runtime asinkron dan operasi file lokal |
| `tracing` | `0.1` | Logging terstruktur |

## 3. Dependensi frontend (`package.json`)

### Dependencies

| Paket | Versi | Kegunaan |
| --- | --- | --- |
| `react`, `react-dom` | `^19.3.0` | Antarmuka web berbasis komponen |
| `@inertiajs/react`, `@inertiajs/vite` | `^3.11.0` | Integrasi SPA Inertia v3 antara Rust dan React |
| `tailwindcss`, `@tailwindcss/vite` | `^4.3.3` | Utilitas CSS dan sistem desain responsif |
| `@phosphor-icons/react` | `^2.1.10` | Ikon antarmuka duotone pada halaman autentikasi, keamanan, dan error |
| `@fontsource/atkinson-hyperlegible` | `^6.0.0` | Font mode ramah disleksia pada widget aksesibilitas |
| `i18next` | `^27.2.17` | Inti terjemahan dinamis 8 bahasa |
| `react-i18next` | `^18.0.5` | Binding hook React untuk i18next |
| `i18next-browser-languagedetector` | `^8.3.2` | Deteksi bahasa awal dari `localStorage` dan browser |
| `qrcode`, `@types/qrcode` | `^1.5.4`, `^1.5.6` | Render QR code `otpauth://` 2FA TOTP secara lokal di browser |
| `tesseract.js` | `^7.0.0` | OCR lokal fallback (`ind+eng`) di browser |
| `typescript` | `^5.9.3` | Pemeriksaan tipe statis |
| `@types/react`, `@types/react-dom` | `^19.3.0` | Definisi tipe TypeScript untuk React |
| `@vitejs/plugin-react` | `^6.1.1` | Plugin React untuk build Vite |
| `vite` | `npm:@voidzero-dev/vite-plus-core@8.4.5000` | Bundler inti (di-override agar konsisten dengan `vite-plus`) |

### Dev dependencies

| Paket | Versi | Kegunaan |
| --- | --- | --- |
| `@types/node` | `^22.13.5` | Definisi tipe Node.js |
| `concurrently` | `^10.0.6` | Menjalankan server, queue worker, dan Vite HMR sekaligus pada `npm run dev` |
| `laravel-vite-plugin` | `^3.2.0` | Integrasi aset Vite ke template `resources/views/app.html` |
| `nodemon` | `3.1.11` | Restart otomatis proses Rust saat kode berubah |
| `vite-plus` | `1.12.0` | CLI `vp dev`, `vp build`, dan `vp check` (format/lint) |

Tipografi tambahan yang dimuat melalui Google Fonts: Plus Jakarta Sans, Manrope, dan Material Symbols Outlined (tercantum pada kebijakan CSP di `src/http/middleware/security_headers.rs`).

## 4. Aset visual dan pernyataan data sintetis

- Logo master resolusi tinggi disimpan di [brand/nusawache-logo.png](brand/nusawache-logo.png).
- Aset publik berada di `public/images/`: `brand/` (`4` ikon PNG termasuk emblem transparan `512px`), `credix/` (`13` foto editorial JPG), `evidence/` (`3` ilustrasi SVG bukti packing untuk Sandbox), dan `og/` (`14` gambar Open Graph `1200x630` PNG).
- Seluruh data pada Judge Sandbox (3 toko Fesyen Nusantara, 6 SKU, 450 pesanan, anomali payout, catatan pajak PPh 22, inspeksi retur, biaya operasional, aturan toko, dan screening COD) bersifat sintetis untuk keperluan demonstrasi dan pengujian. Repositori tidak menyertakan data pribadi (PII) individu nyata.
