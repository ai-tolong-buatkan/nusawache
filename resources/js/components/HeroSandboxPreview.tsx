import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { useInViewReveal } from '../hooks/useScrollMotion';
import { translateBackendText } from '../i18n/backendMapper';
import { NusawacheLogo } from './NusawacheLogo';
import { LandingHeroBodySkeleton, LandingHeroPreviewSkeleton } from './PreviewSkeletons';

type SandboxTabKey = 'dashboard' | 'ingest' | 'agent' | 'approvals' | 'analytics' | 'audit' | 'billing' | 'security';
type ChannelKey = 'all' | 'shopee' | 'tiktok' | 'tokopedia';

interface HeroSandboxPreviewProps {
    signedIn: boolean;
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    ordersAudited: number;
    storesConnected: number;
    gatesEnforced: number;
    loading: boolean;
    reducedMotion: boolean;
    onEnterSandbox: () => void;
    entering: boolean;
}

const SIDEBAR_GROUPS: {
    labelKey: string;
    items: { key: SandboxTabKey; labelKey: string; icon: string; href: string; badge?: boolean }[];
}[] = [
    {
        labelKey: 'preview.groupOps',
        items: [
            { key: 'dashboard', labelKey: 'preview.tabDashboard', icon: 'space_dashboard', href: '/dashboard' },
            { key: 'ingest', labelKey: 'preview.tabIngest', icon: 'inventory_2', href: '/ingest' },
            { key: 'agent', labelKey: 'preview.tabAgent', icon: 'fact_check', href: '/agent' },
            {
                key: 'approvals',
                labelKey: 'preview.tabApprovals',
                icon: 'verified_user',
                href: '/approvals',
                badge: true,
            },
        ],
    },
    {
        labelKey: 'preview.groupCompliance',
        items: [
            { key: 'analytics', labelKey: 'preview.tabAnalytics', icon: 'analytics', href: '/analytics' },
            { key: 'audit', labelKey: 'preview.tabAudit', icon: 'history_edu', href: '/audit' },
            { key: 'billing', labelKey: 'app.billingTab', icon: 'workspace_premium', href: '/billing' },
            { key: 'security', labelKey: 'app.securityTab', icon: 'security', href: '/security' },
        ],
    },
];

const REAL_GATE_ITEMS = [
    {
        code: 'GATE_A',
        title: 'Gerbang A: Banding Payout & COD (0 pesanan)',
        detail: 'Nilai Rp 0',
        sla: '1j lagi',
    },
    {
        code: 'GATE_B',
        title: 'Gerbang B: Penyesuaian Harga 0 SKU Rugi',
        detail: 'Nilai Rp 0',
        sla: '1j lagi',
    },
    {
        code: 'GATE_C',
        title: 'Gerbang C: Kunci Pajak PMK 37/2025 (0.0% kuota)',
        detail: 'Nilai Rp 0',
        sla: '1j lagi',
    },
] as const;

const PREVIEW_PLAN_ITEMS = [
    {
        id: 'FREE',
        nameKey: 'preview.planFreeName',
        descKey: 'preview.planFreeDesc',
        priceKey: null,
        priceFallback: 'Rp 0',
    },
    {
        id: 'PLUS',
        nameKey: 'preview.planPlusName',
        descKey: 'preview.planPlusDesc',
        priceKey: 'preview.planPlusPrice',
        priceFallback: 'Rp 149.000/bln',
    },
    {
        id: 'PRO',
        nameKey: 'preview.planProName',
        descKey: 'preview.planProDesc',
        priceKey: 'preview.planProPrice',
        priceFallback: 'Rp 349.000/bln',
    },
] as const;

const PREVIEW_SECURITY_ITEMS = [
    { idKey: 'preview.sec1Code', nameKey: 'preview.sec1Name', descKey: 'preview.sec1Desc' },
    { idKey: 'preview.sec2Code', nameKey: 'preview.sec2Name', descKey: 'preview.sec2Desc' },
    { idKey: 'preview.sec3Code', nameKey: 'preview.sec3Name', descKey: 'preview.sec3Desc' },
] as const;

const VAULT_TYPES = [
    {
        idKey: 'preview.vault1Id',
        scopeKey: 'preview.vault1Scope',
        noteKey: 'preview.vault1Note',
        statusKey: 'preview.vault1Status',
    },
    {
        idKey: 'preview.vault2Id',
        scopeKey: 'preview.vault2Scope',
        noteKey: 'preview.vault2Note',
        statusKey: 'preview.vault2Status',
    },
    {
        idKey: 'preview.vault3Id',
        scopeKey: 'preview.vault3Scope',
        noteKey: 'preview.vault3Note',
        statusKey: 'preview.vault3Status',
    },
] as const;

const AGENT_TOOLS = [
    {
        tool: 'ingest_settlement_files()',
        resultKey: 'preview.agentTool1Result',
        isAuto: true,
    },
    {
        tool: 'run_payout_forensics()',
        resultKey: 'preview.agentTool2Result',
        isAuto: true,
    },
    {
        tool: 'audit_pmk37_tax()',
        resultKey: 'preview.agentTool3Result',
        isAuto: true,
    },
    {
        tool: 'detect_bleeding_skus()',
        resultKey: 'preview.agentTool4Result',
        isAuto: false,
    },
] as const;

const MARGIN_ZONES = [
    {
        codeKey: 'preview.marginLossCode',
        nameKey: 'preview.marginLossName',
        ruleKey: 'preview.marginLossRule',
        tone: 'text-[#7A1F1A]',
    },
    {
        codeKey: 'preview.marginThinCode',
        nameKey: 'preview.marginThinName',
        ruleKey: 'preview.marginThinRule',
        tone: 'text-[#613E0E]',
    },
    {
        codeKey: 'preview.marginHealthyCode',
        nameKey: 'preview.marginHealthyName',
        ruleKey: 'preview.marginHealthyRule',
        tone: 'text-[#15473E]',
    },
] as const;

const ARCHIVE_TYPES = [
    { refKey: 'preview.archive1Ref', actor: 'Gate A', actionKey: 'preview.archive1Action' },
    { refKey: 'preview.archive2Ref', actor: 'Gate B', actionKey: 'preview.archive2Action' },
    { refKey: 'preview.archive3Ref', actor: 'Gate C', actionKey: 'preview.archive3Action' },
] as const;

export function HeroSandboxPreview({
    signedIn,
    storesConnected,
    gatesEnforced,
    loading,
    reducedMotion,
    onEnterSandbox,
    entering,
}: HeroSandboxPreviewProps) {
    const { t, i18n } = useTranslation();
    const [activeTab, setActiveTab] = useState<SandboxTabKey>('dashboard');
    const [channel, setChannel] = useState<ChannelKey>('all');
    const [channelSwitching, setChannelSwitching] = useState(false);
    const { ref: dashboardDropRef, visible: dashboardInView } = useInViewReveal<HTMLDivElement>({
        threshold: 0.12,
        rootMargin: '0px 0px -32px 0px',
    });
    const dropSlotClass = reducedMotion || dashboardInView ? 'nw-drop-slot' : 'opacity-0';
    const switchTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (switchTimerRef.current !== null) {
                window.clearTimeout(switchTimerRef.current);
            }
        };
    }, []);

    const handleSelectChannel = (next: ChannelKey) => {
        if (next === channel) {
            return;
        }
        setChannel(next);
        if (reducedMotion) {
            return;
        }
        setChannelSwitching(true);
        if (switchTimerRef.current !== null) {
            window.clearTimeout(switchTimerRef.current);
        }
        switchTimerRef.current = window.setTimeout(() => {
            setChannelSwitching(false);
            switchTimerRef.current = null;
        }, 280);
    };

    const activeLangCode = (i18n.language || 'id').slice(0, 2).toUpperCase();
    const activeTabItem =
        SIDEBAR_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeTab) ?? SIDEBAR_GROUPS[0].items[0];

    const gateSpecs = [
        {
            code: 'GATE_A',
            title: t('landing.gateALabel'),
            authority: t('landing.gateAAuth'),
            output: t('preview.gateASpec'),
        },
        {
            code: 'GATE_B',
            title: t('landing.gateBLabel'),
            authority: t('landing.gateBAuth'),
            output: t('preview.gateBSpec'),
        },
        {
            code: 'GATE_C',
            title: t('landing.gateCLabel'),
            authority: t('landing.gateCAuth'),
            output: t('preview.gateCSpec'),
        },
    ];

    const renderActionLink = (href: string, label: string) => {
        if (signedIn) {
            return (
                <Link
                    href={href}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[11.5px] font-semibold hover:bg-[#162E20] transition-colors whitespace-nowrap shrink-0"
                >
                    <span>{label}</span>
                    <span
                        className="material-symbols-outlined text-[14px]"
                        style={{ fontSize: '14px' }}
                        aria-hidden="true"
                    >
                        arrow_forward
                    </span>
                </Link>
            );
        }
        return (
            <button
                type="button"
                disabled={entering}
                onClick={onEnterSandbox}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[11.5px] font-semibold hover:bg-[#162E20] transition-colors whitespace-nowrap shrink-0"
            >
                <span>{entering ? t('common.loading') : label}</span>
                <span className="material-symbols-outlined text-[14px]" style={{ fontSize: '14px' }} aria-hidden="true">
                    arrow_forward
                </span>
            </button>
        );
    };

    if (loading) {
        return <LandingHeroPreviewSkeleton />;
    }

    return (
        <div className="kc-tab-enter rounded-[32px] bg-[#E8DCC4] credix-shadow overflow-hidden flex flex-col md:flex-row md:min-h-[590px]">
            <aside className="hidden md:flex md:w-[250px] shrink-0 bg-[#E8DCC4] px-3.5 py-4 flex-col justify-between gap-4">
                <div className="flex flex-col gap-3.5">
                    <div className="pt-0.5">
                        <NusawacheLogo variant="adaptive" />
                    </div>

                    <nav aria-label={t('nav.mainAria')} className="flex flex-col gap-3">
                        {SIDEBAR_GROUPS.map((group) => (
                            <div key={group.labelKey} className="flex flex-col gap-0.5">
                                <span className="px-2.5 pb-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#355240]">
                                    {t(group.labelKey)}
                                </span>
                                {group.items.map((item) => {
                                    const active = activeTab === item.key;
                                    return (
                                        <button
                                            key={item.key}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setActiveTab(item.key)}
                                            className={
                                                active
                                                    ? 'w-full px-2.5 py-1.5 rounded-full bg-white text-[#1F3D2B] font-label text-[11.5px] font-semibold flex items-center justify-between gap-1.5 shadow-[0_2px_8px_rgba(31,61,43,0.08)] transition-[background-color,color,box-shadow] duration-200'
                                                    : 'w-full px-2.5 py-1.5 rounded-full text-[#355240] hover:bg-white/55 hover:text-[#1F3D2B] font-label text-[11.5px] font-medium flex items-center justify-between gap-1.5 transition-colors'
                                            }
                                        >
                                            <span className="flex items-center gap-1.5 truncate">
                                                <span
                                                    className={`material-symbols-outlined text-[15px] shrink-0 ${
                                                        active ? 'text-[#4A551F]' : 'text-[#355240]'
                                                    }`}
                                                    style={{ fontSize: '15px' }}
                                                    aria-hidden="true"
                                                >
                                                    {item.icon}
                                                </span>
                                                <span className="truncate">{t(item.labelKey)}</span>
                                            </span>
                                            {item.badge && (
                                                <span className="font-mono text-[10.5px] font-semibold text-[#4A551F] leading-none shrink-0 tabular-nums">
                                                    {gatesEnforced}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </nav>
                </div>

                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 px-1">
                        <span className="w-7 h-7 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            TA
                        </span>
                        <div className="min-w-0 leading-tight">
                            <p className="font-label text-[11px] font-semibold text-[#1F3D2B] truncate">
                                {t('preview.storeFallback')}
                            </p>
                            <p className="font-mono text-[9.5px] text-[#355240]">
                                {t('preview.supportedChannels', { count: storesConnected })}
                            </p>
                        </div>
                    </div>
                </div>
            </aside>

            <div className="flex-1 min-w-0 bg-[#FAF8F3] md:m-2.5 md:ms-0 md:rounded-[24px] md:border md:border-[#1F3D2B]/10 p-3 sm:p-4 flex flex-col gap-2 sm:gap-3 overflow-hidden text-left">
                <div
                    className="flex md:hidden items-center gap-1.5 -mx-3 px-3 sm:-mx-4 sm:px-4 overflow-x-auto snap-x snap-proximity nw-snap-strip pb-0.5"
                    style={{
                        maskImage: 'linear-gradient(to right, transparent, black 12px, black calc(100% - 28px), transparent)',
                        WebkitMaskImage:
                            'linear-gradient(to right, transparent, black 12px, black calc(100% - 28px), transparent)',
                    }}
                    role="tablist"
                    aria-label={t('nav.mobileAria')}
                >
                    {SIDEBAR_GROUPS.flatMap((g) => g.items).map((item) => {
                        const active = activeTab === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={(event) => {
                                    setActiveTab(item.key);
                                    event.currentTarget.scrollIntoView({
                                        behavior: reducedMotion ? 'auto' : 'smooth',
                                        block: 'nearest',
                                        inline: 'center',
                                    });
                                }}
                                className={
                                    active
                                        ? 'snap-start px-2.5 py-1 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[10.5px] font-semibold whitespace-nowrap shrink-0'
                                        : 'snap-start px-2.5 py-1 rounded-full bg-[#E8DCC4]/75 text-[#355240] font-label text-[10.5px] font-medium whitespace-nowrap shrink-0'
                                }
                            >
                                {t(item.labelKey)}
                            </button>
                        );
                    })}
                </div>

                {/* Topbar matching real AppShell */}
                <div className="flex items-center justify-between gap-2 pb-2 sm:pb-2.5 border-b border-[#1F3D2B]/10">
                    <span className="font-body text-[11px] text-[#355240] truncate">
                        Nusawache <span className="opacity-45 mx-1">/</span>{' '}
                        <strong className="font-semibold text-[#1F3D2B]">{t(activeTabItem.labelKey)}</strong>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E8DCC4]/65 border border-[#1F3D2B]/12 px-2.5 py-1 font-label text-[10.5px] font-semibold text-[#1F3D2B]">
                            <span
                                className="material-symbols-outlined text-[13px] text-[#355240]"
                                style={{ fontSize: '13px' }}
                                aria-hidden="true"
                            >
                                language
                            </span>
                            {activeLangCode}
                        </span>
                        <span className="hidden sm:inline-flex items-center rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 px-2.5 py-1 font-label text-[10.5px] font-semibold text-[#1F3D2B]">
                            {t('landing.roleOwner')}
                        </span>
                        <button
                            type="button"
                            onClick={() => setActiveTab('approvals')}
                            aria-label={t('dashboard.queueTitle')}
                            className="relative w-7 h-7 rounded-full bg-white border border-[#1F3D2B]/12 inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4]/50 transition-colors"
                        >
                            <span
                                className="material-symbols-outlined text-[14px]"
                                style={{ fontSize: '14px' }}
                                aria-hidden="true"
                            >
                                notifications
                            </span>
                            <span
                                aria-hidden="true"
                                className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#9B2C26]"
                            />
                        </button>
                    </div>
                </div>

                {activeTab === 'dashboard' && (
                    <div
                        key="tab-dashboard"
                        ref={dashboardDropRef}
                        className="kc-tab-enter flex-1 flex flex-col gap-2 sm:gap-2.5 min-h-0"
                    >
                        {/* Page header matching real Dashboard */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-[9px] sm:rounded-[10px] bg-[#1F3D2B] text-[#C2D275] inline-flex items-center justify-center shrink-0">
                                    <span
                                        className="material-symbols-outlined text-[15px]! sm:text-[17px]!"
                                        aria-hidden="true"
                                    >
                                        space_dashboard
                                    </span>
                                </span>
                                <div className="min-w-0 leading-tight">
                                    <h3 className="font-display text-[15.5px] sm:text-[19px] font-bold text-[#1F3D2B] sm:truncate">
                                        {t('dashboard.titlePrefix')}{' '}
                                        <span className="text-[#4A551F]">
                                            {t('dashboard.titleHighlight')} {t('dashboard.titleSuffix')}
                                        </span>
                                    </h3>
                                    <p className="font-body text-[10px] sm:text-[10.5px] text-[#355240] sm:truncate">
                                        {t('dashboard.subtitle', { total: 0, december: 0, anomalies: 0 })}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveTab('agent')}
                                className="self-start sm:self-auto inline-flex items-center gap-1 h-7 sm:h-8 px-2.5 sm:px-3 rounded-full bg-[#ACBD5E] hover:bg-[#9DAD4F] text-[#1F3D2B] font-label text-[10.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                            >
                                <span
                                    className="material-symbols-outlined text-[13px]! sm:text-[14px]!"
                                    aria-hidden="true"
                                >
                                    play_arrow
                                </span>
                                <span>{t('dashboard.runDailyAudit')}</span>
                            </button>
                        </div>

                        {/* Empty-state banner matching real Dashboard */}
                        <div
                            className={`${dropSlotClass} rounded-[12px] sm:rounded-[14px] bg-[#E8DCC4]/70 border border-[#1F3D2B]/14 px-3 py-2 sm:px-3.5 sm:py-2.5 flex flex-wrap items-center justify-between gap-2`}
                            style={{ '--nw-slot-delay': '120ms' } as CSSProperties}
                        >
                            <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0">
                                <span
                                    className="material-symbols-outlined text-[16px]! sm:text-[18px]! text-[#1F3D2B] shrink-0 mt-0.5 sm:mt-0"
                                    aria-hidden="true"
                                >
                                    upload_file
                                </span>
                                <div className="min-w-0 leading-tight">
                                    <p className="font-title text-[11.5px] sm:text-[12px] font-semibold text-[#1F3D2B] sm:truncate">
                                        {t('dashboard.emptyTitle')}
                                    </p>
                                    <p className="font-body text-[10px] sm:text-[10.5px] text-[#355240] leading-snug sm:truncate">
                                        {t('dashboard.emptyDesc')}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveTab('ingest')}
                                className="h-7 px-2.5 sm:px-3 rounded-full bg-[#1F3D2B] hover:bg-[#162E20] text-[#FAF8F3] font-label text-[10px] sm:text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0"
                            >
                                {t('dashboard.emptyCta')}
                            </button>
                        </div>

                        {/* 4 Core KPI Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1fr] gap-2 sm:gap-2.5">
                            <div
                                className={`${dropSlotClass} col-span-2 lg:col-span-1 rounded-[13px] sm:rounded-[16px] bg-gradient-to-br from-[#13261B] via-[#1F3D2B] to-[#264A34] text-[#FAF8F3] p-2.5 sm:p-3 flex flex-col justify-between shadow-[0_8px_18px_rgba(19,38,27,0.16)] min-h-[84px] sm:min-h-[104px]`}
                                style={{ '--nw-slot-delay': '190ms' } as CSSProperties}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[8px] sm:rounded-[9px] bg-white/12 text-[#C2D275] inline-flex items-center justify-center shrink-0">
                                        <span
                                            className="material-symbols-outlined text-[13px]! sm:text-[15px]!"
                                            aria-hidden="true"
                                        >
                                            verified_user
                                        </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-[#FAF8F3] text-[#1F3D2B] font-label text-[8.5px] sm:text-[9.5px] font-semibold whitespace-nowrap">
                                        <span
                                            className="material-symbols-outlined text-[10px]! sm:text-[11px]!"
                                            aria-hidden="true"
                                        >
                                            verified
                                        </span>
                                        {translateBackendText('Siap diajukan', t)}
                                    </span>
                                </div>
                                <div className="mt-1.5 sm:mt-2">
                                    <p className="font-mono text-[8px] sm:text-[8.5px] uppercase tracking-[0.06em] text-[#E8DCC4]/80">
                                        {translateBackendText('Kas Terpulihkan', t)}
                                    </p>
                                    <p className="font-display text-[16px] sm:text-[19px] font-bold leading-tight">Rp 0</p>
                                    <p className="font-body text-[9px] sm:text-[9.5px] text-[#E8DCC4]/85 mt-0.5 leading-tight sm:truncate">
                                        {translateBackendText('Belum ada klaim cair · Potensi Rp 0 dari 0 pesanan', t)}
                                    </p>
                                </div>
                            </div>

                            <div
                                className={`${dropSlotClass} rounded-[13px] sm:rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 p-2.5 sm:p-3 flex flex-col justify-between min-h-[82px] sm:min-h-[104px]`}
                                style={{ '--nw-slot-delay': '260ms' } as CSSProperties}
                            >
                                <div className="flex items-center justify-between gap-1">
                                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[8px] sm:rounded-[9px] bg-[#1F3D2B] text-[#C2D275] inline-flex items-center justify-center shrink-0">
                                        <span
                                            className="material-symbols-outlined text-[13px]! sm:text-[14px]!"
                                            aria-hidden="true"
                                        >
                                            receipt_long
                                        </span>
                                    </span>
                                    <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#E3EDF7] text-[#1E3A5F] font-label text-[8.5px] sm:text-[9.5px] font-semibold whitespace-nowrap">
                                        {translateBackendText('0 pesanan', t)}
                                    </span>
                                </div>
                                <div className="mt-1.5 sm:mt-2">
                                    <p className="font-mono text-[8px] sm:text-[8.5px] uppercase tracking-[0.06em] text-[#355240]">
                                        {translateBackendText('Payout Tertahan', t)}
                                    </p>
                                    <p className="font-display text-[15px] sm:text-[17px] font-bold text-[#1F3D2B] leading-tight">
                                        Rp 0
                                    </p>
                                    <p className="font-body text-[9px] sm:text-[9.5px] text-[#355240] mt-0.5 leading-tight line-clamp-2 sm:line-clamp-none sm:truncate">
                                        {translateBackendText('0 pesanan mendesak sisa waktu di bawah 48 jam', t)}
                                    </p>
                                </div>
                            </div>

                            <div
                                className={`${dropSlotClass} rounded-[13px] sm:rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 p-2.5 sm:p-3 flex flex-col justify-between min-h-[82px] sm:min-h-[104px]`}
                                style={{ '--nw-slot-delay': '330ms' } as CSSProperties}
                            >
                                <div className="flex items-center justify-between gap-1">
                                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[8px] sm:rounded-[9px] bg-[#1F3D2B] text-[#C2D275] inline-flex items-center justify-center shrink-0">
                                        <span
                                            className="material-symbols-outlined text-[13px]! sm:text-[14px]!"
                                            aria-hidden="true"
                                        >
                                            account_balance
                                        </span>
                                    </span>
                                    <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#D9EEE7] text-[#15473E] font-label text-[8.5px] sm:text-[9.5px] font-semibold whitespace-nowrap">
                                        {translateBackendText('Aman', t)}
                                    </span>
                                </div>
                                <div className="mt-1.5 sm:mt-2">
                                    <p className="font-mono text-[8px] sm:text-[8.5px] uppercase tracking-[0.06em] text-[#355240]">
                                        {translateBackendText('Kuota PMK 37/2025', t)}
                                    </p>
                                    <p className="font-display text-[15px] sm:text-[17px] font-bold text-[#1F3D2B] leading-tight">
                                        0,0%
                                    </p>
                                    <p className="font-body text-[9px] sm:text-[9.5px] text-[#355240] mt-0.5 leading-tight line-clamp-2 sm:line-clamp-none sm:truncate">
                                        {translateBackendText('Rp 0 dari batas bebas Rp 500 juta', t)}
                                    </p>
                                </div>
                            </div>

                            <div
                                className={`${dropSlotClass} col-span-2 lg:col-span-1 rounded-[13px] sm:rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 p-2.5 sm:p-3 flex flex-col justify-between min-h-[82px] sm:min-h-[104px]`}
                                style={{ '--nw-slot-delay': '400ms' } as CSSProperties}
                            >
                                <div className="flex items-center justify-between gap-1">
                                    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[8px] sm:rounded-[9px] bg-[#1F3D2B] text-[#C2D275] inline-flex items-center justify-center shrink-0">
                                        <span
                                            className="material-symbols-outlined text-[13px]! sm:text-[14px]!"
                                            aria-hidden="true"
                                        >
                                            trending_down
                                        </span>
                                    </span>
                                    <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#D9EEE7] text-[#15473E] font-label text-[8.5px] sm:text-[9.5px] font-semibold whitespace-nowrap">
                                        {translateBackendText('Sehat', t)}
                                    </span>
                                </div>
                                <div className="mt-1.5 sm:mt-2">
                                    <p className="font-mono text-[8px] sm:text-[8.5px] uppercase tracking-[0.06em] text-[#355240]">
                                        {translateBackendText('SKU Merugi', t)}
                                    </p>
                                    <p className="font-display text-[15px] sm:text-[17px] font-bold text-[#1F3D2B] leading-tight">
                                        {translateBackendText('0 SKU', t)}
                                    </p>
                                    <p className="font-body text-[9px] sm:text-[9.5px] text-[#355240] mt-0.5 leading-tight sm:truncate">
                                        {translateBackendText('Potensi penghematan Rp 0/bulan', t)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Priority Tasks Card */}
                        <div
                            className={`${dropSlotClass} rounded-[13px] sm:rounded-[16px] bg-white border border-[#1F3D2B]/10 px-3 py-2 sm:px-3.5 sm:py-2.5 flex flex-col gap-1.5 sm:gap-2`}
                            style={{ '--nw-slot-delay': '470ms' } as CSSProperties}
                        >
                            <div className="flex items-start sm:items-center justify-between gap-2 pb-1.5 border-b border-[#1F3D2B]/10">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                        className="material-symbols-outlined text-[14px]! sm:text-[15px]! text-[#4A551F] shrink-0"
                                        aria-hidden="true"
                                    >
                                        checklist
                                    </span>
                                    <span className="font-title text-[11px] sm:text-[12px] font-semibold leading-snug text-[#1F3D2B]">
                                        {t('dashboard.actionTitle')}
                                    </span>
                                </div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E3EDF7] text-[#1E3A5F] font-label text-[9px] sm:text-[9.5px] font-semibold whitespace-nowrap shrink-0">
                                    <span
                                        className="material-symbols-outlined text-[11px]"
                                        style={{ fontSize: '11px' }}
                                        aria-hidden="true"
                                    >
                                        flag
                                    </span>
                                    {t('dashboard.actionCount', { count: 0 })}
                                </span>
                            </div>
                            <div className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[16px] text-[#15473E]"
                                        style={{ fontSize: '16px' }}
                                        aria-hidden="true"
                                    >
                                        task_alt
                                    </span>
                                    <span className="font-title text-[11.5px] font-semibold text-[#15473E]">
                                        {t('dashboard.actionEmptyTitle')}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('ingest')}
                                    className="px-2.5 py-1 rounded-full border border-[#1F3D2B]/20 bg-white text-[#1F3D2B] font-label text-[10px] font-semibold hover:bg-[#E8DCC4]/40 transition-colors whitespace-nowrap"
                                >
                                    {t('dashboard.actionEmptyCta')}
                                </button>
                            </div>
                        </div>

                        {/* Bottom 8/12 Chart + 4/12 Pending Approvals */}
                        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0">
                            <div className="lg:col-span-8 rounded-[16px] bg-white border border-[#1F3D2B]/10 p-3.5 flex flex-col justify-between gap-2 min-h-[150px]">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1F3D2B]/10">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="material-symbols-outlined text-[15px] text-[#4A551F]"
                                            style={{ fontSize: '15px' }}
                                            aria-hidden="true"
                                        >
                                            show_chart
                                        </span>
                                        <div className="leading-tight">
                                            <p className="font-title text-[12px] font-semibold text-[#1F3D2B]">
                                                {t('dashboard.chartTitle')}
                                            </p>
                                            <p className="font-body text-[9.5px] text-[#355240]">
                                                {t('dashboard.chartSub')}
                                            </p>
                                        </div>
                                    </div>
                                    <div
                                        className="flex items-center gap-0.5 p-0.5 rounded-full bg-[#E8DCC4]/65"
                                        role="group"
                                        aria-label={t('preview.channelCoverage')}
                                    >
                                        {(['all', 'shopee', 'tiktok', 'tokopedia'] as ChannelKey[]).map((ch) => {
                                            const active = channel === ch;
                                            const label =
                                                ch === 'all'
                                                    ? t('preview.allChannels')
                                                    : ch === 'tiktok'
                                                      ? 'TikTok'
                                                      : ch.charAt(0).toUpperCase() + ch.slice(1);
                                            return (
                                                <button
                                                    key={ch}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => handleSelectChannel(ch)}
                                                    className={
                                                        active
                                                            ? 'px-2 py-0.5 rounded-full bg-[#ACBD5E] text-[#1F3D2B] font-label text-[9.5px] font-semibold whitespace-nowrap'
                                                            : 'px-2 py-0.5 rounded-full font-label text-[9.5px] font-medium text-[#355240] hover:text-[#1F3D2B] whitespace-nowrap'
                                                    }
                                                >
                                                    {label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {channelSwitching ? (
                                    <LandingHeroBodySkeleton />
                                ) : (
                                    <div className="kc-tab-enter flex flex-col justify-end flex-1 gap-1.5 pt-2">
                                        <svg
                                            viewBox="0 0 600 92"
                                            className="w-full h-[76px] overflow-visible"
                                            role="img"
                                            aria-label={t('dashboard.chartAria')}
                                        >
                                            {[16, 36, 56, 76].map((y) => (
                                                <line
                                                    key={y}
                                                    x1="0"
                                                    y1={y}
                                                    x2="600"
                                                    y2={y}
                                                    stroke="#1F3D2B"
                                                    strokeOpacity="0.08"
                                                    strokeDasharray="3 4"
                                                />
                                            ))}
                                            <line
                                                x1="0"
                                                y1="76"
                                                x2="600"
                                                y2="76"
                                                stroke="#6F802C"
                                                strokeWidth="2"
                                                strokeLinecap="round"
                                            />
                                        </svg>
                                        <div className="flex items-center justify-between font-mono text-[9px] text-[#355240]">
                                            <span>{t('dashboard.dayMinus13')}</span>
                                            <span>{t('dashboard.dayMinus10')}</span>
                                            <span>{t('dashboard.dayMinus7')}</span>
                                            <span>{t('dashboard.dayMinus4')}</span>
                                            <span>{t('dashboard.dayToday')}</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-4 rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 p-3 flex flex-col justify-between gap-2">
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between pb-1 border-b border-[#1F3D2B]/10">
                                        <span className="flex items-center gap-1.5 font-title text-[12px] font-semibold text-[#1F3D2B]">
                                            <span
                                                className="material-symbols-outlined text-[15px] text-[#4A551F]"
                                                style={{ fontSize: '15px' }}
                                                aria-hidden="true"
                                            >
                                                verified_user
                                            </span>
                                            {t('dashboard.queueTitle')}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-[#FAF8F3] text-[#1F3D2B] font-label text-[9.5px] font-semibold">
                                            {t('dashboard.queueCount', { count: gatesEnforced })}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        {REAL_GATE_ITEMS.map((gate) => (
                                            <button
                                                key={gate.code}
                                                type="button"
                                                onClick={() => setActiveTab('approvals')}
                                                className="w-full text-left rounded-[10px] bg-white hover:bg-[#FAF8F3] border border-[#1F3D2B]/10 px-2.5 py-1.5 transition-colors"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-mono text-[8.5px] font-bold text-[#4A551F]">
                                                        {gate.code}
                                                    </span>
                                                    <span className="font-mono text-[8.5px] text-[#355240]">
                                                        {translateBackendText(gate.sla, t)}
                                                    </span>
                                                </div>
                                                <p className="font-label text-[10px] font-semibold text-[#1F3D2B] truncate mt-0.5">
                                                    {translateBackendText(gate.title, t)}
                                                </p>
                                                <p className="font-body text-[9px] text-[#355240]">
                                                    {translateBackendText(gate.detail, t)}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('approvals')}
                                    className="w-full h-8 rounded-full bg-[#1F3D2B] hover:bg-[#162E20] text-[#FAF8F3] font-label text-[10.5px] font-semibold transition-colors"
                                >
                                    {t('dashboard.queueCta')}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'ingest' && (
                    <div key="tab-ingest" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div>
                            <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                {t('preview.ingestTitle')}
                            </h3>
                            <p className="font-body text-[12px] text-[#355240]">{t('preview.ingestSub')}</p>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {VAULT_TYPES.map((item) => (
                                <div
                                    key={item.idKey}
                                    className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[11px] font-bold text-[#4A551F]">
                                            {t(item.idKey)} · {t(item.scopeKey)}
                                        </p>
                                        <p className="font-body text-[12.5px] text-[#1F3D2B]">{t(item.noteKey)}</p>
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-[#15473E] shrink-0">
                                        {t(item.statusKey)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'agent' && (
                    <div key="tab-agent" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div>
                            <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                {t('preview.agentTitle')}
                            </h3>
                            <p className="font-body text-[12px] text-[#355240]">{t('preview.agentSub')}</p>
                        </div>
                        <div className="flex flex-col gap-2">
                            {AGENT_TOOLS.map((step) => (
                                <div
                                    key={step.tool}
                                    className="rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] px-3.5 py-2.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[11px] font-bold text-[#ACBD5E] truncate">
                                            {step.tool}
                                        </p>
                                        <p className="font-body text-[11.5px] text-[#E8DCC4]/90 truncate mt-0.5">
                                            {t(step.resultKey)}
                                        </p>
                                    </div>
                                    <span
                                        className={`font-body text-[11px] font-medium shrink-0 ${
                                            step.isAuto ? 'text-[#ACBD5E]' : 'text-[#E8DCC4]'
                                        }`}
                                    >
                                        {t(step.isAuto ? 'preview.agentStateAuto' : 'preview.agentStateWait')}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'approvals' && (
                    <div key="tab-approvals" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div>
                            <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                {t('preview.approvalsTitle')}
                            </h3>
                            <p className="font-body text-[12px] text-[#355240]">{t('preview.approvalsSub')}</p>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {gateSpecs.map((gate) => (
                                <div
                                    key={gate.code}
                                    className="rounded-[14px] bg-white border border-[#1F3D2B]/14 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3"
                                >
                                    <div className="min-w-0">
                                        <span className="font-mono text-[10.5px] font-bold text-[#4A551F]">
                                            {gate.code} · {gate.authority}
                                        </span>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] sm:truncate">
                                            {gate.title}
                                        </p>
                                    </div>
                                    <span className="font-body text-[11.5px] font-medium text-[#355240] sm:shrink-0">
                                        {gate.output}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'analytics' && (
                    <div key="tab-analytics" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div>
                            <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                {t('preview.analyticsTitle')}
                            </h3>
                            <p className="font-body text-[12px] text-[#355240]">{t('preview.analyticsSub')}</p>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {MARGIN_ZONES.map((item) => (
                                <div
                                    key={item.codeKey}
                                    className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className={`font-mono text-[10.5px] font-bold ${item.tone}`}>
                                            {t(item.codeKey)}
                                        </p>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                                            {t(item.nameKey)}
                                        </p>
                                    </div>
                                    <span className="font-body text-[11.5px] text-[#355240] sm:shrink-0">
                                        {t(item.ruleKey)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'audit' && (
                    <div key="tab-audit" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div>
                            <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                {t('preview.auditTitle')}
                            </h3>
                            <p className="font-body text-[12px] text-[#355240]">{t('preview.auditSub')}</p>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {ARCHIVE_TYPES.map((row) => (
                                <div
                                    key={row.refKey}
                                    className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[10.5px] font-bold text-[#4A551F]">
                                            {t(row.refKey)} · {row.actor}
                                        </p>
                                        <p className="font-body text-[12.5px] text-[#1F3D2B]">{t(row.actionKey)}</p>
                                    </div>
                                    <span className="font-mono text-[10px] text-[#355240] shrink-0">SHA-256</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'billing' && (
                    <div key="tab-billing" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div>
                                <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                    {t('app.billingTab')}
                                </h3>
                                <p className="font-body text-[12px] text-[#355240]">{t('preview.billingSub')}</p>
                            </div>
                            <div className="self-start sm:self-auto shrink-0">
                                {renderActionLink('/billing', signedIn ? t('common.openPage') : t('common.tryInSandbox'))}
                            </div>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {PREVIEW_PLAN_ITEMS.map((item) => (
                                <div
                                    key={item.id}
                                    className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[10.5px] font-bold text-[#4A551F]">{item.id}</p>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                                            {t(item.nameKey)}
                                        </p>
                                        <p className="font-body text-[11.5px] text-[#355240]">{t(item.descKey)}</p>
                                    </div>
                                    <span className="font-mono text-[11.5px] font-bold text-[#1F3D2B] shrink-0">
                                        {item.priceKey ? t(item.priceKey) : item.priceFallback}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'security' && (
                    <div key="tab-security" className="kc-tab-enter flex-1 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div>
                                <h3 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                    {t('app.securityTab')}
                                </h3>
                                <p className="font-body text-[12px] text-[#355240]">{t('preview.securitySub')}</p>
                            </div>
                            <div className="self-start sm:self-auto shrink-0">
                                {renderActionLink('/security', signedIn ? t('common.openPage') : t('common.tryInSandbox'))}
                            </div>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {PREVIEW_SECURITY_ITEMS.map((item) => (
                                <div
                                    key={item.idKey}
                                    className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[10.5px] font-bold text-[#4A551F]">
                                            {t(item.idKey)}
                                        </p>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                                            {t(item.nameKey)}
                                        </p>
                                    </div>
                                    <span className="font-body text-[11.5px] text-[#355240] sm:shrink-0">
                                        {t(item.descKey)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
