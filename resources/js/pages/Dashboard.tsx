import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FeatureGate } from '../components/FeatureGate';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { StatCard } from '../components/StatCard';
import { StatusBadge, type BadgeTone } from '../components/StatusBadge';
import type { ChannelFilter } from '../data/nusawacheStatic';
import { translateBackendText } from '../i18n/backendMapper';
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
const ACTION_PAGE_SIZE = 4;

function kpiTone(tone: KpiItem['badgeTone']): BadgeTone {
    if (tone === 'healthy') {
        return 'ok';
    }
    if (tone === 'warning') {
        return 'warn';
    }
    return 'danger';
}

function taskIcon(priority: ActionCenterItem['priority']): string {
    if (priority === 'urgent') {
        return 'schedule';
    }
    if (priority === 'warning') {
        return 'assignment_return';
    }
    return 'fact_check';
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
    const { t } = useTranslation();
    const [selectedChannel, setSelectedChannel] = useState<ChannelFilter>('all');
    const [actionPage, setActionPage] = useState(1);

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="dashboard" breadcrumb={t('dashboard.breadcrumb')}>
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-6 sm:p-8 flex flex-col gap-5 max-w-[760px]">
                    <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-[14px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                inventory_2
                            </span>
                        </div>
                        <div>
                            <StatusBadge tone="accent" icon="lock">
                                {t('dashboard.restrictedEyebrow')}
                            </StatusBadge>
                            <h1 className="font-display text-[24px] sm:text-[28px] font-bold text-[#1F3D2B] mt-2">
                                {t('dashboard.restrictedTitle')}
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">
                                {t('dashboard.restrictedDesc', { count: evidenceCount })}
                            </p>
                        </div>
                    </div>

                    {actionCenter.length > 0 && (
                        <div className="flex flex-col gap-2.5">
                            {actionCenter.slice(0, 4).map((task) => (
                                <div
                                    key={task.id}
                                    className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-wrap items-center justify-between gap-3"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span
                                            className="material-symbols-outlined text-[20px] text-[#7A1F1A] shrink-0"
                                            aria-hidden="true"
                                        >
                                            assignment_return
                                        </span>
                                        <div className="min-w-0">
                                            <p className="font-title text-[14.5px] font-semibold text-[#1F3D2B] truncate">
                                                {translateBackendText(task.title, t)}
                                            </p>
                                            <p className="font-body text-[12.5px] text-[#355240] truncate">
                                                {translateBackendText(task.badge, t)}
                                            </p>
                                        </div>
                                    </div>
                                    <Link href={task.href} className="credix-btn-solid px-4 h-[38px] text-[12.5px]">
                                        {translateBackendText(task.ctaLabel, t)}
                                    </Link>
                                </div>
                            ))}
                        </div>
                    )}

                    <Link href="/ingest" className="credix-btn-solid w-fit">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            photo_camera
                        </span>
                        <span>{t('dashboard.restrictedCta')}</span>
                    </Link>
                </section>
            </AppShell>
        );
    }

    const linePath = chartPaths[selectedChannel] || 'M 10 155 L 710 155';
    const areaPath = `${linePath} L 710 180 L 10 180 Z`;

    const primaryKpi = kpis[0];
    const secondaryKpis = kpis.slice(1);
    const totalActionPages = Math.max(1, Math.ceil(actionCenter.length / ACTION_PAGE_SIZE));
    const safeActionPage = Math.min(actionPage, totalActionPages);
    const visibleActions = actionCenter.slice(
        (safeActionPage - 1) * ACTION_PAGE_SIZE,
        safeActionPage * ACTION_PAGE_SIZE,
    );

    return (
        <AppShell
            activeNav="dashboard"
            breadcrumb={t('dashboard.breadcrumb')}
            showNotifications
            pendingCount={hitlQueue.length}
        >
            <PageHeader
                icon="space_dashboard"
                title={t('dashboard.titlePrefix')}
                accent={`${t('dashboard.titleHighlight')} ${t('dashboard.titleSuffix')}`}
                subtitle={t('dashboard.subtitle', {
                    total: totalOrders,
                    december: decemberOrders,
                    anomalies: anomalyCount,
                })}
                actions={
                    <Link href="/agent" className="credix-btn-purple h-[42px] px-4 text-[13px]">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            play_arrow
                        </span>
                        <span>{t('dashboard.runDailyAudit')}</span>
                    </Link>
                }
            />

            {totalOrders === 0 && (
                <section className="rounded-[20px] bg-[#E8DCC4]/70 border border-[#1F3D2B]/14 p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <span
                            className="material-symbols-outlined text-[24px] text-[#1F3D2B] shrink-0"
                            aria-hidden="true"
                        >
                            upload_file
                        </span>
                        <div className="min-w-0">
                            <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                {t('dashboard.emptyTitle')}
                            </p>
                            <p className="font-body text-[13px] text-[#355240]">{t('dashboard.emptyDesc')}</p>
                        </div>
                    </div>
                    <Link href="/ingest" className="credix-btn-solid h-[40px] px-4 text-[13px]">
                        {t('dashboard.emptyCta')}
                    </Link>
                </section>
            )}

            {/* 4 Core KPI Cards */}
            <FeatureGate featureKey="dashboard.kpis" minTier="free">
                <section
                    aria-label={t('dashboard.kpiAria')}
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.45fr_1fr_1fr_1fr] gap-4"
                >
                    {primaryKpi && (
                        <StatCard
                            tone="hero"
                            icon={KPI_ICONS[0]}
                            label={translateBackendText(primaryKpi.label, t)}
                            value={translateBackendText(primaryKpi.value, t)}
                            badge={
                                <StatusBadge tone="accent" icon="verified">
                                    {translateBackendText(primaryKpi.badge, t)}
                                </StatusBadge>
                            }
                            hint={translateBackendText(primaryKpi.subtitle, t)}
                            className="sm:col-span-2 xl:col-span-1 min-h-[156px]"
                        />
                    )}

                    {secondaryKpis.map((kpi, idx) => (
                        <StatCard
                            key={kpi.label}
                            tone="sand"
                            icon={KPI_ICONS[idx + 1] ?? 'insights'}
                            label={translateBackendText(kpi.label, t)}
                            value={translateBackendText(kpi.value, t)}
                            badge={
                                <StatusBadge tone={kpiTone(kpi.badgeTone)}>
                                    {translateBackendText(kpi.badge, t)}
                                </StatusBadge>
                            }
                            hint={translateBackendText(kpi.subtitle, t)}
                            className="min-h-[156px]"
                        />
                    ))}
                </section>
            </FeatureGate>

            {/* Priority Tasks */}
            <FeatureGate featureKey="dashboard.action_center" minTier="free">
                <section
                    aria-label={t('dashboard.actionAria')}
                    className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4"
                >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                        <div className="flex items-start sm:items-center gap-2 min-w-0">
                            <span
                                className="material-symbols-outlined shrink-0 text-[20px]! text-[#4A551F] mt-0.5 sm:mt-0"
                                aria-hidden="true"
                            >
                                checklist
                            </span>
                            <h2 className="font-title text-[15.5px] sm:text-[16.5px] font-semibold leading-snug text-[#1F3D2B]">
                                {t('dashboard.actionTitle')}
                            </h2>
                        </div>
                        <StatusBadge
                            tone={actionCenter.length > 0 ? 'warn' : 'ok'}
                            icon="flag"
                            className="w-fit shrink-0"
                        >
                            {t('dashboard.actionCount', { count: actionCenter.length })}
                        </StatusBadge>
                    </div>

                    {actionCenter.length === 0 ? (
                        <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span
                                    className="material-symbols-outlined text-[22px] text-[#15473E]"
                                    aria-hidden="true"
                                >
                                    task_alt
                                </span>
                                <p className="font-title text-[14.5px] font-semibold text-[#15473E]">
                                    {t('dashboard.actionEmptyTitle')}
                                </p>
                            </div>
                            <Link href="/ingest" className="credix-btn h-[38px] px-4 text-[12.5px]">
                                {t('dashboard.actionEmptyCta')}
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {visibleActions.map((task) => {
                                    const isUrgent = task.priority === 'urgent';
                                    return (
                                        <article
                                            key={task.id}
                                            className={
                                                isUrgent
                                                    ? 'rounded-[18px] bg-[#F7E4E2]/45 border border-[#9B2C26]/22 p-4 flex flex-col justify-between gap-3'
                                                    : 'rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col justify-between gap-3'
                                            }
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                                                <div className="min-w-0 flex flex-col gap-1.5">
                                                    <StatusBadge
                                                        tone={
                                                            isUrgent
                                                                ? 'danger'
                                                                : task.priority === 'warning'
                                                                  ? 'warn'
                                                                  : 'accent'
                                                        }
                                                        icon={taskIcon(task.priority)}
                                                        className="w-fit"
                                                    >
                                                        {translateBackendText(task.badge, t)}
                                                    </StatusBadge>
                                                    <h3 className="font-title text-[14px] sm:text-[14.5px] font-semibold leading-snug text-[#1F3D2B]">
                                                        {translateBackendText(task.title, t)}
                                                    </h3>
                                                </div>
                                                <Link
                                                    href={task.href}
                                                    className={
                                                        isUrgent
                                                            ? 'credix-btn-solid h-[36px]! px-4! text-[12.5px]! w-full sm:w-auto shrink-0'
                                                            : 'credix-btn h-[36px]! px-4! text-[12.5px]! w-full sm:w-auto shrink-0'
                                                    }
                                                >
                                                    {translateBackendText(task.ctaLabel, t)}
                                                </Link>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                            {actionCenter.length > ACTION_PAGE_SIZE && (
                                <Pagination
                                    page={safeActionPage}
                                    pageSize={ACTION_PAGE_SIZE}
                                    totalItems={actionCenter.length}
                                    onPageChange={setActionPage}
                                    itemLabel={t('dashboard.taskItemLabel')}
                                />
                            )}
                        </>
                    )}
                </section>
            </FeatureGate>

            {/* 8/12 Chart + 4/12 Pending Approvals */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                            <span
                                className="material-symbols-outlined shrink-0 text-[20px]! text-[#4A551F] mt-0.5 sm:mt-0"
                                aria-hidden="true"
                            >
                                show_chart
                            </span>
                            <div className="min-w-0">
                                <h2 className="font-title text-[15.5px] sm:text-[16.5px] font-semibold leading-snug text-[#1F3D2B]">
                                    {t('dashboard.chartTitle')}
                                </h2>
                                <p className="font-body text-[12.5px] text-[#355240] leading-snug mt-0.5">
                                    {t('dashboard.chartSub')}
                                </p>
                            </div>
                        </div>

                        <div
                            className="flex items-center gap-1 bg-[#E8DCC4]/65 p-1 rounded-full self-start max-w-full overflow-x-auto"
                            id="channel-tabs"
                            role="group"
                            aria-label={t('dashboard.chartFilterAria')}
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
                                                ? 'px-3 py-1 rounded-full font-label text-[12px] font-semibold bg-[#ACBD5E] text-[#1F3D2B]'
                                                : 'px-3 py-1 rounded-full font-label text-[12px] text-[#355240] hover:text-[#1F3D2B]'
                                        }
                                    >
                                        {tab.key === 'all' ? t('dashboard.channelAll') : tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="w-full flex-1 flex flex-col justify-center gap-2">
                        <svg
                            viewBox="0 0 720 190"
                            className="w-full h-56 xl:h-64"
                            preserveAspectRatio="none"
                            role="img"
                            aria-label={t('dashboard.chartAria')}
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
                            <span>{t('dashboard.dayMinus13')}</span>
                            <span>{t('dashboard.dayMinus10')}</span>
                            <span>{t('dashboard.dayMinus7')}</span>
                            <span>{t('dashboard.dayMinus4')}</span>
                            <span>{t('dashboard.dayToday')}</span>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-4 rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-3">
                        <div className="flex items-start sm:items-center justify-between gap-2 border-b border-[#1F3D2B]/14 pb-3">
                            <div className="flex items-start sm:items-center gap-2 min-w-0">
                                <span
                                    className="material-symbols-outlined shrink-0 text-[20px]! text-[#1F3D2B] mt-0.5 sm:mt-0"
                                    aria-hidden="true"
                                >
                                    verified_user
                                </span>
                                <h2 className="font-title text-[15.5px] sm:text-[16px] font-semibold leading-snug text-[#1F3D2B]">
                                    {t('dashboard.queueTitle')}
                                </h2>
                            </div>
                            <StatusBadge tone={hitlQueue.length > 0 ? 'warn' : 'ok'} className="shrink-0">
                                {t('dashboard.queueCount', { count: hitlQueue.length })}
                            </StatusBadge>
                        </div>

                        {hitlQueue.length === 0 ? (
                            <div className="rounded-[16px] bg-[#FAF8F3] p-5 text-center flex flex-col items-center gap-1.5">
                                <span
                                    className="material-symbols-outlined text-[24px] text-[#15473E]"
                                    aria-hidden="true"
                                >
                                    check_circle
                                </span>
                                <p className="font-title text-[14px] font-semibold text-[#15473E]">
                                    {t('dashboard.queueEmptyTitle')}
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2.5">
                                {hitlQueue.map((item) => (
                                    <Link
                                        key={item.id}
                                        href="/approvals"
                                        className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex flex-col gap-1 hover:border-[#4A551F]/45 transition-colors"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                                {item.gate_code}
                                            </span>
                                            <span className="font-mono text-[11.5px] font-semibold text-[#613E0E] tabular-nums">
                                                {translateBackendText(item.sla, t)}
                                            </span>
                                        </div>
                                        <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B] truncate">
                                            {translateBackendText(item.title, t)}
                                        </p>
                                        <p className="font-mono text-[12px] text-[#355240]">
                                            {translateBackendText(item.detail, t)}
                                        </p>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    <Link href="/approvals" className="credix-btn-solid w-full h-[42px] text-[13px]">
                        {t('dashboard.queueCta')}
                    </Link>
                </div>
            </section>

            {/* PMK 37/2025 Threshold Bar */}
            {taxProgress && (
                <FeatureGate
                    featureKey="dashboard.tax_quota"
                    permission="tax.coretax"
                    minTier="pro"
                    title={t('dashboard.taxEyebrow')}
                >
                    <section
                        aria-label={t('dashboard.taxAria')}
                        className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                    className="material-symbols-outlined text-[20px] text-[#4A551F] mt-0.5 shrink-0"
                                    aria-hidden="true"
                                >
                                    account_balance
                                </span>
                                <div className="min-w-0">
                                    <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                        {t('dashboard.taxTitle', { gross: taxProgress.ytdGrossFormatted })}
                                    </h2>
                                    <p className="font-body text-[12.5px] text-[#355240] mt-0.5">
                                        {t('dashboard.taxDesc', {
                                            remaining: taxProgress.remainingFormatted,
                                            wrongDpp: taxProgress.wrongDppOrders,
                                            unreversed: taxProgress.unreversedReturnOrders,
                                            overDeducted: taxProgress.overDeductedFormatted,
                                        })}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-2 lg:shrink-0">
                                <StatusBadge tone="accent" icon="percent">
                                    {t('dashboard.taxQuotaPct', {
                                        pct: taxProgress.utilizationPct.toFixed(1).replace('.', ','),
                                    })}
                                </StatusBadge>
                                <Link
                                    href="/approvals"
                                    className="font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] sm:ml-1"
                                >
                                    {t('dashboard.taxCta')}
                                </Link>
                            </div>
                        </div>

                        <div>
                            <div
                                role="progressbar"
                                aria-label={t('dashboard.taxBarAria')}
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
                                    title={t('dashboard.taxWarnTitle')}
                                />
                                <span
                                    aria-hidden="true"
                                    style={{ left: '95%' }}
                                    className="absolute inset-y-0 w-0.5 bg-[#7A1F1A]/65"
                                    title={t('dashboard.taxAlertTitle')}
                                />
                            </div>
                            <div className="mt-2 sm:mt-1.5 grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-x-3 gap-y-1 font-mono text-[10.5px] sm:text-[11px] leading-snug text-[#355240] tabular-nums">
                                <span>0%</span>
                                <span>{t('dashboard.taxTickWarn')}</span>
                                <span>{t('dashboard.taxTickAlert')}</span>
                                <span>{t('dashboard.taxTickMax')}</span>
                            </div>
                        </div>

                        {taxProgress.stores.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {taxProgress.stores.map((st) => (
                                    <div
                                        key={st.storeName}
                                        className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-3 flex items-center justify-between gap-3"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className="material-symbols-outlined text-[18px] text-[#4A551F] shrink-0"
                                                aria-hidden="true"
                                            >
                                                storefront
                                            </span>
                                            <div className="min-w-0">
                                                <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate">
                                                    {st.storeName}
                                                </p>
                                                <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                                                    {st.platform}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="font-mono text-[13px] font-bold text-[#1F3D2B] tabular-nums">
                                                {st.grossFormatted}
                                            </p>
                                            <p className="font-mono text-[11px] text-[#355240] tabular-nums">
                                                {st.sharePct.toFixed(1).replace('.', ',')}%
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </FeatureGate>
            )}
        </AppShell>
    );
}
