import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_ID: BlogContent = {
    closeArticleAria: 'Tutup artikel',
    relatedModuleLink: 'Lihat modul terkait di halaman Fitur',
    trySandboxCta: 'Uji Langsung di Sandbox',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: '18 Desember 2026',
        category: 'Regulasi Pajak',
        readTime: '6 menit baca',
        title: 'Cara UMKM Multi-Toko Memantau Batas Omzet Rp 500 Juta pada PMK 37/2025',
        excerpt:
            'Pemungutan PPh Pasal 22 sebesar 0,5% oleh marketplace menuntut penjual menghitung omzet gabungan lintas toko, memisahkan voucher toko dari subsidi platform, dan mencocokkan bukti potong Coretax DJP.',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: 'Dua pelaku usaha mencocokkan laporan pencairan dan catatan pajak di meja kerja',
        paragraphs: [
            'Banyak pelaku UMKM mengira batas peredaran bruto bebas PPh 22 sebesar Rp 500 juta per tahun dihitung terpisah untuk tiap akun toko di Shopee, TikTok Shop, dan Tokopedia. Padahal ambang tersebut berlaku secara gabungan pada satu NIK atau NPWP 16 digit dalam satu tahun pajak.',
            'Kesalahan berikutnya yang sering muncul adalah mengurangkan voucher subsidi platform dari Dasar Pengenaan Pajak (DPP). Secara aturan, diskon yang ditanggung penjual sendiri mengurangi DPP, sedangkan subsidi promosi dari platform tetap masuk peredaran bruto.',
            'Pada Nusawache, modul pemeriksaan pajak menjumlahkan omzet lintas toko di server Rust, memisahkan voucher toko dan subsidi platform, memberi peringatan saat kuota melewati 85%, lalu menyiapkan CSV Coretax untuk dikunci pemilik di Gerbang C.',
        ],
        takeaways: [
            'Batas Rp 500 juta per tahun dihitung gabungan dari seluruh toko dalam satu NIK atau NPWP 16 digit.',
            'Voucher toko mengurangi dasar pajak, sedangkan voucher subsidi marketplace tidak mengurangi DPP.',
            'Cocokkan rekap e-Bupot bulanan dengan mutasi pesanan sebelum melapor di portal Coretax DJP.',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: '14 Desember 2026',
            category: 'Audit Pencairan',
            readTime: '5 menit baca',
            title: 'Lima Jenis Potongan Marketplace yang Sering Luput dari Pengecekan',
            excerpt:
                'Mulai dari biaya layanan program promo yang bertumpuk sampai ongkir retur COD ganda, kenali pola selisih pencairan yang sering menggerus kas toko.',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: 'Staf toko daring memeriksa daftar kirim dan resi pada paket kardus',
            paragraphs: [
                'Saat puluhan atau ratusan pesanan cair bersamaan, ringkasan saldo di halaman utama seller center jarang memperlihatkan alasan mengapa dana bersih yang masuk lebih kecil dari hitungan awal.',
                'Pemeriksaan per nomor pesanan biasanya menemukan lima pola: kenaikan tarif komisi kategori, potongan program gratis ongkir ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, serta paket hilang di ekspedisi yang terlewat batas waktu klaimnya.',
                'Nusawache mengurutkan pesanan bermasalah berdasarkan sisa jam batas pengajuan klaim dan besar nominalnya supaya pemilik toko bisa mendahulukan kasus yang paling mendesak.',
            ],
            takeaways: [
                'Periksa nilai pencairan per nomor pesanan, jangan hanya melihat total saldo mingguan.',
                'Dahulukan klaim yang sisa batas waktunya kurang dari 48 jam agar hak ganti rugi tidak hangus.',
                'Satukan foto timbangan dan resi ke dalam satu berkas PDF sebelum mengirim sanggahan.',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: '10 Desember 2026',
            category: 'Margin Produk',
            readTime: '5 menit baca',
            title: 'Mengapa Produk Terlaris Bisa Merugi Saat Promo dan Komisi Afiliasi Bertumpuk',
            excerpt:
                'Jumlah pesanan ramai belum tentu menghasilkan kas sehat. Hitung margin bersih sesungguhnya sesudah HPP, komisi kreator afiliasi, iklan, dan retur COD.',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: 'Tangan menggunakan kalkulator di meja kerja untuk menghitung margin bersih per produk',
            paragraphs: [
                'Biaya berjualan di marketplace kini mencakup banyak lapisan di luar biaya admin dasar: ada biaya program gratis ongkir, voucher kampanye tanggal kembar, komisi afiliasi kreator, biaya iklan, dan kerugian kemasan saat paket COD ditolak pembeli.',
                'Apabila suatu produk dijual dengan selisih harga tipis lalu ditambah diskon toko dan komisi afiliasi 10%, setiap pesanan yang terjual justru mengurangi saldo kas.',
                'Modul ekonomi unit dan simulator harga di Nusawache menghitung untung bersih per SKU dari data pencairan nyata, lalu membantu Anda menguji harga baru atau pembatasan COD sebelum menyetujuinya di Gerbang B.',
            ],
            takeaways: [
                'Masukkan biaya iklan, afiliasi, dan cadangan retur COD saat menghitung laba bersih per produk.',
                'Simulasikan perubahan harga dan promo terlebih dahulu sebelum memperbarui harga jual.',
                'Gunakan batas izin Gerbang B agar kenaikan harga di atas 10% selalu diketahui pemilik toko.',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: '6 Desember 2026',
            category: 'Operasional COD',
            readTime: '4 menit baca',
            title: 'Menekan Kerugian Retur COD Tanpa Mematikan Penjualan di Wilayah Aman',
            excerpt:
                'Tingkat gagal kirim COD berbeda cukup jauh di tiap daerah. Pemetaan retur per wilayah membantu toko membatasi area berisiko tanpa menutup COD seluruhnya.',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: 'Petugas ekspedisi memuat paket kardus ke mobil kurir sambil mengecek daftar pada tablet',
            paragraphs: [
                'Menutup pembayaran Bayar di Tempat (COD) secara menyeluruh sering memangkas jumlah pesanan pada kategori fesyen dan kebutuhan harian. Sebaliknya, membuka COD tanpa batas di wilayah dengan rasio penolakan tinggi membuat biaya ongkir balik dan kemasan rusak cepat membengkak.',
                'Cara yang lebih seimbang adalah mengelompokkan rasio retur per provinsi dari riwayat pengiriman, lalu membatasi COD atau meminta konfirmasi pesan singkat khusus pada wilayah dengan rasio gagal kirim tinggi.',
                'Peta wilayah retur COD di Nusawache merangkum jumlah paket kembali dan total kerugian ongkir beserta kemasan per provinsi sebagai dasar pertimbangan di Gerbang B.',
            ],
            takeaways: [
                'Bedakan wilayah pengiriman sehat dan wilayah retur tinggi dari data transaksi toko sendiri.',
                'Terapkan konfirmasi pesanan atau batas nilai belanja COD pada wilayah berisiko tinggi.',
                'Simpan foto paket sebelum diserahkan ke kurir untuk bukti klaim bila barang kembali rusak.',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: '2 Desember 2026',
            category: 'Tata Kelola Agen',
            readTime: '6 menit baca',
            title: 'Mengapa Agen AI Tidak Boleh Mengubah Harga dan Dokumen Pajak Tanpa Izin',
            excerpt:
                'Tugas agen AI adalah mempercepat pengecekan data dan merapikan bukti, sementara keputusan uang dan pajak tetap dipegang pemilik usaha.',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: 'Tangan menandatangani dan memeriksa dokumen persetujuan resmi dengan pena',
            paragraphs: [
                'Pada operasional UMKM, salah menaikkan harga jual atau salah mengunci rekonsiliasi pajak bisa langsung mengganggu penjualan maupun pelaporan SPT. Karena itu, aksi yang berdampak permanen selalu membutuhkan pemeriksaan manusia.',
                'Di Nusawache, agen menjalankan fungsi pembacaan dan perhitungan secara mandiri untuk merangkum selisih pencairan, draf banding, serta simulasi margin, lalu wajib berhenti pada Gerbang A, Gerbang B, dan Gerbang C.',
                'Setiap gerbang dijaga di lapisan server dengan pengecekan peran (HTTP 403 bila peran tidak punya akses), token persetujuan bertanda tangan, serta kunci pencegah eksekusi ganda (HTTP 409).',
            ],
            takeaways: [
                'Pisahkan tahap perhitungan otomatis dari tahap eksekusi dokumen lewat gerbang persetujuan.',
                'Pastikan pembatasan peran tim ditegakkan langsung oleh server backend.',
                'Sediakan kolom catatan saat menolak usulan supaya sistem bisa menghitung alternatif baru.',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: '28 November 2026',
            category: 'Rekayasa Sistem',
            readTime: '5 menit baca',
            title: 'Menggabungkan Google Gemini dan Mesin Hitung Rust agar Aplikasi Tetap Jalan Tanpa API Key',
            excerpt:
                'Cara Nusawache memadukan perencana bahasa alami Google Gemini dengan alur cadangan deterministik di backend Laravel Rust.',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: 'Rak gudang penyimpanan stok paket e-commerce berskala besar',
            paragraphs: [
                'Mengandalkan model bahasa eksternal untuk semua hal menyimpan dua risiko: gangguan jaringan atau habisnya kuota API, serta risiko salah hitung bila penjumlahan rupiah diserahkan ke teks prediksi model.',
                'Di Nusawache, Google Gemini bertugas memecah perintah pengguna dan menyusun ringkasan temuan, sedangkan seluruh perhitungan rupiah dan persentase pajak dijalankan fungsi Rust di atas MySQL.',
                'Saat GEMINI_API_KEY belum diisi atau sedang terkena batas kuota, sistem otomatis memakai mode simulasi deterministik yang memanggil fungsi Rust yang sama dan menerbitkan tiga gerbang persetujuan secara utuh.',
            ],
            takeaways: [
                'Kerjakan perhitungan uang dan pajak di fungsi terprogram, jangan di generasi teks bebas.',
                'Siapkan alur cadangan yang menjalankan kontrak fungsi identik saat jaringan luar terganggu.',
                'Tampilkan status mode mesin saat ini secara jelas pada antarmuka ruang kerja.',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: '24 November 2026',
            category: 'Bukti Gudang',
            readTime: '4 menit baca',
            title: 'Menyusun Berkas Banding PDF dengan Lampiran Foto Timbangan Ber-Hash SHA-256',
            excerpt:
                'Pengajuan klaim selisih berat dan paket hilang lebih mudah diverifikasi tim marketplace ketika foto resi, waktu unggah, dan rincian selisih tersusun rapi.',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: 'Staf gudang mencatat dan memverifikasi paket di rak pengiriman menggunakan tablet',
            paragraphs: [
                'Banyak pengajuan klaim penjual kandas di tengah jalan karena foto timbangan, nomor resi, dan hitungan selisih tercecer di galeri ponsel staf gudang hingga melewati batas waktu pengajuan.',
                'Brankas Bukti di Nusawache memberi ruang khusus bagi Admin Gudang untuk menyimpan foto timbangan berdasarkan kode pesanan tanpa melihat data omzet toko, lengkap dengan tanda integritas SHA-256.',
                'Begitu pemilik menyetujui Gerbang A, server Rust langsung menyusun dokumen PDF banding berisi tabel selisih beserta daftar bukti SHA-256 yang tertaut ke pesanan tersebut.',
            ],
            takeaways: [
                'Simpan foto timbangan sesuai nomor pesanan begitu paket siap diserahkan ke kurir.',
                'Gunakan tanda hash SHA-256 untuk memastikan berkas bukti tidak berubah sejak diunggah.',
                'Rangkum kronologi selisih dan referensi bukti dalam satu PDF yang mudah diperiksa.',
            ],
        },
    ],
};
