import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NusawacheLogo } from './NusawacheLogo';
import { LandingHeroBodySkeleton, LandingHeroPreviewSkeleton } from './PreviewSkeletons';

type SandboxTabKey = 'dashboard' | 'ingest' | 'agent' | 'approvals' | 'analytics' | 'audit';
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
        ],
    },
];

const VAULT_TYPES = [
    {
        id: 'CSV Mutasi',
        scope: 'Shopee, TikTok, Tokopedia',
        note: 'Mendukung pemetaan kolom manual & contoh file siap unduh',
        status: 'Tab 1',
    },
    {
        id: 'Rekap e-Bupot',
        scope: 'PPh 22 bulanan',
        note: 'Mencocokkan DPP voucher toko dan pajak pesanan retur COD',
        status: 'Tab 2',
    },
    {
        id: 'Foto Packing',
        scope: 'Admin Gudang',
        note: 'Foto timbangan dan label resi dikunci dengan hash SHA-256',
        status: 'Tab 4',
    },
] as const;

const AGENT_TOOLS = [
    {
        tool: 'ingest_settlement_files()',
        result: 'Membaca mutasi pencairan, e-Bupot, dan katalog HPP SKU',
        state: 'Otonom',
    },
    {
        tool: 'run_payout_forensics()',
        result: 'Menandai selisih biaya admin, ongkir retur, atau paket hilang > Rp 500',
        state: 'Otonom',
    },
    {
        tool: 'audit_pmk37_tax()',
        result: 'Menghitung akumulasi omzet gabungan terhadap batas Rp 500 juta',
        state: 'Otonom',
    },
    {
        tool: 'detect_bleeding_skus()',
        result: 'Menghitung laba bersih tiap SKU lalu berhenti di 3 gerbang izin',
        state: 'Menunggu izin',
    },
] as const;

const MARGIN_ZONES = [
    { code: 'RUGI', name: 'Margin bersih di bawah 0%', rule: 'Masuk usulan koreksi Gate B', tone: 'text-[#7A1F1A]' },
    { code: 'TIPIS', name: 'Margin bersih 0% sampai 8%', rule: 'Pantau promo & afiliasi', tone: 'text-[#613E0E]' },
    { code: 'SEHAT', name: 'Margin bersih di atas 8%', rule: 'Dipertahankan tanpa diubah', tone: 'text-[#15473E]' },
] as const;

const ARCHIVE_TYPES = [
    { ref: 'PDF Banding', actor: 'Gate A', action: 'Rincian selisih beserta lampiran hash foto bukti' },
    { ref: 'Snapshot Harga', actor: 'Gate B', action: 'Catatan harga lama, harga baru, dan jeda COD wilayah' },
    { ref: 'PDF & CSV Coretax', actor: 'Gate C', action: 'Surat pernyataan PPh 22 & kertas kerja siap unduh' },
] as const;

export function HeroSandboxPreview({
    signedIn,
    aiEngineMode,
    ordersAudited,
    storesConnected,
    gatesEnforced,
    loading,
    reducedMotion,
    onEnterSandbox,
    entering,
}: HeroSandboxPreviewProps) {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<SandboxTabKey>('dashboard');
    const [channel, setChannel] = useState<ChannelKey>('all');
    const [channelSwitching, setChannelSwitching] = useState(false);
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

    const channelMap: Record<ChannelKey, { label: string; focus: string; rule: string }> = {
        all: {
            label: t('preview.chAllLabel'),
            focus: t('preview.chAllFocus'),
            rule: t('preview.chAllRule'),
        },
        shopee: {
            label: 'Shopee',
            focus: t('preview.chShopeeFocus'),
            rule: t('preview.chShopeeRule'),
        },
        tiktok: {
            label: 'TikTok Shop',
            focus: t('preview.chTiktokFocus'),
            rule: t('preview.chTiktokRule'),
        },
        tokopedia: {
            label: 'Tokopedia',
            focus: t('preview.chTokopediaFocus'),
            rule: t('preview.chTokopediaRule'),
        },
    };
    const channelInfo = channelMap[channel];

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
        <div className="kc-tab-enter rounded-[32px] bg-[#E8DCC4] credix-shadow overflow-hidden grid grid-cols-1 md:grid-cols-12 md:h-[510px]">
            <aside className="hidden md:flex md:col-span-3 bg-[#E8DCC4] p-4 flex-col justify-between gap-4">
                <div className="flex flex-col gap-3.5">
                    <div className="px-1.5 pt-1">
                        <NusawacheLogo variant="adaptive" />
                    </div>

                    <nav aria-label={t('nav.mainAria')} className="flex flex-col gap-3">
                        {SIDEBAR_GROUPS.map((group) => (
                            <div key={group.labelKey} className="flex flex-col gap-1">
                                <span className="px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#355240]/80">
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
                                                    ? 'w-full px-3 py-2 rounded-full bg-white text-[#1F3D2B] font-label text-[12.5px] font-semibold flex items-center justify-between gap-2 shadow-[0_2px_8px_rgba(31,61,43,0.08)] transition-[background-color,color,box-shadow] duration-200'
                                                    : 'w-full px-3 py-1.5 rounded-full text-[#355240] hover:bg-white/55 hover:text-[#1F3D2B] font-label text-[12.5px] font-medium flex items-center justify-between gap-2 transition-colors'
                                            }
                                        >
                                            <span className="flex items-center gap-2 truncate">
                                                <span
                                                    className={`material-symbols-outlined text-[16px] shrink-0 ${
                                                        active ? 'text-[#4A551F]' : 'text-[#355240]'
                                                    }`}
                                                    style={{ fontSize: '16px' }}
                                                    aria-hidden="true"
                                                >
                                                    {item.icon}
                                                </span>
                                                <span className="truncate">{t(item.labelKey)}</span>
                                            </span>
                                            {item.badge && (
                                                <span className="font-mono text-[11px] font-semibold text-[#4A551F] leading-none shrink-0 tabular-nums">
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
                    <p className="px-1.5 font-body text-[11px] font-medium text-[#4A551F] truncate">
                        {aiEngineMode === 'gemini_live' ? t('common.connectedGemini') : t('common.simulationMode')}
                    </p>
                    <div className="flex items-center gap-2 px-1">
                        <span className="w-7 h-7 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            TA
                        </span>
                        <div className="min-w-0 leading-tight">
                            <p className="font-label text-[11px] font-semibold text-[#1F3D2B] truncate">
                                {t('preview.storeFallback')}
                            </p>
                            <p className="font-mono text-[10px] text-[#355240]">
                                {t('preview.supportedChannels', { count: storesConnected })}
                            </p>
                        </div>
                    </div>
                </div>
            </aside>

            <div className="md:col-span-9 bg-[#FAF8F3] md:m-2.5 md:ml-0 md:rounded-[24px] md:border md:border-[#1F3D2B]/10 p-4 sm:p-5 flex flex-col gap-3.5 overflow-hidden">
                <div
                    className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1"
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
                                onClick={() => setActiveTab(item.key)}
                                className={
                                    active
                                        ? 'px-3 py-1.5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[11.5px] font-semibold whitespace-nowrap shrink-0'
                                        : 'px-3 py-1.5 rounded-full bg-[#E8DCC4]/75 text-[#355240] font-label text-[11.5px] font-medium whitespace-nowrap shrink-0'
                                }
                            >
                                {t(item.labelKey)}
                            </button>
                        );
                    })}
                </div>

                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1F3D2B]/10">
                    <span className="font-mono text-[11px] text-[#355240] truncate">
                        {t('preview.badge')} /{' '}
                        <strong className="text-[#1F3D2B]">
                            {t(
                                SIDEBAR_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeTab)?.labelKey ??
                                    'preview.tabDashboard',
                            )}
                        </strong>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline font-body text-[11px] text-[#355240]">
                            {t('preview.realDataNote')}
                        </span>
                        {renderActionLink(
                            SIDEBAR_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeTab)?.href ??
                                '/dashboard',
                            signedIn ? t('common.openPage') : t('common.tryInSandbox'),
                        )}
                    </div>
                </div>

                {activeTab === 'dashboard' && (
                    <div key="tab-dashboard" className="kc-tab-enter flex-1 flex flex-col gap-3 min-h-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-display text-[17px] sm:text-[19px] font-bold text-[#1F3D2B] leading-tight">
                                {t('preview.summaryTitle')}
                            </h3>
                            <div
                                className="flex items-center gap-0.5 p-0.5 rounded-full bg-[#E8DCC4]/70 border border-[#1F3D2B]/12"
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
                                                    ? 'px-2.5 py-1 rounded-full bg-[#ACBD5E] text-[#1F3D2B] font-label text-[10.5px] font-semibold whitespace-nowrap'
                                                    : 'px-2.5 py-1 rounded-full font-label text-[10.5px] font-medium text-[#355240] hover:text-[#1F3D2B] whitespace-nowrap'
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
                            <div className="kc-tab-enter flex-1 flex flex-col gap-3 min-h-0">
                                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                                    <div className="col-span-2 sm:col-span-5 rounded-[16px] bg-gradient-to-br from-[#13261B] via-[#1F3D2B] to-[#2B533B] text-[#FAF8F3] p-3.5 flex flex-col justify-between">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[9.5px] uppercase tracking-[0.04em] text-[#ACBD5E]">
                                                {t('preview.recoveredLabel')}
                                            </span>
                                            <span className="font-body text-[11px] text-[#E8DCC4]">
                                                {t('preview.fromYourCsv')}
                                            </span>
                                        </div>
                                        <p className="font-mono text-[18px] font-bold mt-1.5">
                                            {t('preview.waitingCsv')}
                                        </p>
                                        <p className="font-body text-[10.5px] text-[#E8DCC4]/88 mt-0.5">
                                            {t('preview.recoveredDesc')}
                                        </p>
                                    </div>

                                    <div className="col-span-1 sm:col-span-2 rounded-[16px] bg-[#E8DCC4]/65 p-3 flex flex-col justify-between">
                                        <span className="w-6 h-6 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0">
                                            <span
                                                className="material-symbols-outlined text-[14px]"
                                                style={{ fontSize: '14px' }}
                                                aria-hidden="true"
                                            >
                                                receipt_long
                                            </span>
                                        </span>
                                        <div className="mt-2">
                                            <p className="font-mono text-[9px] text-[#355240] uppercase">
                                                {t('preview.claimThreshold')}
                                            </p>
                                            <p className="font-mono text-[12px] font-bold text-[#1F3D2B]">
                                                &gt; Rp 500
                                            </p>
                                        </div>
                                    </div>

                                    <div className="col-span-1 sm:col-span-3 rounded-[16px] bg-[#E8DCC4]/65 p-3 flex flex-col justify-between">
                                        <span className="w-6 h-6 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0">
                                            <span
                                                className="material-symbols-outlined text-[14px]"
                                                style={{ fontSize: '14px' }}
                                                aria-hidden="true"
                                            >
                                                account_balance
                                            </span>
                                        </span>
                                        <div className="mt-2">
                                            <p className="font-mono text-[9px] text-[#355240] uppercase">
                                                {t('preview.taxRule')}
                                            </p>
                                            <p className="font-mono text-[13.5px] font-bold text-[#1F3D2B]">
                                                {t('preview.taxCapValue')}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="col-span-2 sm:col-span-2 rounded-[16px] bg-[#E8DCC4]/65 p-3 flex flex-col justify-between">
                                        <span className="w-6 h-6 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0">
                                            <span
                                                className="material-symbols-outlined text-[14px]"
                                                style={{ fontSize: '14px' }}
                                                aria-hidden="true"
                                            >
                                                trending_down
                                            </span>
                                        </span>
                                        <div className="mt-2">
                                            <p className="font-mono text-[9px] text-[#355240] uppercase">
                                                {t('preview.lossSku')}
                                            </p>
                                            <p className="font-mono text-[12.5px] font-bold text-[#1F3D2B]">
                                                Margin &lt; 0%
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-h-0">
                                    <div className="sm:col-span-8 rounded-[18px] bg-white border border-[#1F3D2B]/10 p-4 flex flex-col justify-between min-h-[175px]">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-label text-[12px] font-semibold text-[#1F3D2B]">
                                                {t('preview.channelCoverage')}: {channelInfo.label}
                                            </span>
                                            <span className="font-mono text-[10px] text-[#355240]">
                                                {t('preview.sandboxExamples', { count: ordersAudited })}
                                            </span>
                                        </div>
                                        <div className="my-2 flex flex-col gap-2">
                                            <p className="font-display text-[15px] font-medium text-[#1F3D2B]">
                                                {channelInfo.focus}
                                            </p>
                                            <p className="font-body text-[12.5px] text-[#355240]">{channelInfo.rule}</p>
                                        </div>
                                        <div className="pt-2.5 border-t border-[#1F3D2B]/10 flex flex-wrap items-center justify-between gap-2 font-body text-[11.5px] text-[#355240]">
                                            <span>{t('preview.chartNote')}</span>
                                            <span className="font-semibold text-[#4A551F]">
                                                {t('preview.alertMarks')}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="sm:col-span-4 rounded-[18px] bg-[#E8DCC4]/65 p-3 flex flex-col justify-between gap-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-label text-[11.5px] font-semibold text-[#1F3D2B]">
                                                {t('preview.hitlQueue')}
                                            </span>
                                            <span className="font-mono text-[10px] font-semibold text-[#4A551F]">
                                                {t('preview.gatesCount', { count: gatesEnforced })}
                                            </span>
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            {gateSpecs.map((gate) => (
                                                <button
                                                    key={gate.code}
                                                    type="button"
                                                    onClick={() => setActiveTab('approvals')}
                                                    className="w-full text-start rounded-[10px] bg-white/92 hover:bg-white border border-[#1F3D2B]/10 px-2.5 py-2 transition-colors"
                                                >
                                                    <span className="font-mono text-[9.5px] font-bold text-[#4A551F]">
                                                        {gate.code}
                                                    </span>
                                                    <p className="font-body text-[10.5px] font-medium text-[#1F3D2B] truncate mt-0.5">
                                                        {gate.output}
                                                    </p>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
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
                                    key={item.id}
                                    className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[11px] font-bold text-[#4A551F]">
                                            {item.id} · {item.scope}
                                        </p>
                                        <p className="font-body text-[12.5px] text-[#1F3D2B]">{item.note}</p>
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-[#15473E] shrink-0">
                                        {item.status}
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
                                            {step.result}
                                        </p>
                                    </div>
                                    <span
                                        className={`font-body text-[11px] font-medium shrink-0 ${
                                            step.state === 'Otonom' ? 'text-[#ACBD5E]' : 'text-[#E8DCC4]'
                                        }`}
                                    >
                                        {step.state}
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
                                    className="rounded-[14px] bg-white border border-[#1F3D2B]/14 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <span className="font-mono text-[10.5px] font-bold text-[#4A551F]">
                                            {gate.code} · {gate.authority}
                                        </span>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate">
                                            {gate.title}
                                        </p>
                                    </div>
                                    <span className="font-body text-[11.5px] font-medium text-[#355240] shrink-0">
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
                                    key={item.code}
                                    className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className={`font-mono text-[10.5px] font-bold ${item.tone}`}>{item.code}</p>
                                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                                            {item.name}
                                        </p>
                                    </div>
                                    <span className="font-body text-[11.5px] text-[#355240] shrink-0">{item.rule}</span>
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
                                    key={row.ref}
                                    className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="font-mono text-[10.5px] font-bold text-[#4A551F]">
                                            {row.ref} · {row.actor}
                                        </p>
                                        <p className="font-body text-[12.5px] text-[#1F3D2B]">{row.action}</p>
                                    </div>
                                    <span className="font-mono text-[10px] text-[#355240] shrink-0">SHA-256</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
