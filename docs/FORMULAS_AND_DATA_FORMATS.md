# Rumus Deterministik, Format CSV/PDF, dan Kontrak Payload API

<p>
  <img src="https://img.shields.io/badge/Rust-i64%20%26%20bps-9A3412?style=flat-square&amp;labelColor=1F3D2B&amp;logo=rust&amp;logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/Shopee-Escrow%20v2-C2410C?style=flat-square&amp;labelColor=1F3D2B&amp;logo=shopee&amp;logoColor=white" alt="Shopee" />
  <img src="https://img.shields.io/badge/TikTok%20Shop-Finance%20202501-18181B?style=flat-square&amp;labelColor=1F3D2B&amp;logo=tiktok&amp;logoColor=white" alt="TikTok Shop" />
  <img src="https://img.shields.io/badge/JSON-HMAC--SHA256-374151?style=flat-square&amp;labelColor=1F3D2B&amp;logo=json&amp;logoColor=white" alt="JSON" />
  <img src="https://img.shields.io/badge/SVG-Direct%20OCR-B45309?style=flat-square&amp;labelColor=1F3D2B&amp;logo=svg&amp;logoColor=white" alt="SVG" />
</p>

Seluruh angka finansial, pajak, margin SKU, risiko retur COD, dan tanda tangan kriptografi dihitung langsung oleh kode Rust. Dokumen ini mencatat rumus persis seperti tertulis di `src/services/forensics.rs`, `src/services/csv_parser.rs`, `src/services/pdf_generator.rs`, `src/services/connectors.rs`, dan `src/http/handlers/operations.rs`.

---

## 1. Rumus forensik pencairan (`src/services/forensics.rs`)

Konstanta global:

- `PMK37_THRESHOLD_IDR = 500_000_000` (batas bebas PPh 22 Rp 500 juta per tahun gabungan seluruh toko)
- `PAYOUT_GAP_THRESHOLD_IDR = 500` (ambang minimum selisih pencairan Rp 500; dapat dinaikkan lewat `StoreRule` bertipe `min_claim_amount_idr`)

### A. Payout yang seharusnya per baris mutasi (`expected_payout_for_row`)

Untuk setiap baris `SettlementRow` dengan `store_contract_fee_bps` dari tabel `stores` (nilai bawaan `600` bps = `6,0%` bila toko tidak ditemukan):

```text
valid_dpp     = max(0, gross_amount_idr - seller_voucher_idr)
max_admin     = floor(gross_amount_idr * store_contract_fee_bps / 10000)
valid_admin   = min(admin_fee_idr, max_admin)
max_service   = floor(gross_amount_idr * 400 / 10000)        # batas 4,0%
valid_service = min(service_fee_idr, max_service)
valid_pph22   = expected_pph22_idr(valid_dpp, order_status, user)
```

Tiga cabang perhitungan `expected_payout_idr`:

1. `order_status == "lost_parcel"`:  
   `claim_basis = valid_dpp - valid_admin`. Jika `actual_payout_idr < claim_basis - 500`, baris ditandai sebagai paket hilang ekspedisi yang belum dikompensasi asuransi.
2. `order_status == "returned_cod"`:  
   `valid_cod_fee = min(cod_return_fee_idr, 18000)`.  
   `expected = -valid_cod_fee`. Jika `actual_payout_idr < expected - 500`, baris ditandai ongkir retur COD dipotong ganda atau melebihi batas standar Rp 18.000.
3. Status lainnya (`completed`):  
   `expected = gross_amount_idr - seller_voucher_idr - valid_admin - valid_service - affiliate_fee_idr - cod_return_fee_idr - valid_pph22`.

Selisih klaim dihitung dengan `discrepancy_idr = max(0, expected - actual_payout_idr)`. Klasifikasi alasan selisih mengikuti urutan pengecekan berikut:

1. `admin_fee_idr > max_admin + 500` -> kelebihan potongan biaya admin di atas tier kontrak.
2. `pph22_withheld_idr > valid_pph22 + 250` -> salah dasar pajak PPh 22 (voucher toko ikut terpotong).
3. `service_fee_idr > max_service + 500` -> selisih biaya layanan dan subsidi ongkir kampanye.
4. Selain ketiganya -> selisih payout bersih dan biaya volumetrik ekspedisi.

Pesanan yang masuk daftar klaim diurutkan berdasarkan `sla_hours_left` terkecil, lalu `claim_amount_idr` terbesar. Pesanan dengan `sla_hours_left <= 48` diberi flag `urgent = true`.

Inspeksi retur fisik COD (`cod_return_inspections`) yang sudah disetujui pemilik (`review_status == "approved_claim"`) juga ikut masuk daftar klaim Gerbang A dengan `sla_hours_left = 24` dan `urgent = true` bila belum ada `order_code` yang sama di daftar selisih mutasi.

### B. PPh Pasal 22 (0,5%) PMK 37/2025 (`expected_pph22_idr` dan `audit_pmk37_tax`)

```text
Jika order_status == "canceled" atau "returned_cod":
    expected_pph22 = 0
Selain itu, jika user.tax_status == "under_500m" DAN user.has_exemption_letter == true:
    expected_pph22 = 0
Selain itu:
    expected_pph22 = floor(max(0, valid_dpp_idr) * 5 / 1000)   # 0,5%
```

Akumulasi omzet tahunan berjalan (`ytd_gross_idr`) menjumlahkan `gross_amount_idr` dari seluruh baris `settlement_rows` milik `owner_id` yang berstatus selain `canceled`.

```text
utilization_pct     = round((ytd_gross_idr / 500_000_000) * 1000) / 10
remaining_quota_idr = max(0, 500_000_000 - ytd_gross_idr)
```

Status kuota:

| Rentang `utilization_pct` | `quota_status` |
| --- | --- |
| `< 85,0%` | `aman` |
| `85,0%` sampai `94,9%` | `waspada` |
| `>= 95,0%` | `kritis` |

### C. Unit economics dan rekomendasi harga SKU (`detect_bleeding_skus`)

Untuk setiap SKU pada `sku_costs`:

```text
units_sold               = max(1, sum(quantity untuk order_status == "completed"))
gross_idr                = sum(gross_amount_idr untuk order_status != "canceled")
total_payout             = sum(actual_payout_idr seluruh baris SKU)
total_fees               = sum(admin_fee + service_fee + affiliate_fee + ad_cost)
total_cod_loss           = sum(cod_return_fee + packaging_cost_idr untuk order_status == "returned_cod")
total_hpp                = units_sold * (hpp_idr + packaging_cost_idr)
net_profit_total_idr     = total_payout - total_hpp - sum(ad_cost_idr)
net_profit_per_unit_idr  = floor(net_profit_total_idr / units_sold)
net_margin_pct           = round((net_profit_total_idr / gross_idr) * 1000) / 10
```

Klasifikasi SKU:

| `net_margin_pct` | `classification` |
| --- | --- |
| `< 0,0%` | `bleeding` |
| `0,0%` sampai `8,0%` | `thin` |
| `> 8,0%` | `healthy` |

Rekomendasi harga aman untuk SKU `bleeding` atau `thin`:

```text
fee_ratio         = clamp(total_fees / gross_idr, 0.05, 0.45)  # 0.18 bila gross_idr == 0
target_ratio      = target_margin_bps / 10000
unit_base         = hpp_idr + packaging_cost_idr + floor(cod_reserve_per_unit / 2)
divisor           = max(0.25, 1.0 - fee_ratio - target_ratio)
raw_recommended   = ceil((unit_base / divisor) / 1000) * 1000
recommended_price = max(raw_recommended, current_price_idr + 5000)
```

Aturan toko (`StoreRule`) yang aktif membatasi rekomendasi tersebut:

- Jika `sku_price_lock` aktif untuk `sku_code` tersebut, `recommended_price` dikunci tetap sama dengan `current_price_idr`.
- Jika `max_price_increase_pct` aktif (jika lebih dari satu aturan aktif, sistem mengambil persentase terkecil), kenaikan dibatasi pada `floor((current_price_idr * (1 + cap_pct / 100)) / 1000) * 1000`.

### D. Heatmap retur COD per provinsi (`compute_cod_heatmap`)

Hanya menghitung baris dengan `payment_method == "cod"`:

```text
rts_rate_pct = round((returned_orders / total_cod_orders) * 1000) / 10
loss_idr     = sum(cod_return_fee_idr + 4000 untuk setiap order_status == "returned_cod")
```

| `rts_rate_pct` | `tone` | Rekomendasi sistem |
| --- | --- | --- |
| `>= 9,0%` | `urgent` | Batasi COD di atas Rp 250 ribu atau minta konfirmasi WhatsApp |
| `6,0%` sampai `8,9%` | `warning` | Pantau ongkir retur ekspedisi dan konfirmasi alamat penerima |
| `< 6,0%` | `healthy` | COD berjalan normal tanpa pembatasan |

### E. Tariff drift (`detect_tariff_drift`)

Membandingkan tarif efektif gabungan `(admin_fee_idr + service_fee_idr) / gross_amount_idr` antara periode `2026-11` dan `2026-12` untuk pesanan `completed` per platform (`shopee`, `tiktok`, `tokopedia`). Peringatan muncul bila `curr_fee_bps - prev_fee_bps >= 50` (kenaikan minimal `0,5` poin persentase).

### F. Laba rugi per kanal (`compute_channel_pnl`)

```text
cogs_and_packaging_idr =
  sum(qty * (hpp + packaging) untuk "completed") +
  sum(packaging untuk "returned_cod")

net_profit_idr = payout_idr - cogs_and_packaging_idr - ad_cost_idr
net_margin_pct = round((net_profit_idr / gross_idr) * 1000) / 10
```

### G. Promo bundling dan screening risiko COD (`src/http/handlers/operations.rs`)

Simulasi promo bundling:

```text
fee_pct           = clamp(input.fee_pct, 0.0, 45.0)
estimated_fee_idr = round(bundle_price_idr * fee_pct / 100)
net_profit_idr    = bundle_price_idr - estimated_fee_idr - campaign_subsidy_idr - cogs_idr
net_margin_bps    = round((net_profit_idr / bundle_price_idr) * 10000)
```

Penentuan tingkat risiko pesanan COD (`store_cod_risk_review`):

- `high` bila `(rts_pct >= 9,0 && cod_total_idr >= 200_000)` atau `cod_total_idr >= 450_000`.
- `medium` bila kondisi lain di antara batas rendah dan tinggi (berdasarkan histori provinsi).

### H. Contoh hitung nyata dari `Contoh_Mutasi_Settlement_Nusawache.csv`

Menggunakan asumsi akun `tax_status = "under_500m"` dengan `has_exemption_letter = true` dan kontrak Shopee `6,0%` (`600` bps):

| Order SN | Bruto | Voucher Toko | Admin aktual / maks | Layanan aktual / maks | PPh 22 aktual / seharusnya | Dana cair aktual | Expected payout | Selisih klaim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `#SHP-2612-9901` | `258.000` | `25.000` | `15.480` / `15.480` | `14.000` / `10.320` | `1.290` / `0` | `192.230` | `207.200` | `14.970` |
| `#SHP-2612-9902` (retur COD) | `158.000` | `0` | `0` | `0` | `790` / `0` | `-36.790` | `-18.000` | `18.790` |
| `#SHP-2612-9903` | `215.000` | `0` | `12.900` / `12.900` | `5.375` / `8.600` | `0` / `0` | `196.725` | `196.725` | `0` |

Pada `#SHP-2612-9901`, `actual_payout_idr` kurang `Rp 14.970` karena biaya layanan melewati batas `4%` (`14.000` vs `10.320`, selisih `3.680`), PPh 22 dipotong `1.290` padahal seharusnya `0`, ditambah kekurangan bersih dari angka mutasi (`10.000` gap antara `258.000 - 25.000 - 15.480 - 14.000 - 1.290 = 202.230` vs dana cair `192.230`). Pada `#SHP-2612-9902`, ongkir retur melebihi standar Rp 18.000 dan PPh 22 Rp 790 belum kembali.

---

## 2. Format CSV yang didukung (`src/services/csv_parser.rs`)

Parser CSV bersifat RFC 4180 (mendukung kutip ganda dan koma di dalam teks), otomatis membuang UTF-8 BOM (`\u{feff}`), memilih pemisah `;` bila jumlah `;` pada baris header lebih banyak dari `,`, serta menormalisasi angka Indonesia (`Rp 129.000,00`, `1.250.000`, `125,000`). Nama header dinormalisasi ke huruf kecil tanpa `( ) . - /` dengan spasi diubah ke `_`.

### A. Alias kolom CSV mutasi settlement (`17` field target)

| Field target | Alias header yang dikenali otomatis |
| --- | --- |
| `order_code` | `order_sn`, `order_id`, `order_code`, `no_pesanan`, `invoice`, `nomor_invoice` |
| `sku_code` | `sku_code`, `sku`, `seller_sku`, `kode_sku`, `produk` |
| `quantity` | `quantity`, `qty`, `jumlah` |
| `order_status` | `order_status`, `status`, `status_pesanan` |
| `payment_method` | `payment_method`, `metode_pembayaran`, `cod` |
| `shipping_region` | `shipping_region`, `region`, `provinsi`, `province`, `kota` |
| `period_month` | `period_month`, `periode`, `bulan` |
| `gross_amount_idr` | `gross_amount_idr`, `gross_amount`, `harga_bruto`, `total_penjualan`, `subtotal`, `order_amount` |
| `seller_voucher_idr` | `seller_voucher_idr`, `seller_voucher`, `voucher_toko`, `seller_discount`, `diskon_penjual` |
| `platform_voucher_idr` | `platform_voucher_idr`, `platform_voucher`, `voucher_platform`, `platform_subsidy`, `subsidi_ongkir_idr` |
| `admin_fee_idr` | `admin_fee_idr`, `admin_fee`, `biaya_admin`, `commission_fee`, `platform_fee_idr` |
| `service_fee_idr` | `service_fee_idr`, `service_fee`, `biaya_layanan`, `service_&_admin_fee` |
| `affiliate_fee_idr` | `affiliate_fee_idr`, `affiliate_fee`, `komisi_afiliasi` |
| `ad_cost_idr` | `ad_cost_idr`, `ad_cost`, `biaya_iklan` |
| `cod_return_fee_idr` | `cod_return_fee_idr`, `cod_return_fee`, `ongkir_retur`, `return_shipping_fee` |
| `pph22_withheld_idr` | `pph22_withheld_idr`, `pph22_withheld`, `pph22`, `pph_22`, `pajak_pph22` |
| `actual_payout_idr` | `actual_payout_idr`, `net_payout_idr`, `total_settlement_idr`, `total_settlement_amount`, `dana_cair`, `payout`, `settlement` |

Pemetaan status pesanan otomatis: kata `lost`/`hilang` menjadi `lost_parcel`, `cancel`/`batal` menjadi `canceled`, `return`/`retur`/`rts` menjadi `returned_cod`, sisanya menjadi `completed`. Jika kolom tidak cocok dengan daftar alias, pengguna dapat mengirim override pemetaan kolom manual pada form `/ingest`.

Contoh isi CSV mutasi (`GET /ingest/samples/settlement`):

```csv
Order SN,SKU,Jumlah,Status Pesanan,Metode Pembayaran,Provinsi,Periode,Harga Bruto,Voucher Toko,Biaya Admin,Biaya Layanan,Ongkir Retur,PPh22,Dana Cair
#SHP-2612-9901,Kamis-Batik-M,2,Selesai,COD,Jawa Barat,2026-12,258000,25000,15480,14000,0,1290,192230
#SHP-2612-9902,Tunik-Linen-Cream,1,Retur COD,COD,Sumatera Utara,2026-12,158000,0,0,0,36000,790,-36790
#SHP-2612-9903,Outer-Tenun-Sage,1,Selesai,Non COD,Jabodetabek,2026-12,215000,0,12900,5375,0,0,196725
```

### B. Alias kolom CSV e-Bupot (`8` field target)

| Field target | Alias header yang dikenali otomatis |
| --- | --- |
| `bupot_number` | `no_bukti_potong`, `bupot_number`, `nomor_bupot`, `no_bupot`, `id_bupot` |
| `order_code` | `no_order`, `order_code`, `order_sn`, `order_id`, `no_pesanan`, `invoice` |
| `platform` | `platform`, `kanal`, `marketplace` |
| `period_month` | `periode`, `period_month`, `masa_pajak`, `bulan` |
| `reported_dpp_idr` | `dpp_dilaporkan_platform`, `reported_dpp_idr`, `reported_dpp`, `dpp_platform`, `dpp_bupot`, `dpp` |
| `valid_dpp_idr` | `dpp_valid_pmk37`, `valid_dpp_idr`, `valid_dpp`, `dpp_valid`, `dpp_seharusnya` |
| `pph22_reported_idr` | `pph22_dipotong_05%`, `pph22_dipotong`, `pph22_reported_idr`, `pph22`, `pph_22`, `nilai_pph22` |
| `issue_note` | `catatan_rekonsiliasi`, `issue_note`, `catatan`, `keterangan` |

Contoh isi CSV e-Bupot (`GET /ingest/samples/bupot`):

```csv
No_Bukti_Potong,Platform,Periode,No_Order,DPP_Dilaporkan_Platform,DPP_Valid_PMK37,PPh22_Dipotong_0.5%,Catatan_Rekonsiliasi
BP22-SHP-901,shopee,2026-12,#SHP-2612-9901,258000,233000,1290,Voucher toko ikut dihitung ke DPP PPh 22
BP22-SHP-902,shopee,2026-12,#SHP-2612-9902,158000,0,790,Potongan PPh 22 pesanan retur COD belum dikembalikan
```

### C. Format ekspor CSV Coretax (`13` kolom)

Fungsi `build_coretax_csv` menghasilkan file UTF-8 dengan BOM dan pemisah `,` berisi baris header persis berikut:

```text
NPWP_16,Nama_Entitas,Status_Pajak,No_Bukti_Potong,Platform,Periode,No_Order,DPP_Dilaporkan_Platform,DPP_Valid_PMK37,PPh22_Dipotong_0.5%,PPh22_Seharusnya_0.5%,Selisih_Lebih_Potong,Catatan_Rekonsiliasi
```

---

## 3. Format dokumen PDF (`src/services/pdf_generator.rs`)

Generator PDF ditulis murni dalam Rust tanpa dependensi binary eksternal (misalnya headless browser atau wkhtmltopdf). Karakteristik keluaran:

- Header `%PDF-1.4` valid (diverifikasi di unit/E2E test).
- Ukuran halaman A4 (`MediaBox [0 0 595 842]`) dengan font standar PDF Type1: `Helvetica` (`F1`), `Helvetica-Bold` (`F2`), dan `Courier` (`F3`).
- Normalisasi ASCII untuk karakter tipografi (misalnya middle dot, bullet, en dash `U+2013`, dan em dash `U+2014` diganti `-`; `U+2264` diganti `<`; `U+2265` dan `U+2192` diganti `>`).
- Pembuatan halaman lanjutan otomatis bila posisi vertikal `y < 95` (tabel) atau `y < 70` (catatan kaki), lengkap dengan pengulangan judul `(lanjutan)` dan header kolom.
- Footer pada setiap halaman: `Nusawache HITL Verified | Hal. <N> | SHA-256: <sha256_seal>`.

---

## 4. Kontrak tanda tangan HMAC-SHA256 sandbox (`src/services/connectors.rs`)

Semua fungsi HMAC-SHA256 ditulis murni dalam Rust (RFC 2104) menggunakan crate `sha2` dan dibandingkan secara constant-time agar tahan serangan timing.

### A. Shopee Open Platform v2

- Endpoint mock lokal: `GET /api/sandbox/shopee/v2/payment/get_escrow_detail`
- String yang ditandatangani: `{partner_id}{path}{timestamp}{access_token}{shop_id}`
- Path konstanta: `/api/v2/payment/get_escrow_detail`
- Kredensial bawaan sandbox (bila `.env` kosong): `partner_id = 900001`, `partner_key = nw-sandbox-shopee-key`
- Respons gagal tanda tangan: HTTP `401` (`error_sign: Wrong sign for Shopee v2 sandbox contract.`)

Contoh respons mock (`sandbox_mock: true`):

```json
{
  "sandbox_mock": true,
  "data_source": "synthetic_contract_sandbox",
  "error": "",
  "message": "",
  "response": {
    "order_sn": "261201SANDBOX01",
    "order_income": {
      "escrow_amount": 118500,
      "buyer_total_amount": 149000,
      "seller_discount": 15000,
      "commission_fee": 9685,
      "service_fee": 5145,
      "withholding_tax": 670
    }
  }
}
```

### B. TikTok Shop dan Tokopedia terpadu (Finance `202501` dan Returns `202309`)

- Endpoint Finance mock: `GET /api/sandbox/tiktok/finance/202501/statements/{statement_id}/statement_transactions`
- Endpoint Returns mock: `POST /api/sandbox/tiktok/return_refund/202309/returns/search`
- String yang ditandatangani: `{app_secret}{path}{pasangan query k+v terurut selain sign dan access_token}{body}{app_secret}`
- Kredensial bawaan sandbox (bila `.env` kosong): `app_key = nw-sandbox-tts-app`, `app_secret = nw-sandbox-tts-secret`
- Respons gagal tanda tangan: HTTP `401`

### C. Format payload rantai failover cek ongkir (`POST /ingest/connectors/check-ongkir`)

- RajaOngkir (`https://rajaongkir.komerce.id/api/v1/calculate/domestic-cost`): header `key: <RAJAONGKIR_API_KEY>`, form `origin`, `destination`, `weight` (gram, minimum `100`), `courier`.
- BinderByte (`https://api.binderbyte.com/v1/cost`): form `api_key`, `origin` dan `destination` wajib berawalan `village_`/`district_`/`city_`/`province_`, `weight` (kg desimal), `courier`.
- Biteship (`https://api.biteship.com/v1/rates/couriers`): bearer token, JSON dengan `origin_postal_code` dan `destination_postal_code` (kode pos 5 digit integer), `couriers`, dan array `items` berisi berat gram.

Jika satu penyedia gagal, dilewati karena format ID tidak cocok, atau belum dikonfigurasi, Nusawache melanjutkan ke penyedia berikutnya dan mencatat setiap percobaan pada array `attempts` (`provider`, `status`, `http_status`, `message`) beserta flag `failover_used` dan `cache_hit`.
