# Panduan Instalasi di Windows

<p>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0067B8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48cGF0aCBmaWxsPSIjRkZGRkZGIiBkPSJNNjcuMzI4IDY3LjMzMWg2MC42NjlWMTI4SDY3LjMyOHptLTY3LjMyNSAwaDYwLjY2OVYxMjhILjAwM3pNNjcuMzI4IDBoNjAuNjY5djYwLjY2OUg2Ny4zMjh6TS4wMDMgMGg2MC42Njl2NjAuNjY5SC4wMDN6Ii8%2BPC9zdmc%2B" alt="Windows 10 atau 11" />
  <img src="https://img.shields.io/badge/Laragon-Direkomendasikan-0E74B8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=laragon&amp;logoColor=white" alt="Laragon" />
  <img src="https://img.shields.io/badge/PowerShell-5.1%2B-2C5F9E?style=flat-square&amp;labelColor=1F3D2B&amp;logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0iI0ZGRkZGRiI%2BPHBhdGggZD0iTTIgNWEyIDIgMCAwIDEgMi0yaDE2YTIgMiAwIDAgMSAyIDJ2MTRhMiAyIDAgMCAxLTIgMkg0YTIgMiAwIDAgMS0yLTJWNXptNC4zIDMuM2ExIDEgMCAwIDAgMCAxLjRMOC42IDEybC0yLjMgMi4zYTEgMSAwIDEgMCAxLjQgMS40bDMtM2ExIDEgMCAwIDAgMC0xLjRsLTMtM2ExIDEgMCAwIDAtMS40IDB6TTEyIDE1YTEgMSAwIDEgMCAwIDJoNWExIDEgMCAxIDAgMC0yaC01eiIvPjwvc3ZnPg%3D%3D" alt="PowerShell 5.1+" />
  <img src="https://img.shields.io/badge/MSVC-C%2B%2B%20Build%20Tools-00599C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=cplusplus&amp;logoColor=white" alt="MSVC C++ Build Tools" />
  <img src="https://img.shields.io/badge/Rust-1.99-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust 1.99" />
  <img src="https://img.shields.io/badge/Node.js-22%2B%20%7C%2024%2B-2F6B2F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/MySQL-8.x-005B82?style=flat-square&amp;labelColor=1F3D2B&amp;logo=mysql&amp;logoColor=white" alt="MySQL 8.x" />
</p>

Panduan ini khusus untuk memasang dan menjalankan Nusawache di Windows 10/11, baik memakai Laragon maupun instalasi manual dengan Winget dan MySQL Community. Untuk platform lain, buka [INSTALLATION_MACOS.md](INSTALLATION_MACOS.md), [INSTALLATION_LINUX.md](INSTALLATION_LINUX.md), [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md), atau indeks [INSTALLATION.md](INSTALLATION.md).

## 1. Prasyarat Windows

| Perangkat | Versi yang dibutuhkan | Sumber ketentuan |
| --- | --- | --- |
| <img src="https://cdn.simpleicons.org/git/F05032" alt="Git" width="16" height="16" /> Git for Windows | Versi stabil terbaru | Clone repositori |
| <img src="https://cdn.simpleicons.org/rust/CE412B" alt="Rust" width="16" height="16" /> Rust (`rustup` + `cargo`) | Edition `2024`, `rust-version = "1.99"` | `Cargo.toml` |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/visualstudio/visualstudio-original.svg" alt="Visual Studio Build Tools" width="16" height="16" /> Visual Studio Build Tools | Workload Desktop development with C++ | Linker MSVC untuk Cargo di Windows |
| <img src="https://cdn.simpleicons.org/nodedotjs/339933" alt="Node.js" width="16" height="16" /> Node.js dan npm | `^22.18.0`, `^24.11.0`, atau `>=26.0.0` | `package.json` (`engines.node`) |
| <img src="https://cdn.simpleicons.org/mysql/4479A1" alt="MySQL" width="16" height="16" /> MySQL | `8.0` atau `8.4` | Database utama (`sessions`, `cache`, `jobs`, tabel bisnis) |
| <img src="https://cdn.simpleicons.org/redis/DC382D" alt="Redis" width="16" height="16" /> Redis (opsional) | `7.x` (umumnya via Docker di Windows) | Dipakai hanya bila driver cache/queue/session diganti ke `redis` |
| <img src="https://cdn.simpleicons.org/laragon/0E83CD" alt="Laragon" width="16" height="16" /> Laragon (opsional) | Direkomendasikan | Bundel MySQL 8.x, HeidiSQL, dan Nginx lokal |

Catatan Windows PowerShell 5.1: shell bawaan Windows tidak mendukung operator `&&` atau `||`. Pisahkan perintah berurutan dengan `;` dan periksa `$LASTEXITCODE` bila perlu.

---

## 2. Clone repositori

Buka PowerShell (atau Terminal Laragon), masuk ke folder tujuan, lalu clone:

```powershell
Set-Location C:\laragon\www
git clone https://github.com/ai-tolong-buatkan/kawalcair.git ai_tolong_buatkan
Set-Location C:\laragon\www\ai_tolong_buatkan
```

Nama paket internal pada `Cargo.toml` dan nama remote Git masih `ai_tolong_buatkan` / `kawalcair.git`, sedangkan nama aplikasi dan branding web sudah Nusawache.

---

## 3. Opsi A: Windows dengan Laragon (direkomendasikan)

Jalur ini paling cepat karena MySQL 8.x dan HeidiSQL sudah terpasang dalam satu aplikasi.

1. Pastikan folder proyek berada di `C:\laragon\www\ai_tolong_buatkan`.
2. Buka Laragon lalu klik Start All (minimal layanan MySQL aktif pada `127.0.0.1:3306`).
3. Buka HeidiSQL dari Laragon atau Terminal Laragon, lalu buat database kosong:
   ```sql
   CREATE DATABASE IF NOT EXISTS ai_tolong_buatkan
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```
4. Salin `.env.example` menjadi `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
5. Buka `.env`, aktifkan enkripsi sesi, dan sesuaikan `DATABASE_URL` dengan kredensial MySQL Laragon Anda (default Laragon umumnya user `root` tanpa password):
   ```ini
   DATABASE_URL=mysql://root@127.0.0.1:3306/ai_tolong_buatkan
   SESSION_ENCRYPT=true
   ```
   Jika akun `root` memakai password, tulis `mysql://root:PASSWORD_ANDA@127.0.0.1:3306/ai_tolong_buatkan`. Lakukan URL-encoding bila password memuat karakter khusus (`@`, `#`, `/`, `%`, `:`).
6. Buat `APP_KEY`, jalankan 22 migrasi, dan isi data awal beserta 450 pesanan Sandbox:
   ```powershell
   cargo run -- key:generate
   cargo run -- migrate --seed
   ```
   Kompilasi pertama memerlukan waktu beberapa menit karena Cargo membangun seluruh dependensi Rust.
7. Pasang paket frontend dan bangun aset produksi:
   ```powershell
   npm install
   npm run build
   ```
8. Jalankan server lokal:
   ```powershell
   # Mode satu proses (paling stabil untuk demo, pengujian, dan QA browser)
   cargo run -- serve --port 8000

   # Atau mode development dengan auto-reload Rust, queue worker, dan Vite HMR
   npm run dev
   ```
9. Buka `http://127.0.0.1:8000` di browser.

Catatan virtual host Laragon: Apache atau Nginx bawaan Laragon tidak menjalankan binary Rust secara langsung. Jika Anda ingin mengakses aplikasi melalui domain lokal `http://nusawache.test`, nyalakan Nginx di Laragon lalu buat file `C:\laragon\etc\nginx\sites-enabled\nusawache.test.conf`:

```nginx
server {
    listen 80;
    server_name nusawache.test;
    client_max_body_size 12M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }
}
```

Tambahkan baris `127.0.0.1 nusawache.test` ke `C:\Windows\System32\drivers\etc\hosts` bila fitur Auto Virtual Hosts Laragon dimatikan.

---

## 4. Opsi B: Windows tanpa Laragon (Winget dan MySQL Community)

1. Pasang Git, Rust, Node.js LTS, dan MySQL melalui PowerShell:
   ```powershell
   winget install Git.Git
   winget install Rustlang.Rustup
   winget install OpenJS.NodeJS.LTS
   winget install Oracle.MySQL
   ```
2. Pasang Visual Studio Build Tools dan centang workload Desktop development with C++ (beserta MSVC toolset dan Windows SDK) agar Cargo memiliki linker `link.exe`.
3. Buka jendela PowerShell baru agar `PATH` diperbarui, lalu periksa versi toolchain:
   ```powershell
   rustc --version
   cargo --version
   node --version
   npm --version
   git --version
   ```
   Pastikan versi Rust memenuhi `rust-version = "1.99"` pada `Cargo.toml` (jalankan `rustup update stable` bila masih di bawah versi tersebut).
4. Nyalakan layanan MySQL (sesuaikan nama layanan bila versi Anda berbeda, misalnya `MySQL80` atau `MySQL84`):
   ```powershell
   Get-Service MySQL*
   Start-Service MySQL80
   ```
5. Buat database `ai_tolong_buatkan`:
   ```powershell
   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS ai_tolong_buatkan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```
6. Lanjutkan langkah 4 sampai 9 pada bagian Opsi A (Laragon) di atas dengan mengisi password user `root` pada `DATABASE_URL`.

---

## 5. Alternatif MySQL di Windows memakai Docker Desktop

Jika Anda memakai Docker Desktop di Windows (backend WSL 2) tanpa Laragon atau MySQL Community, Anda dapat menjalankan MySQL 8.4 dan Redis 7 di container lalu menjalankan Rust dan Node.js langsung di Windows. Contoh lengkap `compose.db.yaml` tersedia di [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md).

---

## 6. Verifikasi instalasi di Windows

Setelah server aktif pada `http://127.0.0.1:8000`, jalankan pemeriksaan cepat dari PowerShell baru:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/version
Invoke-RestMethod http://127.0.0.1:8000/api/system-status
```

Pastikan `http://127.0.0.1:8000/up` membalas HTTP `200`, lalu buka `/login`. Anda bisa masuk lewat tombol Judge Sandbox (pilih peran Pemilik, Keuangan, Gudang, atau Akuntan) atau menggunakan akun hasil seeder `keuangan@fesyen-nusantara.id` dengan kata sandi `password123`.

---

## 7. Pengujian, build rilis, dan backup di Windows

Hentikan server (`Ctrl+C`) terlebih dahulu sebelum menjalankan `cargo build` atau `cargo test` agar file binary di `target\debug\` tidak terkunci.

```powershell
npm run check:fix; if ($LASTEXITCODE -eq 0) { npm run types:check }; if ($LASTEXITCODE -eq 0) { npm run build }
cargo clippy --all-targets -- -D warnings; if ($LASTEXITCODE -eq 0) { cargo test }
```

Untuk build binary produksi:

```powershell
cargo build --release
.\target\release\ai_tolong_buatkan.exe serve --port 8000
```

Backup database dan file runtime lokal (PowerShell):

```powershell
$stamp = Get-Date -Format 'yyyy-MM-dd'
mysqldump -u root -p --single-transaction ai_tolong_buatkan > "backup_nusawache_$stamp.sql"
Compress-Archive -Path storage\app\nusawache -DestinationPath "backup_storage_$stamp.zip"
```

---

## 8. Troubleshooting khusus Windows

| Gejala | Penyebab yang sering terjadi | Solusi |
| --- | --- | --- |
| `Access is denied (os error 5)` saat `cargo build` / `cargo test` | Proses `target\debug\ai_tolong_buatkan.exe` masih berjalan | Tekan `Ctrl+C` pada terminal server, atau tutup proses dengan `Stop-Process -Name ai_tolong_buatkan -Force` |
| `The token '&&' is not a valid statement separator` | Windows PowerShell 5.1 tidak mendukung `&&` | Gunakan `;` dan cek `$LASTEXITCODE`, atau pakai PowerShell 7 (`pwsh`) |
| `linker 'link.exe' not found` | Visual Studio Build Tools C++ belum terpasang | Pasang workload Desktop development with C++ pada Visual Studio Installer |
| Build Rust sangat lambat atau file terkunci sementara | Windows Defender memindai folder `target\` | Tambahkan pengecualian scan untuk folder proyek `ai_tolong_buatkan\target` di Windows Security |
| `failed to connect to MySQL` | Layanan MySQL Laragon/Windows belum aktif atau password URL salah | Klik Start All di Laragon atau jalankan `Start-Service MySQL80`; periksa host `127.0.0.1`, port `3306`, dan password |
| Port `8000` sudah terpakai | Server sebelumnya masih terbuka | Cek dengan `Get-NetTCPConnection -LocalPort 8000`, hentikan PID terkait, atau jalankan dengan `--port 8080` |
| `APP_KEY` kosong / error dekripsi sesi atau 2FA | Belum menjalankan `key:generate` | Jalankan `cargo run -- key:generate` lalu restart server |
| `Resend` mengembalikan HTTP `403` | Pengirim masih `onboarding@resend.dev` ke alamat selain pemilik akun Resend | Verifikasi domain di Resend dan perbarui `MAIL_FROM_ADDRESS` (lihat [CONFIGURATION_AND_SECURITY.md](CONFIGURATION_AND_SECURITY.md)) |
| Google OAuth `redirect_uri_mismatch` | URL callback lokal belum didaftarkan | Daftarkan `http://localhost:8000/auth/google/callback` dan `http://127.0.0.1:8000/auth/google/callback` di Google Cloud Console |
| `/offline.html` menampilkan versi lama | Cache Service Worker lama | Tekan `Ctrl+Shift+R` atau hapus cache `nw-offline-fallback-*` di DevTools (Application, Storage) |
