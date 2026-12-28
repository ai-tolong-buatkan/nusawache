# Skema Database MySQL dan Katalog 31 Migrasi

<p>
  <img src="https://img.shields.io/badge/MySQL-8.x%20utf8mb4-005B82?style=flat-square&amp;labelColor=1F3D2B&amp;logo=mysql&amp;logoColor=white" alt="MySQL 8.x" />
  <img src="https://img.shields.io/badge/Redis-7.x%20opsional-991B1B?style=flat-square&amp;labelColor=1F3D2B&amp;logo=redis&amp;logoColor=white" alt="Redis 7.x opsional" />
  <img src="https://img.shields.io/badge/laravel--rust-31%20Migrasi-B91C1C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=laravel&amp;logoColor=white" alt="31 migrasi laravel-rust" />
  <img src="https://img.shields.io/badge/Rust-19%20File%20Model-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="19 file model Rust" />
  <img src="https://img.shields.io/badge/Mermaid-ERD-BE185D?style=flat-square&amp;labelColor=1F3D2B&amp;logo=mermaid&amp;logoColor=white" alt="Mermaid ERD" />
</p>

Dokumen ini memetakan seluruh tabel database MySQL 8.x yang dibentuk oleh `31` file migrasi forward-only di `database/migrations/`, lengkap dengan diagram relasi entitas, tipe kolom, nilai default, indeks, dan aturan penghapusan berantai (`ON DELETE CASCADE`).

---

## 1. Diagram relasi entitas (ERD)

```mermaid
erDiagram
    users ||--o{ users : "team_owner_id"
    users ||--o{ stores : "user_id"
    users ||--o{ sku_costs : "user_id"
    users ||--o{ settlement_rows : "user_id"
    stores ||--o{ settlement_rows : "store_id"
    users ||--o{ tax_bupot_rows : "user_id"
    stores ||--o{ tax_bupot_rows : "store_id"
    users ||--o{ evidence_vault : "user_id"
    users ||--o{ agent_runs : "user_id"
    agent_runs ||--o{ agent_steps : "agent_run_id"
    users ||--o{ approval_gates : "user_id"
    agent_runs ||--o{ approval_gates : "agent_run_id"
    users ||--o{ dispute_packs : "user_id"
    approval_gates ||--o{ dispute_packs : "approval_gate_id"
    users ||--o{ audit_logs : "user_id"
    users ||--o{ cod_return_inspections : "user_id"
    evidence_vault ||--o{ cod_return_inspections : "evidence_item_id"
    users ||--o{ operating_expenses : "user_id"
    users ||--o{ store_rules : "user_id"
    users ||--o{ promo_proposals : "user_id"
    users ||--o{ cod_risk_reviews : "user_id"
    users ||--o{ email_verification_tokens : "user_id"
    users ||--o{ password_reset_tokens : "user_id"
    users ||--o{ saas_subscriptions : "user_id"
    roles ||--o{ role_has_permissions : "role_id"
    permissions ||--o{ role_has_permissions : "permission_id"
    roles ||--o{ model_has_roles : "role_id"
    agent_conversations ||--o{ agent_conversation_messages : "conversation_id"
```

Seluruh data bisnis dimiliki oleh pemilik workspace (`owner_id`). Ketika anggota staf (`finance_admin`, `warehouse_admin`, `accountant`) login, mereka memiliki `team_owner_id` yang menunjuk ke `users.id` milik pemilik toko sehingga query bisnis menggunakan `user.owner_id()`.

---

## 2. Katalog kronologis 31 file migrasi

Migrasi bersifat forward-only: file migrasi yang sudah dijalankan tidak boleh diedit; setiap perubahan skema harus ditambahkan sebagai file migrasi baru.

> **Catatan deploy (`2026_12_26_000001_*`):** Dua file migrasi (`add_google_social_login_to_users_table` dan `add_security_columns_to_users_table`) memakai awalan timestamp kembar. Jangan mengganti nama file tersebut karena bisa merusak riwayat tabel migrasi di database yang sudah aktif. Saat rilis atau menarik perubahan baru, selalu jalankan `cargo run -- migrate` lalu pastikan `cargo run -- migrate:status` tidak menyisakan status `pending` atau `pending, out of order` sebelum menyalakan aplikasi.

| No | Nama file di `database/migrations/` | Operasi skema |
| ---: | --- | --- |
| 1 | `0001_01_01_000000_create_users_table.rs` | Membuat tabel `users` dasar (`id`, `name`, `email`, `email_verified_at`, `password`, `remember_token`, `timestamps`). |
| 2 | `0001_01_01_000001_create_sessions_table.rs` | Menjalankan makro `laravel::session::table!()` untuk tabel `sessions`. |
| 3 | `0001_01_01_000002_create_cache_table.rs` | Menjalankan makro `laravel::cache::tables!()` untuk tabel `cache` dan `cache_locks`. |
| 4 | `0001_01_01_000003_create_jobs_table.rs` | Menjalankan makro `laravel::queue::tables!()` untuk tabel `jobs` dan `failed_jobs`. |
| 5 | `2026_12_25_000001_add_kawalcair_fields_to_users_table.rs` | Menambahkan `role`, `entity_name`, `npwp16`, `tax_status`, `has_exemption_letter`, dan `is_sandbox` ke `users`. |
| 6 | `2026_12_25_000002_create_ai_tables.rs` | Membuat tabel `agent_conversations` untuk percakapan `laravel::ai`. |
| 7 | `2026_12_25_000003_create_stores_table.rs` | Membuat tabel `stores` dengan unique key `(user_id, platform, shop_code)`. |
| 8 | `2026_12_25_000004_create_sku_costs_table.rs` | Membuat tabel `sku_costs` dengan unique key `(user_id, sku_code)`. |
| 9 | `2026_12_25_000005_create_settlement_rows_table.rs` | Membuat tabel `settlement_rows` dengan unique key `(store_id, order_code)` untuk impor CSV idempoten. |
| 10 | `2026_12_25_000006_create_tax_bupot_rows_table.rs` | Membuat tabel `tax_bupot_rows` dengan unique key `(user_id, bupot_number, order_code)`. |
| 11 | `2026_12_25_000007_create_evidence_vault_table.rs` | Membuat tabel `evidence_vault` berindeks `(user_id, order_code)`. |
| 12 | `2026_12_25_000008_create_agent_runs_table.rs` | Membuat tabel `agent_runs` dengan `run_code` unik. |
| 13 | `2026_12_25_000009_create_agent_steps_table.rs` | Membuat tabel `agent_steps` berindeks `(agent_run_id, step_order)`. |
| 14 | `2026_12_25_000010_create_approval_gates_table.rs` | Membuat tabel `approval_gates` dengan `idempotency_key` unik. |
| 15 | `2026_12_25_000011_create_dispute_packs_table.rs` | Membuat tabel `dispute_packs` untuk arsip PDF dan CSV hasil persetujuan. |
| 16 | `2026_12_25_000012_create_audit_logs_table.rs` | Membuat tabel append-only `audit_logs` ber-hash SHA-256. |
| 17 | `2026_12_25_000013_create_agent_conversation_messages_table.rs` | Membuat tabel `agent_conversation_messages` berelasi ke `agent_conversations`. |
| 18 | `2026_12_26_000001_add_google_social_login_to_users_table.rs` | Mengubah `users.password` menjadi nullable serta menambah `provider`, `provider_id`, `avatar_url`, dan unique `(provider, provider_id)`. |
| 19 | `2026_12_27_000001_add_claim_tracking_to_dispute_packs.rs` | Menambahkan `claim_status` dan `marketplace_ticket_no` ke `dispute_packs`. |
| 20 | `2026_12_27_000002_create_tier1_and_ocr_hitl_tables.rs` | Menambah `users.team_owner_id`, menambah `recovered_amount_idr` & `claim_note` ke `dispute_packs`, serta membuat 5 tabel operasional: `cod_return_inspections`, `operating_expenses`, `store_rules`, `promo_proposals`, dan `cod_risk_reviews`. |
| 21 | `2026_12_27_000003_create_security_hardening_tables.rs` | Menambah 4 kolom 2FA TOTP ke `users` serta membuat tabel `email_verification_tokens`. |
| 22 | `2026_12_27_000004_create_password_reset_tokens_table.rs` | Membuat tabel `password_reset_tokens`. |
| 23 | `2026_12_26_000001_add_security_columns_to_users_table.rs` | Menambah `is_active`, `suspended_reason`, `failed_login_attempts`, `locked_until`, `last_login_at`, dan `last_login_ip` ke `users`. |
| 24 | `2026_12_26_000002_create_roles_table.rs` | Membuat tabel `roles` dengan unique `(name, guard_name)`. |
| 25 | `2026_12_26_000003_create_permissions_table.rs` | Membuat tabel `permissions` dengan unique `(name, guard_name)`. |
| 26 | `2026_12_26_000004_create_role_has_permissions_table.rs` | Membuat pivot `role_has_permissions` dengan FK cascade & unique `(permission_id, role_id)`. |
| 27 | `2026_12_26_000005_create_model_has_roles_table.rs` | Membuat pivot `model_has_roles` dengan FK `role_id`, unique `(role_id, model_type, model_id)`, dan index `(model_type, model_id)`. |
| 28 | `2026_12_27_000005_add_plan_tier_to_users_table.rs` | Menambah kolom `plan_tier` (`VARCHAR(24)`, default `''`) ke `users`. |
| 29 | `2026_12_27_000006_create_saas_subscriptions_table.rs` | Membuat tabel `saas_subscriptions` untuk transaksi Midtrans Snap (`order_code` unik, index `(user_id, status)`). |
| 30 | `2026_12_28_000001_backfill_registered_users_free_plan.rs` | Mengisi `plan_tier = 'free'` bagi akun non-sandbox non-super_admin yang kolomnya kosong. |
| 31 | `2026_12_28_000002_add_min_tier_to_permissions_table.rs` | Menambah kolom `min_tier` (`VARCHAR(24)`, default `''`) ke `permissions` untuk feature gating paket SaaS. |

---

## 3. Spesifikasi kolom tabel bisnis dan keamanan

### A. `users` (model `User` di `src/models/user.rs`)

Hasil gabungan migrasi #1, #5, #18, #20, #21, #23, #28, dan #30 (tambahan keamanan & SaaS: `is_active`, `suspended_reason`, `failed_login_attempts`, `locked_until`, `last_login_at`, `last_login_ip`, serta `plan_tier` = `free`/`plus`/`pro`/`internal`):

| Kolom | Tipe SQL | Nullable / Default | Keterangan |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto-increment | ID pengguna |
| `name` | `VARCHAR(255)` | wajib | Nama pengguna |
| `email` | `VARCHAR(255)` | wajib, `UNIQUE` | Alamat email login |
| `email_verified_at` | `TIMESTAMP` | nullable | Waktu verifikasi email berhasil |
| `password` | `VARCHAR(255)` | nullable | Hash `bcrypt` (nullable untuk akun murni Google OAuth; `#[serde(skip)]`) |
| `remember_token` | `VARCHAR(100)` | nullable | Token sesi remember-me (`#[serde(skip)]`) |
| `provider`, `provider_id` | `VARCHAR(32)`, `VARCHAR(191)` | nullable, `UNIQUE(provider, provider_id)` | Identitas OAuth (`google`) |
| `avatar_url` | `VARCHAR(500)` | nullable | URL foto profil OAuth |
| `role` | `VARCHAR(32)` | default `'owner'` | `owner`, `finance_admin`, `warehouse_admin`, atau `accountant` |
| `entity_name` | `VARCHAR(160)` | default `'Toko Fesyen Nusantara'` | Nama badan usaha / toko |
| `npwp16` | `VARCHAR(32)` | default `'3273012405910004'` | NPWP 16 digit untuk rekap Coretax |
| `tax_status` | `VARCHAR(32)` | default `'under_500m'` | Kategori status omzet pajak PMK 37/2025 |
| `has_exemption_letter` | `TINYINT(1)` | default `true` | Status kepemilikan Surat Pernyataan bebas PPh 22 di bawah Rp 500 juta |
| `is_sandbox` | `TINYINT(1)` | default `false` | Penanda akun Judge Sandbox (melewati email alert login baru) |
| `team_owner_id` | `BIGINT UNSIGNED` | nullable, `INDEX` | ID pemilik workspace bila pengguna adalah anggota staf undangan |
| `two_factor_secret` | `TEXT` | nullable | Rahasia TOTP Base32 terenkripsi `APP_KEY` (`#[serde(skip)]`) |
| `two_factor_recovery_codes` | `TEXT` | nullable | JSON array 8 hash SHA-256 kode pemulihan (`#[serde(skip)]`) |
| `two_factor_confirmed_at` | `TIMESTAMP` | nullable | Waktu aktivasi 2FA dikonfirmasi dengan kode 6 digit |
| `two_factor_last_step` | `BIGINT` | nullable | Langkah waktu TOTP terakhir yang diterima untuk mencegah replay (`#[serde(skip)]`) |
| `created_at`, `updated_at` | `TIMESTAMP` | otomatis | Waktu pembuatan dan pembaruan baris |

### B. `stores` (model `Store`)

- Kolom: `id` (PK), `user_id` (FK -> `users.id` cascade delete), `name` (`VARCHAR(120)`), `platform` (`VARCHAR(32)`: `shopee`, `tiktok`, `tokopedia`), `shop_code` (`VARCHAR(64)`), `contract_fee_bps` (`INT`, default `600` = `6,0%`), `active` (`BOOL`, default `true`), `created_at`, `updated_at`.
- Constraint: `UNIQUE(user_id, platform, shop_code)`.

### C. `sku_costs` (model `SkuCost`)

- Kolom: `id` (PK), `user_id` (FK cascade), `sku_code` (`VARCHAR(80)`), `sku_name` (`VARCHAR(160)`), `category` (`VARCHAR(64)`), `current_price_idr` (`BIGINT`), `hpp_idr` (`BIGINT`), `packaging_cost_idr` (`BIGINT`, default `3500`), `target_margin_bps` (`INT`, default `1000` = `10,0%`), `cod_paused_regions_json` (`TEXT`, JSON daftar provinsi blokir COD), `created_at`, `updated_at`.
- Constraint: `UNIQUE(user_id, sku_code)`.

### D. `settlement_rows` (model `SettlementRow`)

| Kolom | Tipe SQL | Default / Aturan | Keterangan |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` PK | auto-increment | ID baris mutasi |
| `user_id` | `BIGINT UNSIGNED` | FK -> `users.id` cascade | Pemilik workspace |
| `store_id` | `BIGINT UNSIGNED` | FK -> `stores.id` cascade | Toko asal transaksi |
| `platform` | `VARCHAR(32)` | wajib | `shopee`, `tiktok`, `tokopedia` |
| `order_code` | `VARCHAR(80)` | wajib | Nomor pesanan / Order SN / Invoice |
| `sku_code` | `VARCHAR(80)` | wajib | Kode SKU produk |
| `quantity` | `INT` | default `1` | Jumlah unit terjual |
| `order_status` | `VARCHAR(32)` | wajib | `completed`, `returned_cod`, `canceled`, `lost_parcel` |
| `payment_method` | `VARCHAR(24)` | wajib | `cod` atau `non_cod` |
| `shipping_region` | `VARCHAR(64)` | wajib | Provinsi pengiriman |
| `period_month` | `VARCHAR(16)` | wajib | Masa transaksi format `YYYY-MM` |
| `gross_amount_idr` | `BIGINT` | wajib | Nilai penjualan bruto (Rupiah) |
| `seller_voucher_idr`, `platform_voucher_idr` | `BIGINT` | default `0` | Potongan voucher toko vs subsidi platform |
| `admin_fee_idr`, `service_fee_idr`, `affiliate_fee_idr`, `ad_cost_idr`, `cod_return_fee_idr`, `pph22_withheld_idr` | `BIGINT` | default `0` | Komponen biaya, iklan, ongkir retur, dan PPh 22 yang dipotong |
| `actual_payout_idr` | `BIGINT` | wajib | Dana bersih aktual yang dicairkan (bisa negatif pada retur COD) |
| `expected_payout_idr`, `discrepancy_idr` | `BIGINT` | default `0` | Hasil kalkulasi forensik deterministik |
| `discrepancy_reason` | `VARCHAR(160)` | nullable | Klasifikasi penyebab selisih pencairan |
| `sla_deadline_at` | `TIMESTAMP` | nullable | Batas waktu pengajuan komplain ke marketplace |
| `settled_at` | `TIMESTAMP` | wajib | Tanggal pencairan dana |
| `import_batch_hash` | `VARCHAR(64)` | nullable | Hash SHA-256 berkas CSV sumber |
| `created_at`, `updated_at` | `TIMESTAMP` | otomatis | Timestamps |

Indeks & constraint `settlement_rows`: `UNIQUE(store_id, order_code)`, `INDEX(user_id, period_month)`, `INDEX(user_id, shipping_region)`.

### E. `tax_bupot_rows` (model `TaxBupotRow`)

- Kolom: `id` (PK), `user_id` (FK cascade), `store_id` (FK cascade), `platform` (`VARCHAR(32)`), `period_month` (`VARCHAR(16)`), `bupot_number` (`VARCHAR(80)`), `order_code` (`VARCHAR(80)`), `reported_dpp_idr` (`BIGINT`), `valid_dpp_idr` (`BIGINT`), `pph22_reported_idr` (`BIGINT`), `pph22_expected_idr` (`BIGINT`), `pph22_diff_idr` (`BIGINT`), `issue_note` (`VARCHAR(160)` nullable), `created_at`, `updated_at`.
- Constraint: `UNIQUE(user_id, bupot_number, order_code)`.

### F. `evidence_vault` (model `EvidenceItem`)

- Kolom: `id` (PK), `user_id` (FK cascade), `order_code` (`VARCHAR(80)`), `platform` (`VARCHAR(32)`), `weight_grams` (`INT`, default `0`), `description` (`VARCHAR(200)`), `file_path` (`VARCHAR(255)`), `mime_type` (`VARCHAR(64)`), `sha256_hash` (`VARCHAR(64)`), `uploaded_by` (`VARCHAR(100)`), `created_at`, `updated_at`.
- Indeks: `INDEX(user_id, order_code)`.

### G. `agent_runs` dan `agent_steps` (model `AgentRun` dan `AgentStep`)

- `agent_runs`: `id` (PK), `user_id` (FK cascade), `run_code` (`VARCHAR(48)` `UNIQUE`), `goal_prompt` (`TEXT`), `engine_mode` (`VARCHAR(32)`), `status` (`VARCHAR(32)`: `executing`, `awaiting_hitl`, `completed`), `orders_audited` (`INT`, default `0`), `summary_json` (`LONGTEXT`), `trace_sha256` (`VARCHAR(64)`), `started_at` (`TIMESTAMP`), `completed_at` (`TIMESTAMP` nullable), `created_at`, `updated_at`. Indeks: `INDEX(user_id, status)`.
- `agent_steps`: `id` (PK), `agent_run_id` (FK -> `agent_runs.id` cascade), `step_order` (`INT`), `tool_name` (`VARCHAR(80)`), `status` (`VARCHAR(24)`: `ok`, `warning`), `summary` (`VARCHAR(255)`), `input_json` (`LONGTEXT`), `output_json` (`LONGTEXT`), `latency_ms` (`INT`, default `0`), `created_at`, `updated_at`. Indeks: `INDEX(agent_run_id, step_order)`.

### H. `approval_gates` (model `ApprovalGate`)

- Kolom: `id` (PK), `user_id` (FK cascade), `agent_run_id` (FK -> `agent_runs.id` cascade), `gate_code` (`VARCHAR(32)`: `GATE_A`, `GATE_B`, `GATE_C`), `title` (`VARCHAR(160)`), `risk_tier` (`VARCHAR(16)`, default `'tier_2'`), `status` (`VARCHAR(24)`, default `'pending'`; nilai lain: `approved`, `rejected`, `replanned`), `impact_idr` (`BIGINT`, default `0`), `sla_deadline_at` (`TIMESTAMP` nullable), `before_json` (`LONGTEXT`), `proposed_json` (`LONGTEXT`), `edited_json` (`LONGTEXT` nullable), `decision_note` (`TEXT` nullable), `approver_id` (`BIGINT` nullable), `approver_name` (`VARCHAR(120)` nullable), `approval_token_hash` (`VARCHAR(64)` nullable), `idempotency_key` (`VARCHAR(80)` nullable `UNIQUE`), `decided_at` (`TIMESTAMP` nullable), `created_at`, `updated_at`.
- Indeks: `INDEX(user_id, status)`.

### I. `dispute_packs` (model `DisputePack`)

Hasil gabungan migrasi #15, #19, dan #20:

- Kolom: `id` (PK), `user_id` (FK cascade), `approval_gate_id` (FK -> `approval_gates.id` cascade), `pack_type` (`VARCHAR(32)`: `dispute_pdf`, `coretax_csv`, `pmk37_letter_pdf`, `sku_pricing_pdf`), `title` (`VARCHAR(180)`), `file_name` (`VARCHAR(180)`), `file_path` (`VARCHAR(255)`), `sha256_hash` (`VARCHAR(64)`), `total_amount_idr` (`BIGINT`, default `0`), `item_count` (`INT`, default `0`), `webhook_status` (`VARCHAR(120)`, default `'logged_local'`), `claim_status` (`VARCHAR(32)`, default `'draft'`; nilai valid: `draft`, `submitted`, `in_review`, `recovered`, `rejected`), `marketplace_ticket_no` (`VARCHAR(80)` nullable), `recovered_amount_idr` (`BIGINT`, default `0`), `claim_note` (`VARCHAR(300)` nullable), `created_at`, `updated_at`.
- Indeks: `INDEX(user_id, pack_type)`.

### J. `audit_logs` (model `AuditLog`)

- Kolom: `id` (PK), `user_id` (FK cascade), `actor_type` (`VARCHAR(16)`: `SYSTEM`, `AI_AGENT`, `HUMAN`, `SECURITY`), `actor_name` (`VARCHAR(120)`), `category` (`VARCHAR(24)`), `action` (`VARCHAR(180)`), `entity_ref` (`VARCHAR(120)`), `payload_json` (`LONGTEXT`), `payload_sha256` (`VARCHAR(64)`), `status` (`VARCHAR(32)`), `created_at`, `updated_at`.
- Indeks: `INDEX(user_id, category)`.

### K. Lima tabel operasional HITL Tier 1-2 (migrasi #20)

1. `cod_return_inspections` (model `CodReturnInspection`): `id`, `user_id` (FK cascade), `order_code` (`VARCHAR(80)`), `platform` (`VARCHAR(32)`), `sku_code` (`VARCHAR(80)`, default `'-'`), `awb_number` (`VARCHAR(80)` nullable), `physical_condition` (`VARCHAR(32)`: `good_restock`, `damaged_or_swapped`, `lost_in_transit`), `weight_grams` (`INT`, default `0`), `claim_amount_idr` (`BIGINT`, default `0`), `notes` (`VARCHAR(500)`), `evidence_item_id` (`BIGINT UNSIGNED` nullable), `ocr_raw_text` (`TEXT` nullable), `inspected_by` (`VARCHAR(120)`), `review_status` (`VARCHAR(32)`, default `'pending_owner'`; nilai lain: `approved_claim`, `restocked`, `rejected`), `reviewed_by` (`VARCHAR(120)` nullable), `review_note` (`VARCHAR(300)` nullable), `timestamps`. Indeks: `(user_id, review_status)` dan `(user_id, order_code)`.
2. `operating_expenses` (model `OperatingExpense`): `id`, `user_id` (FK cascade), `period_month` (`VARCHAR(16)`), `category` (`VARCHAR(32)`: `packaging`, `payroll`, `external_ads`, `utilities`, `other`), `title` (`VARCHAR(160)`), `vendor_name` (`VARCHAR(120)` nullable), `amount_idr` (`BIGINT`, default `0`), `receipt_path` (`VARCHAR(255)` nullable), `receipt_sha256` (`VARCHAR(64)` nullable), `ocr_extracted_json` (`TEXT` nullable), `status` (`VARCHAR(32)`, default `'pending'`), `submitted_by` (`VARCHAR(120)`), `reviewed_by` (`VARCHAR(120)` nullable), `review_note` (`VARCHAR(255)` nullable), `timestamps`. Indeks: `(user_id, status)` dan `(user_id, period_month)`.
3. `store_rules` (model `StoreRule`): `id`, `user_id` (FK cascade), `rule_type` (`VARCHAR(40)`: `max_price_increase_pct`, `sku_price_lock`, `min_claim_amount_idr`, `owner_replan_note`), `target_key` (`VARCHAR(80)`, default `'ALL'`), `value_text` (`VARCHAR(120)`), `reason` (`VARCHAR(300)`), `active` (`BOOL`, default `true`), `created_by` (`VARCHAR(120)`), `timestamps`. Indeks: `(user_id, active)`.
4. `promo_proposals` (model `PromoProposal`): `id`, `user_id` (FK cascade), `bundle_name` (`VARCHAR(160)`), `platform` (`VARCHAR(32)`), `items_json` (`TEXT`), `normal_price_idr`, `bundle_price_idr`, `campaign_subsidy_idr`, `estimated_fee_idr`, `cogs_idr`, `net_profit_idr` (semuanya `BIGINT` default `0`), `net_margin_bps` (`INT`, default `0`), `status` (`VARCHAR(32)`, default `'pending'`), `created_by` (`VARCHAR(120)`), `reviewed_by` (`VARCHAR(120)` nullable), `review_note` (`VARCHAR(255)` nullable), `timestamps`. Indeks: `(user_id, status)`.
5. `cod_risk_reviews` (model `CodRiskReview`): `id`, `user_id` (FK cascade), `order_code` (`VARCHAR(80)`), `platform` (`VARCHAR(32)`), `buyer_name` (`VARCHAR(120)`), `buyer_phone` (`VARCHAR(40)` nullable), `shipping_region` (`VARCHAR(80)`), `sku_code` (`VARCHAR(80)`), `quantity` (`INT`, default `1`), `cod_total_idr` (`BIGINT`, default `0`), `region_rts_bps` (`INT`, default `0`), `risk_level` (`VARCHAR(24)`: `high`, `medium`, `low`), `risk_reason` (`VARCHAR(240)`), `status` (`VARCHAR(32)`, default `'pending'`), `decided_by` (`VARCHAR(120)` nullable), `timestamps`. Indeks: `(user_id, status)`.

### L. Tabel token keamanan sekali pakai (migrasi #21 dan #22)

- `email_verification_tokens` (model `EmailVerificationToken`): `id` (PK), `user_id` (FK -> `users.id` cascade, `INDEX`), `token_hash` (`VARCHAR(64)` `UNIQUE`, menyimpan SHA-256 hex dari token mentah 32 byte), `expires_at` (`TIMESTAMP`), `created_at`, `updated_at`.
- `password_reset_tokens` (model `PasswordResetToken`): `id` (PK), `user_id` (FK -> `users.id` cascade, `INDEX`), `token_hash` (`VARCHAR(64)` `UNIQUE`, menyimpan SHA-256 hex dari token mentah 32 byte), `expires_at` (`TIMESTAMP`), `created_at`, `updated_at`.

### M. Tabel infrastruktur framework (migrasi #2, #3, #4, #6, #17)

- `sessions`: menyimpan sesi pengguna aktif (terenkripsi AES-256-CBC + HMAC `APP_KEY` ketika `SESSION_ENCRYPT=true`) beserta `user_id` yang dipakai untuk pencabutan sesi massal setelah reset kata sandi.
- `cache` dan `cache_locks`: menyimpan counter rate-limit (`nw_login_guard_*`, `nw_login_ip_*`, `nw_reg_ip_*`, `nw_2fa_guard_*`, `nw_reauth_guard_*`, `nw_reset_ip_*`, `nw_reset_mail_*`), status `platform:maintenance`, cache ongkir 24 jam (`nw:ongkir:*`), cache resi 15 menit (`nw:track:*`), dan cache harga pasar 24 jam.
- `roles`, `permissions` (termasuk `min_tier`), `role_has_permissions`, dan `model_has_roles`: RBAC bergaya Spatie dan feature gating paket SaaS (`src/models/rbac.rs`).
- `saas_subscriptions`: riwayat checkout Midtrans Snap (`order_code` unik, `plan_tier`, `billing_cycle`, `gross_amount_idr`, `status`, `snap_token`, `midtrans_transaction_id`, `paid_at`, `expires_at`, `raw_response_json`).
- `jobs` dan `failed_jobs`: antrean pekerjaan background ketika `QUEUE_CONNECTION=database`.
- `agent_conversations` dan `agent_conversation_messages`: riwayat percakapan agen `laravel::ai`.
