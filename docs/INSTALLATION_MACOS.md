# Panduan Instalasi di macOS

<p>
  <img src="https://img.shields.io/badge/macOS-arm64%20%7C%20x86__64-4B5563?style=flat-square&amp;labelColor=1F3D2B&amp;logo=macos&amp;logoColor=white" alt="macOS arm64 dan x86_64" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-Native-4B5563?style=flat-square&amp;labelColor=1F3D2B&amp;logo=apple&amp;logoColor=white" alt="Apple Silicon native" />
  <img src="https://img.shields.io/badge/Homebrew-Package%20Manager-9A5B13?style=flat-square&amp;labelColor=1F3D2B&amp;logo=homebrew&amp;logoColor=FBB040" alt="Homebrew" />
  <img src="https://img.shields.io/badge/Xcode-Command%20Line%20Tools-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=xcode&amp;logoColor=white" alt="Xcode Command Line Tools" />
  <img src="https://img.shields.io/badge/Zsh-Shell-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=zsh&amp;logoColor=white" alt="Zsh" />
  <img src="https://img.shields.io/badge/Rust-1.99-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust 1.99" />
  <img src="https://img.shields.io/badge/Node.js-22%2B%20%7C%2024%2B-2F6B2F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/MySQL-8.x-005B82?style=flat-square&amp;labelColor=1F3D2B&amp;logo=mysql&amp;logoColor=white" alt="MySQL 8.x" />
</p>

Panduan ini khusus untuk memasang dan menjalankan Nusawache di macOS (Apple Silicon `arm64` maupun Intel `x86_64`) menggunakan Homebrew. Untuk platform lain, buka [INSTALLATION_WINDOWS.md](INSTALLATION_WINDOWS.md), [INSTALLATION_LINUX.md](INSTALLATION_LINUX.md), [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md), atau indeks [INSTALLATION.md](INSTALLATION.md).

## 1. Prasyarat macOS

| Perangkat | Versi yang dibutuhkan | Sumber ketentuan |
| --- | --- | --- |
| <img src="https://cdn.simpleicons.org/xcode/147EFB" alt="Xcode" width="16" height="16" /> Xcode Command Line Tools | Terbaru | Compiler C dan linker Apple untuk Cargo |
| <img src="https://cdn.simpleicons.org/homebrew/D97706" alt="Homebrew" width="16" height="16" /> Homebrew | Terbaru | Manajer paket macOS |
| <img src="https://cdn.simpleicons.org/rust/CE412B" alt="Rust" width="16" height="16" /> Rust (`rustup` + `cargo`) | Edition `2024`, `rust-version = "1.99"` | `Cargo.toml` |
| <img src="https://cdn.simpleicons.org/nodedotjs/339933" alt="Node.js" width="16" height="16" /> Node.js dan npm | `^22.18.0`, `^24.11.0`, atau `>=26.0.0` | `package.json` (`engines.node`) |
| <img src="https://cdn.simpleicons.org/mysql/4479A1" alt="MySQL" width="16" height="16" /> MySQL | `8.0` atau `8.4` | Database utama (`sessions`, `cache`, `jobs`, tabel bisnis) |
| <img src="https://cdn.simpleicons.org/redis/DC382D" alt="Redis" width="16" height="16" /> Redis (opsional) | `7.x` | Dipakai hanya bila driver cache/queue/session diganti ke `redis` |

---

## 2. Pasang toolchain dengan Homebrew

1. Pasang Xcode Command Line Tools bila belum ada:
   ```bash
   xcode-select --install
   ```
   Jika muncul popup konfirmasi, klik **Install** lalu tunggu hingga selesai. Jika muncul pesan `already installed`, lanjut ke langkah berikutnya.
2. Pasang Homebrew bila belum ada (cek dulu dengan `brew --version`):
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
   Saat diminta `Password:`, ketik kata sandi login Mac Anda (karakter memang tidak tampil di layar), lalu tekan **Enter**. Setelah selesai, aktifkan perintah `brew` di terminal:
   ```bash
   # Apple Silicon (M1 / M2 / M3 / M4)
   echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
   eval "$(/opt/homebrew/bin/brew shellenv)"

   # Intel Mac (gunakan baris ini jika folder /opt/homebrew tidak ada)
   # echo 'eval "$(/usr/local/bin/brew shellenv)"' >> ~/.zprofile
   # eval "$(/usr/local/bin/brew shellenv)"
   ```
   Pastikan berhasil dengan menjalankan `brew --version`. (Alternatif installer grafis `.pkg` juga tersedia di halaman rilis resmi [brew.sh](https://brew.sh).)
3. Pasang paket sistem, Node.js, Rustup, MySQL, dan pustaka build OpenSSL:
   ```bash
   brew install git rustup node mysql pkg-config openssl
   # Opsional jika ingin mencoba Redis lokal:
   brew install redis
   ```
4. Inisialisasi Rust toolchain dan perbarui ke stable terbaru:
   ```bash
   rustup-init -y
   source "$HOME/.cargo/env"
   rustup update stable
   ```
5. Pastikan versi semua alat sudah sesuai:
   ```bash
   rustc --version
   cargo --version
   node --version
   npm --version
   mysql --version
   ```
   Pastikan `rustc --version` memenuhi `rust-version = "1.99"` pada `Cargo.toml`.

Catatan Apple Silicon (`arm64`): crate utama proyek (`laravel-rust`, `mimalloc`, `sha1`, `sha2`, `getrandom`) berjalan native di `arm64`. Jika Mac Anda pernah memasang Homebrew di `/usr/local` (Rosetta) sekaligus `/opt/homebrew`, gunakan satu instalasi yang konsisten (disarankan `/opt/homebrew` untuk `arm64`) agar linker tidak mengambil binary `x86_64` dan `arm64` secara campur.

---

## 3. Jalankan MySQL dan buat database

1. Jalankan MySQL sebagai layanan latar belakang:
   ```bash
   brew services start mysql
   ```
   Jika sebelumnya Anda memasang Redis dan ingin memakainya, jalankan pula `brew services start redis`.
2. Buat database kosong `ai_tolong_buatkan`:
   ```bash
   mysql -u root -e "CREATE DATABASE IF NOT EXISTS ai_tolong_buatkan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```
   Tambahkan flag `-p` bila akun `root` MySQL sudah memiliki password.

---

## 4. Clone, konfigurasi, migrasi, dan jalankan

1. Clone repositori:
   ```bash
   git clone https://github.com/ai-tolong-buatkan/kawalcair.git ai_tolong_buatkan
   cd ai_tolong_buatkan
   ```
   Nama paket internal pada `Cargo.toml` dan nama remote Git masih `ai_tolong_buatkan` / `kawalcair.git`, sedangkan nama aplikasi dan branding web sudah Nusawache.
2. Salin template konfigurasi:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan `DATABASE_URL` dan aktifkan enkripsi sesi di `.env`:
   ```ini
   DATABASE_URL=mysql://root@127.0.0.1:3306/ai_tolong_buatkan
   SESSION_ENCRYPT=true
   ```
   Tambahkan `:PASSWORD_ANDA` setelah `root` bila MySQL Anda memakai password (lakukan URL-encoding untuk karakter khusus seperti `@`, `#`, `/`, `%`, atau `:`).
3. Buat `APP_KEY`, jalankan 31 migrasi, dan isi akun demo beserta 450 pesanan Sandbox:
   ```bash
   cargo run -- key:generate
   cargo run -- migrate --seed
   ```
4. Pasang dependensi frontend dan bangun aset produksi:
   ```bash
   npm install
   npm run build
   ```
5. Jalankan server:
   ```bash
   # Mode satu proses (stabil untuk pengujian, demo, dan QA browser)
   cargo run -- serve --port 8000

   # Atau mode development dengan auto-reload Rust, queue worker, dan Vite HMR
   npm run dev
   ```
6. Buka `http://127.0.0.1:8000` di browser.

---

## 5. Alternatif MySQL memakai Docker Desktop / OrbStack

Jika Anda tidak ingin memasang MySQL langsung di macOS melalui Homebrew, jalankan container MySQL 8.4 dan Redis 7 memakai contoh `compose.db.yaml` pada [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md), lalu arahkan `DATABASE_URL` di `.env` ke `127.0.0.1:3306`.

---

## 6. Verifikasi instalasi di macOS

Dari tab terminal baru saat server aktif:

```bash
curl -fsS http://127.0.0.1:8000/up
curl -fsS http://127.0.0.1:8000/api/version
curl -fsS http://127.0.0.1:8000/api/system-status
```

Buka `http://127.0.0.1:8000/login`. Masuk lewat tombol Judge Sandbox (pilih peran Pemilik, Keuangan, Gudang, atau Akuntan) atau memakai akun hasil seeder `keuangan@fesyen-nusantara.id` dengan kata sandi `password123`.

---

## 7. Pengujian, build rilis, dan backup di macOS

```bash
npm run check:fix && npm run types:check && npm run build
cargo clippy --all-targets -- -D warnings && cargo test
```

Build binary produksi:

```bash
cargo build --release
./target/release/ai_tolong_buatkan serve --port 8000
```

Backup database dan file runtime lokal:

```bash
mysqldump -u root -p --single-transaction ai_tolong_buatkan > "backup_nusawache_$(date +%F).sql"
tar -czf "backup_storage_$(date +%F).tar.gz" storage/app/nusawache
```

---

## 8. Troubleshooting khusus macOS

| Gejala | Penyebab yang sering terjadi | Solusi |
| --- | --- | --- |
| `cargo: command not found` setelah memasang `rustup` | Environment Cargo belum dimuat ke shell (`zsh`) | Jalankan `source "$HOME/.cargo/env"` dan tambahkan baris tersebut ke `~/.zshrc` |
| `openssl-sys` gagal menemukan header OpenSSL | `PKG_CONFIG_PATH` atau `OPENSSL_DIR` belum mengarah ke Homebrew | Jalankan `export OPENSSL_DIR="$(brew --prefix openssl)"` dan `export PKG_CONFIG_PATH="$(brew --prefix openssl)/lib/pkgconfig"` lalu ulangi `cargo build` |
| Error arsitektur `x86_64` vs `arm64` saat linking | Campuran Homebrew Rosetta (`/usr/local`) dan native (`/opt/homebrew`) | Pastikan `which brew`, `which node`, dan `which mysql` mengarah ke prefix yang sama (`/opt/homebrew` di Apple Silicon) |
| `failed to connect to MySQL` | Layanan Homebrew MySQL belum berjalan atau memakai socket berbeda | Cek `brew services list`, jalankan `brew services restart mysql`, dan pastikan `DATABASE_URL` memakai TCP `127.0.0.1:3306` |
| Port `8000` sudah dipakai | Proses lama masih aktif | Cek dengan `lsof -i :8000`, hentikan PID terkait, atau jalankan dengan `--port 8080` |
| `APP_KEY` kosong / error dekripsi sesi atau 2FA | Belum menjalankan `key:generate` | Jalankan `cargo run -- key:generate` lalu restart server |
| `Resend` mengembalikan HTTP `403` | Pengirim masih `onboarding@resend.dev` ke email di luar pemilik akun Resend | Verifikasi domain di Resend dan perbarui `MAIL_FROM_ADDRESS` (lihat [CONFIGURATION_AND_SECURITY.md](CONFIGURATION_AND_SECURITY.md)) |
| Google OAuth `redirect_uri_mismatch` | Callback URL lokal belum didaftarkan | Daftarkan `http://localhost:8000/auth/google/callback` dan `http://127.0.0.1:8000/auth/google/callback` di Google Cloud Console |
| `/offline.html` menampilkan versi lama | Cache Service Worker lama | Tekan `Cmd+Shift+R` atau hapus cache `nw-offline-fallback-*` di DevTools (Application, Storage) |
