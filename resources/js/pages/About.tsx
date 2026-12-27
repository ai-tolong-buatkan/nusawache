import { Link, router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountUpNumber } from '../components/CountUpNumber';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';

interface AboutProps {
    signedIn: boolean;
    stats: {
        ordersAudited: number;
        storesConnected: number;
        gatesEnforced: number;
        coreFeatures: number;
        addonFeatures: number;
    };
}

interface RevealProps {
    variant?: 'up' | 'left' | 'right';
    delayMs?: number;
    className?: string;
    children: ReactNode;
}

function Reveal({ variant = 'up', delayMs = 0, className = '', children }: RevealProps) {
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    const variantClass =
        variant === 'left' ? 'kc-reveal-left' : variant === 'right' ? 'kc-reveal-right' : 'kc-reveal-up';

    return (
        <div
            ref={ref}
            data-visible={visible ? 'true' : 'false'}
            style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
            className={`kc-reveal ${variantClass} ${className}`}
        >
            {children}
        </div>
    );
}

const LEAD_URGENCY = {
    code: '01 · Regulasi Pajak',
    title: 'Ambang Rp 500 Juta PMK 37/2025 Dihitung Gabungan Lintas Toko',
    summary:
        'PPh Pasal 22 sebesar 0,5% tidak dihitung terpisah per akun Shopee, TikTok Shop, atau Tokopedia. Batas bebas pajak Rp 500 juta per tahun berlaku gabungan pada satu NIK atau NPWP 16 digit.',
    risk: 'Jika penjual mengira tiap toko memiliki kuota sendiri atau ikut mengurangkan voucher subsidi platform dari Dasar Pengenaan Pajak (DPP), nilai pajak yang terhitung bisa meleset dari rekap e-Bupot bulanan dan portal Coretax DJP. Pesanan retur juga perlu dicocokkan ulang agar potongan pajak tidak terlewat.',
    response:
        'Nusawache menjumlahkan omzet gabungan di server Rust, memisahkan voucher toko dari subsidi platform, memberi peringatan saat kuota melewati 85% dan 95%, lalu menyiapkan CSV Coretax untuk dikunci pemilik di Gerbang C.',
} as const;

const SECONDARY_URGENCIES = [
    {
        num: '02',
        topic: 'Arus Kas & Batas Klaim',
        title: 'Selisih Pencairan Kecil yang Berulang dan Cepat Hangus',
        summary:
            'Ringkasan saldo mingguan di portal penjual jarang memperlihatkan potongan layanan ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, atau paket hilang per nomor pesanan.',
        risk: 'Saat foto timbangan dan label resi masih tersimpan terpisah di ponsel staf gudang, tim sering terlambat menyusun bukti sehingga hak penggantian dana ikut hangus.',
        response:
            'Seluruh pesanan berselisih diurutkan menurut sisa jam batas waktu klaim dan nilai rupiahnya, lalu ditautkan langsung ke arsip foto ber-hash SHA-256 saat PDF banding diterbitkan setelah persetujuan Gerbang A.',
    },
    {
        num: '03',
        topic: 'Ekonomi Unit',
        title: 'Produk Terlaris Tetap Bisa Menggerus Saldo Modal',
        summary:
            'Volume transaksi yang tinggi tidak menjamin kas bertambah. Biaya layanan program promo, diskon voucher toko, komisi kreator afiliasi, iklan, dan beban kemasan retur COD sering menumpuk di satu produk yang sama.',
        risk: 'Tanpa hitungan laba bersih per SKU dari data pencairan nyata, toko berisiko terus mengampanyekan produk bermargin negatif sampai stok habis dan modal berputar ikut menyusut.',
        response:
            'Modul analitik menghitung margin bersih setiap SKU setelah semua potongan aktual, memetakan wilayah dengan rasio retur COD tinggi per provinsi, dan menyediakan simulator lima parameter harga sebelum usulan masuk Gerbang B.',
    },
    {
        num: '04',
        topic: 'Keamanan Otomatisasi',
        title: 'Risiko Menyerahkan Angka Keuangan ke Chatbot Teks Biasa',
        summary:
            'Antarmuka tanya jawab teks biasa rawan salah menjumlahkan angka rupiah dan tidak memiliki mekanisme penahan ketika usulan mengubah harga jual atau mengunci kertas kerja pajak.',
        risk: 'Perubahan harga yang terlalu jauh atau dokumen pajak yang terkunci tanpa verifikasi langsung mengganggu penjualan toko serta pelaporan SPT tahunan.',
        response:
            'Nusawache memisahkan perhitungan deterministik di backend Rust dari perencanaan bahasa alami Google Gemini, lalu menahan setiap aksi berisiko di 3 gerbang persetujuan yang dijaga peran tim (HTTP 403) dan pengunci proses ganda (HTTP 409).',
    },
] as const;

const APPROACH_COMPARISON = [
    {
        aspect: 'Pengecekan selisih payout & retur COD',
        manual: 'Menyaring baris CSV satu per satu dari tiga portal yang berbeda format.',
        chatbot: 'Menjelaskan pola umum atau merangkum teks yang ditempel pengguna secara terbatas.',
        nusawache: 'Membaca CSV multi-toko, menghitung selisih di kode Rust, dan mengurutkan sisa jam batas klaim.',
    },
    {
        aspect: 'Pajak PMK 37/2025 & batas Rp 500 juta',
        manual: 'Rawan salah gabung omzet antar toko dan tercampur antara voucher toko serta subsidi platform.',
        chatbot: 'Memberi penjelasan pasal tanpa membaca mutasi toko maupun e-Bupot bulanan.',
        nusawache: 'Menjumlahkan omzet lintas toko per NIK/NPWP, memisahkan voucher, dan menyiapkan CSV Coretax.',
    },
    {
        aspect: 'Bukti foto timbangan & berkas banding',
        manual: 'Foto tersimpan di ponsel gudang dan harus disusun ulang setiap ada sengketa.',
        chatbot: 'Tidak memiliki brankas bukti terstruktur atau penautan otomatis ke nomor pesanan.',
        nusawache: 'Menyimpan foto ber-hash SHA-256 per pesanan dan melampirkannya ke PDF banding Gerbang A.',
    },
    {
        aspect: 'Perubahan harga & kendali izin tim',
        manual: 'Koordinasi lewat pesan singkat tanpa batas sistem antara staf dan pemilik.',
        chatbot: 'Tidak memiliki pemisahan peran tim maupun penahan persetujuan di sisi server.',
        nusawache: 'Menegakkan 4 peran di server, token persetujuan Gerbang A sampai C, dan catatan audit permanen.',
    },
    {
        aspect: 'Ketergantungan koneksi API AI',
        manual: 'Bergantung penuh pada ketersediaan waktu staf yang merekap.',
        chatbot: 'Berhenti bekerja saat kuota API habis atau layanan eksternal terganggu.',
        nusawache: 'Otomatis beralih ke perencanaan deterministik Rust saat API key kosong atau batas kuota tercapai.',
    },
] as const;

const TARGET_AUDIENCE = [
    {
        title: 'Pemilik Usaha Multi-Toko',
        desc: 'Memantau total kas yang dapat diklaim, posisi kuota pajak Rp 500 juta dari semua toko, dan mengunci keputusan akhir di tiga gerbang persetujuan.',
    },
    {
        title: 'Admin Keuangan',
        desc: 'Mengunggah CSV mutasi serta rekap e-Bupot, menjalankan perintah audit, dan memproses Gerbang A atau B tanpa izin mengunci pajak di Gerbang C.',
    },
    {
        title: 'Admin Gudang',
        desc: 'Mengarsipkan foto timbangan serta resi ber-hash SHA-256 untuk bahan bukti klaim tanpa dapat melihat nilai omzet atau mengubah harga toko.',
    },
    {
        title: 'Akuntan Eksternal',
        desc: 'Memeriksa jejak audit permanen dan mengunduh kertas kerja CSV Coretax serta PDF PPh 22 tanpa mengubah data transaksi harian.',
    },
] as const;

const SYSTEM_PRINCIPLES = [
    {
        code: '01',
        title: 'Data Riil Dipisah Ketat dari Sandbox',
        desc: 'Akun Google atau email baru dimulai dalam kondisi kosong tanpa angka rekaan. Data contoh 450 pesanan hanya dimuat saat pengguna memilih masuk ke Sandbox.',
    },
    {
        code: '02',
        title: 'Dukungan Kerja, Bukan Pengganti Konsultan Pajak',
        desc: 'Kertas kerja PMK 37/2025 dan CSV Coretax disusun untuk mempercepat rekonsiliasi sebelum diperiksa bersama akuntan atau konsultan pajak berlisensi.',
    },
    {
        code: '03',
        title: 'Siap Dicoba Penuh Tanpa API Key',
        desc: 'Seluruh alur dari impor CSV, panggilan 6 alat hitung Rust, 3 gerbang persetujuan, sampai unduhan PDF dan CSV tetap berjalan pada mode simulasi deterministik.',
    },
] as const;

const ROADMAP_ITEMS = [
    {
        phase: 'Fase 1 · Q1 2027 (Bulan 1 sampai 3)',
        title: 'Uji Lapangan bersama UMKM Multi-Toko di Tasikmalaya dan Bogor',
        detail: 'Validasi pemetaan CSV harian, kelengkapan surat banding, dan pengukuran penghematan kas pada 10 sampai 20 toko lokal.',
        href: '/features',
    },
    {
        phase: 'Fase 2 · Q2 sampai Q3 2027 (Bulan 4 sampai 9)',
        title: 'Konektor API Resmi Marketplace & Sinkronisasi Format PJAP Coretax',
        detail: 'Integrasi Shopee Open Platform dan TikTok Shop Partner Center agar penarikan mutasi berjalan terjadwal tanpa unggah manual.',
        href: '/blog',
    },
    {
        phase: 'Fase 3 · Q4 2027 (Bulan 10 sampai 12)',
        title: 'Layanan Berlangganan UMKM & Ruang Kerja Multi-Toko untuk Akuntan',
        detail: 'Paket gratis di bawah 200 pesanan/bulan, paket Pro UMKM, serta ekspor jurnal ke perangkat lunak akuntansi.',
        href: '/register',
    },
] as const;

export default function About({ signedIn, stats }: AboutProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const metricsSlides = [
        {
            value: stats.ordersAudited,
            suffix: '',
            label: 'Pesanan Contoh di Sandbox',
            desc: 'Data sintetis 3 toko lintas Shopee, TikTok Shop, dan Tokopedia yang langsung siap diuji tanpa API key.',
        },
        {
            value: 6,
            suffix: '',
            label: 'Alat Hitung Backend Rust',
            desc: 'Fungsi terprogram untuk menghitung selisih potongan, margin SKU, dan pajak tanpa tebakan teks.',
        },
        {
            value: stats.gatesEnforced,
            suffix: '',
            label: 'Gerbang Persetujuan Pemilik',
            desc: 'Gerbang A Banding, Gerbang B Harga SKU, dan Gerbang C Kertas Kerja Pajak di bawah izin manusia.',
        },
        {
            value: stats.coreFeatures + stats.addonFeatures,
            suffix: '',
            label: 'Modul Inti & Pendukung',
            desc: 'Delapan fitur inti F1 sampai F8 beserta enam alat bantu operasional T1 sampai T6.',
        },
        {
            value: 10,
            suffix: '',
            label: 'Tabel Domain Relasional',
            desc: 'Skema relasional terindeks dari tabel toko, mutasi, bukti potong, hingga catatan audit SHA-256.',
        },
        {
            value: 0,
            suffix: '%',
            label: 'Tebakan Angka dari LLM',
            desc: 'Seluruh nilai pencairan, PPh 22, dan laba bersih dihitung langsung oleh kode Rust.',
        },
    ];

    const activeMetric = metricsSlides[activeSlide];

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="hero-overlay" activeRoute="about" signedIn={signedIn} />

            <main>
                {/* 1. Credix /about Full-Bleed Photo Hero + Asymmetric Editorial Mosaic */}
                <section className="relative overflow-hidden">
                    <div className="relative">
                        <picture>
                            <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                            <img
                                src="/images/credix/hero-canopy.jpg"
                                alt=""
                                aria-hidden="true"
                                width={1600}
                                height={900}
                                fetchPriority="high"
                                className="absolute inset-0 w-full h-[760px] object-cover object-center"
                            />
                        </picture>
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 h-[760px] bg-gradient-to-b from-[#13261B]/86 via-[#1F3D2B]/76 to-[#13261B]/68"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-[440px] h-[320px] credix-hero-fade"
                        />

                        <div className="credix-container relative z-10 pt-[132px] sm:pt-[154px] pb-10">
                            <div className="max-w-[820px]">
                                <h1 className="kc-load-1 flex flex-col gap-3 font-display text-[32px] sm:text-[48px] lg:text-[60px] font-normal leading-[1.12] tracking-[-0.025em] text-[#FAF8F3] break-words">
                                    <span className="font-label text-[13px] font-semibold tracking-[0.07em] uppercase text-[#C2D275]">
                                        Nusawache.web.id · Arsitektur Human-in-the-Loop
                                    </span>
                                    <span>{t('about.heroTitle')}</span>
                                </h1>
                                <p className="kc-load-2 mt-5 font-body text-[16px] sm:text-[18px] leading-[1.6] text-[#E8DCC4]/95 max-w-[610px]">
                                    {t('about.heroSubtitle')}
                                </p>
                            </div>

                            {/* .about-hero Editorial 2-Col Mosaic */}
                            <div className="kc-load-3 mt-12 sm:mt-16 grid grid-cols-1 lg:grid-cols-[1.06fr_0.94fr] gap-6 items-stretch">
                                <div className="flex flex-col gap-6">
                                    <div className="rounded-[25px] overflow-hidden border border-white/20 credix-shadow bg-[#13261B]">
                                        <picture>
                                            <source srcSet="/images/credix/umkm-packing.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/umkm-packing.jpg"
                                                alt="Staf pengemasan memeriksa daftar kirim dan resi pada paket kardus di meja kayu"
                                                width={1280}
                                                height={853}
                                                className="w-full aspect-[16/10] object-cover object-[50%_20%]"
                                            />
                                        </picture>
                                    </div>
                                    <div className="rounded-[25px] overflow-hidden border border-[#1F3D2B]/14 bg-[#E8DCC4]">
                                        <picture>
                                            <source srcSet="/images/credix/team-reconcile.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/team-reconcile.jpg"
                                                alt="Dua pelaku usaha mencocokkan laporan pencairan dan catatan keuangan di meja kerja"
                                                width={1280}
                                                height={854}
                                                loading="lazy"
                                                className="w-full aspect-[16/9] object-cover object-center"
                                            />
                                        </picture>
                                    </div>
                                </div>

                                {/* Tall .white-card-holder Sand Beige Manifesto Card */}
                                <div className="rounded-[25px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-8 sm:p-[40px] lg:pt-[180px] flex flex-col justify-between gap-10 credix-shadow">
                                    <div className="flex flex-col gap-5">
                                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F] self-start">
                                            {t('about.bgEyebrow')}
                                        </span>
                                        <h2 className="font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                            {t('about.bgTitle')}
                                        </h2>
                                        <p className="font-body text-[16px] leading-[1.65] text-[#1F3D2B]/84">
                                            {t('about.bgP1')}
                                        </p>
                                        <p className="font-body text-[16px] leading-[1.65] text-[#1F3D2B]/84">
                                            {t('about.bgP2')}
                                        </p>
                                    </div>

                                    <div className="pt-6 border-t border-[#1F3D2B]/16 flex flex-wrap items-center justify-between gap-4">
                                        <div>
                                            <p className="font-mono text-[12px] font-bold text-[#4A551F]">
                                                NUSAWACHE · PMK 37/2025
                                            </p>
                                            <p className="font-body text-[13.5px] text-[#1F3D2B]/78">
                                                Shopee · TikTok Shop · Tokopedia
                                            </p>
                                        </div>
                                        <Link href="/features" className="credix-btn-solid">
                                            {t('about.seeAllFeatures')}
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. Cakupan Sistem: Open Editorial Metric Ledger (Tanpa Card Berjejer) */}
                <section className="credix-container py-16 sm:py-24 lg:py-28">
                    <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div className="max-w-[660px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.scopeEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[clamp(28px,3.6vw,46px)] font-medium leading-[1.16] tracking-[-0.02em]">
                                {t('about.scopeTitle')}
                            </h2>
                        </div>
                        <p className="font-body text-[15.5px] leading-[1.6] text-[#3B5343] max-w-[390px]">
                            {t('about.scopeDesc')}
                        </p>
                    </Reveal>

                    <div className="mt-10 sm:mt-14 border-t border-b border-[#1F3D2B]/18 grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr]">
                        {/* Left Focal Figure */}
                        <div className="py-10 sm:py-12 lg:pr-12 lg:border-r border-[#1F3D2B]/18 flex flex-col justify-between gap-8 min-w-0">
                            <div>
                                <p className="font-mono text-[12px] font-semibold text-[#4A551F] tabular-nums">
                                    0{activeSlide + 1} / 0{metricsSlides.length}
                                </p>
                                <p className="mt-4 font-mono text-[clamp(64px,9vw,112px)] font-bold leading-none tracking-[-0.045em] text-[#1F3D2B] tabular-nums">
                                    <CountUpNumber
                                        key={activeMetric.label}
                                        value={activeMetric.value}
                                        suffix={activeMetric.suffix}
                                        durationMs={700}
                                    />
                                </p>
                                <h3 className="mt-5 font-display text-[clamp(22px,2.2vw,28px)] font-medium leading-[1.24] text-[#1F3D2B]">
                                    {activeMetric.label}
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.62] text-[#3B5343] max-w-[44ch]">
                                    {activeMetric.desc}
                                </p>
                            </div>

                            <div className="flex items-center gap-3 pt-4">
                                <button
                                    type="button"
                                    aria-label="Metrik sebelumnya"
                                    onClick={() =>
                                        setActiveSlide(
                                            (prev) => (prev - 1 + metricsSlides.length) % metricsSlides.length,
                                        )
                                    }
                                    className="w-[64px] h-[44px] rounded-full border border-[#1F3D2B]/28 inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#1F3D2B] hover:text-[#FAF8F3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        arrow_back
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    aria-label="Metrik berikutnya"
                                    onClick={() => setActiveSlide((prev) => (prev + 1) % metricsSlides.length)}
                                    className="w-[64px] h-[44px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center hover:bg-[#294E38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        arrow_forward
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Right Open Hairline-Ruled Metric Index */}
                        <div
                            className="border-t lg:border-t-0 border-[#1F3D2B]/18 divide-y divide-[#1F3D2B]/14 min-w-0"
                            role="group"
                            aria-label="Pilih metrik cakupan sistem"
                        >
                            {metricsSlides.map((slide, idx) => {
                                const selected = idx === activeSlide;
                                return (
                                    <button
                                        key={slide.label}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => setActiveSlide(idx)}
                                        className={`w-full min-h-[60px] py-4 sm:py-5 lg:pl-10 pr-2 flex items-center justify-between gap-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1F3D2B] ${
                                            selected ? 'bg-[#E8DCC4]/55' : 'hover:bg-[#E8DCC4]/30'
                                        }`}
                                    >
                                        <span className="flex items-baseline gap-4 min-w-0">
                                            <span className="font-mono text-[12px] font-semibold text-[#4A551F] tabular-nums shrink-0">
                                                0{idx + 1}
                                            </span>
                                            <span
                                                className={`font-display text-[17px] sm:text-[19px] leading-[1.3] truncate ${
                                                    selected
                                                        ? 'font-semibold text-[#1F3D2B]'
                                                        : 'font-normal text-[#3B5343]'
                                                }`}
                                            >
                                                {slide.label}
                                                <span className="sr-only"> — {slide.desc}</span>
                                            </span>
                                        </span>
                                        <span
                                            className={`font-mono text-[20px] sm:text-[22px] font-bold tabular-nums shrink-0 ${
                                                selected ? 'text-[#1F3D2B]' : 'text-[#4A551F]'
                                            }`}
                                        >
                                            {slide.value}
                                            {slide.suffix}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* 3A. Urgensi Utama: Full-Bleed Dark Forest Green Band (PMK 37/2025) */}
                <section id="urgensi" className="bg-[#1F3D2B] text-[#FAF8F3] py-16 sm:py-24 scroll-mt-20">
                    <div className="credix-container">
                        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-10 sm:pb-12 border-b border-[#E8DCC4]/20">
                            <div className="max-w-[740px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#ACBD5E]">
                                    {t('about.urgencyEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-[clamp(28px,3.6vw,46px)] font-medium leading-[1.16] tracking-[-0.02em] text-[#FAF8F3]">
                                    {t('about.urgencyTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[15.5px] leading-[1.6] text-[#E8DCC4] max-w-[400px]">
                                {t('about.urgencyDesc')}
                            </p>
                        </Reveal>

                        <Reveal className="pt-10 sm:pt-14 grid grid-cols-1 lg:grid-cols-[0.88fr_1.12fr] gap-10 lg:gap-16 items-start">
                            <div className="min-w-0">
                                <span className="font-mono text-[12px] font-semibold text-[#ACBD5E]">
                                    {LEAD_URGENCY.code}
                                </span>
                                <h3 className="mt-3 font-display text-[clamp(24px,2.8vw,34px)] font-medium leading-[1.2] tracking-[-0.02em] text-[#FAF8F3]">
                                    {LEAD_URGENCY.title}
                                </h3>
                                <p className="mt-4 font-body text-[16px] leading-[1.65] text-[#E8DCC4]">
                                    {LEAD_URGENCY.summary}
                                </p>

                                <div className="mt-8 pt-6 border-t border-[#E8DCC4]/20 flex flex-wrap gap-x-10 gap-y-5">
                                    <div>
                                        <p className="font-mono text-[30px] sm:text-[34px] font-bold leading-none text-[#ACBD5E] tabular-nums">
                                            Rp 500 Jt
                                        </p>
                                        <p className="mt-1.5 font-body text-[13.5px] text-[#E8DCC4]">
                                            Batas omzet gabungan / tahun
                                        </p>
                                    </div>
                                    <div>
                                        <p className="font-mono text-[30px] sm:text-[34px] font-bold leading-none text-[#FAF8F3] tabular-nums">
                                            0,5%
                                        </p>
                                        <p className="mt-1.5 font-body text-[13.5px] text-[#E8DCC4]">
                                            Tarif PPh Pasal 22 marketplace
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 lg:gap-10 lg:border-l border-[#E8DCC4]/20 lg:pl-12 min-w-0">
                                <div>
                                    <p className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#ACBD5E]">
                                        {t('about.riskHeading')}
                                    </p>
                                    <p className="mt-3 font-body text-[15.5px] leading-[1.68] text-[#FAF8F3]">
                                        {LEAD_URGENCY.risk}
                                    </p>
                                </div>
                                <div>
                                    <p className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#ACBD5E]">
                                        {t('about.responseHeading')}
                                    </p>
                                    <p className="mt-3 font-body text-[15.5px] leading-[1.68] text-[#FAF8F3]">
                                        {LEAD_URGENCY.response}
                                    </p>
                                </div>
                            </div>
                        </Reveal>
                    </div>
                </section>

                {/* 3B. Tiga Masalah Mendesak Lainnya: Open Hairline-Ruled Dossier (Tanpa Box Card) */}
                <section className="credix-container py-14 sm:py-22 lg:py-26">
                    <div className="divide-y divide-[#1F3D2B]/18 border-t border-b border-[#1F3D2B]/18">
                        {SECONDARY_URGENCIES.map((item) => (
                            <Reveal
                                key={item.num}
                                className="py-10 sm:py-12 grid grid-cols-1 md:grid-cols-[72px_1fr] lg:grid-cols-[84px_1fr_1.05fr] gap-6 lg:gap-12 items-start"
                            >
                                <span className="font-mono text-[32px] sm:text-[38px] font-bold leading-none text-[#4A551F] tabular-nums">
                                    {item.num}
                                </span>

                                <div className="min-w-0">
                                    <span className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                        {item.topic}
                                    </span>
                                    <h3 className="mt-2 font-display text-[23px] sm:text-[26px] font-medium leading-[1.24] tracking-[-0.015em] text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="mt-3 font-body text-[15.5px] leading-[1.62] text-[#3B5343]">
                                        {item.summary}
                                    </p>
                                </div>

                                <div className="md:col-start-2 lg:col-start-3 flex flex-col gap-5 min-w-0 pt-2 lg:pt-6">
                                    <div>
                                        <p className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                            Dampak jika dibiarkan
                                        </p>
                                        <p className="mt-1.5 font-body text-[15px] leading-[1.62] text-[#1F3D2B]">
                                            {item.risk}
                                        </p>
                                    </div>
                                    <div className="pt-4 border-t border-[#1F3D2B]/14">
                                        <p className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                            Cara Nusawache menangani
                                        </p>
                                        <p className="mt-1.5 font-body text-[15px] leading-[1.62] text-[#1F3D2B]">
                                            {item.response}
                                        </p>
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </section>

                {/* 3C. Perbandingan Pendekatan: Full-Bleed Warm Sand Band (Langsung di Atas Bidang, Tanpa Card Wrapper) */}
                <section className="bg-[#F3ECE0] py-16 sm:py-24">
                    <div className="credix-container">
                        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8 border-b border-[#1F3D2B]/18">
                            <div className="max-w-[640px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.compareEyebrow')}
                                </span>
                                <h2 className="mt-2.5 font-display text-[clamp(26px,3.2vw,40px)] font-medium leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                                    {t('about.compareTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[15px] leading-[1.58] text-[#3B5343] max-w-[360px]">
                                Ringkasan batas kemampuan masing-masing cara kerja saat menangani pencairan dan pajak
                                harian.
                            </p>
                        </Reveal>

                        <div className="mt-2 overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/22 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#4A551F]">
                                        <th className="py-4 pr-5 w-[22%]">Kebutuhan Operasional</th>
                                        <th className="py-4 px-5 w-[25%]">Rekap Spreadsheet Manual</th>
                                        <th className="py-4 px-5 w-[25%]">Chatbot Teks Biasa</th>
                                        <th className="py-4 pl-5 pr-4 w-[28%] text-[#1F3D2B]">Nusawache</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {APPROACH_COMPARISON.map((row) => (
                                        <tr
                                            key={row.aspect}
                                            className="border-b border-[#1F3D2B]/14 last:border-b-0 align-top font-body text-[14.5px] leading-[1.6]"
                                        >
                                            <td className="py-5 pr-5 font-display font-semibold text-[#1F3D2B]">
                                                {row.aspect}
                                            </td>
                                            <td className="py-5 px-5 text-[#3B5343]">{row.manual}</td>
                                            <td className="py-5 px-5 text-[#3B5343]">{row.chatbot}</td>
                                            <td className="py-5 pl-5 pr-4 text-[#1F3D2B] font-medium bg-[#FAF8F3]/75">
                                                {row.nusawache}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                {/* 3D. Sasaran Pengguna & Prinsip Sistem: Open Asymmetric Split + Top-Ruled Editorial Columns */}
                <section className="credix-container py-16 sm:py-24">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.audienceEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[clamp(28px,3.2vw,40px)] font-medium leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                                {t('about.audienceTitle')}
                            </h2>
                            <p className="mt-4 font-body text-[15.5px] leading-[1.62] text-[#3B5343]">
                                Hak akses setiap peran dijaga langsung oleh server agar pembagian kerja antara pemilik,
                                keuangan, gudang, dan akuntan tetap rapi.
                            </p>
                        </Reveal>

                        <div className="border-t border-[#1F3D2B]/18 divide-y divide-[#1F3D2B]/14">
                            {TARGET_AUDIENCE.map((item) => (
                                <Reveal
                                    key={item.title}
                                    className="py-6 sm:py-7 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-2 sm:gap-8 items-baseline"
                                >
                                    <h3 className="font-display text-[19px] font-semibold text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-[15px] leading-[1.62] text-[#3B5343]">{item.desc}</p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    {/* Prinsip & Batas Sistem: Open 3-Column Top-Ruled Notes (Tanpa Box) */}
                    <div className="mt-16 sm:mt-24 pt-4">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.principlesEyebrow')}
                            </span>
                            <p className="font-body text-[15px] text-[#3B5343]">
                                Tiga batasan yang kami jaga dalam setiap pembaruan aplikasi.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-12">
                            {SYSTEM_PRINCIPLES.map((item) => (
                                <Reveal
                                    key={item.code}
                                    className="pt-6 border-t-2 border-[#1F3D2B] flex flex-col gap-3 min-w-0"
                                >
                                    <span className="font-mono text-[12px] font-bold text-[#4A551F] tabular-nums">
                                        {item.code}
                                    </span>
                                    <h3 className="font-display text-[20px] font-medium leading-[1.28] text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-[15px] leading-[1.62] text-[#3B5343]">{item.desc}</p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    {/* Action Strip */}
                    <Reveal className="mt-16 sm:mt-20 pt-10 border-t border-[#1F3D2B]/18 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                        <p className="font-display text-[clamp(21px,2.2vw,26px)] font-medium leading-[1.32] max-w-[680px] text-[#1F3D2B]">
                            {t('about.statement')}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <button
                                type="button"
                                disabled={entering}
                                onClick={enterSandbox}
                                className="credix-btn min-h-[44px]"
                            >
                                {entering ? t('common.loading') : t('about.trySandbox450')}
                            </button>
                            <Link href="/contact" className="credix-btn-solid min-h-[44px]">
                                {t('common.contactUs')}
                            </Link>
                        </div>
                    </Reveal>
                </section>

                {/* 4. Credix /about Sticky Asymmetric Split ("Peta Jalan Pengembangan") */}
                <section className="credix-container py-16 sm:py-24">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.75fr_1fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.roadmapEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[32px] sm:text-[44px] font-medium leading-[1.18] tracking-[-0.02em]">
                                {t('about.roadmapTitle')}
                            </h2>
                            <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                                Nusawache dirancang untuk berkembang dari karya kompetisi menjadi perangkat kerja harian
                                bagi penjual UMKM multi-marketplace dan akuntan pendampingnya.
                            </p>
                            <figure className="mt-6">
                                <div className="aspect-[16/10] w-full rounded-[24px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                    <picture>
                                        <source
                                            srcSet="/images/credix/owner-accountant-handshake.webp"
                                            type="image/webp"
                                        />
                                        <img
                                            src="/images/credix/owner-accountant-handshake.jpg"
                                            alt="Pemilik usaha berjabat tangan dengan akuntan pendamping di ruang kerja"
                                            loading="lazy"
                                            width={1280}
                                            height={855}
                                            className="w-full h-full object-cover object-[50%_30%]"
                                        />
                                    </picture>
                                </div>
                                <figcaption className="mt-2.5 font-body text-[13px] leading-[1.5] text-[#355240]">
                                    Menghubungkan keputusan pemilik usaha dengan audit pencairan dan pajak bersama
                                    akuntan pendamping.
                                </figcaption>
                            </figure>
                        </Reveal>

                        <div className="flex flex-col">
                            {ROADMAP_ITEMS.map((item) => (
                                <Link
                                    key={item.phase}
                                    href={item.href}
                                    className="group border-b border-[#1F3D2B]/16 px-5 py-7 rounded-[16px] hover:bg-[#E8DCC4] transition-colors flex items-start justify-between gap-5"
                                >
                                    <div className="flex flex-col gap-1.5">
                                        <span className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                            {item.phase}
                                        </span>
                                        <span className="font-display text-[20px] sm:text-[23px] font-medium leading-[1.3]">
                                            {item.title}
                                        </span>
                                        <span className="font-body text-[15px] leading-[1.55] text-[#1F3D2B]/76">
                                            {item.detail}
                                        </span>
                                    </div>
                                    <span
                                        aria-hidden="true"
                                        className="w-10 h-10 rounded-full border border-[#1F3D2B]/22 inline-flex items-center justify-center shrink-0 text-[#1F3D2B] group-hover:bg-[#1F3D2B] group-hover:text-[#FAF8F3] transition-colors mt-1"
                                    >
                                        <span className="material-symbols-outlined text-[18px]">north_east</span>
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 5. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
