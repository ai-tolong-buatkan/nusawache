import { Link, router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FeatureGate, useFeatureAccess } from '../../components/FeatureGate';
import { IconTabs, type IconTabItem } from '../../components/IconTabs';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { SpringSlider, useSpringValue } from '../../components/SpringSlider';
import { StatCard } from '../../components/StatCard';
import { PlanTierBadge, StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { usePrefersReducedMotion } from '../../hooks/useScrollMotion';
import { translateBackendText } from '../../i18n/backendMapper';
import { AppShell } from '../../layouts/AppShell';
import { scanDocumentWithFallback } from '../../lib/ocrClient';

type AnalyticsTab = 'sim' | 'cod' | 'ops';

interface SkuProp {
    sku_id: number;
    sku_code: string;
    sku_name: string;
    current_price_idr: number;
    recommended_price_idr?: number;
    hpp_per_unit_idr: number;
    channel_fee_per_unit_idr: number;
    cod_reserve_per_unit_idr: number;
    net_profit_per_unit_idr: number;
    net_margin_pct: number;
    classification: string;
}

interface MarketListingProp {
    title: string;
    source: string;
    price_idr: number;
    link?: string | null;
}

interface MarketPriceSummaryProp {
    count: number;
    min_price_idr: number;
    median_price_idr: number;
    avg_price_idr: number;
    max_price_idr: number;
}

interface MarketPriceReportProp {
    configured: boolean;
    mode: 'live' | 'empty' | 'error' | 'not_configured';
    provider: string;
    query: string;
    sku_code?: string | null;
    cache_hit: boolean;
    cache_ttl_hours: number;
    message: string;
    summary?: MarketPriceSummaryProp | null;
    current_position?: 'below_market' | 'competitive' | 'above_market' | null;
    recommended_position?: 'below_market' | 'competitive' | 'above_market' | null;
    listings: MarketListingProp[];
}

interface CodRegionProp {
    province: string;
    total_cod_orders: number;
    returned_orders: number;
    rts_rate_pct: number;
    loss_idr: number;
    tone: 'urgent' | 'warning' | 'healthy';
    recommendation: string;
}

interface TariffAlertProp {
    platform: string;
    diff_bps: number;
    affected_skus: number;
    message: string;
}

interface ChannelProfitProp {
    platform: string;
    label: string;
    orders_count: number;
    completed_units: number;
    gross_idr: number;
    seller_voucher_idr: number;
    fees_idr: number;
    affiliate_fee_idr: number;
    ad_cost_idr: number;
    cod_return_fee_idr: number;
    pph22_idr: number;
    payout_idr: number;
    cogs_and_packaging_idr: number;
    net_profit_idr: number;
    net_margin_pct: number;
}

interface OperatingExpenseProp {
    id: number;
    periodMonth: string;
    category: string;
    title: string;
    vendorName?: string | null;
    amountIdr: number;
    amountFormatted: string;
    status: string;
    submittedBy: string;
    reviewedBy?: string | null;
    hasReceipt: boolean;
}

interface PromoProposalProp {
    id: number;
    bundleName: string;
    platform: string;
    normalPriceIdr: number;
    bundlePriceIdr: number;
    netProfitIdr: number;
    netMarginPct: number;
    requiresOwnerOnly: boolean;
    status: string;
}

interface CodRiskReviewProp {
    id: number;
    orderCode: string;
    platform: string;
    buyerName: string;
    buyerPhone?: string | null;
    shippingRegion: string;
    skuCode: string;
    quantity: number;
    codTotalIdr: number;
    regionRtsPct: number;
    riskLevel: string;
    riskReason: string;
    status: string;
    decidedBy?: string | null;
    whatsappDraft: string;
}

interface AnalyticsProps {
    skus: SkuProp[];
    codHeatmap: CodRegionProp[];
    tariffAlerts: TariffAlertProp[];
    channelPnl: ChannelProfitProp[];
    operatingExpenses?: OperatingExpenseProp[];
    approvedExpensesTotalIdr?: number;
    pendingExpensesTotalIdr?: number;
    promoProposals?: PromoProposalProp[];
    codRiskReviews?: CodRiskReviewProp[];
    entityName?: string;
    isTaxExempt: boolean;
    isOwner?: boolean;
    canManageFin?: boolean;
    canScreenCod?: boolean;
    canViewFinancials: boolean;
    serpapiConfigured?: boolean;
}

function readXsrfCookie(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function formatRp(val: number): string {
    const neg = val < 0;
    const formatted = Math.abs(Math.round(val)).toLocaleString('id-ID');
    return neg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function shortCodAction(
    tone: CodRegionProp['tone'],
    t: (key: string) => string,
): { label: string; icon: string; badgeTone: BadgeTone } {
    if (tone === 'urgent') {
        return { label: t('analytics.codLimitAction'), icon: 'block', badgeTone: 'danger' };
    }
    if (tone === 'warning') {
        return { label: t('analytics.codConfirmWa'), icon: 'chat', badgeTone: 'warn' };
    }
    return { label: t('analytics.codSafe'), icon: 'check_circle', badgeTone: 'ok' };
}

function skuZoneMeta(
    classification: string,
    t: (key: string) => string,
): { label: string; tone: BadgeTone; icon: string } {
    if (classification === 'bleeding') {
        return { label: t('analytics.zoneBleeding'), tone: 'danger', icon: 'trending_down' };
    }
    if (classification === 'thin') {
        return { label: t('analytics.zoneThin'), tone: 'warn', icon: 'warning' };
    }
    return { label: t('analytics.zoneHealthy'), tone: 'ok', icon: 'check_circle' };
}

function marketPositionLabel(
    pos: 'below_market' | 'competitive' | 'above_market' | null | undefined,
    t: (key: string) => string,
): { text: string; tone: BadgeTone } | null {
    if (pos === 'below_market') {
        return { text: t('analytics.posBelow'), tone: 'ok' };
    }
    if (pos === 'competitive') {
        return { text: t('analytics.posCompetitive'), tone: 'accent' };
    }
    if (pos === 'above_market') {
        return { text: t('analytics.posAbove'), tone: 'danger' };
    }
    return null;
}

const COD_STATUS_MAP: Record<string, { labelKey: string; tone: BadgeTone }> = {
    pending: { labelKey: 'analytics.codPendingWa', tone: 'warn' },
    wa_confirmed: { labelKey: 'analytics.codWaConfirmed', tone: 'ok' },
    ship_approved: { labelKey: 'analytics.codShipApproved', tone: 'ok' },
    converted_non_cod: { labelKey: 'analytics.codConverted', tone: 'accent' },
    canceled: { labelKey: 'analytics.codCanceled', tone: 'danger' },
};

export default function AnalyticsIndex({
    skus,
    codHeatmap,
    tariffAlerts,
    channelPnl,
    operatingExpenses = [],
    approvedExpensesTotalIdr = 0,
    pendingExpensesTotalIdr = 0,
    promoProposals = [],
    codRiskReviews = [],
    isTaxExempt,
    isOwner = false,
    canManageFin = false,
    canScreenCod = false,
    canViewFinancials,
    serpapiConfigured = false,
}: AnalyticsProps) {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<AnalyticsTab>('sim');
    const [selectedSkuCode, setSelectedSkuCode] = useState(skus[0]?.sku_code ?? '');
    const [promo, setPromo] = useState(5);
    const [admin, setAdmin] = useState(8.5);
    const [affiliate, setAffiliate] = useState(6);
    const [codReturnPct, setCodReturnPct] = useState(6);
    const [ongkir, setOngkir] = useState(4000);
    const reducedMotion = usePrefersReducedMotion();

    // Reusable Modal states
    const [marketModalOpen, setMarketModalOpen] = useState(false);
    const [expenseModalOpen, setExpenseModalOpen] = useState(false);
    const [promoModalOpen, setPromoModalOpen] = useState(false);
    const [codCreateModalOpen, setCodCreateModalOpen] = useState(false);
    const [selectedCodReview, setSelectedCodReview] = useState<CodRiskReviewProp | null>(null);

    const [marketQuery, setMarketQuery] = useState(skus[0]?.sku_name ?? '');
    const [marketSkuRef, setMarketSkuRef] = useState<SkuProp | null>(skus[0] ?? null);
    const [marketLoading, setMarketLoading] = useState(false);
    const [marketError, setMarketError] = useState<string | null>(null);
    const [marketReport, setMarketReport] = useState<MarketPriceReportProp | null>(null);

    const receiptRef = useRef<HTMLInputElement | null>(null);
    const [receiptOcrStage, setReceiptOcrStage] = useState<string | null>(null);
    const [receiptOcrError, setReceiptOcrError] = useState<string | null>(null);
    const [copiedReviewId, setCopiedReviewId] = useState<number | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const marketAccess = useFeatureAccess({ permission: 'market.price', minTier: 'pro' });
    const codAccess = useFeatureAccess({ permission: 'cod.screen', minTier: 'plus' });
    const opsAccess = useFeatureAccess({ permission: 'ops.manage', minTier: 'plus' });
    const ocrAccess = useFeatureAccess({ permission: 'ocr.scan', minTier: 'plus' });

    const expenseForm = useForm<{
        period_month: string;
        category: string;
        title: string;
        vendor_name: string;
        amount_idr: number;
        ocr_extracted_json: string;
        receipt: File | null;
    }>({
        period_month: '2026-12',
        category: 'packaging',
        title: t('analytics.defaultExpenseTitle'),
        vendor_name: '',
        amount_idr: 450_000,
        ocr_extracted_json: '',
        receipt: null,
    });

    const defaultBundleNormal = (skus[0]?.current_price_idr ?? 129_000) + (skus[1]?.current_price_idr ?? 0);
    const defaultBundlePrice = Math.max(1_000, Math.round((defaultBundleNormal * 0.92) / 1_000) * 1_000);

    const promoForm = useForm({
        bundle_name: t('analytics.defaultBundleName'),
        platform: 'shopee',
        primary_sku: skus[0]?.sku_code ?? 'Kamis-Batik-M',
        primary_qty: 1,
        secondary_sku: skus[1]?.sku_code ?? '',
        secondary_qty: skus[1] ? 1 : 0,
        bundle_price_idr: defaultBundlePrice,
        campaign_subsidy_idr: 10_000,
        fee_pct: 12.5,
    });

    const codForm = useForm({
        order_code: '#SHP-2612-9810',
        platform: 'shopee',
        buyer_name: 'Rizky Pratama',
        buyer_phone: '081298765432',
        shipping_region: codHeatmap[0]?.province ?? 'Sumatera Utara',
        sku_code: skus[0]?.sku_code ?? 'Kamis-Batik-M',
        quantity: 2,
        cod_total_idr: 298_000,
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="analytics" breadcrumb={t('analytics.breadcrumb')}>
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-6 sm:p-8 flex flex-col gap-4 max-w-[700px]">
                    <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-[14px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                lock
                            </span>
                        </div>
                        <div>
                            <StatusBadge tone="accent" icon="inventory_2">
                                {t('agent.warehouseBadge')}
                            </StatusBadge>
                            <h1 className="font-display text-[24px] font-bold text-[#1F3D2B] mt-2">
                                {t('analytics.restrictedTitle')}
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">
                                {t('analytics.restrictedSub')}
                            </p>
                        </div>
                    </div>
                    <Link href="/ingest" className="credix-btn-solid w-fit">
                        {t('agent.openIngestBtn')}
                    </Link>
                </section>
            </AppShell>
        );
    }

    const handleScanReceiptOcr = async () => {
        if (!expenseForm.data.receipt) {
            setReceiptOcrError(t('analytics.errPickReceipt'));
            return;
        }
        setReceiptOcrError(null);
        try {
            const res = await scanDocumentWithFallback(expenseForm.data.receipt, 'receipt', setReceiptOcrStage);
            expenseForm.setData((prev) => ({
                ...prev,
                title: res.title || prev.title,
                vendor_name: res.vendor_name || prev.vendor_name,
                period_month: res.period_month || prev.period_month,
                category: res.category || prev.category,
                amount_idr: res.amount_idr && res.amount_idr > 0 ? res.amount_idr : prev.amount_idr,
                ocr_extracted_json: JSON.stringify(res),
            }));
        } catch (err) {
            setReceiptOcrError(err instanceof Error ? err.message : t('analytics.errReadReceipt'));
        } finally {
            setReceiptOcrStage(null);
        }
    };

    const runMarketCheck = async (targetQuery: string, skuObj: SkuProp | null) => {
        const clean = targetQuery.trim();
        if (clean.length < 3) {
            setMarketError(t('analytics.errMinChars'));
            return;
        }
        setMarketLoading(true);
        setMarketError(null);
        try {
            const resp = await fetch('/analytics/market-price', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': readXsrfCookie(),
                },
                body: JSON.stringify({
                    query: clean,
                    sku_code: skuObj?.sku_code ?? null,
                    current_price_idr: skuObj?.current_price_idr ?? null,
                    recommended_price_idr: skuObj?.recommended_price_idr ?? null,
                }),
            });
            if (!resp.ok) {
                const payload = (await resp.json().catch(() => ({}))) as { message?: string };
                throw new Error(payload.message ?? t('analytics.errRequestHttp', { status: resp.status }));
            }
            const data = (await resp.json()) as MarketPriceReportProp;
            setMarketReport(data);
        } catch (err) {
            setMarketReport(null);
            setMarketError(err instanceof Error ? err.message : t('analytics.errMarketCheck'));
        } finally {
            setMarketLoading(false);
        }
    };

    const handleQuickMarketCheck = (row: SkuProp) => {
        setMarketSkuRef(row);
        setMarketQuery(row.sku_name);
        setMarketModalOpen(true);
        if (marketAccess.canAct) {
            void runMarketCheck(row.sku_name, row);
        }
    };

    const handleMarketFormSubmit = (e: FormEvent) => {
        e.preventDefault();
        void runMarketCheck(marketQuery, marketSkuRef);
    };

    const submitExpense = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        expenseForm.post('/analytics/expenses', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                expenseForm.reset('receipt', 'ocr_extracted_json');
                if (receiptRef.current) {
                    receiptRef.current.value = '';
                }
                setExpenseModalOpen(false);
            },
        });
    };

    const decideExpenseInline = (id: number, action: 'approve' | 'reject') => {
        setBusyKey(`exp-${id}`);
        router.post(
            `/approvals/expenses/${id}/decide`,
            { action },
            { preserveScroll: true, onFinish: () => setBusyKey(null) },
        );
    };

    const submitPromoProposal = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        promoForm.post('/analytics/promos', {
            preserveScroll: true,
            onSuccess: () => setPromoModalOpen(false),
        });
    };

    const submitCodReview = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        codForm.post('/analytics/cod-reviews', {
            preserveScroll: true,
            onSuccess: () => setCodCreateModalOpen(false),
        });
    };

    const decideCodReview = (id: number, action: string) => {
        setBusyKey(`cod-${id}`);
        router.post(
            `/analytics/cod-reviews/${id}/decide`,
            { action },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusyKey(null);
                    setSelectedCodReview(null);
                },
            },
        );
    };

    const handleCopyWaDraft = async (id: number, draft: string) => {
        try {
            await navigator.clipboard.writeText(draft);
            setCopiedReviewId(id);
            setTimeout(() => setCopiedReviewId((curr) => (curr === id ? null : curr)), 2200);
        } catch {
            setCopiedReviewId(null);
        }
    };

    const activeSku = skus.find((s) => s.sku_code === selectedSkuCode) ?? skus[0];
    const price = activeSku?.current_price_idr ?? 149_000;
    const hpp = activeSku?.hpp_per_unit_idr ?? 96_000;
    const pph22Pct = isTaxExempt ? 0 : 0.5;
    const totalFeePct = promo + admin + affiliate + pph22Pct;
    const codLossPerUnit = Math.round((codReturnPct / 100) * 22_000);
    const net = Math.round(price * (1 - totalFeePct / 100) - hpp - ongkir - codLossPerUnit);
    const marginNum = price > 0 ? (net / price) * 100 : 0;
    const breakEven = Math.round((hpp + ongkir + codLossPerUnit) / Math.max(0.15, 1 - totalFeePct / 100));

    const animatedNet = useSpringValue(net, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const animatedMargin = useSpringValue(marginNum, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const animatedBreakEven = useSpringValue(breakEven, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const pct = animatedMargin.toFixed(1).replace('.', ',');
    const urgentZones = codHeatmap.filter((c) => c.tone === 'urgent').length;

    const marketplaceNetTotal = channelPnl.reduce((sum, ch) => sum + ch.net_profit_idr, 0);
    const finalStoreNet = marketplaceNetTotal - approvedExpensesTotalIdr;

    const tabs: IconTabItem<AnalyticsTab>[] = [
        { key: 'sim', label: t('analytics.tabSim'), icon: 'calculate', count: skus.length },
        {
            key: 'cod',
            label: t('analytics.tabCod'),
            icon: 'local_shipping',
            count: urgentZones,
            tone: urgentZones > 0 ? 'danger' : 'ok',
            locked: !codAccess.canAct,
            tierBadge: codAccess.requiredTier,
        },
        {
            key: 'ops',
            label: t('analytics.tabOps'),
            icon: 'payments',
            count: operatingExpenses.length + promoProposals.length,
            locked: !opsAccess.canAct,
            tierBadge: opsAccess.requiredTier,
        },
    ];

    const channelColumns: DataTableColumn<ChannelProfitProp>[] = [
        {
            key: 'label',
            header: t('analytics.colChannel'),
            render: (ch) => <span className="font-title font-semibold text-[#1F3D2B]">{ch.label}</span>,
        },
        {
            key: 'orders',
            header: t('analytics.colOrders'),
            align: 'right',
            render: (ch) => <span className="font-mono text-[12.5px] tabular-nums">{ch.orders_count}</span>,
        },
        {
            key: 'gross',
            header: t('analytics.colGross'),
            align: 'right',
            render: (ch) => <span className="font-mono text-[12.5px] tabular-nums">{formatRp(ch.gross_idr)}</span>,
        },
        {
            key: 'fees',
            header: t('analytics.colAdminAds'),
            align: 'right',
            render: (ch) => (
                <span className="font-mono text-[12.5px] tabular-nums">
                    {formatRp(ch.fees_idr + ch.affiliate_fee_idr + ch.ad_cost_idr)}
                </span>
            ),
        },
        {
            key: 'hpp',
            header: t('approvals.colCogsPack'),
            align: 'right',
            render: (ch) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(ch.cogs_and_packaging_idr)}</span>
            ),
        },
        {
            key: 'net',
            header: t('analytics.colNetProfit'),
            align: 'right',
            render: (ch) => (
                <StatusBadge tone={ch.net_profit_idr >= 0 ? 'ok' : 'danger'}>
                    {formatRp(ch.net_profit_idr)} ({ch.net_margin_pct.toFixed(1).replace('.', ',')}%)
                </StatusBadge>
            ),
        },
    ];

    const skuColumns: DataTableColumn<SkuProp>[] = [
        {
            key: 'sku',
            header: t('analytics.colSkuProduct'),
            render: (row) => (
                <div>
                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{row.sku_code}</p>
                    <p className="font-body text-[12px] text-[#355240]">{row.sku_name}</p>
                </div>
            ),
        },
        {
            key: 'price',
            header: t('analytics.colSellPrice'),
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(row.current_price_idr)}</span>
            ),
        },
        {
            key: 'hpp',
            header: t('approvals.colCogsPack'),
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(row.hpp_per_unit_idr)}</span>
            ),
        },
        {
            key: 'fees',
            header: t('analytics.colFeesCod'),
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">
                    {formatRp(row.channel_fee_per_unit_idr + row.cod_reserve_per_unit_idr)}
                </span>
            ),
        },
        {
            key: 'profit',
            header: t('analytics.colProfitUnit'),
            align: 'right',
            render: (row) => (
                <span
                    className={`font-mono text-[12.5px] font-semibold tabular-nums ${
                        row.net_margin_pct >= 0 ? 'text-[#15473E]' : 'text-[#7A1F1A]'
                    }`}
                >
                    {formatRp(row.net_profit_per_unit_idr)} ({row.net_margin_pct.toFixed(1).replace('.', ',')}%)
                </span>
            ),
        },
        {
            key: 'zone',
            header: t('adminUi.colStatus'),
            render: (row) => {
                const meta = skuZoneMeta(row.classification, t);
                return (
                    <StatusBadge tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'market',
            header: t('analytics.colMarket'),
            align: 'right',
            render: (row) => (
                <button
                    type="button"
                    disabled={marketLoading}
                    onClick={() => handleQuickMarketCheck(row)}
                    className="credix-btn px-3 h-[34px] text-[12px] whitespace-nowrap"
                >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        travel_explore
                    </span>
                    <span>{t('analytics.checkMarketBtn')}</span>
                    {!marketAccess.canAct && <PlanTierBadge tier={marketAccess.requiredTier} />}
                </button>
            ),
        },
    ];

    const codColumns: DataTableColumn<CodRiskReviewProp>[] = [
        {
            key: 'order',
            header: t('analytics.colOrderBuyer'),
            render: (item) => (
                <div>
                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{item.orderCode}</p>
                    <p className="font-body text-[12px] text-[#355240]">
                        {item.buyerName} · {item.skuCode} x{item.quantity}
                    </p>
                </div>
            ),
        },
        {
            key: 'region',
            header: t('analytics.colRegion'),
            render: (item) => (
                <span className="font-body text-[13px] text-[#1F3D2B]">
                    {item.shippingRegion} ({item.regionRtsPct.toFixed(1).replace('.', ',')}%)
                </span>
            ),
        },
        {
            key: 'total',
            header: t('analytics.colCodTotal'),
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{formatRp(item.codTotalIdr)}</span>
            ),
        },
        {
            key: 'risk',
            header: t('analytics.colRisk'),
            render: (item) => (
                <StatusBadge
                    tone={item.riskLevel === 'high' ? 'danger' : item.riskLevel === 'medium' ? 'warn' : 'ok'}
                    icon="shield"
                >
                    {item.riskLevel === 'high'
                        ? t('analytics.riskHigh')
                        : item.riskLevel === 'medium'
                          ? t('analytics.riskMedium')
                          : t('analytics.riskLow')}
                </StatusBadge>
            ),
        },
        {
            key: 'status',
            header: t('adminUi.colStatus'),
            render: (item) => {
                const st = COD_STATUS_MAP[item.status];
                return <StatusBadge tone={st?.tone ?? 'neutral'}>{st ? t(st.labelKey) : item.status}</StatusBadge>;
            },
        },
        {
            key: 'action',
            header: t('adminUi.colActions'),
            align: 'right',
            render: (item) => (
                <button
                    type="button"
                    onClick={() => setSelectedCodReview(item)}
                    className="credix-btn-solid px-3.5 h-[34px] text-[12px]"
                >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        chat
                    </span>
                    <span>{t('analytics.waActionBtn')}</span>
                </button>
            ),
        },
    ];

    const expenseColumns: DataTableColumn<OperatingExpenseProp>[] = [
        {
            key: 'title',
            header: t('approvals.colExpense'),
            render: (exp) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{exp.title}</p>
                    <p className="font-mono text-[11.5px] text-[#355240]">
                        {exp.periodMonth} · {exp.category}
                    </p>
                </div>
            ),
        },
        {
            key: 'amount',
            header: t('approvals.colAmount'),
            align: 'right',
            render: (exp) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{exp.amountFormatted}</span>
            ),
        },
        {
            key: 'status',
            header: t('adminUi.colStatus'),
            align: 'right',
            render: (exp) =>
                exp.status === 'pending' && isOwner ? (
                    <div className="inline-flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={busyKey === `exp-${exp.id}`}
                            onClick={() => decideExpenseInline(exp.id, 'approve')}
                            className="credix-btn-solid px-3 h-[32px] text-[11.5px]"
                        >
                            {t('approvals.approveBtn')}
                        </button>
                        <button
                            type="button"
                            disabled={busyKey === `exp-${exp.id}`}
                            onClick={() => decideExpenseInline(exp.id, 'reject')}
                            className="credix-btn px-2.5 h-[32px] text-[11.5px]"
                        >
                            {t('approvals.rejectBtn')}
                        </button>
                    </div>
                ) : (
                    <StatusBadge
                        tone={exp.status === 'approved' ? 'ok' : exp.status === 'rejected' ? 'danger' : 'warn'}
                    >
                        {exp.status === 'approved'
                            ? t('approvals.statusApproved')
                            : exp.status === 'rejected'
                              ? t('approvals.statusRejected')
                              : t('analytics.statusPending')}
                    </StatusBadge>
                ),
        },
    ];

    const promoColumns: DataTableColumn<PromoProposalProp>[] = [
        {
            key: 'bundle',
            header: t('analytics.colBundle'),
            render: (p) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{p.bundleName}</p>
                    <p className="font-mono text-[11px] uppercase text-[#4A551F]">{p.platform}</p>
                </div>
            ),
        },
        {
            key: 'price',
            header: t('analytics.colPrice'),
            align: 'right',
            render: (p) => <span className="font-mono text-[12.5px] tabular-nums">{formatRp(p.bundlePriceIdr)}</span>,
        },
        {
            key: 'profit',
            header: t('analytics.colProfit'),
            align: 'right',
            render: (p) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">
                    {formatRp(p.netProfitIdr)} ({p.netMarginPct.toFixed(1).replace('.', ',')}%)
                </span>
            ),
        },
        {
            key: 'status',
            header: t('adminUi.colStatus'),
            align: 'right',
            render: (p) => (
                <StatusBadge tone={p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'danger' : 'warn'}>
                    {p.status === 'approved'
                        ? t('approvals.statusApproved')
                        : p.status === 'rejected'
                          ? t('approvals.statusRejected')
                          : t('analytics.statusPending')}
                </StatusBadge>
            ),
        },
    ];

    const listingColumns: DataTableColumn<MarketListingProp>[] = [
        {
            key: 'title',
            header: t('approvals.colProduct'),
            render: (item) => <span className="font-body text-[12.5px] text-[#1F3D2B]">{item.title}</span>,
        },
        {
            key: 'source',
            header: t('analytics.colSource'),
            render: (item) => <span className="font-body text-[12px] text-[#355240]">{item.source}</span>,
        },
        {
            key: 'price',
            header: t('analytics.colPrice'),
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{formatRp(item.price_idr)}</span>
            ),
        },
        {
            key: 'link',
            header: t('analytics.colLink'),
            align: 'right',
            render: (item) =>
                item.link && item.link.startsWith('https://') ? (
                    <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                    >
                        {t('analytics.openBtn')}
                    </a>
                ) : (
                    <span className="text-[12px] text-[#355240]/60">-</span>
                ),
        },
    ];

    // Live calculation inside bundling modal
    const p1 = skus.find((s) => s.sku_code === promoForm.data.primary_sku);
    const p2 = skus.find((s) => s.sku_code === promoForm.data.secondary_sku);
    const bundleNormalTotal =
        (p1?.current_price_idr ?? 0) * promoForm.data.primary_qty +
        (p2 && promoForm.data.secondary_qty > 0 ? p2.current_price_idr * promoForm.data.secondary_qty : 0);
    const bundleCogsTotal =
        (p1?.hpp_per_unit_idr ?? 0) * promoForm.data.primary_qty +
        (p2 && promoForm.data.secondary_qty > 0 ? p2.hpp_per_unit_idr * promoForm.data.secondary_qty : 0);
    const bundleEstFee = Math.round(promoForm.data.bundle_price_idr * (promoForm.data.fee_pct / 100));
    const bundleEstNet =
        promoForm.data.bundle_price_idr - bundleEstFee - promoForm.data.campaign_subsidy_idr - bundleCogsTotal;
    const bundleEstMarginPct =
        promoForm.data.bundle_price_idr > 0 ? (bundleEstNet / promoForm.data.bundle_price_idr) * 100 : 0;

    return (
        <AppShell activeNav="analytics" breadcrumb={t('analytics.breadcrumb')}>
            <PageHeader
                icon="analytics"
                title={t('analytics.title')}
                accent={t('analytics.accent')}
                subtitle={t('analytics.subtitle')}
                actions={
                    <button
                        type="button"
                        onClick={() => setMarketModalOpen(true)}
                        className="credix-btn h-[40px] px-4 text-[12.5px]"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            travel_explore
                        </span>
                        <span>{t('analytics.checkMarketPriceBtn')}</span>
                        {!marketAccess.canAct && <PlanTierBadge tier={marketAccess.requiredTier} />}
                    </button>
                }
            />

            {tariffAlerts.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {tariffAlerts.map((alert) => (
                        <Link
                            key={alert.platform}
                            href="/approvals"
                            className="rounded-full bg-[#F7EEDB] border border-[#855718]/25 px-4 py-2 inline-flex items-center gap-2 font-body text-[12.5px] font-semibold text-[#613E0E] hover:bg-[#EFE0C1] transition-colors"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                trending_up
                            </span>
                            <span>{translateBackendText(alert.message, t)}</span>
                            <span className="underline">{t('analytics.gateBLink')}</span>
                        </Link>
                    ))}
                </div>
            )}

            <IconTabs
                ariaLabel={t('analytics.tabsAria')}
                tabs={tabs}
                activeKey={activeTab}
                onChange={setActiveTab}
                idPrefix="analytics"
            />

            {/* TAB 1: SIMULASI & SKU */}
            {activeTab === 'sim' && (
                <div role="tabpanel" aria-labelledby="analytics-tab-sim" className="flex flex-col gap-5">
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        <FeatureGate featureKey="analytics.simulator" minTier="free" className="lg:col-span-5">
                            <div className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                                <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                            aria-hidden="true"
                                        >
                                            tune
                                        </span>
                                        <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                            {t('analytics.simTitle')}
                                        </h2>
                                    </div>
                                    <StatusBadge tone="neutral">PPh 22: {pph22Pct}%</StatusBadge>
                                </div>

                                <div>
                                    <label htmlFor="sim-sku-select" className="sr-only">
                                        {t('analytics.selectSkuAria')}
                                    </label>
                                    <select
                                        id="sim-sku-select"
                                        value={selectedSkuCode}
                                        onChange={(e) => setSelectedSkuCode(e.target.value)}
                                        className="w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                                    >
                                        {skus.map((sku) => (
                                            <option key={sku.sku_code} value={sku.sku_code}>
                                                {sku.sku_code} ({formatRp(sku.current_price_idr)})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex flex-col gap-2.5">
                                    <SpringSlider
                                        id="sim-promo"
                                        label={t('analytics.sliderPromo')}
                                        value={promo}
                                        min={0}
                                        max={25}
                                        displayValue={`${promo}%`}
                                        onChange={setPromo}
                                    />
                                    <SpringSlider
                                        id="sim-admin"
                                        label={t('analytics.sliderAdmin')}
                                        value={admin}
                                        min={4}
                                        max={16}
                                        step={0.5}
                                        displayValue={`${String(admin).replace('.', ',')}%`}
                                        onChange={setAdmin}
                                    />
                                    <SpringSlider
                                        id="sim-affiliate"
                                        label={t('analytics.sliderAffiliate')}
                                        value={affiliate}
                                        min={0}
                                        max={20}
                                        displayValue={`${affiliate}%`}
                                        onChange={setAffiliate}
                                    />
                                    <SpringSlider
                                        id="sim-cod"
                                        label={t('analytics.sliderCodReturn')}
                                        value={codReturnPct}
                                        min={0}
                                        max={30}
                                        displayValue={`${codReturnPct}%`}
                                        onChange={setCodReturnPct}
                                    />
                                    <SpringSlider
                                        id="sim-ongkir"
                                        label={t('analytics.sliderShipping')}
                                        value={ongkir}
                                        min={0}
                                        max={15000}
                                        step={1000}
                                        displayValue={formatRp(ongkir)}
                                        onChange={setOngkir}
                                    />
                                </div>

                                <div className="rounded-[18px] bg-[#1F3D2B] p-4 text-[#FAF8F3] flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <span className="font-label text-[11px] uppercase tracking-wider text-[#ACBD5E]">
                                                {t('analytics.netProfitUnitLabel')}
                                            </span>
                                            <p className="font-mono text-[22px] font-bold text-white tabular-nums">
                                                {formatRp(animatedNet)}
                                            </p>
                                        </div>
                                        <StatusBadge
                                            tone={marginNum < 0 ? 'danger' : marginNum < 5 ? 'warn' : 'accent'}
                                        >
                                            {pct}%
                                        </StatusBadge>
                                    </div>
                                    <div className="flex items-center justify-between pt-2 border-t border-[#E8DCC4]/15 font-mono text-[12px] text-[#E8DCC4]">
                                        <span>{t('analytics.breakEvenLabel')}</span>
                                        <span className="font-bold text-white">{formatRp(animatedBreakEven)}</span>
                                    </div>
                                </div>
                            </div>
                        </FeatureGate>

                        <FeatureGate
                            featureKey="analytics.channel_pnl"
                            minTier="free"
                            className="lg:col-span-7 flex flex-col gap-4"
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <StatCard
                                    tone="sand"
                                    icon="storefront"
                                    label={t('analytics.statMarketplaceProfit')}
                                    value={formatRp(marketplaceNetTotal)}
                                    hint={t('analytics.activeChannelsHint', { count: channelPnl.length })}
                                />
                                <StatCard
                                    tone="sand"
                                    icon="receipt_long"
                                    label={t('analytics.statOutsideExpenses')}
                                    value={`-${formatRp(approvedExpensesTotalIdr)}`}
                                    hint={
                                        pendingExpensesTotalIdr > 0
                                            ? t('analytics.pendingExpenseHint', {
                                                  amount: formatRp(pendingExpensesTotalIdr),
                                              })
                                            : t('analytics.allRecordedHint')
                                    }
                                />
                                <StatCard
                                    tone="hero"
                                    icon="account_balance_wallet"
                                    label={t('analytics.statFinalStoreNet')}
                                    value={formatRp(finalStoreNet)}
                                    hint={t('analytics.afterExpensesHint')}
                                />
                            </div>

                            <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-3">
                                <div className="flex items-center gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                    <span
                                        className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        bar_chart
                                    </span>
                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        {t('analytics.channelPnlTitle')}
                                    </h2>
                                </div>
                                <DataTable
                                    caption={t('analytics.channelPnlCaption')}
                                    columns={channelColumns}
                                    rows={channelPnl}
                                    rowKey={(ch) => ch.platform}
                                    emptyIcon="bar_chart"
                                    emptyTitle={t('analytics.channelPnlEmpty')}
                                />
                            </section>
                        </FeatureGate>
                    </section>

                    <FeatureGate featureKey="analytics.sku_economics" minTier="free">
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        inventory
                                    </span>
                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        {t('analytics.skuEconTitle')}
                                    </h2>
                                </div>
                                <StatusBadge tone="accent">{skus.length} SKU</StatusBadge>
                            </div>
                            <DataTable
                                caption={t('analytics.skuEconCaption')}
                                columns={skuColumns}
                                rows={skus}
                                rowKey={(row) => row.sku_code}
                                pageSize={6}
                                itemLabel="SKU"
                                emptyIcon="inventory"
                                emptyTitle={t('analytics.skuEconEmpty')}
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* TAB 2: WILAYAH & SARING COD */}
            {activeTab === 'cod' && (
                <div role="tabpanel" aria-labelledby="analytics-tab-cod" className="flex flex-col gap-5">
                    <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex items-center gap-2">
                                <span
                                    className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    map
                                </span>
                                <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                    {t('analytics.codMapTitle')}
                                </h2>
                            </div>
                            <StatusBadge tone={urgentZones > 0 ? 'danger' : 'ok'} icon="warning">
                                {t('analytics.redZonesCount', { count: urgentZones })}
                            </StatusBadge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {codHeatmap.map((item) => {
                                const action = shortCodAction(item.tone, t);
                                return (
                                    <div
                                        key={item.province}
                                        className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col gap-2.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="material-symbols-outlined text-[18px] text-[#4A551F] shrink-0"
                                                    aria-hidden="true"
                                                >
                                                    location_on
                                                </span>
                                                <span className="font-title text-[14.5px] font-semibold text-[#1F3D2B] truncate">
                                                    {item.province}
                                                </span>
                                            </div>
                                            <StatusBadge tone={action.badgeTone}>
                                                {item.rts_rate_pct.toFixed(1).replace('.', ',')}%
                                            </StatusBadge>
                                        </div>

                                        <p className="font-mono text-[12px] text-[#355240] tabular-nums">
                                            {t('analytics.codCardStat', {
                                                returned: item.returned_orders,
                                                total: item.total_cod_orders,
                                                loss: formatRp(item.loss_idr),
                                            })}
                                        </p>

                                        <StatusBadge tone={action.badgeTone} icon={action.icon} className="w-fit">
                                            {action.label}
                                        </StatusBadge>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <FeatureGate
                        featureKey="analytics.cod_screening"
                        permission="cod.screen"
                        minTier="plus"
                        title={t('analytics.codGateTitle')}
                    >
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        verified_user
                                    </span>
                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        {t('analytics.codQueueTitle')}
                                    </h2>
                                </div>

                                {canScreenCod && (
                                    <button
                                        type="button"
                                        onClick={() => setCodCreateModalOpen(true)}
                                        className="credix-btn-purple h-[38px] px-4 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            add
                                        </span>
                                        <span>{t('analytics.screenCodBtn')}</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption={t('analytics.codQueueCaption')}
                                columns={codColumns}
                                rows={codRiskReviews}
                                rowKey={(item) => item.id}
                                pageSize={6}
                                itemLabel={t('analytics.codItemLabel')}
                                emptyIcon="local_shipping"
                                emptyTitle={t('analytics.codQueueEmpty')}
                                emptyAction={
                                    canScreenCod ? (
                                        <button
                                            type="button"
                                            onClick={() => setCodCreateModalOpen(true)}
                                            className="credix-btn-solid h-[38px] px-4 text-[12.5px]"
                                        >
                                            {t('analytics.screenFirstBtn')}
                                        </button>
                                    ) : undefined
                                }
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* TAB 3: BIAYA LUAR & BUNDLING */}
            {activeTab === 'ops' && (
                <div
                    role="tabpanel"
                    aria-labelledby="analytics-tab-ops"
                    className="grid grid-cols-1 lg:grid-cols-2 gap-5"
                >
                    <FeatureGate
                        featureKey="analytics.expenses"
                        permission="ops.manage"
                        minTier="plus"
                        title={t('analytics.expensesGateTitle')}
                    >
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4 h-full">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        receipt_long
                                    </span>
                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        {t('analytics.outsideExpensesTitle')}
                                    </h2>
                                </div>
                                {canManageFin && (
                                    <button
                                        type="button"
                                        onClick={() => setExpenseModalOpen(true)}
                                        className="credix-btn-purple h-[36px] px-3.5 text-[12px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            document_scanner
                                        </span>
                                        <span>{t('analytics.logScanReceiptBtn')}</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption={t('analytics.outsideExpensesCaption')}
                                columns={expenseColumns}
                                rows={operatingExpenses}
                                rowKey={(exp) => exp.id}
                                pageSize={5}
                                itemLabel={t('approvals.expenseItemLabel')}
                                emptyIcon="receipt_long"
                                emptyTitle={t('analytics.outsideExpensesEmpty')}
                            />
                        </section>
                    </FeatureGate>

                    <FeatureGate
                        featureKey="analytics.bundling"
                        permission="ops.manage"
                        minTier="plus"
                        title={t('analytics.bundlingGateTitle')}
                    >
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4 h-full">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        redeem
                                    </span>
                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        {t('analytics.bundlingTitle')}
                                    </h2>
                                </div>
                                {canManageFin && (
                                    <button
                                        type="button"
                                        onClick={() => setPromoModalOpen(true)}
                                        className="credix-btn-purple h-[36px] px-3.5 text-[12px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            add
                                        </span>
                                        <span>{t('analytics.createBundleBtn')}</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption={t('analytics.bundlingCaption')}
                                columns={promoColumns}
                                rows={promoProposals}
                                rowKey={(p) => p.id}
                                pageSize={5}
                                itemLabel={t('analytics.bundleItemLabel')}
                                emptyIcon="redeem"
                                emptyTitle={t('analytics.bundlingEmpty')}
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* Modal: Pembanding Harga Pasar */}
            <Modal
                open={marketModalOpen}
                onClose={() => setMarketModalOpen(false)}
                icon="travel_explore"
                title={t('analytics.marketModalTitle')}
                subtitle={serpapiConfigured ? t('analytics.marketSerpActive') : t('analytics.marketSerpUnset')}
                size="lg"
            >
                <FeatureGate
                    featureKey="analytics.market_price"
                    permission="market.price"
                    minTier="pro"
                    title={t('analytics.marketGateTitle')}
                >
                    <div className="flex flex-col gap-4">
                        <form onSubmit={handleMarketFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
                            <label htmlFor="market-query-input" className="sr-only">
                                {t('analytics.marketQueryAria')}
                            </label>
                            <input
                                id="market-query-input"
                                type="text"
                                maxLength={120}
                                value={marketQuery}
                                onChange={(e) => {
                                    setMarketQuery(e.target.value);
                                    if (marketSkuRef && e.target.value.trim() !== marketSkuRef.sku_name) {
                                        setMarketSkuRef(null);
                                    }
                                }}
                                placeholder={t('analytics.marketQueryPlaceholder')}
                                className="flex-1 h-[42px] rounded-[12px] border border-[#1F3D2B]/20 bg-white px-3.5 text-[13.5px] text-[#1F3D2B]"
                            />
                            <button
                                type="submit"
                                disabled={marketLoading}
                                className="credix-btn-solid h-[42px] px-5 text-[13px] shrink-0"
                            >
                                {marketLoading ? t('analytics.searchingBtn') : t('analytics.searchPriceBtn')}
                            </button>
                        </form>

                        {marketError && (
                            <div
                                role="alert"
                                className="rounded-[12px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-3.5 py-2.5 text-[12.5px] text-[#7A1F1A]"
                            >
                                {marketError}
                            </div>
                        )}

                        {marketReport && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#355240]">
                                    <span>{translateBackendText(marketReport.message, t)}</span>
                                    {marketReport.cache_hit && (
                                        <StatusBadge tone="accent">{t('analytics.cache24h')}</StatusBadge>
                                    )}
                                </div>

                                {marketReport.summary && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                            <p className="font-label text-[11px] text-[#355240]">
                                                {t('analytics.priceLowest')}
                                            </p>
                                            <p className="font-mono text-[15px] font-bold text-[#1F3D2B] mt-0.5">
                                                {formatRp(marketReport.summary.min_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] p-3">
                                            <p className="font-label text-[11px] text-[#ACBD5E]">
                                                {t('analytics.priceMedian')}
                                            </p>
                                            <p className="font-mono text-[15px] font-bold text-white mt-0.5">
                                                {formatRp(marketReport.summary.median_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                            <p className="font-label text-[11px] text-[#355240]">
                                                {t('analytics.priceHighest')}
                                            </p>
                                            <p className="font-mono text-[15px] font-bold text-[#1F3D2B] mt-0.5">
                                                {formatRp(marketReport.summary.max_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 flex flex-col justify-between">
                                            <p className="font-label text-[11px] text-[#355240]">
                                                {t('analytics.skuPosition')}
                                            </p>
                                            {(() => {
                                                const cur = marketPositionLabel(marketReport.current_position, t);
                                                return cur ? (
                                                    <StatusBadge tone={cur.tone} className="w-fit mt-1">
                                                        {cur.text}
                                                    </StatusBadge>
                                                ) : (
                                                    <span className="font-mono text-[13px] font-semibold">
                                                        {formatRp(marketReport.summary.avg_price_idr)}
                                                    </span>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                )}

                                {marketReport.listings.length > 0 && (
                                    <DataTable
                                        caption={t('analytics.listingsCaption')}
                                        columns={listingColumns}
                                        rows={marketReport.listings}
                                        rowKey={(item, idx) => `${item.source}-${idx}`}
                                        pageSize={5}
                                        itemLabel={t('analytics.productItemLabel')}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                </FeatureGate>
            </Modal>

            {/* Modal: Create COD Risk Review */}
            <Modal
                open={codCreateModalOpen}
                onClose={() => setCodCreateModalOpen(false)}
                icon="local_shipping"
                title={t('analytics.codCreateTitle')}
                subtitle={t('analytics.codCreateSub')}
                size="md"
            >
                <form onSubmit={submitCodReview} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="cod-order" className="font-label text-[12px] text-[#355240]">
                                {t('billing.colOrderNo')}
                            </label>
                            <input
                                id="cod-order"
                                type="text"
                                required
                                value={codForm.data.order_code}
                                onChange={(e) => codForm.setData('order_code', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="cod-buyer" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.buyerNameLabel')}
                            </label>
                            <input
                                id="cod-buyer"
                                type="text"
                                required
                                value={codForm.data.buyer_name}
                                onChange={(e) => codForm.setData('buyer_name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="cod-phone" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.waNumberLabel')}
                            </label>
                            <input
                                id="cod-phone"
                                type="text"
                                placeholder="0812..."
                                value={codForm.data.buyer_phone}
                                onChange={(e) => codForm.setData('buyer_phone', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="cod-region" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.destProvinceLabel')}
                            </label>
                            <input
                                id="cod-region"
                                type="text"
                                required
                                value={codForm.data.shipping_region}
                                onChange={(e) => codForm.setData('shipping_region', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1 sm:col-span-2">
                            <label htmlFor="cod-total" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.codAmountLabel')}
                            </label>
                            <input
                                id="cod-total"
                                type="number"
                                min={1000}
                                step={1}
                                value={codForm.data.cod_total_idr}
                                onChange={(e) => codForm.setData('cod_total_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[13px] tabular-nums"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setCodCreateModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={codForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {codForm.processing ? t('analytics.screeningBtn') : t('analytics.screenRiskBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: COD WhatsApp Draft & Decision */}
            <Modal
                open={Boolean(selectedCodReview)}
                onClose={() => setSelectedCodReview(null)}
                icon="chat"
                title={selectedCodReview ? t('analytics.waModalTitle', { code: selectedCodReview.orderCode }) : ''}
                subtitle={
                    selectedCodReview
                        ? `${selectedCodReview.buyerName} · ${selectedCodReview.shippingRegion} · ${formatRp(selectedCodReview.codTotalIdr)}`
                        : undefined
                }
                size="md"
            >
                {selectedCodReview && (
                    <div className="flex flex-col gap-4">
                        <p className="font-body text-[13px] text-[#355240]">
                            {translateBackendText(selectedCodReview.riskReason, t)}
                        </p>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/14 p-3.5 font-body text-[13px] text-[#1F3D2B]">
                            {selectedCodReview.whatsappDraft}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    void handleCopyWaDraft(selectedCodReview.id, selectedCodReview.whatsappDraft)
                                }
                                className="credix-btn h-[38px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    content_copy
                                </span>
                                <span>
                                    {copiedReviewId === selectedCodReview.id
                                        ? t('security.copied')
                                        : t('analytics.copyMessageBtn')}
                                </span>
                            </button>
                            {selectedCodReview.buyerPhone &&
                                selectedCodReview.buyerPhone.replace(/\D/g, '').length >= 8 && (
                                    <a
                                        href={`https://wa.me/${selectedCodReview.buyerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(selectedCodReview.whatsappDraft)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="credix-btn-solid h-[38px] px-4 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            open_in_new
                                        </span>
                                        <span>{t('analytics.openWaBtn')}</span>
                                    </a>
                                )}
                        </div>
                        {canScreenCod && selectedCodReview.status === 'pending' && (
                            <div className="pt-3 border-t border-[#1F3D2B]/12 flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    disabled={busyKey === `cod-${selectedCodReview.id}`}
                                    onClick={() => decideCodReview(selectedCodReview.id, 'wa_confirmed')}
                                    className="credix-btn-purple h-[38px] px-4 text-[12.5px]"
                                >
                                    {t('analytics.codWaConfirmed')}
                                </button>
                                <button
                                    type="button"
                                    disabled={busyKey === `cod-${selectedCodReview.id}`}
                                    onClick={() => decideCodReview(selectedCodReview.id, 'converted_non_cod')}
                                    className="credix-btn h-[38px] px-4 text-[12.5px]"
                                >
                                    {t('analytics.codConverted')}
                                </button>
                                <button
                                    type="button"
                                    disabled={busyKey === `cod-${selectedCodReview.id}`}
                                    onClick={() => decideCodReview(selectedCodReview.id, 'canceled')}
                                    className="rounded-full border border-[#9B2C26]/35 bg-[#F7E4E2] px-4 h-[38px] font-label text-[12.5px] font-semibold text-[#7A1F1A]"
                                >
                                    {t('analytics.cancelShipmentBtn')}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Modal: Add Operating Expense + OCR */}
            <Modal
                open={expenseModalOpen}
                onClose={() => setExpenseModalOpen(false)}
                icon="document_scanner"
                title={t('analytics.expenseModalTitle')}
                subtitle={t('analytics.expenseModalSub')}
                size="md"
            >
                <form onSubmit={submitExpense} className="flex flex-col gap-3.5">
                    <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 flex flex-col gap-2">
                        <label htmlFor="exp-receipt" className="font-label text-[12px] text-[#355240]">
                            {t('analytics.receiptFileLabel')}
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                ref={receiptRef}
                                id="exp-receipt"
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                    expenseForm.setData('receipt', e.target.files?.[0] ?? null);
                                    setReceiptOcrError(null);
                                }}
                                className="flex-1 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/14 px-2.5 py-1.5 font-mono text-[11.5px]"
                            />
                            <button
                                type="button"
                                disabled={!expenseForm.data.receipt || !ocrAccess.canAct || Boolean(receiptOcrStage)}
                                onClick={handleScanReceiptOcr}
                                className="credix-btn px-3.5 h-[38px] text-[12px] shrink-0 disabled:opacity-55"
                            >
                                <span>{receiptOcrStage ? receiptOcrStage : t('analytics.scanOcrBtn')}</span>
                                {!ocrAccess.canAct && <PlanTierBadge tier={ocrAccess.requiredTier} />}
                            </button>
                        </div>
                        {receiptOcrError && (
                            <p role="alert" className="font-body text-[12px] text-[#7A1F1A]">
                                {receiptOcrError}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-title" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.expenseNameLabel')}
                            </label>
                            <input
                                id="exp-title"
                                type="text"
                                required
                                value={expenseForm.data.title}
                                onChange={(e) => expenseForm.setData('title', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-cat" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.categoryLabel')}
                            </label>
                            <select
                                id="exp-cat"
                                value={expenseForm.data.category}
                                onChange={(e) => expenseForm.setData('category', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                            >
                                <option value="packaging">{t('analytics.catPackaging')}</option>
                                <option value="payroll">{t('analytics.catPayroll')}</option>
                                <option value="external_ads">{t('analytics.catExternalAds')}</option>
                                <option value="utilities">{t('analytics.catUtilities')}</option>
                                <option value="other">{t('analytics.catOther')}</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-vendor" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.vendorLabel')}
                            </label>
                            <input
                                id="exp-vendor"
                                type="text"
                                placeholder={t('analytics.vendorPlaceholder')}
                                value={expenseForm.data.vendor_name}
                                onChange={(e) => expenseForm.setData('vendor_name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-amount" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.amountIdrLabel')}
                            </label>
                            <input
                                id="exp-amount"
                                type="number"
                                min={1}
                                step={1}
                                required
                                value={expenseForm.data.amount_idr}
                                onChange={(e) => expenseForm.setData('amount_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[13px] tabular-nums"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setExpenseModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={expenseForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {expenseForm.processing
                                ? t('security.saving')
                                : isOwner
                                  ? t('analytics.saveExpenseBtn')
                                  : t('analytics.submitToOwnerBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Create Promo Bundle */}
            <Modal
                open={promoModalOpen}
                onClose={() => setPromoModalOpen(false)}
                icon="redeem"
                title={t('analytics.promoModalTitle')}
                subtitle={t('analytics.promoModalSub')}
                size="md"
            >
                <form onSubmit={submitPromoProposal} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-name" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.bundleNameLabel')}
                            </label>
                            <input
                                id="prm-name"
                                type="text"
                                required
                                value={promoForm.data.bundle_name}
                                onChange={(e) => promoForm.setData('bundle_name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-plat" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.colChannel')}
                            </label>
                            <select
                                id="prm-plat"
                                value={promoForm.data.platform}
                                onChange={(e) => promoForm.setData('platform', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                            >
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-sku1" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.primarySkuLabel')}
                            </label>
                            <select
                                id="prm-sku1"
                                value={promoForm.data.primary_sku}
                                onChange={(e) => promoForm.setData('primary_sku', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[12.5px]"
                            >
                                {skus.map((s) => (
                                    <option key={s.sku_code} value={s.sku_code}>
                                        {s.sku_code}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-sku2" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.secondarySkuLabel')}
                            </label>
                            <select
                                id="prm-sku2"
                                value={promoForm.data.secondary_sku}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    promoForm.setData((prev) => ({
                                        ...prev,
                                        secondary_sku: v,
                                        secondary_qty: v ? Math.max(1, prev.secondary_qty) : 0,
                                    }));
                                }}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[12.5px]"
                            >
                                <option value="">{t('analytics.noSecondarySku')}</option>
                                {skus.map((s) => (
                                    <option key={s.sku_code} value={s.sku_code}>
                                        {s.sku_code}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-price" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.bundlePriceIdrLabel')}
                            </label>
                            <input
                                id="prm-price"
                                type="number"
                                min={1000}
                                step={1}
                                value={promoForm.data.bundle_price_idr}
                                onChange={(e) => promoForm.setData('bundle_price_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[13px] tabular-nums"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-fee" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.commissionFeePctLabel')}
                            </label>
                            <input
                                id="prm-fee"
                                type="number"
                                min={0}
                                max={45}
                                step={0.5}
                                value={promoForm.data.fee_pct}
                                onChange={(e) => promoForm.setData('fee_pct', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[13px] tabular-nums"
                            />
                        </div>
                    </div>

                    <div className="rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] p-3.5 flex items-center justify-between gap-2">
                        <div>
                            <p className="font-mono text-[11.5px] text-[#E8DCC4]">
                                {t('analytics.bundleCalcLine', {
                                    normal: formatRp(bundleNormalTotal),
                                    cogs: formatRp(bundleCogsTotal),
                                })}
                            </p>
                            <p className="font-mono text-[15px] font-bold text-white tabular-nums mt-0.5">
                                {t('analytics.bundleProfitLine', { profit: formatRp(bundleEstNet) })}
                            </p>
                        </div>
                        <StatusBadge tone={bundleEstMarginPct < 5 ? 'danger' : 'accent'}>
                            {bundleEstMarginPct.toFixed(1).replace('.', ',')}%
                        </StatusBadge>
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                        <button
                            type="button"
                            onClick={() => setPromoModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={promoForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {promoForm.processing ? t('analytics.submittingBtn') : t('analytics.submitApprovalBtn')}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppShell>
    );
}
