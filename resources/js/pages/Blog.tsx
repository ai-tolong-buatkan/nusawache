import { Link, router } from '@inertiajs/react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';

interface BlogProps {
    signedIn: boolean;
}

interface ArticleItem {
    slug: string;
    date: string;
    category: string;
    readTime: string;
    title: string;
    excerpt: string;
    image: string;
    imageAlt: string;
    paragraphs: string[];
    takeaways: string[];
}

interface RevealProps {
    delayMs?: number;
    className?: string;
    children: ReactNode;
}

function Reveal({ delayMs = 0, className = '', children }: RevealProps) {
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    return (
        <div
            ref={ref}
            data-visible={visible ? 'true' : 'false'}
            style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
            className={`kc-reveal kc-reveal-up ${className}`}
        >
            {children}
        </div>
    );
}

const FEATURED_ARTICLE: ArticleItem = {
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
};

const ARTICLES: ArticleItem[] = [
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
];

export default function Blog({ signedIn }: BlogProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);
    const [openArticle, setOpenArticle] = useState<ArticleItem | null>(null);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    useEffect(() => {
        if (!openArticle) {
            return;
        }
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpenArticle(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [openArticle]);

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="blog" signedIn={signedIn} />

            <main>
                {/* 1. Credix /blog Asymmetric 1.5fr 1fr Header */}
                <section className="credix-container pt-[130px] sm:pt-[150px] pb-12 sm:pb-16">
                    <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-6 lg:gap-[90px] items-end">
                        <h1 className="kc-load-1 font-display text-[40px] sm:text-[52px] lg:text-[60px] font-medium leading-[1.12] tracking-[-0.025em]">
                            {t('blog.title')}
                        </h1>
                        <p className="kc-load-2 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                            {t('blog.subtitle')}
                        </p>
                    </div>
                </section>

                {/* 2. Credix /blog Featured 50/50 Horizontal Split Card */}
                <section className="credix-container pb-12">
                    <div className="kc-load-3 rounded-[16px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-[6px] grid grid-cols-1 lg:grid-cols-2 items-stretch hover:border-[#1F3D2B]/45 transition-colors credix-shadow">
                        <div className="rounded-[12px] overflow-hidden bg-[#13261B]">
                            <img
                                src={FEATURED_ARTICLE.image}
                                alt={FEATURED_ARTICLE.imageAlt}
                                width={1200}
                                height={800}
                                fetchPriority="high"
                                className="w-full h-full min-h-[260px] lg:min-h-[400px] object-cover"
                            />
                        </div>

                        <div className="p-6 sm:p-[42px] flex flex-col justify-between gap-6">
                            <div>
                                <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] text-[#355240]">
                                    <span>{FEATURED_ARTICLE.date}</span>
                                    <span>·</span>
                                    <span className="font-semibold text-[#4A551F]">{FEATURED_ARTICLE.category}</span>
                                    <span>·</span>
                                    <span>{FEATURED_ARTICLE.readTime}</span>
                                </div>
                                <h2 className="mt-4 font-display text-[26px] sm:text-[32px] font-medium leading-[1.22] tracking-[-0.02em]">
                                    {FEATURED_ARTICLE.title}
                                </h2>
                                <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    {FEATURED_ARTICLE.excerpt}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setOpenArticle(FEATURED_ARTICLE)}
                                    className="credix-btn-solid"
                                >
                                    {t('blog.readFeatured')}
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3. Credix /blog 3-Column Boxed Post Grid */}
                <section className="credix-container pt-6 pb-20 sm:pb-28">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-[30px] gap-y-[42px]">
                        {ARTICLES.map((article, idx) => (
                            <Reveal key={article.slug} delayMs={(idx % 3) * 60}>
                                <button
                                    type="button"
                                    onClick={() => setOpenArticle(article)}
                                    className="group w-full h-full text-left rounded-[16px] p-[4px] bg-[#E8DCC4] border border-[#1F3D2B]/14 hover:-translate-y-[10px] hover:border-[#1F3D2B] transition-[transform,border-color] duration-300 flex flex-col"
                                >
                                    <div className="w-full aspect-[16/11] rounded-[12px] overflow-hidden bg-[#13261B]">
                                        <img
                                            src={article.image}
                                            alt={article.imageAlt}
                                            width={1280}
                                            height={853}
                                            loading="lazy"
                                            className="w-full h-full object-cover object-[50%_22%] group-hover:scale-[1.03] transition-transform duration-500"
                                        />
                                    </div>

                                    <div className="px-[14px] pt-[22px] pb-[16px] flex-1 flex flex-col justify-between gap-4">
                                        <div>
                                            <div className="flex items-center justify-between gap-2 font-mono text-[11.5px] text-[#355240]">
                                                <span>{article.date}</span>
                                                <span className="font-semibold text-[#4A551F]">{article.category}</span>
                                            </div>
                                            <h3 className="mt-3 font-display text-[20px] font-medium leading-[1.3] tracking-[-0.015em]">
                                                {article.title}
                                            </h3>
                                            <p className="mt-2.5 font-body text-[14.5px] leading-[1.58] text-[#1F3D2B]/78">
                                                {article.excerpt}
                                            </p>
                                        </div>

                                        <span className="inline-flex items-center gap-1.5 font-label text-[13.5px] font-semibold text-[#1F3D2B] group-hover:text-[#4A551F] transition-colors">
                                            {t('blog.readMore')} · {article.readTime}
                                        </span>
                                    </div>
                                </button>
                            </Reveal>
                        ))}
                    </div>
                </section>

                {/* 4. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />

            {/* Accessible Article Reader Modal */}
            {openArticle && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="article-modal-title"
                    className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-[#0F1D15]/75 backdrop-blur-sm"
                    onClick={(event) => {
                        if (event.target === event.currentTarget) {
                            setOpenArticle(null);
                        }
                    }}
                >
                    <div className="w-full max-w-[760px] max-h-[88vh] overflow-y-auto rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/20 credix-shadow">
                        <div className="sticky top-0 z-10 px-6 sm:px-8 py-4 bg-[#FAF8F3]/95 backdrop-blur-md border-b border-[#1F3D2B]/14 flex items-center justify-between gap-4">
                            <span className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                {openArticle.category} · {openArticle.date} · {openArticle.readTime}
                            </span>
                            <button
                                type="button"
                                aria-label="Tutup artikel"
                                onClick={() => setOpenArticle(null)}
                                className="w-10 h-10 rounded-full bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center hover:scale-105 transition-transform"
                            >
                                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                    close
                                </span>
                            </button>
                        </div>

                        <div className="p-6 sm:p-8 flex flex-col gap-6">
                            <h2
                                id="article-modal-title"
                                className="font-display text-[26px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]"
                            >
                                {openArticle.title}
                            </h2>

                            <div className="rounded-[16px] overflow-hidden border border-[#1F3D2B]/12">
                                <img
                                    src={openArticle.image}
                                    alt={openArticle.imageAlt}
                                    width={1000}
                                    height={560}
                                    className="w-full aspect-[16/9] object-cover"
                                />
                            </div>

                            <div className="flex flex-col gap-4">
                                {openArticle.paragraphs.map((paragraph, idx) => (
                                    <p key={idx} className="font-body text-[16px] leading-[1.7] text-[#1F3D2B]/86">
                                        {paragraph}
                                    </p>
                                ))}
                            </div>

                            <div className="rounded-[18px] bg-[#E8DCC4] p-6">
                                <h3 className="font-display text-[18px] font-semibold">{t('blog.keyPoints')}</h3>
                                <ul className="mt-3 flex flex-col gap-2.5">
                                    {openArticle.takeaways.map((point) => (
                                        <li key={point} className="flex items-start gap-2.5 font-body text-[15px]">
                                            <span
                                                aria-hidden="true"
                                                className="w-5 h-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                            >
                                                <span className="material-symbols-outlined text-[13px]">check</span>
                                            </span>
                                            <span>{point}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#1F3D2B]/14">
                                <Link
                                    href="/features"
                                    onClick={() => setOpenArticle(null)}
                                    className="font-label text-[14.5px] font-semibold text-[#4A551F] underline underline-offset-4"
                                >
                                    Lihat modul terkait di halaman Fitur
                                </Link>
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={() => {
                                        setOpenArticle(null);
                                        enterSandbox();
                                    }}
                                    className="credix-btn-solid"
                                >
                                    Uji Langsung di Sandbox
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
