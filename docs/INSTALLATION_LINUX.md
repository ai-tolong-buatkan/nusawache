# Panduan Instalasi dan Deploy di Linux

<p>
  <img src="https://img.shields.io/badge/Linux-Server%20%26%20Desktop-374151?style=flat-square&amp;labelColor=1F3D2B&amp;logo=linux&amp;logoColor=white" alt="Linux" />
  <img src="https://img.shields.io/badge/Ubuntu-22.04%20%7C%2024.04-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=ubuntu&amp;logoColor=white" alt="Ubuntu" />
  <img src="https://img.shields.io/badge/Debian-12-A81D33?style=flat-square&amp;labelColor=1F3D2B&amp;logo=debian&amp;logoColor=white" alt="Debian" />
  <img src="https://img.shields.io/badge/Fedora-RHEL-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=fedora&amp;logoColor=white" alt="Fedora" />
  <img src="https://img.shields.io/badge/Bash-Shell-2F6B2F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=gnubash&amp;logoColor=white" alt="Bash" />
  <img src="https://img.shields.io/badge/Nginx-Reverse%20Proxy-006E3A?style=flat-square&amp;labelColor=1F3D2B&amp;logo=nginx&amp;logoColor=white" alt="Nginx" />
  <img src="https://img.shields.io/badge/Caddy-Auto%20HTTPS-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=caddy&amp;logoColor=white" alt="Caddy" />
  <img src="https://img.shields.io/badge/Let's%20Encrypt-TLS-003A70?style=flat-square&amp;labelColor=1F3D2B&amp;logo=letsencrypt&amp;logoColor=white" alt="Let's Encrypt" />
</p>

Panduan ini khusus untuk memasang, menjalankan, dan mendeploy Nusawache di distribusi Linux (Ubuntu 22.04/24.04 LTS, Debian 12, serta catatan untuk Fedora/RHEL). Untuk sistem operasi lain, buka [INSTALLATION_WINDOWS.md](INSTALLATION_WINDOWS.md), [INSTALLATION_MACOS.md](INSTALLATION_MACOS.md), [INSTALLATION_DOCKER.md](INSTALLATION_DOCKER.md), atau indeks [INSTALLATION.md](INSTALLATION.md).

## 1. Prasyarat Linux

| Perangkat | Versi yang dibutuhkan | Sumber ketentuan |
| --- | --- | --- |
| <img src="https://cdn.simpleicons.org/gnu/A42E2B" alt="GNU Build Tools" width="16" height="16" /> Paket kompilasi C & OpenSSL | `build-essential`, `pkg-config`, `libssl-dev` | Linker Cargo dan crate TLS |
| <img src="https://cdn.simpleicons.org/git/F05032" alt="Git" width="16" height="16" /> Git & curl | Terbaru dari repositori distro | Clone repositori & pengunduh rustup |
| <img src="https://cdn.simpleicons.org/rust/CE412B" alt="Rust" width="16" height="16" /> Rust (`rustup` + `cargo`) | Edition `2024`, `rust-version = "1.99"` | `Cargo.toml` |
| <img src="https://cdn.simpleicons.org/nodedotjs/339933" alt="Node.js" width="16" height="16" /> Node.js dan npm | `^22.18.0`, `^24.11.0`, atau `>=26.0.0` | `package.json` (`engines.node`) |
| <img src="https://cdn.simpleicons.org/mysql/4479A1" alt="MySQL" width="16" height="16" /> MySQL Server | `8.0` atau `8.4` | Penyimpanan utama (`sessions`, `cache`, `jobs`, tabel bisnis) |
| <img src="https://cdn.simpleicons.org/redis/DC382D" alt="Redis" width="16" height="16" /> Redis Server (opsional) | `7.x` | Dipakai hanya bila driver cache/queue/session diganti ke `redis` |

---

## 2. Pemasangan paket sistem dan toolchain

### Ubuntu / Debian

```bash
sudo apt update
sudo apt install -y build-essential pkg-config libssl-dev git curl ca-certificates mysql-server
# Opsional bila ingin memakai Redis:
sudo apt install -y redis-server
```

*(Catatan Fedora / RHEL / Rocky Linux: pasang grup kompilasi dan header OpenSSL dengan `sudo dnf install -y gcc gcc-c++ make pkgconf-pkg-config openssl-devel git curl mysql-server`.)*

### Pasang Rust (`rustup`)

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
rustup update stable
rustc --version
```

Pastikan versi `rustc` memenuhi `rust-version = "1.99"` pada `Cargo.toml`.

### Pasang Node.js 24 LTS (contoh dengan `nvm`)

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source "$HOME/.nvm/nvm.sh"
nvm install 24
node --version
npm --version
```

---

## 3. Siapkan database dan user MySQL khusus

Hindari penggunaan akun `root` MySQL untuk koneksi aplikasi sehari-hari maupun produksi:

```bash
sudo systemctl enable --now mysql
sudo mysql -e "CREATE DATABASE IF NOT EXISTS ai_tolong_buatkan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
sudo mysql -e "CREATE USER IF NOT EXISTS 'nusawache'@'127.0.0.1' IDENTIFIED BY 'ganti_dengan_password_kuat';"
sudo mysql -e "GRANT ALL PRIVILEGES ON ai_tolong_buatkan.* TO 'nusawache'@'127.0.0.1'; FLUSH PRIVILEGES;"
```

---

## 4. Clone, konfigurasi `.env`, migrasi, dan build

1. Clone repositori:
   ```bash
   git clone https://github.com/ai-tolong-buatkan/kawalcair.git ai_tolong_buatkan
   cd ai_tolong_buatkan
   cp .env.example .env
   chmod 600 .env
   ```
   `chmod 600 .env` memastikan hanya user pemilik proses yang dapat membaca kunci rahasia di `.env`.
2. Ubah koneksi database dan enkripsi sesi di `.env`:
   ```ini
   DATABASE_URL=mysql://nusawache:ganti_dengan_password_kuat@127.0.0.1:3306/ai_tolong_buatkan
   SESSION_ENCRYPT=true
   ```
   Lakukan URL-encoding bila password database mengandung karakter khusus (`@`, `#`, `/`, `%`, `:`).
3. Buat `APP_KEY` dan jalankan 31 migrasi:
   ```bash
   cargo run -- key:generate
   # Untuk mesin development / demo (menyertakan akun demo & 450 pesanan Sandbox):
   cargo run -- migrate --seed
   # Untuk server produksi bersih tanpa akun demo awal, gunakan: cargo run -- migrate
   ```
4. Pasang dependensi frontend dan build aset produksi:
   ```bash
   npm ci
   npm run build
   ```
5. Jalankan aplikasi untuk uji lokal:
   ```bash
   # Mode satu proses
   cargo run -- serve --port 8000

   # Mode development (server + queue worker + Vite HMR)
   npm run dev
   ```

---

## 5. Deploy produksi dengan `systemd` dan reverse proxy

1. Kompilasi binary rilis teroptimasi:
   ```bash
   APP_ENV=production
   cargo build --release
   ```
   Binary hasil kompilasi berada di `target/release/ai_tolong_buatkan`. Pastikan di `.env` produksi nilai `APP_ENV=production`, `APP_DEBUG=false`, dan `APP_URL=https://domainanda.tld` (mengaktifkan header HSTS otomatis).

2. Buat unit layanan `/etc/systemd/system/nusawache.service` (sesuaikan `User` dan `WorkingDirectory`):

```ini
[Unit]
Description=Nusawache Web Server (Laravel for Rust)
After=network.target mysql.service
Requires=mysql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/ai_tolong_buatkan
ExecStart=/var/www/ai_tolong_buatkan/target/release/ai_tolong_buatkan serve --host 127.0.0.1 --port 8000
Restart=on-failure
RestartSec=3
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

Pastikan direktori `storage/` dapat ditulis oleh user layanan:

```bash
sudo mkdir -p /var/www/ai_tolong_buatkan/storage/app/nusawache/{evidence,packs,samples,tts}
sudo chown -R www-data:www-data /var/www/ai_tolong_buatkan/storage
sudo systemctl daemon-reload
sudo systemctl enable --now nusawache.service
sudo systemctl status nusawache.service
```

*(Opsional: jika Anda menambahkan job antrean asinkron, buat unit kedua `nusawache-queue.service` dengan `ExecStart=.../ai_tolong_buatkan queue:work`.)*

3. Pasang reverse proxy TLS di depan `127.0.0.1:8000`:

Contoh `Caddyfile` (otomatis mengurus sertifikat Let's Encrypt dan streaming SSE):

```caddyfile
nusawache.web.id {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8000
}
```

Contoh blok server Nginx (wajib menonaktifkan `proxy_buffering` agar Server-Sent Events `/agent/runs/{id}/stream` tidak tertahan, serta menaikkan `client_max_body_size` minimal `12M` untuk unggah CSV `10 MB`):

```nginx
server {
    listen 443 ssl http2;
    server_name nusawache.web.id;

    client_max_body_size 12M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 120s;
    }
}
```

4. Batasi port dengan firewall `ufw` (jangan ekspos port `8000` atau `3306` langsung ke internet publik):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

---

## 6. Verifikasi, pengujian, dan backup terjadwal

Pemeriksaan kesehatan server:

```bash
curl -fsS http://127.0.0.1:8000/up
curl -fsS http://127.0.0.1:8000/api/system-status
curl -fsS http://127.0.0.1:8000/api/version
```

Menjalankan seluruh pemeriksaan kualitas dan 56 tes otomatis:

```bash
npm run check:fix && npm run types:check && npm run build
cargo clippy --all-targets -- -D warnings && cargo test
```

Contoh skrip backup harian MySQL + folder `storage/app/nusawache`:

```bash
#!/usr/bin/env bash
set -euo pipefail
STAMP="$(date +%F)"
BACKUP_DIR="/var/backups/nusawache"
mkdir -p "$BACKUP_DIR"

mysqldump -u nusawache -p'ganti_dengan_password_kuat' -h 127.0.0.1 --single-transaction ai_tolong_buatkan \
  | gzip > "$BACKUP_DIR/db_$STAMP.sql.gz"
tar -czf "$BACKUP_DIR/storage_$STAMP.tar.gz" -C /var/www/ai_tolong_buatkan storage/app/nusawache
find "$BACKUP_DIR" -type f -mtime +14 -delete
```

---

## 7. Troubleshooting khusus Linux

| Gejala | Penyebab yang sering terjadi | Solusi |
| --- | --- | --- |
| `failed to run custom build command for openssl-sys` | Paket `pkg-config` atau `libssl-dev` belum terpasang | Jalankan `sudo apt install -y pkg-config libssl-dev` (atau `openssl-devel` di Fedora/RHEL) |
| `Permission denied (os error 13)` saat unggah bukti, terbit PDF, atau TTS | User `systemd` (`www-data`) tidak punya izin tulis ke `storage/` | Jalankan `sudo chown -R www-data:www-data storage/` dan `chmod -R u+rwX storage/` |
| Nginx membalas `413 Request Entity Too Large` saat impor CSV | Default `client_max_body_size` Nginx hanya `1M` sedangkan batas CSV aplikasi `10 MB` | Set `client_max_body_size 12M;` di blok `server` Nginx lalu `sudo nginx -s reload` |
| Log progres `/agent` baru muncul sekaligus di akhir audit | Reverse proxy menahan chunk respons SSE | Tambahkan `proxy_buffering off;` pada konfigurasi Nginx |
| MySQL menolak koneksi `127.0.0.1` padahal `localhost` jalan | User MySQL dibuat untuk `'localhost'` (socket Unix) bukan `'127.0.0.1'` (TCP) | Buat atau beri grant user untuk host `'127.0.0.1'` sesuai bagian 3 |
| Port `8000` sudah terpakai | Proses lama belum dihentikan | Cek dengan `ss -lptn 'sport = :8000'`, hentikan proses, atau restart `nusawache.service` |
