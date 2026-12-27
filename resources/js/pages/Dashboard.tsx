import { Link } from '@inertiajs/react';
import { useState } from 'react';

import type { ChannelFilter } from '../data/nusawacheStatic';
import { AppShell } from '../layouts/AppShell';

interface KpiItem {
    label: string;
    badge: string;
    badgeTone: 'healthy' | 'urgent' | 'warning';
    value: string;
    subtitle: string;
}

interface HitlQueueItem {
    id: number;
    gate_code: string;
    title: string;
    detail: string;
    sla: string;
}

interface ActionCenterItem {
    id: string;
    priority: 'urgent' | 'warning' | 'info';
    badge: string;
    title: string;
    detail: string;
    ctaLabel: string;
    href: string;
}

interface StoreTaxProgressItem {
    storeName: string;
    platform: string;
    grossFormatted: string;
    sharePct: number;
}

interface TaxProgressProp {
    ytdGrossFormatted: string;
    remainingFormatted: string;
    utilizationPct: number;
    quotaStatus: string;
    affectedOrders: number;
    wrongDppOrders: number;
    unreversedReturnOrders: number;
    overDeductedFormatted: string;
    stores: StoreTaxProgressItem[];
}

interface DashboardProps {
    kpis: KpiItem[];
    chartPaths: Record<ChannelFilter, string>;
    hitlQueue: HitlQueueItem[];
    actionCenter?: ActionCenterItem[];
    taxProgress: TaxProgressProp | null;
    totalOrders: number;
    decemberOrders: number;
    anomalyCount: number;
    canViewFinancials: boolean;
    evidenceCount: number;
}

const CHANNEL_TABS: { key: ChannelFilter; label: string }[] = [
    { key: 'all', label: 'Semua' },
    { key: 'shopee', label: 'Shopee' },
    { key: 'tiktok', label: 'TikTok' },
    { key: 'tokopedia', label: 'Tokopedia' },
];

const KPI_ICONS = ['verified_user', 'receipt_long', 'account_balance', 'trending_down'] as const;

function kpiStatusTextClass(tone: 'healthy' | 'urgent' | 'warning'): string {
    if (tone === 'healthy') {
        return 'font-body text-[12px] font-semibold text-[#15473E] whitespace-nowrap shrink-0';
    }
    if (tone === 'warning') {
        return 'font-body text-[12px] font-semibold text-[#613E0E] whitespace-nowrap shrink-0';
    }
    return 'font-body text-[12px] font-semibold text-[#7A1F1A] whitespace-nowrap shrink-0';
}

export default function Dashboard({
    kpis,
    chartPaths,
    hitlQueue,
    actionCenter = [],
    taxProgress,
    totalOrders,
    decemberOrders,
    anomalyCount,
    canViewFinancials,
    evidenceCount,
}: DashboardProps) {
    const [selectedChannel, setSelectedChannel] = useState<ChannelFilter>('all');

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="dashboard" breadcrumb="Dashboard">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Data Omzet, HPP, Margin, dan Pajak Disembunyikan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Sesuai pembagian wewenang toko, akun Admin Gudang difokuskan untuk mengunggah foto timbangan,
                        memindai resi, dan mencatat kondisi paket retur COD di Brankas Bukti Packing ({evidenceCount}{' '}
                        berkas bukti saat ini).
                    </p>
                    {actionCenter.length > 0 && (
                        <div className="pt-2 flex flex-col gap-2.5">
                            {actionCenter.map((task) => (
                                <div
                                    key={task.id}
                                    className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex flex-col gap-0.5">
                                        <span className="font-mono text-[11px] font-bold uppercase text-[#7A1F1A]">
                                            {task.badge}
                                        </span>
                                        <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                            {task.title}
                                        </p>
                                        <p className="font-body text-[13px] text-[#355240]">{task.detail}</p>
                                    </div>
                                    <Link href={task.href} className="credix-btn-solid shrink-0 w-fit">
                                        {task.ctaLabel}
                                    </Link>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                        <Link href="/ingest" className="credix-btn-solid">
                            Buka Brankas Bukti &amp; Cek Retur
                        </Link>
                    </div>
                </section>
            </AppShell>
        );
    }

    const linePath = chartPaths[selectedChannel] || 'M 10 155 L 710 155';
    const areaPath = `${linePath} L 710 180 L 10 180 Z`;

    const primaryKpi = kpis[0];
    const secondaryKpis = kpis.slice(1);

    return (
        <AppShell activeNav="dashboard" breadcrumb="Dashboard" showNotifications pendingCount={hitlQueue.length}>
            {/* Editorial Page Title */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Ringkasan <span className="text-[#4A551F]">Pemulihan</span> Kas &amp; Pajak
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        {totalOrders} pesanan tersimpan ({decemberOrders} pesanan periode Des 2026) · {anomalyCount}{' '}
                        pesanan selisih ditemukan di Shopee, TikTok Shop, dan Tokopedia.
                    </p>
                </div>
                <Link href="/agent" className="credix-btn-purple w-fit shrink-0">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        play_arrow
                    </span>
                    <span>Jalankan Audit Harian</span>
                </Link>
            </div>

            {totalOrders === 0 && (
                <section className="rounded-[22px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-col gap-1">
                        <p className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                            Akun Toko Anda Siap Dipakai
                        </p>
                        <p className="font-body text-[14px] text-[#1F3D2B]/80">
                            Belum ada data mutasi yang diunggah. Mulai dengan mengunggah file CSV Shopee, TikTok Shop,
                            atau Tokopedia, atau muat 450 contoh pesanan dari tombol di kanan atas.
                        </p>
                    </div>
                    <Link href="/ingest" className="credix-btn-solid w-fit shrink-0">
                        Unggah CSV Pertama
                    </Link>
                </section>
            )}

            {/* 4 KPI Cards (Unboxed Status Typography matching Landing Page) */}
            <section
                aria-label="Indikator Utama"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.55fr_1fr_1fr_1fr] gap-4"
            >
                {primaryKpi && (
                    <div className="sm:col-span-2 xl:col-span-1 rounded-[24px] bg-gradient-to-br from-[#13261B] via-[#1F3D2B] to-[#2B533B] text-[#FAF8F3] p-6 flex flex-col justify-between min-h-[168px] relative overflow-hidden credix-shadow">
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-[#ACBD5E]/25 blur-[40px]"
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#ACBD5E]">
                                {primaryKpi.label}
                            </span>
                            <span className="font-body text-[12px] font-medium text-[#E8DCC4] whitespace-nowrap shrink-0">
                                {primaryKpi.badge}
                            </span>
                        </div>
                        <p className="relative z-10 font-mono text-[28px] xl:text-[32px] font-bold text-[#FAF8F3] tabular-nums tracking-[-0.02em] mt-3">
                            {primaryKpi.value}
                        </p>
                        <div className="relative z-10 mt-3 pt-3 border-t border-[#E8DCC4]/20 flex items-center justify-between gap-2">
                            <span className="font-body text-[13px] text-[#E8DCC4]/90 truncate">
                                {primaryKpi.subtitle}
                            </span>
                            <span className="material-symbols-outlined text-[20px] text-[#ACBD5E]" aria-hidden="true">
                                verified_user
                            </span>
                        </div>
                    </div>
                )}

                {secondaryKpis.map((kpi, idx) => (
                    <div
                        key={kpi.label}
                        className="rounded-[22px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/12 p-5 flex flex-col justify-between gap-3 min-h-[168px]"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="w-[38px] h-[38px] rounded-full bg-[#1F3D2B] text-[#E8DCC4] flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                    {KPI_ICONS[idx + 1]}
                                </span>
                            </div>
                            <span className={kpiStatusTextClass(kpi.badgeTone)}>{kpi.badge}</span>
                        </div>
                        <div>
                            <p className="font-label text-[11px] uppercase tracking-[0.04em] text-[#355240]">
                                {kpi.label}
                            </p>
                            <p className="font-mono text-[22px] font-bold text-[#1F3D2B] tabular-nums mt-0.5">
                                {kpi.value}
                            </p>
                        </div>
                        <p className="font-body text-[12.5px] text-[#1F3D2B]/78 leading-snug">{kpi.subtitle}</p>
                    </div>
                ))}
            </section>

            {/* Priority Daily Action Center (Daftar Tugas Prioritas Hari Ini) */}
            <section
                aria-label="Daftar Tugas Prioritas Hari Ini"
                className="credix-card rounded-[24px] p-6 flex flex-col gap-4"
            >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                    <div>
                        <span className="font-label text-[12px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            Prioritas Harian Toko
                        </span>
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B] mt-0.5">
                            Daftar Tugas yang Perlu Ditindak Hari Ini
                        </h2>
                    </div>
                    <span className="font-mono text-[12.5px] font-semibold text-[#355240] tabular-nums">
                        {actionCenter.length} tugas prioritas
                    </span>
                </div>

                {actionCenter.length === 0 ? (
                    <div className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <p className="font-title text-[15px] font-semibold text-[#15473E]">
                                Tidak ada tugas mendesak saat ini
                            </p>
                            <p className="font-body text-[13.5px] text-[#355240] mt-0.5">
                                Seluruh klaim pencairan, cek fisik retur COD, dan kuota pajak sudah tertangani. Unggah
                                CSV baru bila ada laporan pencairan berikutnya.
                            </p>
                        </div>
                        <Link href="/ingest" className="credix-btn shrink-0 w-fit">
                            Unggah Data Baru
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {actionCenter.map((task) => {
                            const isUrgent = task.priority === 'urgent';
                            return (
                                <article
                                    key={task.id}
                                    className={
                                        isUrgent
                                            ? 'rounded-[18px] bg-[#F7E4E2]/55 border border-[#9B2C26]/22 p-4 flex flex-col justify-between gap-3'
                                            : 'rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col justify-between gap-3'
                                    }
                                >
                                    <div className="flex flex-col gap-1">
                                        <span
                                            className={
                                                isUrgent
                                                    ? 'font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-[#7A1F1A]'
                                                    : 'font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-[#4A551F]'
                                            }
                                        >
                                            {task.badge}
                                        </span>
                                        <h3 className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                            {task.title}
                                        </h3>
                                        <p className="font-body text-[13px] text-[#355240] leading-snug">
                                            {task.detail}
                                        </p>
                                    </div>
                                    <div className="pt-1">
                                        <Link
                                            href={task.href}
                                            className={
                                                isUrgent
                                                    ? 'credix-btn-solid px-4 h-[44px] text-[13px] w-fit'
                                                    : 'credix-btn px-4 h-[44px] text-[13px] w-fit'
                                            }
                                        >
                                            {task.ctaLabel}
                                        </Link>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* 8/12 + 4/12 Asymmetric Middle Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left 8/12: Live DB SVG Area Spline Chart */}
                <div className="lg:col-span-8 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                        <div>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Tren Pencairan Bersih Harian (14 Hari Terakhir)
                            </h2>
                            <p className="font-body text-body-sm text-[#355240]">
                                Dihitung langsung dari data mutasi pencairan toko di MySQL
                            </p>
                        </div>
                        <div
                            className="flex items-center gap-1 bg-[#E8DCC4]/65 p-1 rounded-full self-start"
                            id="channel-tabs"
                            role="group"
                            aria-label="Filter kanal grafik"
                        >
                            {CHANNEL_TABS.map((tab) => {
                                const isActive = tab.key === selectedChannel;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        aria-pressed={isActive}
                                        onClick={() => setSelectedChannel(tab.key)}
                                        className={
                                            isActive
                                                ? 'px-3 py-1 rounded-full font-label text-label-sm font-semibold bg-[#ACBD5E] text-[#1F3D2B]'
                                                : 'px-3 py-1 rounded-full font-label text-label-sm text-[#355240] hover:text-[#1F3D2B]'
                                        }
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="w-full flex-1 flex flex-col justify-center gap-2 pt-2">
                        <svg
                            viewBox="0 0 720 190"
                            className="w-full h-60 xl:h-72"
                            preserveAspectRatio="none"
                            role="img"
                            aria-label="Grafik tren pencairan bersih 14 hari"
                        >
                            <defs>
                                <linearGradient id="kc-area" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#ACBD5E" stopOpacity="0.3" />
                                    <stop offset="100%" stopColor="#ACBD5E" stopOpacity="0.01" />
                                </linearGradient>
                            </defs>
                            <line
                                x1="10"
                                y1="40"
                                x2="710"
                                y2="40"
                                stroke="currentColor"
                                strokeOpacity="0.08"
                                strokeDasharray="4 4"
                            />
                            <line
                                x1="10"
                                y1="100"
                                x2="710"
                                y2="100"
                                stroke="currentColor"
                                strokeOpacity="0.08"
                                strokeDasharray="4 4"
                            />
                            <line x1="10" y1="160" x2="710" y2="160" stroke="currentColor" strokeOpacity="0.12" />
                            <path d={areaPath} fill="url(#kc-area)" />
                            <path
                                d={linePath}
                                fill="none"
                                stroke="#6D7C30"
                                strokeWidth="3"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                            />
                        </svg>
                        <div className="flex items-center justify-between font-mono text-[11px] text-[#355240] px-1">
                            <span>H-13</span>
                            <span>H-10</span>
                            <span>H-7</span>
                            <span>H-4</span>
                            <span>Hari Ini</span>
                        </div>
                    </div>
                </div>

                {/* Right 4/12: Live HITL Queue */}
                <div className="lg:col-span-4 rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/14 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Menunggu Persetujuan
                            </h2>
                            <span className="font-mono text-mono-sm font-semibold text-[#4A551F] tabular-nums">
                                {hitlQueue.length} gerbang
                            </span>
                        </div>

                        {hitlQueue.length === 0 ? (
                            <div className="rounded-[16px] bg-[#FAF8F3] p-4 text-center">
                                <p className="font-title text-label-lg font-semibold text-[#15473E]">
                                    Semua Gerbang Sudah Disetujui
                                </p>
                                <p className="font-body text-body-sm text-[#355240] mt-1">
                                    Jalankan pengecekan baru di Agent Command bila ada file mutasi baru.
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2.5">
                                {hitlQueue.map((item) => (
                                    <Link
                                        key={item.id}
                                        href="/approvals"
                                        className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex flex-col gap-1 hover:border-[#ACBD5E] transition-colors"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                                {item.gate_code}
                                            </span>
                                            <span className="font-mono text-[11.5px] font-medium text-[#613E0E] tabular-nums">
                                                Sisa {item.sla}
                                            </span>
                                        </div>
                                        <p className="font-title text-label-lg font-semibold text-[#1F3D2B]">
                                            {item.title}
                                        </p>
                                        <p className="font-body text-body-sm text-[#355240]">{item.detail}</p>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    <Link href="/approvals" className="credix-btn-solid w-full">
                        Buka Approval Inbox
                    </Link>
                </div>
            </section>

            {/* F3 Multi-Store Rp 500 Juta/Year Threshold Progress Bar (PMK 37/2025) */}
            {taxProgress && (
                <section
                    aria-label="Progres Omzet Gabungan PMK 37/2025"
                    className="credix-card rounded-[24px] p-6 flex flex-col gap-4"
                >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <div>
                            <span className="font-label text-[12px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                PMK 37/2025 · Pemantau Omzet Lintas Toko
                            </span>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B] mt-0.5">
                                Akumulasi Omzet Bruto Gabungan: {taxProgress.ytdGrossFormatted} dari Rp 500.000.000
                            </h2>
                            <p className="font-body text-body-sm text-[#355240] mt-0.5">
                                Sisa ruang bebas PPh 22: {taxProgress.remainingFormatted} · Ditemukan{' '}
                                {taxProgress.wrongDppOrders} pesanan salah hitung DPP voucher dan{' '}
                                {taxProgress.unreversedReturnOrders} pesanan retur yang pajaknya belum dikembalikan (
                                {taxProgress.overDeductedFormatted}).
                            </p>
                        </div>
                        <Link
                            href="/approvals"
                            className="font-label text-[13px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] shrink-0"
                        >
                            Periksa Kertas Kerja Gate C
                        </Link>
                    </div>

                    <div>
                        <div
                            role="progressbar"
                            aria-label="Persentase akumulasi omzet terhadap batas bebas PPh 22 Rp 500 juta"
                            aria-valuenow={Math.min(100, Math.round(taxProgress.utilizationPct))}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="relative h-3.5 rounded-full bg-[#E8DCC4]/80 overflow-hidden"
                        >
                            <div
                                style={{
                                    transform: `scaleX(${Math.max(0, Math.min(1, taxProgress.utilizationPct / 100))})`,
                                }}
                                className="h-full w-full origin-left rounded-full bg-[#ACBD5E] transition-transform duration-500 will-change-transform"
                            />
                            <span
                                aria-hidden="true"
                                style={{ left: '85%' }}
                                className="absolute inset-y-0 w-0.5 bg-[#613E0E]/55"
                                title="Batas peringatan 85% (Rp 425 juta)"
                            />
                            <span
                                aria-hidden="true"
                                style={{ left: '95%' }}
                                className="absolute inset-y-0 w-0.5 bg-[#7A1F1A]/65"
                                title="Batas siaga 95% (Rp 475 juta)"
                            />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#355240] tabular-nums">
                            <span>0%</span>
                            <span>Peringatan 85% (Rp 425 Jt)</span>
                            <span>Siaga 95% (Rp 475 Jt)</span>
                            <span>100% (Rp 500 Jt)</span>
                        </div>
                    </div>

                    {taxProgress.stores.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            {taxProgress.stores.map((st) => (
                                <div
                                    key={st.storeName}
                                    className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-3 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate">
                                            {st.storeName}
                                        </p>
                                        <p className="font-mono text-[11px] uppercase text-[#4A551F]">{st.platform}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="font-mono text-[13px] font-bold text-[#1F3D2B] tabular-nums">
                                            {st.grossFormatted}
                                        </p>
                                        <p className="font-mono text-[11px] text-[#355240] tabular-nums">
                                            {st.sharePct.toFixed(1).replace('.', ',')}% kuota
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}
        </AppShell>
    );
}
