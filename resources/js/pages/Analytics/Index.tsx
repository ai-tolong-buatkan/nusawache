import { Link, router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FeatureGate, useFeatureAccess } from '../../components/FeatureGate';
import { IconTabs, type IconTabItem } from '../../components/IconTabs';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { SpringSlider, useSpringValue } from '../../components/SpringSlider';
import { StatCard } from '../../components/StatCard';
import { PlanTierBadge, StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { usePrefersReducedMotion } from '../../hooks/useScrollMotion';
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

function shortCodAction(tone: CodRegionProp['tone']): { label: string; icon: string; badgeTone: BadgeTone } {
    if (tone === 'urgent') {
        return { label: 'Batasi COD >250rb', icon: 'block', badgeTone: 'danger' };
    }
    if (tone === 'warning') {
        return { label: 'Konfirmasi WA', icon: 'chat', badgeTone: 'warn' };
    }
    return { label: 'COD Aman', icon: 'check_circle', badgeTone: 'ok' };
}

function skuZoneMeta(classification: string): { label: string; tone: BadgeTone; icon: string } {
    if (classification === 'bleeding') {
        return { label: 'Rugi', tone: 'danger', icon: 'trending_down' };
    }
    if (classification === 'thin') {
        return { label: 'Tipis', tone: 'warn', icon: 'warning' };
    }
    return { label: 'Sehat', tone: 'ok', icon: 'check_circle' };
}

function marketPositionLabel(pos?: 'below_market' | 'competitive' | 'above_market' | null): {
    text: string;
    tone: BadgeTone;
} | null {
    if (pos === 'below_market') {
        return { text: 'Di bawah pasar', tone: 'ok' };
    }
    if (pos === 'competitive') {
        return { text: 'Kompetitif', tone: 'accent' };
    }
    if (pos === 'above_market') {
        return { text: 'Di atas pasar', tone: 'danger' };
    }
    return null;
}

const COD_STATUS_MAP: Record<string, { label: string; tone: BadgeTone }> = {
    pending: { label: 'Menunggu WA', tone: 'warn' },
    wa_confirmed: { label: 'WA Konfirmasi', tone: 'ok' },
    ship_approved: { label: 'Siap Kirim', tone: 'ok' },
    converted_non_cod: { label: 'Ubah Non-COD', tone: 'accent' },
    canceled: { label: 'Dibatalkan', tone: 'danger' },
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
        title: 'Pembelian Kardus & Lakban Gudang',
        vendor_name: '',
        amount_idr: 450_000,
        ocr_extracted_json: '',
        receipt: null,
    });

    const defaultBundleNormal = (skus[0]?.current_price_idr ?? 129_000) + (skus[1]?.current_price_idr ?? 0);
    const defaultBundlePrice = Math.max(1_000, Math.round((defaultBundleNormal * 0.92) / 1_000) * 1_000);

    const promoForm = useForm({
        bundle_name: 'Paket Hemat Gajian 2 Pcs',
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
            <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-6 sm:p-8 flex flex-col gap-4 max-w-[700px]">
                    <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-[14px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                lock
                            </span>
                        </div>
                        <div>
                            <StatusBadge tone="accent" icon="inventory_2">
                                Akses Tim Gudang
                            </StatusBadge>
                            <h1 className="font-display text-[24px] font-bold text-[#1F3D2B] mt-2">
                                Margin &amp; HPP Khusus Pemilik &amp; Keuangan
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">
                                Buka Impor &amp; Vault untuk inspeksi paket retur dan foto timbangan.
                            </p>
                        </div>
                    </div>
                    <Link href="/ingest" className="credix-btn-solid w-fit">
                        Buka Impor &amp; Vault
                    </Link>
                </section>
            </AppShell>
        );
    }

    const handleScanReceiptOcr = async () => {
        if (!expenseForm.data.receipt) {
            setReceiptOcrError('Pilih foto nota terlebih dahulu.');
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
            setReceiptOcrError(err instanceof Error ? err.message : 'Gagal membaca nota.');
        } finally {
            setReceiptOcrStage(null);
        }
    };

    const runMarketCheck = async (targetQuery: string, skuObj: SkuProp | null) => {
        const clean = targetQuery.trim();
        if (clean.length < 3) {
            setMarketError('Masukkan minimal 3 karakter.');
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
                throw new Error(payload.message ?? `Permintaan gagal (HTTP ${resp.status}).`);
            }
            const data = (await resp.json()) as MarketPriceReportProp;
            setMarketReport(data);
        } catch (err) {
            setMarketReport(null);
            setMarketError(err instanceof Error ? err.message : 'Gagal memeriksa harga pasar.');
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
        { key: 'sim', label: 'Simulasi & SKU', icon: 'calculate', count: skus.length },
        {
            key: 'cod',
            label: 'Wilayah & Saring COD',
            icon: 'local_shipping',
            count: urgentZones,
            tone: urgentZones > 0 ? 'danger' : 'ok',
            locked: !codAccess.canAct,
            tierBadge: codAccess.requiredTier,
        },
        {
            key: 'ops',
            label: 'Biaya Luar & Bundling',
            icon: 'payments',
            count: operatingExpenses.length + promoProposals.length,
            locked: !opsAccess.canAct,
            tierBadge: opsAccess.requiredTier,
        },
    ];

    const channelColumns: DataTableColumn<ChannelProfitProp>[] = [
        {
            key: 'label',
            header: 'Kanal',
            render: (ch) => <span className="font-title font-semibold text-[#1F3D2B]">{ch.label}</span>,
        },
        {
            key: 'orders',
            header: 'Pesanan',
            align: 'right',
            render: (ch) => <span className="font-mono text-[12.5px] tabular-nums">{ch.orders_count}</span>,
        },
        {
            key: 'gross',
            header: 'Omzet',
            align: 'right',
            render: (ch) => <span className="font-mono text-[12.5px] tabular-nums">{formatRp(ch.gross_idr)}</span>,
        },
        {
            key: 'fees',
            header: 'Admin + Iklan',
            align: 'right',
            render: (ch) => (
                <span className="font-mono text-[12.5px] tabular-nums">
                    {formatRp(ch.fees_idr + ch.affiliate_fee_idr + ch.ad_cost_idr)}
                </span>
            ),
        },
        {
            key: 'hpp',
            header: 'HPP + Kemas',
            align: 'right',
            render: (ch) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(ch.cogs_and_packaging_idr)}</span>
            ),
        },
        {
            key: 'net',
            header: 'Laba Bersih',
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
            header: 'SKU & Produk',
            render: (row) => (
                <div>
                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{row.sku_code}</p>
                    <p className="font-body text-[12px] text-[#355240]">{row.sku_name}</p>
                </div>
            ),
        },
        {
            key: 'price',
            header: 'Harga Jual',
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(row.current_price_idr)}</span>
            ),
        },
        {
            key: 'hpp',
            header: 'HPP + Kemas',
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(row.hpp_per_unit_idr)}</span>
            ),
        },
        {
            key: 'fees',
            header: 'Potongan + COD',
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[12.5px] tabular-nums">
                    {formatRp(row.channel_fee_per_unit_idr + row.cod_reserve_per_unit_idr)}
                </span>
            ),
        },
        {
            key: 'profit',
            header: 'Laba / Unit',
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
            header: 'Status',
            render: (row) => {
                const meta = skuZoneMeta(row.classification);
                return (
                    <StatusBadge tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'market',
            header: 'Pasar',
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
                    <span>Cek Pasar</span>
                    {!marketAccess.canAct && <PlanTierBadge tier={marketAccess.requiredTier} />}
                </button>
            ),
        },
    ];

    const codColumns: DataTableColumn<CodRiskReviewProp>[] = [
        {
            key: 'order',
            header: 'Pesanan & Pembeli',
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
            header: 'Wilayah',
            render: (item) => (
                <span className="font-body text-[13px] text-[#1F3D2B]">
                    {item.shippingRegion} ({item.regionRtsPct.toFixed(1).replace('.', ',')}%)
                </span>
            ),
        },
        {
            key: 'total',
            header: 'Tagihan COD',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{formatRp(item.codTotalIdr)}</span>
            ),
        },
        {
            key: 'risk',
            header: 'Risiko',
            render: (item) => (
                <StatusBadge
                    tone={item.riskLevel === 'high' ? 'danger' : item.riskLevel === 'medium' ? 'warn' : 'ok'}
                    icon="shield"
                >
                    {item.riskLevel === 'high' ? 'Tinggi' : item.riskLevel === 'medium' ? 'Sedang' : 'Rendah'}
                </StatusBadge>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (item) => {
                const st = COD_STATUS_MAP[item.status] ?? { label: item.status, tone: 'neutral' as BadgeTone };
                return <StatusBadge tone={st.tone}>{st.label}</StatusBadge>;
            },
        },
        {
            key: 'action',
            header: 'Aksi',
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
                    <span>WA &amp; Aksi</span>
                </button>
            ),
        },
    ];

    const expenseColumns: DataTableColumn<OperatingExpenseProp>[] = [
        {
            key: 'title',
            header: 'Pengeluaran',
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
            header: 'Nominal',
            align: 'right',
            render: (exp) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{exp.amountFormatted}</span>
            ),
        },
        {
            key: 'status',
            header: 'Status',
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
                            Setujui
                        </button>
                        <button
                            type="button"
                            disabled={busyKey === `exp-${exp.id}`}
                            onClick={() => decideExpenseInline(exp.id, 'reject')}
                            className="credix-btn px-2.5 h-[32px] text-[11.5px]"
                        >
                            Tolak
                        </button>
                    </div>
                ) : (
                    <StatusBadge
                        tone={exp.status === 'approved' ? 'ok' : exp.status === 'rejected' ? 'danger' : 'warn'}
                    >
                        {exp.status === 'approved' ? 'Disetujui' : exp.status === 'rejected' ? 'Ditolak' : 'Menunggu'}
                    </StatusBadge>
                ),
        },
    ];

    const promoColumns: DataTableColumn<PromoProposalProp>[] = [
        {
            key: 'bundle',
            header: 'Paket Bundling',
            render: (p) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{p.bundleName}</p>
                    <p className="font-mono text-[11px] uppercase text-[#4A551F]">{p.platform}</p>
                </div>
            ),
        },
        {
            key: 'price',
            header: 'Harga',
            align: 'right',
            render: (p) => <span className="font-mono text-[12.5px] tabular-nums">{formatRp(p.bundlePriceIdr)}</span>,
        },
        {
            key: 'profit',
            header: 'Laba',
            align: 'right',
            render: (p) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">
                    {formatRp(p.netProfitIdr)} ({p.netMarginPct.toFixed(1).replace('.', ',')}%)
                </span>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            align: 'right',
            render: (p) => (
                <StatusBadge tone={p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'danger' : 'warn'}>
                    {p.status === 'approved' ? 'Disetujui' : p.status === 'rejected' ? 'Ditolak' : 'Menunggu'}
                </StatusBadge>
            ),
        },
    ];

    const listingColumns: DataTableColumn<MarketListingProp>[] = [
        {
            key: 'title',
            header: 'Produk',
            render: (item) => <span className="font-body text-[12.5px] text-[#1F3D2B]">{item.title}</span>,
        },
        {
            key: 'source',
            header: 'Sumber',
            render: (item) => <span className="font-body text-[12px] text-[#355240]">{item.source}</span>,
        },
        {
            key: 'price',
            header: 'Harga',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{formatRp(item.price_idr)}</span>
            ),
        },
        {
            key: 'link',
            header: 'Tautan',
            align: 'right',
            render: (item) =>
                item.link && item.link.startsWith('https://') ? (
                    <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                    >
                        Buka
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
        <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
            <PageHeader
                icon="analytics"
                title="Margin"
                accent="& Risiko COD"
                subtitle="Simulasi komisi promo, laba per kanal, dan skrining pesanan COD."
                actions={
                    <button
                        type="button"
                        onClick={() => setMarketModalOpen(true)}
                        className="credix-btn h-[40px] px-4 text-[12.5px]"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            travel_explore
                        </span>
                        <span>Cek Harga Pasar</span>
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
                            <span>{alert.message}</span>
                            <span className="underline">Gerbang B</span>
                        </Link>
                    ))}
                </div>
            )}

            <IconTabs
                ariaLabel="Kategori simulasi margin dan COD"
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
                                            Simulasi Promo &amp; Impas
                                        </h2>
                                    </div>
                                    <StatusBadge tone="neutral">PPh 22: {pph22Pct}%</StatusBadge>
                                </div>

                                <div>
                                    <label htmlFor="sim-sku-select" className="sr-only">
                                        Pilih SKU yang disimulasikan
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
                                        label="Voucher Toko"
                                        value={promo}
                                        min={0}
                                        max={25}
                                        displayValue={`${promo}%`}
                                        onChange={setPromo}
                                    />
                                    <SpringSlider
                                        id="sim-admin"
                                        label="Biaya Admin"
                                        value={admin}
                                        min={4}
                                        max={16}
                                        step={0.5}
                                        displayValue={`${String(admin).replace('.', ',')}%`}
                                        onChange={setAdmin}
                                    />
                                    <SpringSlider
                                        id="sim-affiliate"
                                        label="Komisi Afiliasi"
                                        value={affiliate}
                                        min={0}
                                        max={20}
                                        displayValue={`${affiliate}%`}
                                        onChange={setAffiliate}
                                    />
                                    <SpringSlider
                                        id="sim-cod"
                                        label="Rasio Retur COD"
                                        value={codReturnPct}
                                        min={0}
                                        max={30}
                                        displayValue={`${codReturnPct}%`}
                                        onChange={setCodReturnPct}
                                    />
                                    <SpringSlider
                                        id="sim-ongkir"
                                        label="Subsidi Ongkir"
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
                                                Laba Bersih / Unit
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
                                        <span>Impas minimum</span>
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
                                    label="Laba Marketplace"
                                    value={formatRp(marketplaceNetTotal)}
                                    hint={`${channelPnl.length} kanal aktif`}
                                />
                                <StatCard
                                    tone="sand"
                                    icon="receipt_long"
                                    label="Biaya Luar"
                                    value={`-${formatRp(approvedExpensesTotalIdr)}`}
                                    hint={
                                        pendingExpensesTotalIdr > 0
                                            ? `+${formatRp(pendingExpensesTotalIdr)} menunggu`
                                            : 'Semua tercatat'
                                    }
                                />
                                <StatCard
                                    tone="hero"
                                    icon="account_balance_wallet"
                                    label="Laba Akhir Toko"
                                    value={formatRp(finalStoreNet)}
                                    hint="Bersih setelah biaya"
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
                                        Laba Rugi per Kanal
                                    </h2>
                                </div>
                                <DataTable
                                    caption="Laba rugi bersih per kanal marketplace"
                                    columns={channelColumns}
                                    rows={channelPnl}
                                    rowKey={(ch) => ch.platform}
                                    emptyIcon="bar_chart"
                                    emptyTitle="Belum ada data laba per kanal"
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
                                        Ekonomi Unit per SKU
                                    </h2>
                                </div>
                                <StatusBadge tone="accent">{skus.length} SKU</StatusBadge>
                            </div>
                            <DataTable
                                caption="Rincian ekonomi unit per SKU"
                                columns={skuColumns}
                                rows={skus}
                                rowKey={(row) => row.sku_code}
                                pageSize={6}
                                itemLabel="SKU"
                                emptyIcon="inventory"
                                emptyTitle="Belum ada data SKU"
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
                                    Peta Wilayah Retur COD
                                </h2>
                            </div>
                            <StatusBadge tone={urgentZones > 0 ? 'danger' : 'ok'} icon="warning">
                                {urgentZones} zona merah
                            </StatusBadge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {codHeatmap.map((item) => {
                                const action = shortCodAction(item.tone);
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
                                            {item.returned_orders}/{item.total_cod_orders} retur · Rugi{' '}
                                            {formatRp(item.loss_idr)}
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
                        title="Antrean Saring COD Pra-Kirim & Konfirmasi WhatsApp"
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
                                        Antrean Saring COD Pra-Kirim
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
                                        <span>Saring Pesanan COD</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption="Daftar pesanan COD yang disaring sebelum kirim"
                                columns={codColumns}
                                rows={codRiskReviews}
                                rowKey={(item) => item.id}
                                pageSize={6}
                                itemLabel="pesanan COD"
                                emptyIcon="local_shipping"
                                emptyTitle="Belum ada pesanan COD disaring"
                                emptyAction={
                                    canScreenCod ? (
                                        <button
                                            type="button"
                                            onClick={() => setCodCreateModalOpen(true)}
                                            className="credix-btn-solid h-[38px] px-4 text-[12.5px]"
                                        >
                                            Saring Pesanan Pertama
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
                        title="Catatan Biaya Operasional Luar & Scan Nota OCR"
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
                                        Biaya Operasional Luar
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
                                        <span>Catat / Scan Nota</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption="Catatan biaya operasional luar marketplace"
                                columns={expenseColumns}
                                rows={operatingExpenses}
                                rowKey={(exp) => exp.id}
                                pageSize={5}
                                itemLabel="biaya"
                                emptyIcon="receipt_long"
                                emptyTitle="Belum ada biaya luar tercatat"
                            />
                        </section>
                    </FeatureGate>

                    <FeatureGate
                        featureKey="analytics.bundling"
                        permission="ops.manage"
                        minTier="plus"
                        title="Simulasi & Pengajuan Paket Promo Bundling"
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
                                        Paket Promo Bundling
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
                                        <span>Buat Bundling</span>
                                    </button>
                                )}
                            </div>

                            <DataTable
                                caption="Daftar usulan paket promo bundling"
                                columns={promoColumns}
                                rows={promoProposals}
                                rowKey={(p) => p.id}
                                pageSize={5}
                                itemLabel="paket promo"
                                emptyIcon="redeem"
                                emptyTitle="Belum ada paket bundling diajukan"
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
                title="Pembanding Harga Pasar"
                subtitle={serpapiConfigured ? 'Google Shopping · Cache 24 jam' : 'SerpApi opsional belum diatur'}
                size="lg"
            >
                <FeatureGate
                    featureKey="analytics.market_price"
                    permission="market.price"
                    minTier="pro"
                    title="Pembanding Harga Pasar Kompetitor (Google Shopping)"
                >
                    <div className="flex flex-col gap-4">
                        <form onSubmit={handleMarketFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
                            <label htmlFor="market-query-input" className="sr-only">
                                Kata kunci produk pembanding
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
                                placeholder="Cari nama produk pembanding..."
                                className="flex-1 h-[42px] rounded-[12px] border border-[#1F3D2B]/20 bg-white px-3.5 text-[13.5px] text-[#1F3D2B]"
                            />
                            <button
                                type="submit"
                                disabled={marketLoading}
                                className="credix-btn-solid h-[42px] px-5 text-[13px] shrink-0"
                            >
                                {marketLoading ? 'Mencari...' : 'Cari Harga'}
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
                                    <span>{marketReport.message}</span>
                                    {marketReport.cache_hit && <StatusBadge tone="accent">Cache 24j</StatusBadge>}
                                </div>

                                {marketReport.summary && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                            <p className="font-label text-[11px] text-[#355240]">Terendah</p>
                                            <p className="font-mono text-[15px] font-bold text-[#1F3D2B] mt-0.5">
                                                {formatRp(marketReport.summary.min_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] p-3">
                                            <p className="font-label text-[11px] text-[#ACBD5E]">Median Pasar</p>
                                            <p className="font-mono text-[15px] font-bold text-white mt-0.5">
                                                {formatRp(marketReport.summary.median_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                            <p className="font-label text-[11px] text-[#355240]">Tertinggi</p>
                                            <p className="font-mono text-[15px] font-bold text-[#1F3D2B] mt-0.5">
                                                {formatRp(marketReport.summary.max_price_idr)}
                                            </p>
                                        </div>
                                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 flex flex-col justify-between">
                                            <p className="font-label text-[11px] text-[#355240]">Posisi SKU</p>
                                            {(() => {
                                                const cur = marketPositionLabel(marketReport.current_position);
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
                                        caption="Daftar harga produk pembanding"
                                        columns={listingColumns}
                                        rows={marketReport.listings}
                                        rowKey={(item, idx) => `${item.source}-${idx}`}
                                        pageSize={5}
                                        itemLabel="produk"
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
                title="Saring Pesanan COD"
                subtitle="Hitung risiko retur wilayah dan siapkan pesan WhatsApp."
                size="md"
            >
                <form onSubmit={submitCodReview} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="cod-order" className="font-label text-[12px] text-[#355240]">
                                No. Pesanan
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
                                Nama Pembeli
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
                                No. WhatsApp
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
                                Provinsi Tujuan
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
                                Nilai Tagihan COD (Rp)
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
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={codForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {codForm.processing ? 'Menyaring...' : 'Saring Risiko'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: COD WhatsApp Draft & Decision */}
            <Modal
                open={Boolean(selectedCodReview)}
                onClose={() => setSelectedCodReview(null)}
                icon="chat"
                title={selectedCodReview ? `Konfirmasi ${selectedCodReview.orderCode}` : ''}
                subtitle={
                    selectedCodReview
                        ? `${selectedCodReview.buyerName} · ${selectedCodReview.shippingRegion} · ${formatRp(selectedCodReview.codTotalIdr)}`
                        : undefined
                }
                size="md"
            >
                {selectedCodReview && (
                    <div className="flex flex-col gap-4">
                        <p className="font-body text-[13px] text-[#355240]">{selectedCodReview.riskReason}</p>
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
                                <span>{copiedReviewId === selectedCodReview.id ? 'Tersalin' : 'Salin Pesan'}</span>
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
                                        <span>Buka WhatsApp</span>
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
                                    WA Terkonfirmasi
                                </button>
                                <button
                                    type="button"
                                    disabled={busyKey === `cod-${selectedCodReview.id}`}
                                    onClick={() => decideCodReview(selectedCodReview.id, 'converted_non_cod')}
                                    className="credix-btn h-[38px] px-4 text-[12.5px]"
                                >
                                    Ubah Non-COD
                                </button>
                                <button
                                    type="button"
                                    disabled={busyKey === `cod-${selectedCodReview.id}`}
                                    onClick={() => decideCodReview(selectedCodReview.id, 'canceled')}
                                    className="rounded-full border border-[#9B2C26]/35 bg-[#F7E4E2] px-4 h-[38px] font-label text-[12.5px] font-semibold text-[#7A1F1A]"
                                >
                                    Batalkan Kirim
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
                title="Catat Biaya Operasional"
                subtitle="Opsional: pindai foto nota dengan OCR untuk isi otomatis."
                size="md"
            >
                <form onSubmit={submitExpense} className="flex flex-col gap-3.5">
                    <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 flex flex-col gap-2">
                        <label htmlFor="exp-receipt" className="font-label text-[12px] text-[#355240]">
                            Foto Nota / Struk (Opsional)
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
                                <span>{receiptOcrStage ? receiptOcrStage : 'Scan OCR'}</span>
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
                                Nama Pengeluaran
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
                                Kategori
                            </label>
                            <select
                                id="exp-cat"
                                value={expenseForm.data.category}
                                onChange={(e) => expenseForm.setData('category', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                            >
                                <option value="packaging">Kardus &amp; Kemasan</option>
                                <option value="payroll">Gaji &amp; Lembur</option>
                                <option value="external_ads">Iklan Luar</option>
                                <option value="utilities">Listrik &amp; Sewa</option>
                                <option value="other">Lainnya</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-vendor" className="font-label text-[12px] text-[#355240]">
                                Vendor / Toko
                            </label>
                            <input
                                id="exp-vendor"
                                type="text"
                                placeholder="Toko Kemasan Jaya"
                                value={expenseForm.data.vendor_name}
                                onChange={(e) => expenseForm.setData('vendor_name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="exp-amount" className="font-label text-[12px] text-[#355240]">
                                Nominal (Rp)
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
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={expenseForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {expenseForm.processing ? 'Menyimpan...' : isOwner ? 'Simpan Biaya' : 'Ajukan ke Pemilik'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Create Promo Bundle */}
            <Modal
                open={promoModalOpen}
                onClose={() => setPromoModalOpen(false)}
                icon="redeem"
                title="Simulasi Paket Bundling"
                subtitle="Margin di bawah 5% wajib disetujui Pemilik Toko."
                size="md"
            >
                <form onSubmit={submitPromoProposal} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-name" className="font-label text-[12px] text-[#355240]">
                                Nama Paket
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
                                Kanal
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
                                SKU Utama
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
                                SKU Kedua (Opsional)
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
                                <option value="">Tanpa SKU kedua</option>
                                {skus.map((s) => (
                                    <option key={s.sku_code} value={s.sku_code}>
                                        {s.sku_code}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="prm-price" className="font-label text-[12px] text-[#355240]">
                                Harga Bundling (Rp)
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
                                Komisi &amp; Admin (%)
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
                                Normal {formatRp(bundleNormalTotal)} · HPP {formatRp(bundleCogsTotal)}
                            </p>
                            <p className="font-mono text-[15px] font-bold text-white tabular-nums mt-0.5">
                                Laba {formatRp(bundleEstNet)}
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
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={promoForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {promoForm.processing ? 'Mengajukan...' : 'Ajukan ke Persetujuan'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppShell>
    );
}
