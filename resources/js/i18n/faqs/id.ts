import type { FaqStackItem } from '../../components/FaqStackingCards';

export const CONTACT_FAQS_ID: readonly FaqStackItem[] = [
    {
        q: 'Apakah saya bisa mencoba Nusawache.web.id tanpa mengunggah data toko sendiri?',
        a: 'Bisa. Di Nusawache.web.id, tekan tombol Buka Sandbox untuk langsung menjelajahi 450 contoh pesanan dari Shopee, TikTok Shop, dan Tokopedia beserta alur 3 gerbang persetujuan tanpa perlu mendaftar akun atau menyiapkan file terlebih dahulu.',
    },
    {
        q: 'Apa bedanya akun pribadi dengan mode Sandbox?',
        a: 'Akun pribadi (melalui email atau akun Google) dimulai dalam kondisi kosong supaya hanya menampilkan data toko Anda sendiri. Mode Sandbox selalu terpisah dan memakai 450 pesanan contoh agar aman dipakai untuk latihan.',
    },
    {
        q: 'Apakah saya bisa masuk menggunakan akun Google?',
        a: 'Bisa. Di halaman Masuk dan Daftar tersedia pilihan masuk dengan akun Google maupun pendaftaran biasa memakai email dan kata sandi.',
    },
    {
        q: 'Data marketplace apa saja yang didukung Nusawache?',
        a: 'Saat ini Nusawache mendukung laporan pencairan (CSV) dari Shopee, TikTok Shop, dan Tokopedia, ditambah rekap e-Bupot PPh 22 bulanan serta daftar modal produk (HPP).',
    },
    {
        q: 'Bagaimana jika urutan atau nama kolom file CSV toko saya berbeda?',
        a: 'Anda tidak perlu mengubah isi file satu per satu di Excel. Pada halaman Impor Data tersedia pencocokan kolom manual sehingga Anda tinggal memilih kolom nomor pesanan, harga, potongan, dan tanggal yang sesuai.',
    },
    {
        q: 'Apakah tersedia contoh file CSV sebagai panduan sebelum mengunggah?',
        a: 'Ya. Di ruang Impor Data terdapat contoh file CSV yang bisa diunduh agar Anda bisa melihat format kolom yang direkomendasikan sebelum memasukkan laporan toko asli.',
    },
    {
        q: 'Bagaimana jika saya tidak sengaja mengunggah file laporan yang sama dua kali?',
        a: 'Sistem mengenali nomor pesanan yang sudah tersimpan sehingga data yang sama tidak akan dihitung ganda ke dalam omzet maupun daftar selisih pencairan.',
    },
    {
        q: 'Apa yang tampil di dashboard saat akun baru belum mengunggah data?',
        a: 'Dashboard menampilkan status kosong yang jelas dengan arahan langkah pertama untuk menuju halaman Impor Data, tanpa diisi angka penjualan atau nama toko palsu.',
    },
    {
        q: 'Apakah saya perlu memasukkan harga modal (HPP) tiap produk?',
        a: 'Sangat disarankan supaya perhitungan laba bersih per produk akurat. Anda dapat mengisi atau memperbarui harga modal SKU kapan saja lewat tab daftar produk di halaman Impor Data.',
    },
    {
        q: 'Bagaimana cara kerja ruang Brankas Bukti untuk staf gudang?',
        a: 'Staf gudang cukup memilih nomor pesanan lalu mengunggah foto timbangan paket atau label resi. Foto tersebut tersimpan rapi beserta penanda keaslian file otomatis sehingga siap dilampirkan saat mengajukan banding.',
    },
    {
        q: 'Jenis potongan atau selisih pencairan apa saja yang diperiksa?',
        a: 'Nusawache memeriksa biaya admin yang melebihi tarif toko, potongan program promo ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, hingga paket hilang yang belum mendapat penggantian.',
    },
    {
        q: 'Berapa batas nominal selisih agar sebuah pesanan ditandai untuk klaim?',
        a: 'Pesanan dengan selisih di atas Rp 500 otomatis masuk daftar perhatian supaya Anda bisa berfokus pada potongan yang paling berarti bagi arus kas toko.',
    },
    {
        q: 'Bagaimana sistem membantu menentukan klaim mana yang harus didahulukan?',
        a: 'Daftar pesanan bermasalah diurutkan berdasarkan sisa waktu batas pengajuan klaim dan besar nominalnya, sehingga pesanan yang paling mendekati tenggat selalu berada di posisi atas.',
    },
    {
        q: 'Bagaimana ongkir retur COD yang terpotong dua kali terdeteksi?',
        a: 'Sistem membandingkan riwayat status paket kembali dan nilai potongan pada laporan pencairan. Jika terdeteksi beban ongkir retur ganda, pesanan langsung diberi penanda khusus untuk ikut diperiksa di Gerbang A.',
    },
    {
        q: 'Apa fungsi peta wilayah retur COD per provinsi?',
        a: 'Peta ini merangkum jumlah paket gagal kirim serta perkiraan biaya kemasan retur di setiap provinsi dari transaksi toko Anda, sehingga Anda tahu wilayah mana yang perlu pembatasan COD tanpa menutup COD di daerah sehat.',
    },
    {
        q: 'Apa arti status Rugi, Tipis, dan Sehat pada laporan produk?',
        a: 'Rugi berarti margin bersih di bawah 0% setelah semua potongan dan cadangan retur. Tipis berarti margin antara 0% sampai 8% yang perlu dipantau saat ada promo. Sehat berarti margin di atas 8%.',
    },
    {
        q: 'Bagaimana cara memakai simulator harga sebelum mengubah harga di marketplace?',
        a: 'Di halaman Margin & COD Lab tersedia 5 penggeser interaktif: diskon voucher toko, biaya admin, komisi kreator afiliasi, perkiraan rasio retur COD, dan subsidi ongkir toko. Angka titik impas dan laba langsung berubah setiap kali Anda menggeser nilainya.',
    },
    {
        q: 'Apakah simulator memberi peringatan kalau diskon promo terlalu besar?',
        a: 'Ya. Bila kombinasi diskon, komisi afiliasi, dan potongan membuat margin bersih turun di bawah 5%, simulator langsung menampilkan peringatan agar Anda bisa menyesuaikan harga sebelum kampanye dimulai.',
    },
    {
        q: 'Bisakah Nusawache mendeteksi kenaikan biaya layanan marketplace antar bulan?',
        a: 'Bisa. Jika Anda rutin mengunggah laporan bulanan, fitur pemantau tarif membandingkan rata-rata potongan layanan bulan sebelumnya dan bulan terbaru agar perubahan tarif cepat terlihat.',
    },
    {
        q: 'Apa isi berkas PDF banding yang dihasilkan setelah Gerbang A disetujui?',
        a: 'Berkas PDF berisi rincian nomor pesanan berselisih, hitungan nominal yang seharusnya diterima, total nilai klaim, serta daftar referensi foto timbangan dan resi yang sudah diunggah tim gudang.',
    },
    {
        q: 'Kalau saya punya beberapa toko dengan nama berbeda, bagaimana batas pajak Rp 500 juta dihitung?',
        a: 'Nusawache menggabungkan omzet seluruh toko di bawah satu pemilik (NIK atau NPWP 16 digit yang sama) sepanjang tahun pajak berjalan, bukan menghitung batas Rp 500 juta secara terpisah per akun toko.',
    },
    {
        q: 'Apa bedanya voucher toko dan voucher subsidi platform pada hitungan pajak?',
        a: 'Diskon voucher yang ditanggung penjual sendiri mengurangi Dasar Pengenaan Pajak (DPP), sedangkan voucher subsidi dari marketplace tidak mengurangi DPP. Nusawache memisahkan keduanya secara otomatis saat membaca laporan.',
    },
    {
        q: 'Kapan peringatan batas omzet PMK 37/2025 muncul?',
        a: 'Peringatan dini mulai muncul saat gabungan omzet lintas toko menyentuh 85% dari batas Rp 500 juta dan meningkat menjadi status mendesak saat melewati 95%, supaya pemilik punya waktu menyiapkan dokumen.',
    },
    {
        q: 'Bagaimana sistem mengecek PPh 22 dari pesanan yang diretur?',
        a: 'Nusawache mencocokkan status pesanan retur terhadap rekap e-Bupot bulanan agar Anda bisa melihat potongan pajak yang belum terkoreksi sebelum menyusun laporan tahunan.',
    },
    {
        q: 'Apa isi file CSV Coretax yang diunduh dari Nusawache?',
        a: 'File tersebut memuat rekap peredaran bruto lintas toko, penyesuaian voucher toko, koreksi retur, dan ringkasan PPh Pasal 22 sebesar 0,5% yang sudah dikunci pemilik toko di Gerbang C untuk memudahkan pencocokan dengan portal Coretax DJP.',
    },
    {
        q: 'Apa fungsi 3 gerbang persetujuan (Gerbang A, B, dan C)?',
        a: 'Gerbang A menahan penerbitan berkas PDF banding hingga Anda memilih pesanan yang disetujui. Gerbang B menahan perubahan harga produk atau jeda COD wilayah. Gerbang C menahan penguncian kertas kerja pajak PMK 37/2025.',
    },
    {
        q: 'Bisakah saya mengubah angka usulan atau menolak rencana sebelum menyetujuinya?',
        a: 'Bisa. Anda dapat memilih sebagian pesanan di Gerbang A, menyunting nominal harga di Gerbang B, atau menolak usulan disertai catatan supaya sistem menyusun ulang alternatif perhitungan.',
    },
    {
        q: 'Bagaimana pembagian akses untuk 4 peran dalam tim toko?',
        a: 'Pemilik Toko memiliki akses penuh termasuk mengunci Gerbang C pajak. Admin Keuangan mengelola laporan CSV dan memproses Gerbang A maupun B (penyesuaian harga maksimal naik 10%). Admin Gudang hanya mengunggah foto paket tanpa melihat data omzet. Akuntan Eksternal membaca riwayat pemeriksaan dan mengunduh dokumen pajak yang sudah terkunci.',
    },
    {
        q: 'Bagaimana cara menerima peringatan batas waktu klaim di luar aplikasi?',
        a: 'Dari halaman Audit & Arsip, Pemilik Toko atau Admin Keuangan dapat mengirim peringatan batas klaim (kurang dari 24 jam) dan status kuota pajak melalui Telegram, email, atau Webhook yang terhubung.',
    },
    {
        q: 'Apakah Nusawache menggantikan peran konsultan pajak resmi?',
        a: 'Tidak. Nusawache membantu merapikan pencatatan, memeriksa potongan PPh 22, dan menyiapkan berkas CSV Coretax agar lebih cepat diperiksa. Keputusan dan pelaporan pajak resmi tetap sebaiknya ditinjau bersama akuntan atau konsultan pajak berlisensi.',
    },
];
