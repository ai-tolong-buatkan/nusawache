use laravel::auth::Auth;
use laravel::head::schema::{BlogPosting, Breadcrumbs};
use laravel::head::{self, Head, ImageType, OgImage, OgType, TwitterCard};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::http::handlers::discovery;
use crate::models::User;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlogArticle {
    pub slug: &'static str,
    pub published_at: &'static str,
    pub lastmod: &'static str,
    pub date: &'static str,
    pub category: &'static str,
    pub read_time: &'static str,
    pub title: &'static str,
    pub excerpt: &'static str,
    pub image: &'static str,
    pub webp: &'static str,
    #[serde(skip)]
    pub image_width: u32,
    #[serde(skip)]
    pub image_height: u32,
    pub image_alt: &'static str,
    pub paragraphs: &'static [&'static str],
    pub takeaways: &'static [&'static str],
    pub featured: bool,
}

const ARTICLES: &[BlogArticle] = &[
    BlogArticle {
        slug: "panduan-pmk-37-2025-umkm-multi-toko",
        published_at: "2026-12-18T08:00:00+07:00",
        lastmod: "2026-12-18",
        date: "18 Desember 2026",
        category: "Regulasi Pajak",
        read_time: "6 menit baca",
        title: "Cara UMKM Multi-Toko Memantau Batas Omzet Rp 500 Juta pada PMK 37/2025",
        excerpt: "Pemungutan PPh Pasal 22 sebesar 0,5% oleh marketplace menuntut penjual menghitung omzet gabungan lintas toko, memisahkan voucher toko dari subsidi platform, dan mencocokkan bukti potong Coretax DJP di Nusawache.web.id.",
        image: "/images/credix/team-reconcile.jpg",
        webp: "/images/credix/team-reconcile.webp",
        image_width: 1280,
        image_height: 854,
        image_alt: "Dua pelaku usaha mencocokkan laporan pencairan dan catatan pajak PMK 37/2025 di Nusawache.web.id",
        paragraphs: &[
            "Banyak pelaku UMKM mengira batas peredaran bruto bebas PPh 22 sebesar Rp 500 juta per tahun dihitung terpisah untuk tiap akun toko di Shopee, TikTok Shop, dan Tokopedia. Padahal ambang tersebut berlaku secara gabungan pada satu NIK atau NPWP 16 digit dalam satu tahun pajak.",
            "Kesalahan berikutnya yang sering muncul adalah mengurangkan voucher subsidi platform dari Dasar Pengenaan Pajak (DPP). Secara aturan, diskon yang ditanggung penjual sendiri mengurangi DPP, sedangkan subsidi promosi dari platform tetap masuk peredaran bruto.",
            "Pada Nusawache.web.id, modul pemeriksaan pajak menjumlahkan omzet lintas toko di server Rust, memisahkan voucher toko dan subsidi platform, memberi peringatan saat kuota melewati 85%, lalu menyiapkan CSV Coretax untuk dikunci pemilik di Gerbang C.",
        ],
        takeaways: &[
            "Batas Rp 500 juta per tahun dihitung gabungan dari seluruh toko dalam satu NIK atau NPWP 16 digit.",
            "Voucher toko mengurangi dasar pajak, sedangkan voucher subsidi marketplace tidak mengurangi DPP.",
            "Cocokkan rekap e-Bupot bulanan dengan mutasi pesanan sebelum melapor di portal Coretax DJP.",
        ],
        featured: true,
    },
    BlogArticle {
        slug: "anatomi-selisih-pencairan-shopee-tiktok",
        published_at: "2026-12-14T08:00:00+07:00",
        lastmod: "2026-12-14",
        date: "14 Desember 2026",
        category: "Audit Pencairan",
        read_time: "5 menit baca",
        title: "Lima Jenis Potongan Marketplace yang Sering Luput dari Pengecekan",
        excerpt: "Mulai dari biaya layanan program promo yang bertumpuk sampai ongkir retur COD ganda, kenali pola selisih pencairan yang sering menggerus kas toko UMKM bersama Nusawache.web.id.",
        image: "/images/credix/umkm-packing.jpg",
        webp: "/images/credix/umkm-packing.webp",
        image_width: 1280,
        image_height: 853,
        image_alt: "Staf toko daring memeriksa daftar kirim dan resi pada paket kardus untuk audit Nusawache.web.id",
        paragraphs: &[
            "Saat puluhan atau ratusan pesanan cair bersamaan, ringkasan saldo di halaman utama seller center jarang memperlihatkan alasan mengapa dana bersih yang masuk lebih kecil dari hitungan awal.",
            "Pemeriksaan per nomor pesanan biasanya menemukan lima pola: kenaikan tarif komisi kategori, potongan program gratis ongkir ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, serta paket hilang di ekspedisi yang terlewat batas waktu klaimnya.",
            "Nusawache.web.id mengurutkan pesanan bermasalah berdasarkan sisa jam batas pengajuan klaim dan besar nominalnya supaya pemilik toko bisa mendahulukan kasus yang paling mendesak.",
        ],
        takeaways: &[
            "Periksa nilai pencairan per nomor pesanan, jangan hanya melihat total saldo mingguan.",
            "Dahulukan klaim yang sisa batas waktunya kurang dari 48 jam agar hak ganti rugi tidak hangus.",
            "Satukan foto timbangan dan resi ke dalam satu berkas PDF sebelum mengirim sanggahan.",
        ],
        featured: false,
    },
    BlogArticle {
        slug: "membongkar-bleeding-sku-perang-voucher",
        published_at: "2026-12-10T08:00:00+07:00",
        lastmod: "2026-12-10",
        date: "10 Desember 2026",
        category: "Margin Produk",
        read_time: "5 menit baca",
        title: "Mengapa Produk Terlaris Bisa Merugi Saat Promo dan Komisi Afiliasi Bertumpuk",
        excerpt: "Jumlah pesanan ramai belum tentu menghasilkan kas sehat. Hitung margin bersih sesungguhnya sesudah HPP, komisi kreator afiliasi, iklan, dan retur COD di Nusawache.web.id.",
        image: "/images/credix/calc-desk.jpg",
        webp: "/images/credix/calc-desk.webp",
        image_width: 1280,
        image_height: 853,
        image_alt: "Tangan menggunakan kalkulator di meja kerja untuk menghitung margin bersih per produk di Nusawache.web.id",
        paragraphs: &[
            "Biaya berjualan di marketplace kini mencakup banyak lapisan di luar biaya admin dasar: ada biaya program gratis ongkir, voucher kampanye tanggal kembar, komisi afiliasi kreator, biaya iklan, dan kerugian kemasan saat paket COD ditolak pembeli.",
            "Apabila suatu produk dijual dengan selisih harga tipis lalu ditambah diskon toko dan komisi afiliasi 10%, setiap pesanan yang terjual justru mengurangi saldo kas.",
            "Modul ekonomi unit dan simulator harga di Nusawache.web.id menghitung untung bersih per SKU dari data pencairan nyata, lalu membantu Anda menguji harga baru atau pembatasan COD sebelum menyetujuinya di Gerbang B.",
        ],
        takeaways: &[
            "Masukkan biaya iklan, afiliasi, dan cadangan retur COD saat menghitung laba bersih per produk.",
            "Simulasikan perubahan harga dan promo terlebih dahulu sebelum memperbarui harga jual.",
            "Gunakan batas izin Gerbang B agar kenaikan harga di atas 10% selalu diketahui pemilik toko.",
        ],
        featured: false,
    },
    BlogArticle {
        slug: "strategi-zona-merah-cod",
        published_at: "2026-12-06T08:00:00+07:00",
        lastmod: "2026-12-06",
        date: "6 Desember 2026",
        category: "Operasional COD",
        read_time: "4 menit baca",
        title: "Menekan Kerugian Retur COD Tanpa Mematikan Penjualan di Wilayah Aman",
        excerpt: "Tingkat gagal kirim COD berbeda cukup jauh di tiap daerah. Pemetaan retur per wilayah di Nusawache.web.id membantu toko membatasi area berisiko tanpa menutup COD seluruhnya.",
        image: "/images/credix/courier-van-cod.jpg",
        webp: "/images/credix/courier-van-cod.webp",
        image_width: 1280,
        image_height: 853,
        image_alt: "Petugas ekspedisi memuat paket kardus ke mobil kurir sambil mengecek daftar pengiriman COD",
        paragraphs: &[
            "Menutup pembayaran Bayar di Tempat (COD) secara menyeluruh sering memangkas jumlah pesanan pada kategori fesyen dan kebutuhan harian. Sebaliknya, membuka COD tanpa batas di wilayah dengan rasio penolakan tinggi membuat biaya ongkir balik dan kemasan rusak cepat membengkak.",
            "Cara yang lebih seimbang adalah mengelompokkan rasio retur per provinsi dari riwayat pengiriman, lalu membatasi COD atau meminta konfirmasi pesan singkat khusus pada wilayah dengan rasio gagal kirim tinggi.",
            "Peta wilayah retur COD di Nusawache.web.id merangkum jumlah paket kembali dan total kerugian ongkir beserta kemasan per provinsi sebagai dasar pertimbangan di Gerbang B.",
        ],
        takeaways: &[
            "Bedakan wilayah pengiriman sehat dan wilayah retur tinggi dari data transaksi toko sendiri.",
            "Terapkan konfirmasi pesanan atau batas nilai belanja COD pada wilayah berisiko tinggi.",
            "Simpan foto paket sebelum diserahkan ke kurir untuk bukti klaim bila barang kembali rusak.",
        ],
        featured: false,
    },
    BlogArticle {
        slug: "arsitektur-tiga-gerbang-hitl",
        published_at: "2026-12-02T08:00:00+07:00",
        lastmod: "2026-12-02",
        date: "2 Desember 2026",
        category: "Tata Kelola Agen",
        read_time: "6 menit baca",
        title: "Mengapa Agen AI Tidak Boleh Mengubah Harga dan Dokumen Pajak Tanpa Izin",
        excerpt: "Tugas agen AI di Nusawache.web.id adalah mempercepat pengecekan data dan merapikan bukti, sementara keputusan uang dan pajak tetap dipegang pemilik usaha.",
        image: "/images/credix/umkm-ledger.jpg",
        webp: "/images/credix/umkm-ledger.webp",
        image_width: 1280,
        image_height: 854,
        image_alt: "Pemilik usaha memeriksa dokumen persetujuan tiga gerbang HITL Nusawache.web.id",
        paragraphs: &[
            "Pada operasional UMKM, salah menaikkan harga jual atau salah mengunci rekonsiliasi pajak bisa langsung mengganggu penjualan maupun pelaporan SPT. Karena itu, aksi yang berdampak permanen selalu membutuhkan pemeriksaan manusia.",
            "Di Nusawache.web.id, agen menjalankan fungsi pembacaan dan perhitungan secara mandiri untuk merangkum selisih pencairan, draf banding, serta simulasi margin, lalu wajib berhenti pada Gerbang A, Gerbang B, dan Gerbang C.",
            "Setiap gerbang dijaga di lapisan server dengan pengecekan peran (HTTP 403 bila peran tidak punya akses), token persetujuan bertanda tangan, serta kunci pencegah eksekusi ganda (HTTP 409).",
        ],
        takeaways: &[
            "Pisahkan tahap perhitungan otomatis dari tahap eksekusi dokumen lewat gerbang persetujuan.",
            "Pastikan pembatasan peran tim ditegakkan langsung oleh server backend.",
            "Sediakan kolom catatan saat menolak usulan supaya sistem bisa menghitung alternatif baru.",
        ],
        featured: false,
    },
    BlogArticle {
        slug: "mode-ganda-gemini-dan-fallback-deterministik",
        published_at: "2026-11-28T08:00:00+07:00",
        lastmod: "2026-11-28",
        date: "28 November 2026",
        category: "Rekayasa Sistem",
        read_time: "5 menit baca",
        title: "Menggabungkan Google Gemini dan Mesin Hitung Rust agar Aplikasi Tetap Jalan Tanpa API Key",
        excerpt: "Cara Nusawache.web.id memadukan perencana bahasa alami Google Gemini dengan alur cadangan deterministik di backend Laravel Rust.",
        image: "/images/credix/warehouse-aisle.jpg",
        webp: "/images/credix/warehouse-aisle.webp",
        image_width: 1280,
        image_height: 853,
        image_alt: "Rak gudang penyimpanan stok paket e-commerce berskala besar yang diaudit dengan Nusawache.web.id",
        paragraphs: &[
            "Mengandalkan model bahasa eksternal untuk semua hal menyimpan dua risiko: gangguan jaringan atau habisnya kuota API, serta risiko salah hitung bila penjumlahan rupiah diserahkan ke teks prediksi model.",
            "Di Nusawache.web.id, Google Gemini bertugas memecah perintah pengguna dan menyusun ringkasan temuan, sedangkan seluruh perhitungan rupiah dan persentase pajak dijalankan fungsi Rust di atas MySQL.",
            "Saat GEMINI_API_KEY belum diisi atau sedang terkena batas kuota, sistem otomatis memakai mode simulasi deterministik yang memanggil fungsi Rust yang sama dan menerbitkan tiga gerbang persetujuan secara utuh.",
        ],
        takeaways: &[
            "Kerjakan perhitungan uang dan pajak di fungsi terprogram, jangan di generasi teks bebas.",
            "Siapkan alur cadangan yang menjalankan kontrak fungsi identik saat jaringan luar terganggu.",
            "Tampilkan status mode mesin saat ini secara jelas pada antarmuka ruang kerja.",
        ],
        featured: false,
    },
    BlogArticle {
        slug: "evidence-vault-sha256-banding-marketplace",
        published_at: "2026-11-24T08:00:00+07:00",
        lastmod: "2026-11-24",
        date: "24 November 2026",
        category: "Bukti Gudang",
        read_time: "4 menit baca",
        title: "Menyusun Berkas Banding PDF dengan Lampiran Foto Timbangan Ber-Hash SHA-256",
        excerpt: "Pengajuan klaim selisih berat dan paket hilang lebih mudah diverifikasi tim marketplace ketika foto resi, waktu unggah, dan rincian selisih tersusun rapi di Nusawache.web.id.",
        image: "/images/credix/seller-tablet-shelf.jpg",
        webp: "/images/credix/seller-tablet-shelf.webp",
        image_width: 1280,
        image_height: 853,
        image_alt: "Staf gudang mencatat dan memverifikasi paket di rak pengiriman menggunakan tablet di Nusawache.web.id",
        paragraphs: &[
            "Banyak pengajuan klaim penjual kandas di tengah jalan karena foto timbangan, nomor resi, dan hitungan selisih tercecer di galeri ponsel staf gudang hingga melewati batas waktu pengajuan.",
            "Brankas Bukti di Nusawache.web.id memberi ruang khusus bagi Admin Gudang untuk menyimpan foto timbangan berdasarkan kode pesanan tanpa melihat data omzet toko, lengkap dengan tanda integritas SHA-256.",
            "Begitu pemilik menyetujui Gerbang A, server Rust langsung menyusun dokumen PDF banding berisi tabel selisih beserta daftar bukti SHA-256 yang tertaut ke pesanan tersebut.",
        ],
        takeaways: &[
            "Simpan foto timbangan sesuai nomor pesanan begitu paket siap diserahkan ke kurir.",
            "Gunakan tanda hash SHA-256 untuk memastikan berkas bukti tidak berubah sejak diunggah.",
            "Rangkum kronologi selisih dan referensi bukti dalam satu PDF yang mudah diperiksa.",
        ],
        featured: false,
    },
];

pub fn all_articles() -> &'static [BlogArticle] {
    ARTICLES
}

fn article_word_count(article: &BlogArticle) -> usize {
    let mut words = article.excerpt.split_whitespace().count();
    for p in article.paragraphs {
        words += p.split_whitespace().count();
    }
    for point in article.takeaways {
        words += point.split_whitespace().count();
    }
    words
}

fn article_references_pmk(article: &BlogArticle) -> bool {
    let matches_tax_term =
        |text: &str| text.contains("PMK 37/2025") || text.contains("PPh 22") || text.contains("Coretax");
    matches_tax_term(article.title)
        || matches_tax_term(article.excerpt)
        || matches_tax_term(article.category)
        || article.paragraphs.iter().any(|p| matches_tax_term(p))
}

pub async fn index(auth: Auth<User>) -> laravel::Result<Page> {
    let signed_in = auth.check().await?;
    let featured = &ARTICLES[0];
    let articles: Vec<&BlogArticle> = ARTICLES.iter().skip(1).collect();

    Ok(inertia::render(
        "Blog",
        props! {
            signedIn => signed_in,
            featured,
            articles,
        },
    ))
}

pub async fn show(Params(slug): Params<String>, auth: Auth<User>) -> laravel::Result<Page> {
    let normalized = slug.trim();
    let Some(article) = ARTICLES.iter().find(|item| item.slug == normalized) else {
        return Err(laravel::abort(404));
    };

    let signed_in = auth.check().await?;
    let base_url = discovery::public_base_url();
    let article_url = format!("{base_url}/blog/{}", article.slug);
    let image_url = format!("{base_url}{}", article.image);
    let full_title = format!("{} · Nusawache.web.id", article.title);
    let date_modified = if article.published_at.starts_with(article.lastmod) {
        article.published_at.to_owned()
    } else {
        format!("{}T08:00:00+07:00", article.lastmod)
    };
    let word_count = article_word_count(article);

    let related: Vec<&BlogArticle> = ARTICLES
        .iter()
        .filter(|item| item.slug != article.slug)
        .take(3)
        .collect();

    let mut post_schema = BlogPosting::new()
        .headline(article.title)
        .description(article.excerpt)
        .image(&image_url)
        .url(&article_url)
        .set("@id", format!("{article_url}#article"))
        .set(
            "mainEntityOfPage",
            json!({
                "@type": "WebPage",
                "@id": article_url,
            }),
        )
        .set(
            "author",
            json!({
                "@type": "Organization",
                "@id": format!("{base_url}/#editorial-team"),
                "name": "Tim Forensik & Pajak Nusawache.web.id",
                "url": format!("{base_url}/about"),
                "parentOrganization": discovery::organization_ref(&base_url),
            }),
        )
        .set("publisher", discovery::organization_schema(&base_url))
        .set("isPartOf", discovery::website_ref(&base_url))
        .set("datePublished", article.published_at)
        .set("dateModified", date_modified)
        .set("inLanguage", "id-ID")
        .set("articleSection", article.category)
        .set("keywords", article.category)
        .set("wordCount", word_count);

    if article_references_pmk(article) {
        let citations: Vec<serde_json::Value> = discovery::OFFICIAL_REFERENCES
            .iter()
            .map(|(name, url)| {
                json!({
                    "@type": "WebSite",
                    "name": name,
                    "url": url,
                })
            })
            .collect();
        post_schema = post_schema.set("citation", citations);
    }

    head::merge(
        Head::new()
            .exact_title(&full_title)
            .description(article.excerpt)
            .canonical()
            .alternate("id-ID", &article_url)
            .alternate("x-default", &article_url)
            .link(discovery::llms_link(&base_url))
            .og_type(OgType::Article)
            .og_title(&full_title)
            .og_description(article.excerpt)
            .og_image(
                OgImage::new(article.image)
                    .size(article.image_width, article.image_height)
                    .mime(ImageType::Jpeg)
                    .alt(article.image_alt),
            )
            .twitter_card(TwitterCard::SummaryLargeImage)
            .schema(post_schema)
            .schema(
                Breadcrumbs::new()
                    .item("Nusawache.web.id", &base_url)
                    .item("Wawasan & Panduan", format!("{base_url}/blog"))
                    .item(article.title, &article_url),
            ),
    );

    Ok(inertia::render(
        "Blog/Show",
        props! {
            signedIn => signed_in,
            article,
            related,
        },
    ))
}
