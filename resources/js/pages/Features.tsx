import { Link, router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountUpNumber } from '../components/CountUpNumber';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';

interface FeaturesProps {
    signedIn: boolean;
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    stats: {
        ordersAudited: number;
        storesConnected: number;
        gatesEnforced: number;
        coreFeatures: number;
        addonFeatures: number;
    };
}

type PillarTabKey = 'tools' | 'hitl' | 'replan' | 'audit';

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

const MARQUEE_ITEMS = [
    { icon: 'storefront', name: 'Shopee Seller' },
    { icon: 'shopping_bag', name: 'TikTok Shop' },
    { icon: 'local_mall', name: 'Tokopedia' },
    { icon: 'account_balance', name: 'PMK 37/2025' },
    { icon: 'description', name: 'Coretax DJP' },
    { icon: 'neurology', name: 'Google Gemini' },
    { icon: 'lock', name: 'SHA-256 Audit' },
    { icon: 'memory', name: 'Laravel Rust' },
] as const;

const FORENSIC_CHECKLIST = [
    {
        code: 'F1',
        text: 'Impor CSV mutasi dengan pemetaan kolom manual, rekap e-Bupot PPh 22 bulanan, dan editor master HPP SKU tanpa data ganda.',
    },
    {
        code: 'F2',
        text: 'Cek potongan admin berlebih, ongkir retur COD ganda, paket hilang, serta hitung mundur batas waktu pengajuan klaim.',
    },
    {
        code: 'T1',
        text: 'Peta risiko retur COD per provinsi yang ikut menghitung biaya packing retur agar toko tahu wilayah mana yang perlu dibatasi.',
    },
    {
        code: 'T3',
        text: 'Brankas Bukti Packing menyimpan foto timbangan dan label resi ber-hash SHA-256 untuk otomatis masuk ke lampiran PDF banding.',
    },
] as const;

const TAX_MARGIN_CHECKLIST = [
    {
        code: 'F3',
        text: 'Pemeriksa pajak PMK 37/2025 memisahkan voucher toko dari dasar pajak, menandai PPh 22 retur yang belum balik, dan memantau batas Rp 500 juta.',
    },
    {
        code: 'F4',
        text: 'Deteksi SKU merugi menghitung laba bersih per produk setelah biaya admin, layanan, iklan, afiliasi, dan cadangan retur COD.',
    },
    {
        code: 'T2',
        text: 'Simulator harga dengan 5 slider (diskon promo, biaya admin, afiliasi, rasio retur COD, dan subsidi ongkir) lengkap dengan peringatan margin di bawah 5%.',
    },
    {
        code: 'T4 & T6',
        text: 'Pemantau kenaikan tarif biaya layanan antar bulan serta peringatan dini melalui Telegram, Webhook, atau email.',
    },
] as const;

const DISCREPANCY_CATEGORIES = [
    {
        code: 'KATEGORI 01',
        title: 'Selisih Berat & Biaya Layanan',
        desc: 'Membandingkan biaya admin dan layanan sesuai kontrak toko terhadap potongan aktual pada mutasi cair.',
        note: 'Foto timbangan tertaut (SHA-256)',
    },
    {
        code: 'KATEGORI 02',
        title: 'Ongkir Retur COD Ganda',
        desc: 'Menandai pesanan COD kembali yang terkena potongan ongkir balik dua kali atau tidak sesuai bukti paket.',
        note: 'Foto paket retur utuh tertaut',
    },
    {
        code: 'KATEGORI 03',
        title: 'Paket Hilang & Subsidi Ongkir',
        desc: 'Mengurutkan pesanan dengan selisih di atas Rp 500 berdasarkan sisa jam batas waktu pengajuan klaim.',
        note: 'Siap masuk berkas PDF banding',
    },
] as const;

const MARGIN_CLASSIFICATION_RULES = [
    {
        zone: 'Rugi',
        rule: 'Margin bersih < 0%',
        action: 'Ditandai untuk penyesuaian harga atau jeda COD wilayah berisiko di Gerbang B.',
        tone: 'text-[#7A1F1A]',
    },
    {
        zone: 'Tipis',
        rule: 'Margin bersih 0% sampai 8%',
        action: 'Peringatan untuk meninjau diskon promo dan komisi afiliasi sebelum kampanye.',
        tone: 'text-[#613E0E]',
    },
    {
        zone: 'Sehat',
        rule: 'Margin bersih > 8%',
        action: 'Harga jual dipertahankan dan tidak diubah oleh agen.',
        tone: 'text-[#15473E]',
    },
] as const;

const WORKSPACE_MODULES = [
    {
        step: '01',
        route: '/dashboard',
        icon: 'dashboard',
        title: 'Dashboard Pemulihan Kas & Kuota Pajak',
        desc: 'Menampilkan total kas yang bisa diklaim, dana tertahan, tren pencairan bersih 14 hari per kanal (Shopee, TikTok Shop, Tokopedia), grafik kuota omzet PMK 37/2025 lintas toko dengan penanda 85% dan 95%, serta antrean 3 gerbang yang menunggu keputusan.',
        points: ['Filter tren per kanal', 'Indikator batas Rp 500 juta', 'Pintasan ke gerbang aktif'],
    },
    {
        step: '02',
        route: '/ingest',
        icon: 'upload_file',
        title: 'Impor Data & Brankas Bukti Packing',
        desc: 'Menyediakan 4 tab dalam satu halaman: unggah CSV mutasi lengkap dengan pemetaan kolom manual dan contoh CSV siap unduh, rekap e-Bupot PPh 22 bulanan, editor master HPP SKU, serta brankas foto timbangan dan label resi ber-hash SHA-256.',
        points: ['4 tab input terpisah', 'Pemetaan kolom CSV kustom', 'Hash SHA-256 foto otomatis'],
    },
    {
        step: '03',
        route: '/agent',
        icon: 'terminal',
        title: 'Agentic Command Center',
        desc: 'Anda menulis perintah audit dalam bahasa Indonesia atau memilih salah satu skenario cepat. Server menjalankan 6 alat hitung Rust lewat Google Gemini Live (dengan fallback otomatis model hemat token) atau mode simulasi, lalu menampilkan aliran langkah SSE dan laci JSON input/output.',
        points: ['Streaming langkah SSE', 'Laci inspeksi JSON tiap tool', 'Mode ganda Gemini & simulasi'],
    },
    {
        step: '04',
        route: '/approvals',
        icon: 'verified_user',
        title: 'Antrean Persetujuan 3 Gerbang (HITL)',
        desc: 'Di Gerbang A Anda memilih pesanan yang masuk PDF banding. Di Gerbang B Anda menyunting harga, mengatur jeda COD wilayah, atau menolak dengan catatan agar agen menghitung ulang usulan. Di Gerbang C Pemilik Toko mengunci kertas kerja pajak PMK 37/2025.',
        points: ['Edit nominal sebelum setuju', 'Tolak & hitung ulang rencana', 'Token sah & pengunci HTTP 409'],
    },
    {
        step: '05',
        route: '/analytics',
        icon: 'monitoring',
        title: 'Margin & COD Lab',
        desc: 'Menyajikan tabel laba rugi per SKU, peta wilayah retur COD per provinsi beserta biaya packing retur, simulator harga 5 slider yang memberi peringatan bila margin bersih turun di bawah 5%, serta pembanding kenaikan tarif layanan antar bulan.',
        points: ['Simulator 5 slider', 'Peta retur COD per provinsi', 'Deteksi kenaikan tarif T6'],
    },
    {
        step: '06',
        route: '/audit',
        icon: 'history_edu',
        title: 'Audit Trail & Arsip Dokumen',
        desc: 'Merekam setiap aksi agen, manusia, dan sistem secara permanen dengan hash SHA-256 yang bisa disaring per kategori. Dari halaman ini tim berwenang mengunduh ulang PDF banding, snapshot harga, PDF PPh 22, CSV Coretax, dan mengirim peringatan dini T4.',
        points: ['Saringan 5 kategori log', '4 jenis dokumen siap unduh', 'Kirim peringatan Telegram/email'],
    },
] as const;

const RBAC_MATRIX = [
    {
        role: 'Pemilik Toko',
        ingest: 'Penuh (CSV, e-Bupot, SKU, foto)',
        agent: 'Boleh jalankan',
        gateAB: 'Bebas',
        gateC: 'Boleh kunci',
        alerts: 'Boleh kirim',
        audit: 'Baca & unduh semua',
    },
    {
        role: 'Admin Keuangan',
        ingest: 'Penuh (CSV, e-Bupot, SKU, foto)',
        agent: 'Boleh jalankan',
        gateAB: 'Gate B maks +10%',
        gateC: 'Ditolak (HTTP 403)',
        alerts: 'Boleh kirim',
        audit: 'Baca & unduh semua',
    },
    {
        role: 'Admin Gudang',
        ingest: 'Foto bukti packing saja',
        agent: 'Ditolak (HTTP 403)',
        gateAB: 'Ditolak (HTTP 403)',
        gateC: 'Ditolak (HTTP 403)',
        alerts: 'Ditolak (HTTP 403)',
        audit: 'Nominal disembunyikan',
    },
    {
        role: 'Akuntan Eksternal',
        ingest: 'Lihat data terimpor saja',
        agent: 'Baca jejak saja',
        gateAB: 'Ditolak (HTTP 403)',
        gateC: 'Ditolak (HTTP 403)',
        alerts: 'Ditolak (HTTP 403)',
        audit: 'Baca & unduh Coretax',
    },
] as const;

const PILLAR_TABS: {
    key: PillarTabKey;
    title: string;
    shortDesc: string;
    badge: string;
    heading: string;
    summary: string;
    items: { code: string; label: string; meta: string; status: string }[];
}[] = [
    {
        key: 'tools',
        title: '6 Alat Hitung di Backend Rust',
        shortDesc: 'Agen memanggil fungsi Rust dan kueri MySQL terprogram tanpa menebak angka lewat teks.',
        badge: 'Eksekusi Terprogram',
        heading: 'Hitungan Rupiah Dikerjakan Kode Rust di Atas Basis Data',
        summary:
            'Setiap perintah pengguna dipecah menjadi pemanggilan fungsi yang tervalidasi di server Rust sehingga angka klaim, margin, dan pajak selalu konsisten dengan isi basis data.',
        items: [
            {
                code: 'TOOL 01',
                label: 'ingest_settlement_files',
                meta: 'Membaca mutasi pencairan, e-Bupot, dan katalog SKU lintas toko',
                status: 'Otonom',
            },
            {
                code: 'TOOL 02',
                label: 'run_payout_forensics',
                meta: 'Menghitung selisih biaya admin, ongkir retur COD, dan paket hilang',
                status: 'Otonom',
            },
            {
                code: 'TOOL 03 & 04',
                label: 'audit_pmk37_tax & detect_bleeding_skus',
                meta: 'Memeriksa batas PPh 22 Rp 500 juta dan margin bersih per SKU',
                status: 'Otonom',
            },
            {
                code: 'TOOL 05 & 06',
                label: 'dispatch_dispute_pack & apply_margin_and_tax',
                meta: 'Menerbitkan PDF banding, memperbarui harga SKU, dan mengekspor CSV Coretax',
                status: 'Wajib Izin',
            },
        ],
    },
    {
        key: 'hitl',
        title: '3 Gerbang Persetujuan Pemilik',
        shortDesc: 'Aksi berisiko dijaga batas peran HTTP 403, token persetujuan, dan pengunci ganda HTTP 409.',
        badge: 'Kendali Manusia',
        heading: 'Pemilik Toko Memegang Keputusan Akhir Sebelum Dokumen Terbit',
        summary:
            'Agen menyiapkan rincian bukti dan usulan secara otomatis, lalu berhenti di tiga gerbang sampai pemilik atau peran yang berwenang memberi izin.',
        items: [
            {
                code: 'GATE A',
                label: 'Pengajuan Berkas Banding Payout & COD',
                meta: 'Pemilik & Keuangan · PDF bukti resi beserta lampiran hash foto timbangan SHA-256',
                status: 'Token Sah',
            },
            {
                code: 'GATE B',
                label: 'Penyesuaian Harga SKU Rugi & Jeda COD',
                meta: 'Pemilik & Keuangan (maks +10%) · Pengunci proses ganda HTTP 409',
                status: 'HTTP 409',
            },
            {
                code: 'GATE C',
                label: 'Penguncian Kertas Kerja Pajak PMK 37/2025',
                meta: 'Khusus Pemilik Toko (HTTP 403 untuk peran lain) · CSV Coretax & PDF PPh 22',
                status: 'HTTP 403',
            },
        ],
    },
    {
        key: 'replan',
        title: 'Hitung Ulang Saat Usulan Ditolak',
        shortDesc: 'Jika Anda menolak usulan di gerbang, agen menghitung rencana baru sesuai catatan batasan Anda.',
        badge: 'Rencana Adaptif',
        heading: 'Menyesuaikan Usulan dengan Kebijakan Promo Toko Anda',
        summary:
            'Saat pemilik menolak rekomendasi kenaikan harga karena sedang masa promo, agen membaca batas maksimum dari catatan penolakan dan menyusun skenario pengganti.',
        items: [
            {
                code: 'TAHAP 1',
                label: 'Usulan Awal Ditolak dengan Catatan',
                meta: 'Pengguna menuliskan batas persentase kenaikan harga yang diinginkan pada kolom catatan',
                status: 'Tercatat',
            },
            {
                code: 'TAHAP 2',
                label: 'Sistem Menghitung Ulang Margin & Jeda COD',
                meta: 'Membatasi kenaikan harga sesuai catatan dan menghitung penghematan jeda COD wilayah berisiko',
                status: 'Otomatis',
            },
            {
                code: 'TAHAP 3',
                label: 'Usulan Revisi Muncul Kembali di Gerbang B',
                meta: 'Siap ditinjau ulang tanpa mengulang pembacaan mutasi pesanan dari awal',
                status: 'Siap Dicek',
            },
        ],
    },
    {
        key: 'audit',
        title: 'Catatan Audit SHA-256 & Dua Mode Mesin',
        shortDesc: 'Tetap berjalan baik memakai Google Gemini Live maupun mode simulasi tanpa API key.',
        badge: 'Keandalan & Audit',
        heading: 'Catatan Permanen yang Siap Diuji Kapan Saja',
        summary:
            'Setiap langkah agen, persetujuan, dan penolakan dicatat permanen dengan hash SHA-256. Saat GEMINI_API_KEY kosong, mode simulasi menjaga seluruh fitur tetap berjalan.',
        items: [
            {
                code: 'MODE 1',
                label: 'Google Gemini Live (Hemat Token)',
                meta: 'Utama gemini-3.5-flash-lite dengan fallback otomatis ke gemini-3.1-flash-lite dan gemini-3-flash-preview',
                status: 'Siap Pakai',
            },
            {
                code: 'MODE 2',
                label: 'Mode Simulasi Deterministik',
                meta: 'Menjalankan 6 fungsi Rust yang sama tanpa bergantung pada koneksi LLM luar',
                status: 'Stabil',
            },
            {
                code: 'AUDIT',
                label: 'Catatan Permanen Ber-Hash SHA-256',
                meta: 'Merekam aktor, peran tim, waktu kejadian, dan sidik jari setiap dokumen keluaran',
                status: 'Terkunci',
            },
        ],
    },
];

export default function Features({ signedIn, aiEngineMode, stats }: FeaturesProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);
    const [activePillar, setActivePillar] = useState<PillarTabKey>('tools');

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="features" signedIn={signedIn} />

            <main>
                {/* 1. Hero + Honest Structural 3D Preview */}
                <section className="relative overflow-hidden bg-[#E8DCC4] pt-[124px] sm:pt-[142px] pb-0">
                    <div className="credix-container">
                        <div className="max-w-[780px]">
                            <h1 className="kc-load-1 flex flex-col gap-2.5 font-display text-[38px] sm:text-[52px] lg:text-[60px] font-medium leading-[1.12] tracking-[-0.025em] text-[#1F3D2B]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    Nusawache.web.id · Fitur Audit &amp; Pajak UMKM
                                </span>
                                <span>{t('features.heroTitle')}</span>
                            </h1>
                            <p className="kc-load-2 mt-5 font-body text-[16px] sm:text-[18px] leading-[1.55] text-[#1F3D2B]/82 max-w-[620px]">
                                {t('features.heroSubtitle')}
                            </p>
                            <div className="kc-load-3 mt-8 flex flex-wrap items-center gap-4">
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={enterSandbox}
                                    className="credix-btn-solid"
                                >
                                    {entering ? t('common.loading') : t('about.trySandbox450')}
                                </button>
                                <a
                                    href="#ruang-kerja"
                                    className="font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                                >
                                    {t('features.workspaceTitle')}
                                </a>
                            </div>
                        </div>

                        <div
                            className="kc-load-4 relative mt-14 sm:mt-16 pb-20 sm:pb-28"
                            style={{ perspective: '3000px', perspectiveOrigin: '50% 100%' }}
                        >
                            <div
                                aria-hidden="true"
                                className="hidden lg:block absolute inset-x-10 top-6 bottom-12 rounded-[36px] bg-[#1F3D2B]/14 -z-10"
                                style={{
                                    transform:
                                        'translate3d(24px, 30px, 0) rotateX(18deg) rotateY(14deg) rotateZ(-14deg)',
                                }}
                            />
                            <div className="mx-auto max-w-[1040px] lg:[transform:rotateX(16deg)_rotateY(12deg)_rotateZ(-10deg)] transition-transform duration-700">
                                <div className="rounded-[34px] credix-bezel">
                                    <div className="kc-tab-enter rounded-[28px] bg-[#FAF8F3] credix-shadow overflow-hidden border border-[#1F3D2B]/12">
                                        <div className="px-6 py-4 bg-[#1F3D2B] text-[#FAF8F3] flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <span className="font-display text-[14px] font-extrabold uppercase tracking-[0.04em]">
                                                    Nusawache Command
                                                </span>
                                                <span className="font-body text-[12px] text-[#ACBD5E]">
                                                    {aiEngineMode === 'gemini_live'
                                                        ? 'Terhubung ke Gemini'
                                                        : 'Mode simulasi aktif'}
                                                </span>
                                            </div>
                                            <span className="font-body text-[12px] text-[#E8DCC4]">
                                                Pratinjau struktur ruang kerja
                                            </span>
                                        </div>

                                        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-5">
                                            <div className="md:col-span-5 rounded-[22px] bg-[#1F3D2B] text-[#FAF8F3] p-5 flex flex-col justify-between gap-4">
                                                <div>
                                                    <p className="font-mono text-[11px] text-[#ACBD5E] uppercase">
                                                        Ringkasan Audit CSV
                                                    </p>
                                                    <p className="mt-1 font-mono text-[24px] sm:text-[28px] font-bold">
                                                        Dari CSV Anda
                                                    </p>
                                                    <p className="mt-1 font-body text-[13px] text-[#E8DCC4]/88">
                                                        Diisi otomatis setelah Anda mengunggah file mutasi atau masuk ke
                                                        Sandbox
                                                    </p>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2.5">
                                                    <div className="rounded-[14px] bg-white/10 p-3">
                                                        <p className="font-label text-[11px] text-[#E8DCC4]">
                                                            Gerbang Izin
                                                        </p>
                                                        <p className="font-mono text-[18px] font-bold mt-0.5">
                                                            <CountUpNumber
                                                                value={stats.gatesEnforced}
                                                                suffix=" Gerbang"
                                                                durationMs={900}
                                                            />
                                                        </p>
                                                    </div>
                                                    <div className="rounded-[14px] bg-white/10 p-3">
                                                        <p className="font-label text-[11px] text-[#E8DCC4]">
                                                            Batas PMK 37
                                                        </p>
                                                        <p className="font-mono text-[18px] font-bold text-[#ACBD5E] mt-0.5">
                                                            Rp 500 Jt
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="md:col-span-7 flex flex-col gap-3">
                                                {[
                                                    {
                                                        id: 'GATE A',
                                                        title: 'Selisih Biaya Admin, Ongkir Retur & Paket Hilang',
                                                        note: 'PDF + Bukti',
                                                        noteColor: 'text-[#7A1F1A]',
                                                    },
                                                    {
                                                        id: 'GATE B',
                                                        title: 'Usulan Harga SKU Rugi & Jeda COD Wilayah',
                                                        note: 'Bisa diedit',
                                                        noteColor: 'text-[#4A551F]',
                                                    },
                                                    {
                                                        id: 'GATE C',
                                                        title: 'Kertas Kerja CSV Coretax PPh 22 PMK 37/2025',
                                                        note: 'Khusus pemilik',
                                                        noteColor: 'text-[#15473E]',
                                                    },
                                                ].map((row) => (
                                                    <div
                                                        key={row.id}
                                                        className="rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span className="font-mono text-[11px] font-bold text-[#4A551F] shrink-0">
                                                                {row.id}
                                                            </span>
                                                            <span className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                                                {row.title}
                                                            </span>
                                                        </div>
                                                        <span
                                                            className={`font-body text-[12px] font-medium shrink-0 ${row.noteColor}`}
                                                        >
                                                            {row.note}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] credix-hero-fade"
                    />
                </section>

                {/* 2. Ecosystem Marquee Strip */}
                <section aria-label="Ekosistem dan standar Nusawache" className="py-10 sm:py-12">
                    <div className="credix-container">
                        <div className="relative overflow-hidden py-2">
                            <div
                                aria-hidden="true"
                                className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-[100px] credix-fade-left z-10"
                            />
                            <div
                                aria-hidden="true"
                                className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-[100px] credix-fade-right z-10"
                            />
                            <div className="credix-marquee-track">
                                {MARQUEE_ITEMS.map((item) => (
                                    <div
                                        key={`a-${item.name}`}
                                        className="flex items-center gap-2.5 px-8 text-[#1F3D2B]/70 font-display text-[17px] font-semibold tracking-[-0.01em] whitespace-nowrap"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[22px] text-[#4A551F]"
                                            aria-hidden="true"
                                        >
                                            {item.icon}
                                        </span>
                                        <span>{item.name}</span>
                                    </div>
                                ))}
                                <div
                                    className="credix-marquee-dup flex items-center"
                                    aria-hidden="true"
                                    data-nosnippet=""
                                >
                                    {MARQUEE_ITEMS.map((item) => (
                                        <div
                                            key={`b-${item.name}`}
                                            className="flex items-center gap-2.5 px-8 text-[#1F3D2B]/70 font-display text-[17px] font-semibold tracking-[-0.01em] whitespace-nowrap"
                                        >
                                            <span
                                                className="material-symbols-outlined text-[22px] text-[#4A551F]"
                                                aria-hidden="true"
                                            >
                                                {item.icon}
                                            </span>
                                            <span>{item.name}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="credix-line mt-8" />
                    </div>
                </section>

                {/* 3. Two Alternating Feature Modules (Pure Factual Capabilities, Zero Fake Orders/SKUs) */}
                <section className="credix-container py-16 sm:py-24">
                    <Reveal className="flex flex-col gap-6">
                        <h2 className="font-display text-[32px] sm:text-[46px] font-medium leading-[1.18] tracking-[-0.02em] max-w-[740px]">
                            Menutup Kebocoran Kas dari Meja Packing hingga Kertas Kerja Pajak
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-[1.2fr_auto] gap-6 items-end pb-8 border-b border-[#1F3D2B]/16">
                            <p className="font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78 max-w-[640px]">
                                Setiap modul Nusawache menangani masalah operasional toko multi-marketplace, mulai dari
                                impor CSV yang formatnya berbeda-beda sampai pencocokan bukti potong Coretax DJP.
                            </p>
                            <Link href="/contact" className="credix-btn justify-self-start md:justify-self-end">
                                Tanya Tim Kami
                            </Link>
                        </div>
                    </Reveal>

                    {/* Module Card 1 */}
                    <Reveal className="mt-10 rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
                        <div className="flex flex-col gap-6">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    Modul Pencairan &amp; Bukti
                                </span>
                                <h3 className="mt-3 font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    Cek Selisih Payout, Retur COD &amp; Foto Resi
                                </h3>
                                <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    Tim keuangan tidak perlu mencocokkan ratusan baris mutasi secara manual. Sistem
                                    merinci komponen potongan dan menautkan foto timbangan dari gudang ke dalam berkas
                                    banding.
                                </p>
                            </div>
                            <ul className="flex flex-col gap-4">
                                {FORENSIC_CHECKLIST.map((item) => (
                                    <li key={item.code} className="flex items-start gap-3.5">
                                        <span
                                            aria-hidden="true"
                                            className="w-[28px] h-[28px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                        >
                                            <span className="material-symbols-outlined text-[16px]">check</span>
                                        </span>
                                        <span className="font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/88">
                                            <strong className="font-mono text-[13px] mr-1.5 text-[#4A551F]">
                                                {item.code}
                                            </strong>
                                            {item.text}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-5 sm:p-6 credix-shadow">
                            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#1F3D2B]/12">
                                <div>
                                    <p className="font-label text-[12px] text-[#355240]">Aturan Pemeriksaan · F2</p>
                                    <p className="font-display text-[18px] font-semibold mt-0.5">
                                        Tiga Jenis Selisih yang Dideteksi
                                    </p>
                                </div>
                                <span className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                    Ambang &gt; Rp 500
                                </span>
                            </div>

                            <div className="mt-4 flex flex-col gap-3">
                                {DISCREPANCY_CATEGORIES.map((item) => (
                                    <div
                                        key={item.code}
                                        className="rounded-[16px] bg-[#E8DCC4]/55 p-4 flex flex-col gap-1.5"
                                    >
                                        <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                            {item.code}
                                        </span>
                                        <p className="font-display text-[16px] font-semibold text-[#1F3D2B]">
                                            {item.title}
                                        </p>
                                        <p className="font-body text-[13.5px] text-[#355240]">{item.desc}</p>
                                        <p className="font-body text-[12px] font-medium text-[#4A551F] pt-1">
                                            {item.note}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Reveal>

                    {/* Module Card 2: Real Classification Thresholds & Formula (Zero Fake SKU Data) */}
                    <Reveal className="mt-8 rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
                        <div className="order-2 lg:order-1 rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-5 sm:p-6 credix-shadow">
                            <div className="pb-4 border-b border-[#1F3D2B]/12">
                                <p className="font-label text-[12px] text-[#355240]">Aturan Klasifikasi Margin · F4</p>
                                <p className="font-display text-[18px] font-semibold mt-0.5">
                                    Rumus Hitung Laba Bersih per SKU
                                </p>
                            </div>

                            <div className="mt-4 rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] px-4 py-3.5 font-mono text-[12.5px] leading-relaxed">
                                <span className="text-[#ACBD5E]">Laba Bersih</span> = Dana Cair - (HPP + Biaya Packing)
                                - Biaya Iklan
                            </div>

                            <div className="mt-4 flex flex-col gap-3">
                                {MARGIN_CLASSIFICATION_RULES.map((item) => (
                                    <div
                                        key={item.zone}
                                        className="rounded-[16px] bg-[#E8DCC4]/55 p-4 flex flex-col gap-1"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`font-display text-[15.5px] font-bold ${item.tone}`}>
                                                Zona {item.zone}
                                            </span>
                                            <span className="font-mono text-[12px] font-semibold text-[#1F3D2B]">
                                                {item.rule}
                                            </span>
                                        </div>
                                        <p className="font-body text-[13.5px] text-[#355240]">{item.action}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="order-1 lg:order-2 flex flex-col gap-6">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    Pajak &amp; Margin Produk
                                </span>
                                <h3 className="mt-3 font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    Deteksi SKU Merugi &amp; Rekonsiliasi PMK 37/2025
                                </h3>
                                <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    Hitung laba bersih setelah biaya iklan, komisi afiliasi, dan retur COD, lalu
                                    cocokkan gabungan omzet lintas toko terhadap batas bebas PPh Pasal 22 Rp 500 juta.
                                </p>
                            </div>
                            <ul className="flex flex-col gap-4">
                                {TAX_MARGIN_CHECKLIST.map((item) => (
                                    <li key={item.code} className="flex items-start gap-3.5">
                                        <span
                                            aria-hidden="true"
                                            className="w-[28px] h-[28px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                        >
                                            <span className="material-symbols-outlined text-[16px]">check</span>
                                        </span>
                                        <span className="font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/88">
                                            <strong className="font-mono text-[13px] mr-1.5 text-[#4A551F]">
                                                {item.code}
                                            </strong>
                                            {item.text}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </Reveal>
                </section>

                {/* 4. Full Application Walkthrough (6 Workspace Pages) + 3 Output Cards */}
                <section id="ruang-kerja" className="credix-container py-14 sm:py-22 scroll-mt-[90px]">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1.28fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px] flex flex-col gap-5">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                Alur Aplikasi Lengkap
                            </span>
                            <h2 className="font-display text-[30px] sm:text-[42px] font-medium leading-[1.18] tracking-[-0.02em]">
                                Enam Halaman yang Menjalankan Audit dari Awal sampai Arsip
                            </h2>
                            <p className="font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                                Mulai dari unggah CSV mutasi harian, jalankan pemeriksaan agen dengan bukti terbuka,
                                putuskan di 3 gerbang persetujuan, sampai mengunduh berkas banding PDF dan CSV Coretax.
                            </p>
                            <div className="pt-2">
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={enterSandbox}
                                    className="credix-btn-solid"
                                >
                                    {entering ? 'Memuat...' : 'Masuk ke Sandbox'}
                                </button>
                            </div>
                            <figure className="mt-3 max-w-[360px]">
                                <div className="aspect-[4/5] w-full rounded-[24px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                    <picture>
                                        <source srcSet="/images/credix/packing-station-full.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/packing-station-full.jpg"
                                            alt="Stasiun pengemasan paket UMKM dengan rak dus dan komputer pencatat resi"
                                            loading="lazy"
                                            width={1080}
                                            height={1620}
                                            className="w-full h-full object-cover object-[50%_20%]"
                                        />
                                    </picture>
                                </div>
                                <figcaption className="mt-2.5 font-body text-[13px] leading-[1.5] text-[#355240]">
                                    Dokumentasi stasiun packing sebagai rujukan bukti timbangan dan resi.
                                </figcaption>
                            </figure>
                        </Reveal>

                        <div className="border-t border-[#1F3D2B]/16">
                            {WORKSPACE_MODULES.map((mod) => (
                                <Reveal
                                    key={mod.route}
                                    className="py-7 border-b border-[#1F3D2B]/16 flex flex-col gap-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono text-[12px] font-bold text-[#4A551F] tabular-nums">
                                                {mod.step}
                                            </span>
                                            <span
                                                className="material-symbols-outlined text-[20px] text-[#1F3D2B]"
                                                aria-hidden="true"
                                            >
                                                {mod.icon}
                                            </span>
                                            <h3 className="font-display text-[20px] sm:text-[22px] font-medium leading-[1.25] text-[#1F3D2B]">
                                                {mod.title}
                                            </h3>
                                        </div>
                                        {signedIn ? (
                                            <Link
                                                href={mod.route}
                                                className="font-mono text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] transition-colors shrink-0"
                                            >
                                                {mod.route}
                                            </Link>
                                        ) : (
                                            <span className="font-mono text-[12.5px] font-medium text-[#355240] shrink-0">
                                                {mod.route}
                                            </span>
                                        )}
                                    </div>
                                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80 pl-0 sm:pl-[52px]">
                                        {mod.desc}
                                    </p>
                                    <p className="font-label text-[13px] font-semibold text-[#4A551F] pl-0 sm:pl-[52px]">
                                        {mod.points.join(' · ')}
                                    </p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[
                            {
                                icon: 'account_balance_wallet',
                                code: 'F2 · FORENSIK SALDO',
                                title: 'Bandingkan Ekspektasi vs Cair',
                                desc: 'Setiap pesanan ditelusuri dari harga jual, voucher toko, potongan layanan, hingga dana akhir yang masuk ke rekening.',
                                metric: '> Rp 500',
                                sub: 'Ambang deteksi selisih per pesanan',
                            },
                            {
                                icon: 'terminal',
                                code: 'F5 · SESI AGEN SSE',
                                title: 'Jejak Penalaran Transparan',
                                desc: 'Setiap langkah dekomposisi tugas, input argumen, dan hasil JSON alat Rust bisa diputar ulang lewat stream SSE.',
                                metric: '6 / 6 Tool',
                                sub: 'Eksekusi berurutan dengan laci JSON terbuka',
                            },
                            {
                                icon: 'description',
                                code: 'F7 · ARSIP CORETAX',
                                title: 'Berkas Banding & Pajak 1-Klik',
                                desc: 'Setelah disetujui di Gerbang HITL, server Rust membuat PDF banding, snapshot harga, PDF PPh 22, dan CSV Coretax.',
                                metric: 'PDF + CSV',
                                sub: 'Dibuat native Rust tanpa layanan pihak ketiga',
                            },
                        ].map((card, idx) => (
                            <Reveal
                                key={card.code}
                                delayMs={idx * 70}
                                className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 flex flex-col justify-between gap-6"
                            >
                                <div>
                                    <div className="w-11 h-11 rounded-[12px] bg-[#1F3D2B] text-[#E8DCC4] inline-flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                            {card.icon}
                                        </span>
                                    </div>
                                    <p className="mt-5 font-mono text-[11px] font-semibold tracking-[0.04em] text-[#4A551F]">
                                        {card.code}
                                    </p>
                                    <h3 className="mt-1.5 font-display text-[22px] font-medium leading-[1.25]">
                                        {card.title}
                                    </h3>
                                    <p className="mt-2.5 font-body text-[15px] leading-[1.6] text-[#1F3D2B]/80">
                                        {card.desc}
                                    </p>
                                </div>
                                <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-3.5">
                                    <p className="font-mono text-[20px] font-bold">{card.metric}</p>
                                    <p className="font-body text-[12.5px] text-[#355240] mt-0.5">{card.sub}</p>
                                </div>
                            </Reveal>
                        ))}
                    </div>

                    <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {[
                            {
                                src: '/images/credix/seller-tablet-shelf.jpg',
                                alt: 'Penjual memeriksa stok dan pesanan lewat tablet di depan rak paket',
                                title: 'Stok & Bukti Pesanan',
                                caption: 'Catat varian SKU dan resi sejak paket diambil dari rak.',
                            },
                            {
                                src: '/images/credix/tape-dispenser-close.jpg',
                                alt: 'Tangan memasang lakban pada dus pengiriman memakai dispenser',
                                title: 'Pengemasan & Resi',
                                caption: 'Siapkan dus sesuai ukuran produk sebelum berat dicatat kurir.',
                            },
                            {
                                src: '/images/credix/sealing-parcel-box.jpg',
                                alt: 'Close-up penyegelan sambungan kardus paket dengan lakban bening',
                                title: 'Penyegelan & Timbangan',
                                caption: 'Simpan foto segel dan angka timbangan dengan hash SHA-256.',
                            },
                            {
                                src: '/images/credix/calc-desk.jpg',
                                alt: 'Meja kerja rekonsiliasi dengan kalkulator dan catatan transaksi',
                                title: 'Audit HPP & Pajak',
                                caption: 'Cocokkan potongan biaya, voucher toko, dan omzet gabungan CSV.',
                            },
                        ].map((shot, idx) => (
                            <Reveal key={shot.src} delayMs={idx * 55}>
                                <figure className="flex flex-col gap-2.5">
                                    <div className="aspect-[16/10] w-full rounded-[20px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                        <picture>
                                            <source srcSet={shot.src.replace(/\.jpg$/, '.webp')} type="image/webp" />
                                            <img
                                                src={shot.src}
                                                alt={shot.alt}
                                                loading="lazy"
                                                width={1280}
                                                height={853}
                                                className="w-full h-full object-cover object-center"
                                            />
                                        </picture>
                                    </div>
                                    <figcaption className="flex flex-col gap-0.5 px-0.5">
                                        <span className="font-display text-[17px] font-medium leading-[1.3] text-[#1F3D2B]">
                                            {shot.title}
                                        </span>
                                        <span className="font-body text-[13.5px] leading-[1.5] text-[#355240]">
                                            {shot.caption}
                                        </span>
                                    </figcaption>
                                </figure>
                            </Reveal>
                        ))}
                    </div>
                </section>

                {/* 5. Vertical Interactive Tabs (4 Pillars) */}
                <section id="gerbang-fitur" className="credix-container py-16 sm:py-24 scroll-mt-[90px]">
                    <Reveal className="max-w-[760px]">
                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                            Arsitektur Agen AI
                        </span>
                        <h2 className="mt-3 font-display text-[32px] sm:text-[46px] font-medium leading-[1.18] tracking-[-0.02em]">
                            Empat Pilar Kerja Agen AI dan Persetujuan Manusia
                        </h2>
                        <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                            Pilih salah satu pilar di kiri untuk melihat bagaimana Nusawache menjalankan alat hitung,
                            menyusun rencana ulang, dan menjaga setiap keputusan penting tetap di tangan Anda.
                        </p>
                    </Reveal>

                    <div className="mt-10 grid grid-cols-1 lg:grid-cols-[0.42fr_0.58fr] gap-6 lg:gap-8 items-stretch">
                        <div
                            role="tablist"
                            aria-label="Empat pilar arsitektur Nusawache"
                            className="flex flex-col gap-3.5"
                        >
                            {PILLAR_TABS.map((tab) => {
                                const isActive = tab.key === activePillar;
                                return (
                                    <button
                                        key={tab.key}
                                        id={`pillar-tab-${tab.key}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        aria-controls={`pillar-panel-${tab.key}`}
                                        onClick={() => setActivePillar(tab.key)}
                                        className={
                                            isActive
                                                ? 'relative overflow-hidden text-left rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] py-6 px-6 transition-[background-color,color,padding,box-shadow] duration-300 credix-shadow'
                                                : 'relative overflow-hidden text-left rounded-[16px] bg-[#E8DCC4] text-[#1F3D2B] py-5 px-6 hover:bg-[#DFD0B2] transition-colors duration-300'
                                        }
                                    >
                                        <span className="block font-display text-[19px] sm:text-[21px] font-medium leading-[1.25]">
                                            {tab.title}
                                        </span>
                                        <span
                                            className={
                                                isActive
                                                    ? 'block mt-2.5 font-body text-[14.5px] leading-[1.55] text-[#E8DCC4]/92'
                                                    : 'block mt-1.5 font-body text-[14px] leading-[1.5] text-[#1F3D2B]/74'
                                            }
                                        >
                                            {tab.shortDesc}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {PILLAR_TABS.map((pillar) => {
                            const isActive = pillar.key === activePillar;
                            return (
                                <div
                                    key={pillar.key}
                                    id={`pillar-panel-${pillar.key}`}
                                    role="tabpanel"
                                    aria-labelledby={`pillar-tab-${pillar.key}`}
                                    hidden={!isActive}
                                    className="kc-tab-enter rounded-[32px] sm:rounded-[36px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-6 sm:p-10 flex flex-col justify-between gap-7"
                                >
                                    <div>
                                        <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                            {pillar.badge}
                                        </span>
                                        <h3 className="mt-3 font-display text-[26px] sm:text-[32px] font-medium leading-[1.2] tracking-[-0.02em]">
                                            {pillar.heading}
                                        </h3>
                                        <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                            {pillar.summary}
                                        </p>

                                        <div className="mt-6 flex flex-col gap-3">
                                            {pillar.items.map((item) => (
                                                <div
                                                    key={item.code}
                                                    className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2.5 flex-wrap">
                                                            <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                                                {item.code}
                                                            </span>
                                                            <span className="font-mono text-[13.5px] font-semibold text-[#1F3D2B] break-all">
                                                                {item.label}
                                                            </span>
                                                        </div>
                                                        <p className="mt-1 font-body text-[13.5px] text-[#355240]">
                                                            {item.meta}
                                                        </p>
                                                    </div>
                                                    <span className="self-start sm:self-center font-body text-[12.5px] font-semibold text-[#4A551F] shrink-0">
                                                        {item.status}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#1F3D2B]/14">
                                        <p className="font-body text-[13.5px] text-[#1F3D2B]/78">
                                            Untuk mencoba memakai data contoh, buka Sandbox 450 pesanan.
                                        </p>
                                        <button
                                            type="button"
                                            disabled={entering}
                                            onClick={enterSandbox}
                                            className="credix-btn-solid"
                                        >
                                            {entering ? 'Memuat...' : 'Buka Sandbox'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* 6. Official PMK 37/2025 Regulation Threshold Card (Zero Fake Revenue Data) */}
                <section className="credix-container pb-16 sm:pb-24">
                    <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-10 items-center">
                        <div>
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                PMK 37/2025 · Aturan Resmi
                            </span>
                            <h2 className="mt-3 font-display text-[28px] sm:text-[36px] font-medium leading-[1.2] tracking-[-0.02em]">
                                Pemantau Batas Omzet Rp 500 Juta/Tahun Lintas Marketplace
                            </h2>
                            <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                Penjual yang mengelola beberapa toko sering terlambat menyadari gabungan omzet
                                tahunannya mendekati batas bebas PPh Pasal 22 sebesar 0,5%. Setelah Anda mengunggah CSV
                                tiap toko, Nusawache menjumlahkannya otomatis dengan penanda peringatan di 85% dan 95%.
                            </p>
                        </div>

                        <div className="rounded-[22px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-6">
                            <div className="flex items-end justify-between gap-4">
                                <div>
                                    <p className="font-label text-[12px] text-[#355240]">
                                        Batas Bebas PPh 22 per 1 NIK/NPWP 16 Digit
                                    </p>
                                    <p className="mt-1 font-mono text-[26px] font-bold tabular-nums">Rp 500.000.000</p>
                                </div>
                                <span className="font-mono text-[14px] font-bold text-[#4A551F]">Tarif 0,5%</span>
                            </div>

                            <div className="mt-4 grid grid-cols-[85fr_10fr_5fr] h-3 rounded-full overflow-hidden border border-[#1F3D2B]/12">
                                <div className="bg-[#ACBD5E]" title="0% sampai 85%: Aman (Rp 0 - Rp 425 Jt)" />
                                <div className="bg-[#D9A74A]" title="85% sampai 95%: Peringatan (Rp 425 - Rp 475 Jt)" />
                                <div className="bg-[#B84A44]" title="95% sampai 100%: Siaga (Rp 475 - Rp 500 Jt)" />
                            </div>
                            <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#355240]">
                                <span>Aman s.d. 85% (Rp 425 Jt)</span>
                                <span>Siaga 95% (Rp 475 Jt)</span>
                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">Shopee</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">Dari CSV Anda</p>
                                </div>
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">TikTok Shop</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">Dari CSV Anda</p>
                                </div>
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">Tokopedia</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">Dari CSV Anda</p>
                                </div>
                            </div>
                        </div>
                    </Reveal>

                    {/* 4-Role Server-Enforced RBAC Matrix */}
                    <Reveal className="mt-10 rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-6 sm:p-9">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1F3D2B]/14">
                            <div>
                                <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                    Kontrol Akses Peran (RBAC)
                                </span>
                                <h2 className="mt-2 font-display text-[26px] sm:text-[32px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    {t('features.rbacTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[14.5px] leading-[1.55] text-[#1F3D2B]/78 max-w-[420px]">
                                Di dalam Sandbox Anda bisa mengganti peran kapan saja untuk menguji penolakan HTTP 403
                                dan penyembunyian data keuangan bagi Admin Gudang.
                            </p>
                        </div>

                        <div className="mt-6 overflow-x-auto">
                            <table className="w-full min-w-[760px] text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/16">
                                        <th className="py-3 pr-4 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Peran
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Impor &amp; Bukti
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Agen Audit
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Gate A &amp; B
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Gate C (Pajak)
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Peringatan T4
                                        </th>
                                        <th className="py-3 pl-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            Arsip &amp; Coretax
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {RBAC_MATRIX.map((row) => (
                                        <tr
                                            key={row.role}
                                            className="border-b border-[#1F3D2B]/10 last:border-b-0 align-top"
                                        >
                                            <td className="py-4 pr-4 font-display text-[15px] font-semibold text-[#1F3D2B] whitespace-nowrap">
                                                {row.role}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.ingest}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.agent}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.gateAB}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.gateC}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.alerts}
                                            </td>
                                            <td className="py-4 pl-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.audit}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Reveal>

                    {/* 2-Column Lower Cards */}
                    <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-7">
                        <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-10 flex flex-col justify-between gap-6">
                            <div>
                                <div className="w-12 h-12 rounded-[14px] bg-[#1F3D2B] text-[#E8DCC4] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                                        picture_as_pdf
                                    </span>
                                </div>
                                <h3 className="mt-5 font-display text-[24px] sm:text-[28px] font-medium leading-[1.2]">
                                    Generator PDF Banding &amp; CSV Coretax Native Rust
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                    Setiap berkas PDF 1.4 banding, lampiran hash bukti timbangan, snapshot harga SKU,
                                    PDF surat pernyataan PMK 37/2025, dan CSV Coretax dibuat langsung oleh server Rust
                                    tanpa mengirim data transaksi ke layanan pihak ketiga.
                                </p>
                            </div>
                            <Link
                                href="/blog"
                                className="inline-flex items-center gap-1.5 font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                            >
                                Baca panduan format dokumen
                            </Link>
                        </Reveal>

                        <Reveal
                            delayMs={80}
                            className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-10 flex flex-col justify-between gap-6"
                        >
                            <div>
                                <div className="w-12 h-12 rounded-[14px] bg-[#ACBD5E] text-[#1F3D2B] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                                        dataset
                                    </span>
                                </div>
                                <h3 className="mt-5 font-display text-[24px] sm:text-[28px] font-medium leading-[1.2]">
                                    Mode Sandbox Terpisah dari Akun Asli
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                    Pengguna baru yang masuk dengan Google atau email mulai dari data kosong yang siap
                                    diisi CSV sendiri. Data sintetis 450 pesanan hanya dimuat bila Anda menekan tombol
                                    Coba Sandbox.
                                </p>
                            </div>
                            <Link
                                href="/about"
                                className="inline-flex items-center gap-1.5 font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                            >
                                Kenali tim &amp; peta jalan Nusawache
                            </Link>
                        </Reveal>
                    </div>
                </section>

                {/* 7. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
