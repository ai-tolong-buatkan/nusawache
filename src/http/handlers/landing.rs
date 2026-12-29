use laravel::auth::Auth;
use laravel::head::schema::Faq;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::{InvalidInput, ValidRequest};
use serde_json::{Value, json};

use crate::config::services::NusawacheIntegrations;
use crate::http::handlers::billing::midtrans_client_props;
use crate::http::handlers::discovery;
use crate::models::{ROLE_SUPER_ADMIN, User, user_permissions};
use crate::services::crypto::sha256_hex;
use crate::services::midtrans::SAAS_PLAN_CATALOG;
use crate::services::{audit, email, sanitize, webhook};

const CONTACT_MAX_PER_WINDOW: u32 = 5;
const CONTACT_WINDOW_SECS: i64 = 300;
const CONTACT_FAQ_PAGES: usize = 3;

#[laravel::query]
pub struct ContactQuery {
    #[default = 1]
    pub page: usize,
}

#[laravel::input]
#[validate(anyone)]
pub struct ContactInput {
    #[validate(required, max_length(80))]
    pub first_name: String,
    #[validate(required, max_length(80))]
    pub last_name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(160))]
    pub email: String,
    #[validate(required, min_length(8), max_length(2000))]
    pub message: String,
    #[serde(default)]
    pub agreed: bool,
}

async fn load_public_stats() -> laravel::Result<Value> {
    Ok(json!({
        "ordersAudited": 450,
        "storesConnected": 3,
        "gatesEnforced": 3,
        "coreFeatures": 8,
        "addonFeatures": 6,
    }))
}

pub async fn show(auth: Auth<User>) -> laravel::Result<Page> {
    let user = auth.user().await?;
    let signed_in = user.is_some();
    let (current_plan, can_purchase) = match user {
        Some(ref account) => {
            let permissions = user_permissions(account).await?;
            (
                Some(account.effective_plan_tier(&permissions)),
                account.can_manage_team(),
            )
        }
        None => (None, false),
    };
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "Landing",
        props! {
            signedIn => signed_in,
            currentPlan => current_plan,
            canPurchase => can_purchase,
            aiEngineMode => integrations.engine_mode(),
            stats,
            plans => SAAS_PLAN_CATALOG.to_vec(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn pricing(auth: Auth<User>) -> laravel::Result<Page> {
    let user = auth.user().await?;
    let signed_in = user.is_some();
    let (current_plan, can_purchase) = match user {
        Some(ref account) => {
            let permissions = user_permissions(account).await?;
            (
                Some(account.effective_plan_tier(&permissions)),
                account.can_manage_team(),
            )
        }
        None => (None, false),
    };

    Ok(inertia::render(
        "Pricing",
        props! {
            signedIn => signed_in,
            currentPlan => current_plan,
            canPurchase => can_purchase,
            plans => SAAS_PLAN_CATALOG.to_vec(),
            midtrans => midtrans_client_props(),
        },
    ))
}

pub async fn features(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let app_cfg = laravel::config();
    let integrations = app_cfg.section::<NusawacheIntegrations>();
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "Features",
        props! {
            signedIn => signed_in,
            aiEngineMode => integrations.engine_mode(),
            stats,
        },
    ))
}

pub async fn about(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let stats = load_public_stats().await?;

    Ok(inertia::render(
        "About",
        props! {
            signedIn => signed_in,
            stats,
        },
    ))
}

pub(crate) const CONTACT_FAQS_SCHEMA: &[(&str, &str)] = &[
    (
        "Apakah saya bisa mencoba Nusawache.web.id tanpa mengunggah data toko sendiri?",
        "Bisa. Di Nusawache.web.id, tekan tombol Buka Sandbox untuk langsung menjelajahi 450 contoh pesanan dari Shopee, TikTok Shop, dan Tokopedia beserta alur 3 gerbang persetujuan tanpa perlu mendaftar akun atau menyiapkan file terlebih dahulu.",
    ),
    (
        "Apa bedanya akun pribadi dengan mode Sandbox?",
        "Akun pribadi (melalui email atau akun Google) dimulai dalam kondisi kosong supaya hanya menampilkan data toko Anda sendiri. Mode Sandbox selalu terpisah dan memakai 450 pesanan contoh agar aman dipakai untuk latihan.",
    ),
    (
        "Apakah saya bisa masuk menggunakan akun Google?",
        "Bisa. Di halaman Masuk dan Daftar tersedia pilihan masuk dengan akun Google maupun pendaftaran biasa memakai email dan kata sandi.",
    ),
    (
        "Data marketplace apa saja yang didukung Nusawache?",
        "Saat ini Nusawache mendukung laporan pencairan (CSV) dari Shopee, TikTok Shop, dan Tokopedia, ditambah rekap e-Bupot PPh 22 bulanan serta daftar modal produk (HPP).",
    ),
    (
        "Bagaimana jika urutan atau nama kolom file CSV toko saya berbeda?",
        "Anda tidak perlu mengubah isi file satu per satu di Excel. Pada halaman Impor Data tersedia pencocokan kolom manual sehingga Anda tinggal memilih kolom nomor pesanan, harga, potongan, dan tanggal yang sesuai.",
    ),
    (
        "Apakah tersedia contoh file CSV sebagai panduan sebelum mengunggah?",
        "Ya. Di ruang Impor Data terdapat contoh file CSV yang bisa diunduh agar Anda bisa melihat format kolom yang direkomendasikan sebelum memasukkan laporan toko asli.",
    ),
    (
        "Bagaimana jika saya tidak sengaja mengunggah file laporan yang sama dua kali?",
        "Sistem mengenali nomor pesanan yang sudah tersimpan sehingga data yang sama tidak akan dihitung ganda ke dalam omzet maupun daftar selisih pencairan.",
    ),
    (
        "Apa yang tampil di dashboard saat akun baru belum mengunggah data?",
        "Dashboard menampilkan status kosong yang jelas dengan arahan langkah pertama untuk menuju halaman Impor Data, tanpa diisi angka penjualan atau nama toko palsu.",
    ),
    (
        "Apakah saya perlu memasukkan harga modal (HPP) tiap produk?",
        "Sangat disarankan supaya perhitungan laba bersih per produk akurat. Anda dapat mengisi atau memperbarui harga modal SKU kapan saja lewat tab daftar produk di halaman Impor Data.",
    ),
    (
        "Bagaimana cara kerja ruang Brankas Bukti untuk staf gudang?",
        "Staf gudang cukup memilih nomor pesanan lalu mengunggah foto timbangan paket atau label resi. Foto tersebut tersimpan rapi beserta penanda keaslian file otomatis sehingga siap dilampirkan saat mengajukan banding.",
    ),
    (
        "Jenis potongan atau selisih pencairan apa saja yang diperiksa?",
        "Nusawache memeriksa biaya admin yang melebihi tarif toko, potongan program promo ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, hingga paket hilang yang belum mendapat penggantian.",
    ),
    (
        "Berapa batas nominal selisih agar sebuah pesanan ditandai untuk klaim?",
        "Pesanan dengan selisih di atas Rp 500 otomatis masuk daftar perhatian supaya Anda bisa berfokus pada potongan yang paling berarti bagi arus kas toko.",
    ),
    (
        "Bagaimana sistem membantu menentukan klaim mana yang harus didahulukan?",
        "Daftar pesanan bermasalah diurutkan berdasarkan sisa waktu batas pengajuan klaim dan besar nominalnya, sehingga pesanan yang paling mendekati tenggat selalu berada di posisi atas.",
    ),
    (
        "Bagaimana ongkir retur COD yang terpotong dua kali terdeteksi?",
        "Sistem membandingkan riwayat status paket kembali dan nilai potongan pada laporan pencairan. Jika terdeteksi beban ongkir retur ganda, pesanan langsung diberi penanda khusus untuk ikut diperiksa di Gerbang A.",
    ),
    (
        "Apa fungsi peta wilayah retur COD per provinsi?",
        "Peta ini merangkum jumlah paket gagal kirim serta perkiraan biaya kemasan retur di setiap provinsi dari transaksi toko Anda, sehingga Anda tahu wilayah mana yang perlu pembatasan COD tanpa menutup COD di daerah sehat.",
    ),
    (
        "Apa arti status Rugi, Tipis, dan Sehat pada laporan produk?",
        "Rugi berarti margin bersih di bawah 0% setelah semua potongan dan cadangan retur. Tipis berarti margin antara 0% sampai 8% yang perlu dipantau saat ada promo. Sehat berarti margin di atas 8%.",
    ),
    (
        "Bagaimana cara memakai simulator harga sebelum mengubah harga di marketplace?",
        "Di halaman Margin & COD Lab tersedia 5 penggeser interaktif: diskon voucher toko, biaya admin, komisi kreator afiliasi, perkiraan rasio retur COD, dan subsidi ongkir toko. Angka titik impas dan laba langsung berubah setiap kali Anda menggeser nilainya.",
    ),
    (
        "Apakah simulator memberi peringatan kalau diskon promo terlalu besar?",
        "Ya. Bila kombinasi diskon, komisi afiliasi, dan potongan membuat margin bersih turun di bawah 5%, simulator langsung menampilkan peringatan agar Anda bisa menyesuaikan harga sebelum kampanye dimulai.",
    ),
    (
        "Bisakah Nusawache mendeteksi kenaikan biaya layanan marketplace antar bulan?",
        "Bisa. Jika Anda rutin mengunggah laporan bulanan, fitur pemantau tarif membandingkan rata-rata potongan layanan bulan sebelumnya dan bulan terbaru agar perubahan tarif cepat terlihat.",
    ),
    (
        "Apa isi berkas PDF banding yang dihasilkan setelah Gerbang A disetujui?",
        "Berkas PDF berisi rincian nomor pesanan berselisih, hitungan nominal yang seharusnya diterima, total nilai klaim, serta daftar referensi foto timbangan dan resi yang sudah diunggah tim gudang.",
    ),
    (
        "Kalau saya punya beberapa toko dengan nama berbeda, bagaimana batas pajak Rp 500 juta dihitung?",
        "Nusawache menggabungkan omzet seluruh toko di bawah satu pemilik (NIK atau NPWP 16 digit yang sama) sepanjang tahun pajak berjalan, bukan menghitung batas Rp 500 juta secara terpisah per akun toko.",
    ),
    (
        "Apa bedanya voucher toko dan voucher subsidi platform pada hitungan pajak?",
        "Diskon voucher yang ditanggung penjual sendiri mengurangi Dasar Pengenaan Pajak (DPP), sedangkan voucher subsidi dari marketplace tidak mengurangi DPP. Nusawache memisahkan keduanya secara otomatis saat membaca laporan.",
    ),
    (
        "Kapan peringatan batas omzet PMK 37/2025 muncul?",
        "Peringatan dini mulai muncul saat gabungan omzet lintas toko menyentuh 85% dari batas Rp 500 juta dan meningkat menjadi status mendesak saat melewati 95%, supaya pemilik punya waktu menyiapkan dokumen.",
    ),
    (
        "Bagaimana sistem mengecek PPh 22 dari pesanan yang diretur?",
        "Nusawache mencocokkan status pesanan retur terhadap rekap e-Bupot bulanan agar Anda bisa melihat potongan pajak yang belum terkoreksi sebelum menyusun laporan tahunan.",
    ),
    (
        "Apa isi file CSV Coretax yang diunduh dari Nusawache?",
        "File tersebut memuat rekap peredaran bruto lintas toko, penyesuaian voucher toko, koreksi retur, dan ringkasan PPh Pasal 22 sebesar 0,5% yang sudah dikunci pemilik toko di Gerbang C untuk memudahkan pencocokan dengan portal Coretax DJP.",
    ),
    (
        "Apa fungsi 3 gerbang persetujuan (Gerbang A, B, dan C)?",
        "Gerbang A menahan penerbitan berkas PDF banding hingga Anda memilih pesanan yang disetujui. Gerbang B menahan perubahan harga produk atau jeda COD wilayah. Gerbang C menahan penguncian kertas kerja pajak PMK 37/2025.",
    ),
    (
        "Bisakah saya mengubah angka usulan atau menolak rencana sebelum menyetujuinya?",
        "Bisa. Anda dapat memilih sebagian pesanan di Gerbang A, menyunting nominal harga di Gerbang B, atau menolak usulan disertai catatan supaya sistem menyusun ulang alternatif perhitungan.",
    ),
    (
        "Bagaimana pembagian akses untuk 4 peran dalam tim toko?",
        "Pemilik Toko memiliki akses penuh termasuk mengunci Gerbang C pajak. Admin Keuangan mengelola laporan CSV dan memproses Gerbang A maupun B (penyesuaian harga maksimal naik 10%). Admin Gudang hanya mengunggah foto paket tanpa melihat data omzet. Akuntan Eksternal membaca riwayat pemeriksaan dan mengunduh dokumen pajak yang sudah terkunci.",
    ),
    (
        "Bagaimana cara menerima peringatan batas waktu klaim di luar aplikasi?",
        "Dari halaman Audit & Arsip, Pemilik Toko atau Admin Keuangan dapat mengirim peringatan batas klaim (kurang dari 24 jam) dan status kuota pajak melalui Telegram, email, atau Webhook yang terhubung.",
    ),
    (
        "Apakah Nusawache menggantikan peran konsultan pajak resmi?",
        "Tidak. Nusawache membantu merapikan pencatatan, memeriksa potongan PPh 22, dan menyiapkan berkas CSV Coretax agar lebih cepat diperiksa. Keputusan dan pelaporan pajak resmi tetap sebaiknya ditinjau bersama akuntan atau konsultan pajak berlisensi.",
    ),
];

pub async fn contact(auth: Auth<User>, Query(query): Query<ContactQuery>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let current_page = query.page.clamp(1, CONTACT_FAQ_PAGES);
    let start_idx = (current_page - 1) * 10;
    let end_idx = (start_idx + 10).min(CONTACT_FAQS_SCHEMA.len());

    let mut faq_schema = Faq::new();
    for (q, a) in &CONTACT_FAQS_SCHEMA[start_idx..end_idx] {
        faq_schema = faq_schema.question(*q, *a);
    }

    let mut page_meta = if current_page > 1 {
        let paged_title = format!("Hubungi Kami & 30 FAQ Seller (Halaman {current_page}) · Nusawache.web.id");
        let paged_url = format!("{}/contact?page={current_page}", discovery::public_base_url());
        Head::new()
            .exact_title(&paged_title)
            .og_title(&paged_title)
            .canonical_url(format!("/contact?page={current_page}"))
            .alternate("id-ID", &paged_url)
            .alternate("x-default", &paged_url)
            .prev_page(if current_page == 2 {
                "/contact".to_owned()
            } else {
                format!("/contact?page={}", current_page - 1)
            })
    } else {
        Head::new().canonical()
    };

    if current_page < CONTACT_FAQ_PAGES {
        page_meta = page_meta.next_page(format!("/contact?page={}", current_page + 1));
    }

    head::merge(page_meta.schema(faq_schema));

    Ok(inertia::render(
        "Contact",
        props! {
            signedIn => signed_in,
            initialFaqPage => current_page - 1,
        },
    ))
}

pub async fn submit_contact(input: ValidRequest<ContactInput>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let rl_key = format!("nw_rl_contact_{}", sha256_hex(request.ip_network().as_bytes()));
    if let Err(wait_secs) = sanitize::check_rate_limit(&rl_key, CONTACT_MAX_PER_WINDOW, CONTACT_WINDOW_SECS).await {
        return Err(InvalidInput::new()
            .with(
                "email",
                format!("Terlalu banyak pesan dikirim dari jaringan ini. Silakan tunggu {wait_secs} detik."),
            )
            .into());
    }

    let safe_first = sanitize::clean_single_line(&form.first_name, 80);
    let safe_last = sanitize::clean_single_line(&form.last_name, 80);
    let safe_email = sanitize::clean_single_line(&form.email, 160);
    let safe_message = form
        .message
        .replace('\0', "")
        .trim()
        .chars()
        .take(2000)
        .collect::<String>();

    let mut errors = InvalidInput::new();
    if safe_first.is_empty() {
        errors = errors.with("first_name", "Nama depan wajib diisi.");
    }
    if safe_last.is_empty() {
        errors = errors.with("last_name", "Nama belakang wajib diisi.");
    }
    if safe_email.is_empty() || !safe_email.contains('@') {
        errors = errors.with("email", "Masukkan alamat email yang valid.");
    }
    if safe_message.chars().count() < 8 {
        errors = errors.with("message", "Tuliskan pesan minimal 8 karakter.");
    }
    if !form.agreed {
        errors = errors.with(
            "agreed",
            "Centang persetujuan agar tim Nusawache dapat menghubungi Anda melalui email.",
        );
    }
    if !errors.is_empty() {
        return Err(errors.into());
    }

    let full_name = format!("{safe_first} {safe_last}");
    let ip_net = request.ip_network();
    let app_cfg = laravel::config();
    let site_url = app_cfg.app.url.trim_end_matches('/').to_string();
    let admin_url = format!("{site_url}/admin/audits");

    let admin_user = User::query()
        .filter(User::role.eq(ROLE_SUPER_ADMIN))
        .order_by(User::id.asc())
        .first()
        .await
        .ok()
        .flatten();
    let owner_fallback = if admin_user.is_none() {
        User::query().order_by(User::id.asc()).first().await.ok().flatten()
    } else {
        None
    };
    let recipient_account = admin_user.as_ref().or(owner_fallback.as_ref());

    let alert_target = app_cfg
        .section::<NusawacheIntegrations>()
        .alert_email
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| recipient_account.map(|u| u.email.clone()));

    let mut delivery_parts: Vec<String> = Vec::new();
    if let Some(target_email) = alert_target.as_deref() {
        let email_status = email::send_contact_inquiry_email(
            target_email,
            &full_name,
            &safe_email,
            &safe_message,
            &ip_net,
            &admin_url,
        )
        .await;
        delivery_parts.push(format!("admin:{email_status}"));
    }
    let autoreply_status = email::send_contact_autoreply_email(&safe_email, &safe_first, &site_url).await;
    delivery_parts.push(format!("reply:{autoreply_status}"));

    let ext_status = webhook::dispatch_external_channels(
        &format!("Pesan Kontak Baru dari {full_name}"),
        &format!("Email: {safe_email}\nIP: {ip_net}\n\n{safe_message}"),
    )
    .await;
    if ext_status != "logged_local" {
        delivery_parts.push(ext_status);
    }

    let delivery_summary = delivery_parts.join(", ");
    let mut persisted = false;
    if let Some(owner) = recipient_account {
        persisted = audit::record(
            owner.id,
            "PUBLIC",
            &full_name,
            "contact",
            "CONTACT_INQUIRY",
            "CONTACT-FORM",
            &json!({
                "first_name": safe_first,
                "last_name": safe_last,
                "email": safe_email,
                "message": safe_message,
                "agreed": form.agreed,
                "ip": ip_net,
                "delivery": delivery_summary,
            }),
            "Diterima",
        )
        .await
        .is_ok();
    }

    tracing::info!(
        first_name = %safe_first,
        last_name = %safe_last,
        email = %safe_email,
        persisted,
        delivery = %delivery_summary,
        "Nusawache public contact inquiry processed"
    );

    inertia::flash("contact_sent_name", safe_first.clone())?;
    inertia::flash(
        "contact_sent",
        format!(
            "Terima kasih, {safe_first}! Pesan Anda sudah kami terima dan akan segera ditindaklanjuti oleh tim Nusawache."
        ),
    )?;
    Ok(Redirect::back())
}
