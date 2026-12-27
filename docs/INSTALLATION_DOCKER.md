# Panduan Instalasi dengan Docker dan Docker Compose

<p>
  <img src="https://img.shields.io/badge/Docker-Multi--Stage-0369A1?style=flat-square&amp;labelColor=1F3D2B&amp;logo=docker&amp;logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/Alpine-node%3A24--alpine-0D597F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=alpinelinux&amp;logoColor=white" alt="Alpine Linux" />
  <img src="https://img.shields.io/badge/Debian-bookworm--slim-A81D33?style=flat-square&amp;labelColor=1F3D2B&amp;logo=debian&amp;logoColor=white" alt="Debian Bookworm" />
  <img src="https://img.shields.io/badge/Rust-1.99--bookworm-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust 1.99 Bookworm" />
  <img src="https://img.shields.io/badge/Node.js-24--alpine-2F6B2F?style=flat-square&amp;labelColor=1F3D2B&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24 Alpine" />
  <img src="https://img.shields.io/badge/MySQL-8.4-005B82?style=flat-square&amp;labelColor=1F3D2B&amp;logo=mysql&amp;logoColor=white" alt="MySQL 8.4" />
  <img src="https://img.shields.io/badge/Redis-7--alpine-991B1B?style=flat-square&amp;labelColor=1F3D2B&amp;logo=redis&amp;logoColor=white" alt="Redis 7 Alpine" />
</p>

Dokumen ini menyediakan konfigurasi container untuk menjalankan Nusawache, baik dalam mode hibrida (hanya MySQL dan Redis di Docker, sementara Rust dan Vite berjalan native di host) maupun mode full-stack container siap deploy. Untuk instalasi tanpa container, lihat [INSTALLATION_WINDOWS.md](INSTALLATION_WINDOWS.md), [INSTALLATION_MACOS.md](INSTALLATION_MACOS.md), [INSTALLATION_LINUX.md](INSTALLATION_LINUX.md), atau indeks [INSTALLATION.md](INSTALLATION.md).

> Catatan repositori: file `Dockerfile`, `.dockerignore`, dan `compose*.yaml` sengaja belum disimpan di root repositori agar struktur root tetap ringkas. Salin blok konfigurasi di bawah ini ke root folder proyek lokal Anda saat ingin memakai Docker.

---

## 1. Prasyarat Docker

- Docker Engine `24+` atau Docker Desktop `4.30+` (dengan WSL 2 di Windows, atau Docker Desktop / OrbStack di macOS).
- Plugin `docker compose` v2 (`docker compose version`).
- Minimal `4 GB` RAM bebas yang dialokasikan ke VM Docker saat membangun stage Rust `cargo build --release`.

---

## 2. Opsi A: hanya MySQL 8.4 dan Redis 7 di Docker (development cepat)

Mode ini cocok untuk developer di Windows, macOS, atau Linux yang ingin kompilasi inkremental Cargo dan HMR Vite tetap kencang di host tanpa perlu memasang MySQL Server langsung di sistem operasi.

1. Buat file `compose.db.yaml` di root proyek:

```yaml
services:
  mysql:
    image: mysql:8.4
    container_name: nusawache-mysql
    restart: unless-stopped
    command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
    environment:
      MYSQL_DATABASE: ai_tolong_buatkan
      MYSQL_ROOT_PASSWORD: local_root_password
    ports:
      - "3306:3306"
    volumes:
      - nusawache_mysql:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-plocal_root_password"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: nusawache-redis
    restart: unless-stopped
    ports:
      - "6379:6379"

volumes:
  nusawache_mysql:
```

2. Nyalakan database dan tunggu status `healthy`:

```bash
docker compose -f compose.db.yaml up -d
docker compose -f compose.db.yaml ps
```

3. Salin `.env.example` menjadi `.env`, lalu sesuaikan:

```ini
DATABASE_URL=mysql://root:local_root_password@127.0.0.1:3306/ai_tolong_buatkan
REDIS_URL=redis://127.0.0.1:6379
SESSION_ENCRYPT=true
```

4. Jalankan aplikasi secara native dari host:

```bash
cargo run -- key:generate
cargo run -- migrate --seed
npm install
npm run build
cargo run -- serve --port 8000
```

---

## 3. Opsi B: Full-stack container (`.dockerignore`, `Dockerfile`, dan `compose.full.yaml`)

### Langkah 1: buat `.dockerignore`

File `.dockerignore` mencegah konteks build mengirim folder `target/` dan `node_modules/` lokal (yang bisa berukuran beberapa gigabyte) serta melindungi file `.env` agar tidak pernah terbawa ke dalam layer image:

```dockerignore
.env
.env.*
!.env.example
.git
.github
node_modules
target
public/build
public/hot
storage/app/nusawache/evidence/*
storage/app/nusawache/packs/*
storage/app/nusawache/tts/*
storage/logs/*
```

### Langkah 2: buat multi-stage `Dockerfile`

```dockerfile
# Stage 1: Build bundle frontend dengan Node.js 24 dan Vite Plus
FROM node:24-alpine AS frontend
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY resources ./resources
COPY public ./public
COPY tsconfig.json vite.config.ts ./
RUN npm run build

# Stage 2: Build binary rilis Rust 1.99
FROM rust:1.99-bookworm AS backend
WORKDIR /app
RUN apt-get update && apt-get install -y pkg-config libssl-dev && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock build.rs ./
COPY database ./database
COPY src ./src
COPY --from=frontend /app/public/build ./public/build
RUN cargo build --release

# Stage 3: Image runtime minimal Debian Bookworm
FROM debian:bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y ca-certificates libssl3 curl && rm -rf /var/lib/apt/lists/*
COPY --from=backend /app/target/release/ai_tolong_buatkan /usr/local/bin/nusawache
COPY --from=frontend /app/public ./public
COPY resources/views ./resources/views
COPY storage/app/nusawache/samples ./storage/app/nusawache/samples
RUN mkdir -p storage/app/nusawache/evidence \
             storage/app/nusawache/packs \
             storage/app/nusawache/tts \
             storage/logs
ENV APP_ENV=production \
    APP_DEBUG=false
EXPOSE 8000
CMD ["nusawache", "serve", "--host", "0.0.0.0", "--port", "8000"]
```

Penjelasan tiap stage pada `Dockerfile`:

- Stage `frontend` menyalin `.npmrc` (`ignore-scripts=true`) dan menjalankan `npm ci` serta `npm run build` untuk menghasilkan `public/build/`.
- Stage `backend` menyalin `build.rs`, `database/`, dan `src/` agar makro `laravel::db::migrations!` menyematkan ke-22 migrasi ke dalam binary `/app/target/release/ai_tolong_buatkan` yang memakai allocator `mimalloc`.
- Stage `runtime` hanya berisi binary `nusawache`, sertifikat TLS sistem (`ca-certificates`, `libssl3`) untuk memanggil API eksternal (Gemini, Resend, Google OAuth, RajaOngkir, BinderByte, Biteship, Telegram), folder `public/` (termasuk `public/build/`, `offline.html`, `sw.js`, dan `images/`), template HTML `resources/views/` (`app.html`, `errors/4xx.html`, `errors/5xx.html`), serta direktori `storage/app/nusawache/*`. Toolchain Rust dan Node.js tidak ikut terbawa ke image akhir.

### Langkah 3: buat `compose.full.yaml`

```yaml
services:
  mysql:
    image: mysql:8.4
    restart: unless-stopped
    command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
    environment:
      MYSQL_DATABASE: ai_tolong_buatkan
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:-ganti_password_kuat}
    volumes:
      - nusawache_mysql:/var/lib/mysql
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h 127.0.0.1 -p$$MYSQL_ROOT_PASSWORD"]
      interval: 5s
      timeout: 5s
      retries: 12

  redis:
    image: redis:7-alpine
    restart: unless-stopped

  app:
    build: .
    restart: unless-stopped
    env_file:
      - .env
    environment:
      DATABASE_URL: mysql://root:${DB_ROOT_PASSWORD:-ganti_password_kuat}@mysql:3306/ai_tolong_buatkan
      REDIS_URL: redis://redis:6379
      SESSION_ENCRYPT: "true"
    ports:
      - "8000:8000"
    volumes:
      - nusawache_storage:/app/storage
    depends_on:
      mysql:
        condition: service_healthy
      redis:
        condition: service_started
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://127.0.0.1:8000/up"]
      interval: 15s
      timeout: 5s
      retries: 5

volumes:
  nusawache_mysql:
  nusawache_storage:
```

### Langkah 4: siapkan `.env`, build, migrasi, dan jalankan

1. Pastikan file `.env` sudah ada di root proyek dan memiliki `APP_KEY=base64:...` (jika belum punya Cargo di host, Anda dapat mengisi 32 byte acak Base64: `APP_KEY=base64:$(openssl rand -base64 32)`).
2. Bangun image dan nyalakan stack:

```bash
docker compose -f compose.full.yaml build
docker compose -f compose.full.yaml up -d mysql redis
# Jalankan migrasi + data Sandbox (hapus --seed bila di server produksi tanpa akun demo)
docker compose -f compose.full.yaml run --rm app nusawache migrate --seed
docker compose -f compose.full.yaml up -d app
```

3. Cek status kesehatan dan log:

```bash
docker compose -f compose.full.yaml ps
docker compose -f compose.full.yaml logs -f app
curl -fsS http://127.0.0.1:8000/api/system-status
```

---

## 4. Operasi harian dan backup pada container

Mencadangkan database MySQL dan volume `nusawache_storage` dari host:

```bash
# 1. Dump database dari container mysql
docker compose -f compose.full.yaml exec -T mysql \
  sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction ai_tolong_buatkan' \
  > backup_nusawache_$(date +%F).sql

# 2. Salin arsip bukti, PDF banding, dan cache TTS dari container app
docker compose -f compose.full.yaml cp app:/app/storage/app/nusawache ./backup_storage_$(date +%F)
```

Menjalankan migrasi baru setelah `git pull`:

```bash
docker compose -f compose.full.yaml build app
docker compose -f compose.full.yaml run --rm app nusawache migrate
docker compose -f compose.full.yaml up -d app
```

---

## 5. Troubleshooting Docker

| Gejala | Penyebab yang sering terjadi | Solusi |
| --- | --- | --- |
| Container `app` gagal konek ke `127.0.0.1:3306` | `DATABASE_URL` dari `.env` mengarah ke `127.0.0.1` milik container `app`, bukan service `mysql` | Pastikan blok `environment:` di `compose.full.yaml` menimpa host menjadi `@mysql:3306` |
| Port `3306` gagal bind saat `compose.db.yaml` dijalankan | Laragon atau MySQL lokal di host sudah menduduki port `3306` | Matikan MySQL host terlebih dahulu, atau ubah mapping port menjadi `"3307:3306"` dan sesuaikan port di `DATABASE_URL` |
| Build stage `backend` berhenti dengan kode `137` (`SIGKILL`) | Kehabisan memori (OOM) di VM Docker Desktop | Naikkan batas memori Docker Desktop ke minimal `4 GB` (disarankan `6 GB`) |
| Berkas bukti atau PDF banding hilang saat container dibuat ulang | Direktori `/app/storage` belum dipetakan ke named volume | Pastikan `nusawache_storage:/app/storage` aktif pada `compose.full.yaml` dan jangan menjalankan `down -v` di produksi |
| `tag rust:1.99-bookworm not found` pada mirror tertentu | Tag spesifik belum tersinkron di registry mirror lokal | Gunakan `FROM rust:bookworm AS backend` lalu tambahkan `RUN rustup update stable` sebelum `cargo build --release` |
