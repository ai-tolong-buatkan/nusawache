# Panduan Pembuatan Fitur dan Pengembangan Kode (Developer Guide)

<p>
  <img src="https://img.shields.io/badge/Rust-1.99-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/laravel--rust-0.5-B91C1C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=laravel&amp;logoColor=white" alt="laravel-rust" />
  <img src="https://img.shields.io/badge/React-19.3-0E7490?style=flat-square&amp;labelColor=1F3D2B&amp;logo=react&amp;logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/Inertia.js-3.11-6D28D9?style=flat-square&amp;labelColor=1F3D2B&amp;logo=inertia&amp;logoColor=white" alt="Inertia.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-1D4ED8?style=flat-square&amp;labelColor=1F3D2B&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4.3.3-0369A1?style=flat-square&amp;labelColor=1F3D2B&amp;logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Vite%20Plus-1.8.0-5B21B6?style=flat-square&amp;labelColor=1F3D2B&amp;logo=vite&amp;logoColor=white" alt="Vite Plus" />
  <img src="https://img.shields.io/badge/i18next-TranslationSchema-0F766E?style=flat-square&amp;labelColor=1F3D2B&amp;logo=i18next&amp;logoColor=white" alt="i18next" />
  <img src="https://img.shields.io/badge/npm-check%20%26%20build-A12828?style=flat-square&amp;labelColor=1F3D2B&amp;logo=npm&amp;logoColor=white" alt="npm" />
</p>

Dokumen ini memandu developer yang ingin menambah migrasi, model, endpoint Rust, halaman React Inertia, terjemahan 8 bahasa, tool AI agent, aset Open Graph, atau pengujian otomatis baru di dalam Nusawache tanpa merusak pola arsitektur dan standar kualitas yang sudah berlaku.

---

## 1. Standar kode dan aturan repositori

Setiap perubahan kode harus lolos dari lima gerbang pemeriksaan berikut sebelum dianggap selesai:

1. `npm run check:fix` menjalankan formatter dan linter `vite-plus` (`printWidth: 120`, `tabWidth: 4`, `singleQuote: true`, `denyWarnings: true`, `typeAware: true`).
2. `npm run types:check` menjalankan `tsc --noEmit` dengan `strict: true`.
3. `npm run build` memastikan seluruh halaman dan chunk lazy-load berhasil dibundel ke `public/build/`.
4. `cargo clippy --all-targets -- -D warnings` menolak seluruh warning Rust termasuk di dalam `tests/`.
5. `cargo test` menjalankan seluruh unit, API, route, dan E2E test (`32` tes saat ini).

Konvensi penting:

- Lebar baris maksimal `120` kolom baik di Rust (`rustfmt.toml`) maupun TypeScript (`vite.config.ts`).
- `.npmrc` menetapkan `ignore-scripts=true`. Saat memasang paket npm baru, skrip `postinstall` tidak dijalankan secara otomatis demi keamanan rantai pasok.
- Semua nilai uang Rupiah di database dan Rust wajib bertipe bilangan bulat `i64` (`BIGINT` dalam satuan Rupiah penuh), sedangkan tarif persentase kontrak atau margin disimpan dalam basis poin `i32` (`100` bps = `1,00%`, `10_000` bps = `100%`) untuk mencegah kesalahan pembulatan floating-point.
- Gunakan `user.owner_id()` (bukan `user.id`) saat mengakses data bisnis (`stores`, `settlement_rows`, `sku_costs`, `approval_gates`, `dispute_packs`, `audit_logs`, dan tabel operasional) agar akun anggota staf (`team_owner_id`) membaca ruang kerja pemilik toko yang sama.

---

## 2. Membuat file migrasi database baru

Migrasi bersifat forward-only dan dipantau otomatis oleh `build.rs`. Jangan pernah mengubah file migrasi lama yang sudah pernah dijalankan.

1. Buat file baru di `database/migrations/` dengan format penamaan kronologis `YYYY_MM_DD_NNNNNN_deskripsi_tabel.rs`, misalnya `2026_12_28_000001_create_supplier_invoices_table.rs`:

```rust
use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("supplier_invoices", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("invoice_no").length(80);
            table.big_integer("amount_idr").default(0);
            table.string("status").length(32).default("pending");
            table.timestamps();

            table.unique(["user_id", "invoice_no"]);
            table.index(["user_id", "status"]);
        })
        .await
}
```

2. Jalankan migrasi ke MySQL lokal:

```bash
cargo run -- migrate
```

Karena `src/app.rs` memanggil `laravel::db::migrations!(fn migrations = "database/migrations");` dan `build.rs` mengawasi folder tersebut, Anda tidak perlu mendaftarkan nama file migrasi secara manual di `mod.rs`.

---

## 3. Membuat file model baru

1. Buat file di `src/models/supplier_invoice.rs`:

```rust
use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "supplier_invoices")]
pub struct SupplierInvoice {
    pub id: u64,
    pub user_id: u64,
    pub invoice_no: String,
    #[default]
    pub amount_idr: i64,
    #[default]
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
```

Gunakan atribut `#[serde(skip)]` pada field sensitif (seperti hash token, password, atau rahasia kriptografi) agar field tersebut tidak pernah ikut terkirim ke props JSON Inertia.

2. Ekspor model baru di `src/models/mod.rs`:

```rust
mod supplier_invoice;
pub use supplier_invoice::SupplierInvoice;
```

---

## 4. Membuat handler HTTP, validasi input, RBAC, dan jejak audit

1. Definisikan struct input tervalidasi menggunakan `#[laravel::input]`. Pakai `#[validate(authenticated)]` untuk endpoint di belakang sesi login, atau `#[validate(anyone)]` untuk form publik/guest:

```rust
use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use serde_json::json;

use crate::models::{SupplierInvoice, User};
use crate::services::audit;
use crate::services::crypto::format_idr;

#[laravel::input]
#[validate(authenticated)]
pub struct StoreInvoiceInput {
    #[validate(required, max_length(80))]
    pub invoice_no: String,
    pub amount_idr: i64,
}
```

2. Selalu cek izin peran pada baris awal handler, gunakan `user.owner_id()`, dan catat aksi perubahan state ke `audit::record`:

```rust
pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<StoreInvoiceInput>,
) -> laravel::Result<Redirect> {
    if !user.can_ingest_csv() {
        return Err(laravel::abort_with(
            403,
            "Hanya Pemilik Toko atau Admin Keuangan yang dapat mencatat tagihan pemasok.",
        ));
    }
    if input.amount_idr <= 0 {
        return Err(laravel::abort_with(422, "Nominal tagihan harus lebih besar dari Rp 0."));
    }

    let owner_id = user.owner_id();
    let created = create!(SupplierInvoice {
        user_id: owner_id,
        invoice_no: input.invoice_no.trim(),
        amount_idr: input.amount_idr,
        status: "pending",
    })
    .await?;

    audit::record(
        owner_id,
        "HUMAN",
        &user.name,
        "ingest",
        &format!("Catat tagihan pemasok {} ({})", created.invoice_no, format_idr(created.amount_idr)),
        &created.invoice_no,
        &json!({ "id": created.id, "amount_idr": created.amount_idr }),
        "Tercatat",
    )
    .await?;

    inertia::flash("toast", "Tagihan pemasok berhasil disimpan.")?;
    Ok(Redirect::back())
}
```

Catatan urutan parameter handler `laravel-rust`: jika sebuah handler menerima extractor `request: Request` mentah bersama extractor lain (misalnya `Inertia` atau `Params<T>`), letakkan `request: Request` sebagai parameter terakhir karena `Request` mengonsumsi body request.

3. Saat mengirim data ke halaman yang juga boleh dibuka oleh `warehouse_admin`, periksa `user.can_view_financials()`. Bila bernilai `false`, kirim `0` atau `None` untuk seluruh nominal Rupiah langsung dari backend.

---

## 5. Mendaftarkan route dan metadata Open Graph

1. Tambahkan modul handler baru di `src/http/handlers/mod.rs`.
2. Daftarkan route di `src/routes/web.rs` (untuk halaman Inertia dan aksi form ber-CSRF) atau `src/routes/api.rs` (untuk endpoint JSON/stream tanpa sesi cookie).
3. Untuk route `GET` yang menampilkan halaman, lampirkan `.with_head(page_head(...))` di `src/routes/web.rs` dan siapkan gambar PNG ukuran `1200x630` di `public/images/og/<slug>.png` (tanpa badge pill di atas judul agar konsisten dengan 14 OG image lainnya).

---

## 6. Membuat halaman React Inertia baru

1. Buat komponen halaman di `resources/js/pages/`, misalnya `resources/js/pages/Invoices/Index.tsx`.
2. Untuk halaman ruang kerja setelah login, bungkus konten dengan `AppShell` dari `resources/js/layouts/AppShell.tsx` (tambahkan key baru ke union `NavKey` dan `NAV_GROUPS` bila halaman masuk ke menu utama).
3. Untuk halaman publik, gunakan `CredixNavbar` dan `CredixFooter`.
4. Jika halaman termasuk ruang kerja yang memiliki kartu profil pengguna di kiri bawah sidebar, pastikan prefix URL-nya terdaftar pada `APP_WORKSPACE_PREFIXES` di `resources/js/components/AccessibilityWidget.tsx` agar tombol mengambang aksesibilitas otomatis berpindah ke kanan bawah.

---

## 7. Menambah terjemahan 8 bahasa, RTL, dan FAQ

Nusawache menerapkan skema tipe terjemahan ketat dari `resources/js/i18n/locales/id.ts` (`export type TranslationSchema = typeof id`).

1. Tambahkan key baru terlebih dahulu di `resources/js/i18n/locales/id.ts`.
2. Tambahkan key yang persis sama ke 7 file bahasa lainnya: `en.ts`, `zh.ts`, `hi.ts`, `es.ts`, `fr.ts`, `ar.ts`, dan `pt.ts`. Jika ada satu bahasa yang terlewat, `npm run types:check` akan langsung menggagalkan kompilasi dengan pesan properti hilang pada `TranslationSchema`.
3. Untuk dukungan bahasa Arab (`ar`, `dir="rtl"`), hindari penempatan posisi horizontal kaku yang tidak perlu jika bisa memakai flexbox/grid alami, dan pastikan placeholder input serta teks FAQ ikut menggunakan terjemahan dari locale aktif.
4. Untuk menambah item FAQ di `/contact`, perbarui ke-8 file di `resources/js/i18n/faqs/{id,en,zh,hi,es,fr,ar,pt}.ts`.
5. Untuk menambah jenis kode error baru, perbarui union `ErrorKind` dan ke-8 kamus bahasa di `resources/js/i18n/errorCopy.ts`.

---

## 8. Menambah AI tool baru pada `NusawacheAgent`

1. Buka `src/ai/agents/nusawache_agent.rs`.
2. Tentukan klasifikasi risiko tool:
   - Gunakan `#[ai::tool]` biasa untuk tool Tier 0 yang hanya membaca atau menghitung angka deterministik tanpa efek samping permanen, lalu rekam eksekusinya dengan helper `log_step(...)`.
   - Gunakan `#[ai::tool(approve)]` untuk tool Tier 2 yang menulis perubahan harga, mengunci pajak, atau mengirim klaim keluar. Wajibkan parameter `gate_id`, `approval_token`, dan `idempotency_key`, lalu verifikasi token memakai `verify_approval_token(&approval_token, gate.approval_token_hash.as_deref())` sebelum menjalankan aksi.
3. Daftarkan fungsi tool tersebut ke dalam atribut `#[derive(Tools)]` / daftar tool pada `NusawacheAgent`, dan sediakan jalur eksekusi deterministik yang setara di `src/actions/agent_orchestrator.rs` agar mode `deterministic_fallback` tetap memiliki kemampuan yang sama saat `GEMINI_API_KEY` kosong.

---

## 9. Menulis pengujian otomatis (`#[laravel::test]`)

Tambahkan fungsi pengujian baru di `tests/nusawache_e2e.rs` (atau file tes baru di `tests/`):

```rust
use app::models::User;
use laravel::testing::prelude::*;

#[laravel::test]
async fn warehouse_cannot_access_restricted_mutation(app: Application) -> laravel::Result<()> {
    let warehouse = User::factory().with_role("warehouse_admin").create().await?;

    app.post("/agent/runs")
        .acting_as(&warehouse)
        .json(serde_json::json!({ "goal_prompt": "Uji akses" }))
        .await
        .assert_status(403);

    Ok(())
}
```

Saat `#[laravel::test]` berjalan, `src/testing.rs` otomatis menyiapkan lingkungan terisolasi dengan `BCRYPT_ROUNDS=4`, session dan cache di memori, `MAIL_MAILER=log`, serta migrasi database bersih. Untuk menguji integrasi HTTP eksternal (Resend, RajaOngkir, BinderByte, Biteship, Gemini), gunakan HTTP client fake dari `laravel::testing` agar tes tidak bergantung pada jaringan internet dan tidak memakan kuota API nyata.
