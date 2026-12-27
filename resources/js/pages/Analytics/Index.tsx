import { Link, router, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';

import { SpringSlider, useSpringValue } from '../../components/SpringSlider';
import { usePrefersReducedMotion } from '../../hooks/useScrollMotion';
import { AppShell } from '../../layouts/AppShell';
import { scanDocumentWithFallback } from '../../lib/ocrClient';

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

function marketPositionLabel(pos?: 'below_market' | 'competitive' | 'above_market' | null): {
    text: string;
    className: string;
} | null {
    if (pos === 'below_market') {
        return { text: 'Di bawah median pasar', className: 'text-[#15473E]' };
    }
    if (pos === 'competitive') {
        return { text: 'Sejajar pasar (kompetitif)', className: 'text-[#4A551F]' };
    }
    if (pos === 'above_market') {
        return { text: 'Di atas median pasar', className: 'text-[#7A1F1A]' };
    }
    return null;
}

function formatRp(val: number): string {
    const neg = val < 0;
    const formatted = Math.abs(Math.round(val)).toLocaleString('id-ID');
    return neg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function provinceCardClass(tone: 'urgent' | 'warning' | 'healthy'): string {
    if (tone === 'urgent') {
        return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#F7E4E2]/70 border border-[#9B2C26]/22';
    }
    if (tone === 'warning') {
        return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#F7EEDB]/75 border border-[#855718]/22';
    }
    return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#FAF8F3] border border-[#1F3D2B]/12';
}

function provinceRateClass(tone: 'urgent' | 'warning' | 'healthy'): string {
    if (tone === 'urgent') {
        return 'font-mono text-[13px] font-bold text-[#7A1F1A] tabular-nums';
    }
    if (tone === 'warning') {
        return 'font-mono text-[13px] font-bold text-[#613E0E] tabular-nums';
    }
    return 'font-mono text-[13px] font-bold text-[#15473E] tabular-nums';
}

function skuZoneLabel(classification: string): { text: string; color: string } {
    if (classification === 'bleeding') {
        return { text: 'Rugi', color: 'text-[#7A1F1A]' };
    }
    if (classification === 'thin') {
        return { text: 'Tipis', color: 'text-[#613E0E]' };
    }
    return { text: 'Sehat', color: 'text-[#15473E]' };
}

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
    const [selectedSkuCode, setSelectedSkuCode] = useState(skus[0]?.sku_code ?? '');
    const [promo, setPromo] = useState(5);
    const [admin, setAdmin] = useState(8.5);
    const [affiliate, setAffiliate] = useState(6);
    const [codReturnPct, setCodReturnPct] = useState(6);
    const [ongkir, setOngkir] = useState(4000);
    const reducedMotion = usePrefersReducedMotion();

    const marketPanelRef = useRef<HTMLElement | null>(null);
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

    const handleScanReceiptOcr = async () => {
        if (!expenseForm.data.receipt) {
            setReceiptOcrError('Pilih foto nota atau struk belanja terlebih dahulu.');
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
            setReceiptOcrError(err instanceof Error ? err.message : 'Gagal membaca nota dengan OCR.');
        } finally {
            setReceiptOcrStage(null);
        }
    };

    const runMarketCheck = async (targetQuery: string, skuObj: SkuProp | null) => {
        const clean = targetQuery.trim();
        if (clean.length < 3) {
            setMarketError('Masukkan kata kunci produk minimal 3 karakter.');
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
        marketPanelRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
        void runMarketCheck(row.sku_name, row);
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
        promoForm.post('/analytics/promos', { preserveScroll: true });
    };

    const submitCodReview = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        codForm.post('/analytics/cod-reviews', { preserveScroll: true });
    };

    const decideCodReview = (id: number, action: string) => {
        setBusyKey(`cod-${id}`);
        router.post(
            `/analytics/cod-reviews/${id}/decide`,
            { action },
            { preserveScroll: true, onFinish: () => setBusyKey(null) },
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

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Rincian HPP &amp; Margin Produk Disembunyikan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Data harga pokok penjualan (HPP), simulasi komisi promo, dan margin bersih per SKU hanya dapat
                        dibuka oleh Pemilik Toko, Admin Keuangan, atau Akuntan Eksternal.
                    </p>
                    <div className="pt-2">
                        <Link href="/ingest" className="credix-btn-solid">
                            Buka Brankas Bukti Packing
                        </Link>
                    </div>
                </section>
            </AppShell>
        );
    }

    return (
        <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
            <div>
                <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                    Simulasi <span className="text-[#4A551F]">Margin &amp; Wilayah COD</span>
                </h1>
                <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                    Uji dampak program promo beserta PPh 22 PMK 37/2025 sebelum tayang, pantau wilayah retur COD tinggi,
                    dan cek perubahan biaya layanan marketplace.
                </p>
            </div>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* T2 What-If Promo & COD Margin Simulator */}
                <div className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4">
                    <div className="border-b border-[#1F3D2B]/12 pb-3 flex flex-col gap-2">
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                            Simulasi Promo &amp; Titik Impas Harga
                        </h2>
                        <label htmlFor="sim-sku-select" className="sr-only">
                            Pilih SKU yang disimulasikan
                        </label>
                        <select
                            id="sim-sku-select"
                            value={selectedSkuCode}
                            onChange={(e) => setSelectedSkuCode(e.target.value)}
                            className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-label text-[13px] text-[#1F3D2B]"
                        >
                            {skus.map((sku) => (
                                <option key={sku.sku_code} value={sku.sku_code}>
                                    {sku.sku_code} ({formatRp(sku.current_price_idr)})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-3">
                        <SpringSlider
                            id="sim-promo"
                            label="Diskon Voucher Toko"
                            value={promo}
                            min={0}
                            max={25}
                            displayValue={`${promo}%`}
                            onChange={setPromo}
                        />
                        <SpringSlider
                            id="sim-admin"
                            label="Biaya Admin & Program Promo"
                            value={admin}
                            min={4}
                            max={16}
                            step={0.5}
                            displayValue={`${String(admin).replace('.', ',')}%`}
                            onChange={setAdmin}
                        />
                        <SpringSlider
                            id="sim-affiliate"
                            label="Komisi Kreator Afiliasi"
                            value={affiliate}
                            min={0}
                            max={20}
                            displayValue={`${affiliate}%`}
                            onChange={setAffiliate}
                        />
                        <SpringSlider
                            id="sim-cod"
                            label="Estimasi Rasio Retur COD"
                            value={codReturnPct}
                            min={0}
                            max={30}
                            displayValue={`${codReturnPct}%`}
                            onChange={setCodReturnPct}
                        />
                        <SpringSlider
                            id="sim-ongkir"
                            label="Subsidi Ongkir Toko"
                            value={ongkir}
                            min={0}
                            max={15000}
                            step={1000}
                            displayValue={formatRp(ongkir)}
                            onChange={setOngkir}
                        />
                    </div>

                    <div className="rounded-[20px] bg-[#1F3D2B] p-5 text-[#FAF8F3] border border-[#E8DCC4]/15 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <p className="font-label text-[11.5px] uppercase tracking-wider text-[#ACBD5E]">
                                    Laba Bersih per Unit (PPh 22: {pph22Pct}%)
                                </p>
                                <p className="font-mono text-[24px] font-bold text-white tabular-nums mt-0.5">
                                    {formatRp(animatedNet)} / pcs
                                </p>
                            </div>
                            <span
                                className={
                                    marginNum < 0
                                        ? 'font-mono text-[18px] font-bold text-[#F2B8B3] tabular-nums'
                                        : marginNum < 5
                                          ? 'font-mono text-[18px] font-bold text-[#E8DCC4] tabular-nums'
                                          : 'font-mono text-[18px] font-bold text-[#ACBD5E] tabular-nums'
                                }
                            >
                                {pct}%
                            </span>
                        </div>
                        <p className="font-mono text-[12px] text-[#E8DCC4]/90 border-t border-[#E8DCC4]/15 pt-2 tabular-nums">
                            Harga impas minimum (break-even): {formatRp(animatedBreakEven)}
                        </p>
                        {marginNum < 5 && (
                            <p className="font-body text-[12px] text-[#F2B8B3] leading-snug">
                                Peringatan margin tipis/rugi (&lt;5%): kombinasi promo dan retur COD ini berisiko
                                menggerus kas. Kurangi diskon atau naikkan harga jual mendekati {formatRp(breakEven)}.
                            </p>
                        )}
                    </div>
                </div>

                {/* T1 COD High-Return Region Heatmap */}
                <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                        <div>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Peta Wilayah Retur COD &amp; Kerugian Ongkir + Kemasan
                            </h2>
                            <p className="font-body text-[13px] text-[#355240]">
                                Dihitung dari transaksi COD gagal kirim pada basis data toko Anda
                            </p>
                        </div>
                        <span className="font-mono text-[12.5px] font-semibold text-[#7A1F1A] tabular-nums">
                            {urgentZones} provinsi zona merah
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {codHeatmap.map((item) => (
                            <div key={item.province} className={provinceCardClass(item.tone)}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                        {item.province}
                                    </span>
                                    <span className={provinceRateClass(item.tone)}>
                                        {item.rts_rate_pct.toFixed(1).replace('.', ',')}%
                                    </span>
                                </div>
                                <p className="font-mono text-[11.5px] text-[#4A551F] font-medium tabular-nums">
                                    {item.returned_orders}/{item.total_cod_orders} paket retur · Rugi{' '}
                                    {formatRp(item.loss_idr)}
                                </p>
                                <p className="font-body text-[12.5px] text-[#355240] leading-snug">
                                    {item.recommendation}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Laba Rugi Bersih per Kanal + Biaya Operasional Luar */}
            {channelPnl.length > 0 &&
                (() => {
                    const marketplaceNetTotal = channelPnl.reduce((sum, ch) => sum + ch.net_profit_idr, 0);
                    const finalStoreNet = marketplaceNetTotal - approvedExpensesTotalIdr;
                    return (
                        <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                <div>
                                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                        Laba Rugi Bersih per Kanal &amp; Hasil Akhir Toko
                                    </h2>
                                    <p className="font-body text-[13px] text-[#355240]">
                                        Menghitung laba aktual setelah potongan admin, afiliasi, iklan toko, retur COD,
                                        PPh 22, HPP, serta dikurangi biaya operasional luar marketplace yang disetujui.
                                    </p>
                                </div>
                                <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                                    {channelPnl.length} kanal aktif
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-4">
                                    <p className="font-label text-[11.5px] text-[#355240]">
                                        Laba Bersih Kanal Marketplace
                                    </p>
                                    <p className="font-mono text-[19px] font-bold text-[#1F3D2B] tabular-nums mt-0.5">
                                        {formatRp(marketplaceNetTotal)}
                                    </p>
                                </div>
                                <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-4">
                                    <p className="font-label text-[11.5px] text-[#355240]">
                                        Biaya Operasional Luar (Disetujui)
                                    </p>
                                    <p className="font-mono text-[19px] font-bold text-[#7A1F1A] tabular-nums mt-0.5">
                                        -{formatRp(approvedExpensesTotalIdr)}
                                    </p>
                                    {pendingExpensesTotalIdr > 0 && (
                                        <p className="font-body text-[11.5px] text-[#613E0E] mt-0.5">
                                            +{formatRp(pendingExpensesTotalIdr)} menunggu persetujuan pemilik
                                        </p>
                                    )}
                                </div>
                                <div className="rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] p-4">
                                    <p className="font-label text-[11.5px] text-[#ACBD5E]">Laba Bersih Akhir Toko</p>
                                    <p className="font-mono text-[19px] font-bold text-white tabular-nums mt-0.5">
                                        {formatRp(finalStoreNet)}
                                    </p>
                                </div>
                            </div>
                            <div
                                tabIndex={0}
                                role="region"
                                aria-label="Tabel laba rugi bersih per kanal"
                                className="overflow-x-auto"
                            >
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2.5 pr-3">Kanal</th>
                                            <th className="py-2.5 pr-3 text-right">Pesanan</th>
                                            <th className="py-2.5 pr-3 text-right">Omzet Bruto</th>
                                            <th className="py-2.5 pr-3 text-right">Admin + Afiliasi</th>
                                            <th className="py-2.5 pr-3 text-right">Biaya Iklan</th>
                                            <th className="py-2.5 pr-3 text-right">Dana Cair</th>
                                            <th className="py-2.5 pr-3 text-right">HPP + Kemas</th>
                                            <th className="py-2.5 text-right">Laba Bersih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                        {channelPnl.map((ch) => (
                                            <tr key={ch.platform}>
                                                <td className="py-3 pr-3 font-title font-semibold text-[#1F3D2B]">
                                                    {ch.label}
                                                </td>
                                                <td className="py-3 pr-3 text-right">{ch.orders_count}</td>
                                                <td className="py-3 pr-3 text-right">{formatRp(ch.gross_idr)}</td>
                                                <td className="py-3 pr-3 text-right">
                                                    {formatRp(ch.fees_idr + ch.affiliate_fee_idr)}
                                                </td>
                                                <td className="py-3 pr-3 text-right">{formatRp(ch.ad_cost_idr)}</td>
                                                <td className="py-3 pr-3 text-right">{formatRp(ch.payout_idr)}</td>
                                                <td className="py-3 pr-3 text-right">
                                                    {formatRp(ch.cogs_and_packaging_idr)}
                                                </td>
                                                <td
                                                    className={`py-3 text-right font-semibold ${
                                                        ch.net_profit_idr >= 0 ? 'text-[#15473E]' : 'text-[#7A1F1A]'
                                                    }`}
                                                >
                                                    {formatRp(ch.net_profit_idr)} (
                                                    {ch.net_margin_pct.toFixed(1).replace('.', ',')}%)
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    );
                })()}

            {/* F4 Unit Economics Ledger */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                        Rincian Ekonomi Unit per SKU
                    </h2>
                    <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                        {skus.length} SKU terdata
                    </span>
                </div>

                <div tabIndex={0} role="region" aria-label="Tabel ekonomi unit per SKU" className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                <th className="py-2.5 pr-4">SKU &amp; Produk</th>
                                <th className="py-2.5 pr-4 text-right">Harga Jual</th>
                                <th className="py-2.5 pr-4 text-right">HPP + Kemas</th>
                                <th className="py-2.5 pr-4 text-right">Potongan Kanal</th>
                                <th className="py-2.5 pr-4 text-right">Cadangan Retur COD</th>
                                <th className="py-2.5 pr-4 text-right">Laba Bersih / Unit</th>
                                <th className="py-2.5 pr-4 text-right">Kondisi</th>
                                <th className="py-2.5 text-right">Harga Pasar</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                            {skus.map((row) => {
                                const positive = row.net_margin_pct >= 0;
                                const zone = skuZoneLabel(row.classification);
                                return (
                                    <tr key={row.sku_code}>
                                        <td className="py-3 pr-4">
                                            <p className="font-semibold text-[#1F3D2B]">{row.sku_code}</p>
                                            <p className="font-body text-[11.5px] text-[#355240]">{row.sku_name}</p>
                                        </td>
                                        <td className="py-3 pr-4 text-right">{formatRp(row.current_price_idr)}</td>
                                        <td className="py-3 pr-4 text-right">{formatRp(row.hpp_per_unit_idr)}</td>
                                        <td className="py-3 pr-4 text-right">
                                            {formatRp(row.channel_fee_per_unit_idr)}
                                        </td>
                                        <td className="py-3 pr-4 text-right">
                                            {formatRp(row.cod_reserve_per_unit_idr)}
                                        </td>
                                        <td
                                            className={
                                                positive
                                                    ? 'py-3 pr-4 text-right text-[#15473E] font-semibold'
                                                    : 'py-3 pr-4 text-right text-[#7A1F1A] font-semibold'
                                            }
                                        >
                                            {formatRp(row.net_profit_per_unit_idr)} (
                                            {row.net_margin_pct.toFixed(1).replace('.', ',')}%)
                                        </td>
                                        <td
                                            className={`py-3 pr-4 text-right font-body text-[12px] font-semibold ${zone.color}`}
                                        >
                                            {zone.text}
                                        </td>
                                        <td className="py-3 text-right">
                                            <button
                                                type="button"
                                                disabled={marketLoading}
                                                onClick={() => handleQuickMarketCheck(row)}
                                                className="credix-btn px-3 h-[34px] text-[11.5px] whitespace-nowrap disabled:opacity-60"
                                            >
                                                Cek Pasar
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Pembanding Harga Pasar Kompetitor (SerpApi Google Shopping, cache 24 jam) */}
            <section
                ref={marketPanelRef}
                className="credix-card rounded-[24px] p-6 flex flex-col gap-4"
                aria-labelledby="market-price-heading"
            >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                    <div>
                        <h2
                            id="market-price-heading"
                            className="font-title text-headline-md font-semibold text-[#1F3D2B]"
                        >
                            Pembanding Harga Pasar (Google Shopping)
                        </h2>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            Bandingkan harga jual SKU Anda dan rekomendasi harga Gerbang B dengan listing produk serupa.
                            Data disimpan di cache 24 jam untuk menghemat kredit SerpApi.
                        </p>
                    </div>
                    <span className="font-label text-[11.5px] font-semibold px-3 py-1 rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/12 text-[#355240]">
                        {serpapiConfigured ? 'SerpApi aktif' : 'Opsional · belum aktif'}
                    </span>
                </div>

                {!serpapiConfigured && (
                    <div className="rounded-[14px] bg-[#F7EEDB] border border-[#855718]/25 px-4 py-3 text-[13px] text-[#613E0E] font-body">
                        Isi <code className="font-mono">SERPAPI_API_KEY</code> pada file{' '}
                        <code className="font-mono">.env</code> untuk mengaktifkan pencarian harga pasar langsung.
                        Kalkulasi margin dan seluruh fitur audit tetap berjalan normal tanpa kunci ini.
                    </div>
                )}

                <form onSubmit={handleMarketFormSubmit} className="flex flex-col sm:flex-row gap-3 items-stretch">
                    <div className="flex-1 flex flex-col gap-1">
                        <label htmlFor="market-query-input" className="font-label text-[12px] text-[#355240]">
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
                            placeholder="Contoh: Kamis Batik Modern Lengan Panjang"
                            className="h-[44px] rounded-[12px] border border-[#1F3D2B]/20 bg-white px-3.5 text-[13.5px] text-[#1F3D2B] focus:border-[#4A551F]"
                        />
                    </div>
                    <div className="flex items-end">
                        <button
                            type="submit"
                            disabled={marketLoading}
                            className="credix-btn-solid h-[44px] px-5 text-[13px] w-full sm:w-auto disabled:opacity-60"
                        >
                            {marketLoading ? 'Mencari harga pasar...' : 'Cari Harga Pasar'}
                        </button>
                    </div>
                </form>

                {marketError && (
                    <div
                        role="alert"
                        className="rounded-[14px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-4 py-3 text-[13px] text-[#7A1F1A] font-body"
                    >
                        {marketError}
                    </div>
                )}

                {marketReport && (
                    <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-body text-[#355240]">
                            <span>{marketReport.message}</span>
                            {marketReport.cache_hit && (
                                <span className="font-label text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EDF1DC] text-[#4A551F]">
                                    Cache 24 jam
                                </span>
                            )}
                        </div>

                        {marketReport.summary && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                                    <p className="font-label text-[11.5px] text-[#355240]">Harga Terendah</p>
                                    <p className="font-mono text-[18px] font-bold text-[#1F3D2B] tabular-nums mt-0.5">
                                        {formatRp(marketReport.summary.min_price_idr)}
                                    </p>
                                </div>
                                <div className="rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] p-3.5">
                                    <p className="font-label text-[11.5px] text-[#ACBD5E]">Median Pasar</p>
                                    <p className="font-mono text-[18px] font-bold text-white tabular-nums mt-0.5">
                                        {formatRp(marketReport.summary.median_price_idr)}
                                    </p>
                                </div>
                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                                    <p className="font-label text-[11.5px] text-[#355240]">Harga Tertinggi</p>
                                    <p className="font-mono text-[18px] font-bold text-[#1F3D2B] tabular-nums mt-0.5">
                                        {formatRp(marketReport.summary.max_price_idr)}
                                    </p>
                                </div>
                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                                    <p className="font-label text-[11.5px] text-[#355240]">
                                        Posisi {marketReport.sku_code ? marketReport.sku_code : 'SKU'}
                                    </p>
                                    {(() => {
                                        const curPos = marketPositionLabel(marketReport.current_position);
                                        const recPos = marketPositionLabel(marketReport.recommended_position);
                                        return (
                                            <div className="mt-1 flex flex-col gap-0.5 text-[12px] font-body">
                                                {curPos ? (
                                                    <span className={`font-semibold ${curPos.className}`}>
                                                        Saat ini: {curPos.text}
                                                    </span>
                                                ) : (
                                                    <span className="text-[#355240]">
                                                        Rata-rata: {formatRp(marketReport.summary.avg_price_idr)}
                                                    </span>
                                                )}
                                                {recPos && (
                                                    <span className={recPos.className}>Rekomendasi: {recPos.text}</span>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>
                        )}

                        {marketReport.listings.length > 0 && (
                            <div
                                tabIndex={0}
                                role="region"
                                aria-label="Daftar harga produk pembanding"
                                className="overflow-x-auto"
                            >
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-4">Produk</th>
                                            <th className="py-2 pr-4">Toko / Sumber</th>
                                            <th className="py-2 pr-4 text-right">Harga</th>
                                            <th className="py-2 text-right">Tautan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 text-[12.5px]">
                                        {marketReport.listings.map((item, idx) => (
                                            <tr key={`${item.source}-${idx}`}>
                                                <td className="py-2.5 pr-4 font-body text-[#1F3D2B]">{item.title}</td>
                                                <td className="py-2.5 pr-4 font-body text-[#355240]">{item.source}</td>
                                                <td className="py-2.5 pr-4 text-right font-mono font-semibold text-[#1F3D2B] tabular-nums">
                                                    {formatRp(item.price_idr)}
                                                </td>
                                                <td className="py-2.5 text-right font-label">
                                                    {item.link && item.link.startsWith('https://') ? (
                                                        <a
                                                            href={item.link}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                                                        >
                                                            Lihat
                                                        </a>
                                                    ) : (
                                                        <span className="text-[#355240]/60">Tidak ada</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* T6 Tariff Drift Watcher */}
            {tariffAlerts.map((alert) => (
                <section
                    key={alert.platform}
                    className="rounded-[20px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 px-6 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                    <p className="font-body text-[13.5px] font-semibold text-[#613E0E]">{alert.message}</p>
                    <Link
                        href="/approvals"
                        className="font-label text-[12.5px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                    >
                        {alert.affected_skus} SKU terdampak · Tinjau di Gerbang B
                    </Link>
                </section>
            ))}

            {/* Biaya Operasional Luar Marketplace + Scan Nota OCR & Paket Promo Bundling */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-6 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                    <div className="border-b border-[#1F3D2B]/12 pb-3">
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                            Biaya Operasional Luar &amp; Scan Struk (OCR)
                        </h2>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            Catat pembelian lakban, kardus, gaji lembur, atau iklan luar. Entri Admin Keuangan menunggu
                            persetujuan Pemilik Toko sebelum memotong laba bersih.
                        </p>
                    </div>

                    {canManageFin && (
                        <form onSubmit={submitExpense} className="flex flex-col gap-3">
                            <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-3.5 flex flex-col gap-2">
                                <label htmlFor="exp-receipt" className="font-label text-[12px] text-[#355240]">
                                    Foto Nota / Struk Belanja (Opsional untuk isi otomatis OCR)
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
                                        className="flex-1 rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[11.5px]"
                                    />
                                    <button
                                        type="button"
                                        disabled={!expenseForm.data.receipt || Boolean(receiptOcrStage)}
                                        onClick={handleScanReceiptOcr}
                                        className="credix-btn px-3.5 h-[40px] text-[12px] shrink-0"
                                    >
                                        {receiptOcrStage ? receiptOcrStage : 'Baca Struk (OCR)'}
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
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="exp-cat" className="font-label text-[12px] text-[#355240]">
                                        Kategori Biaya
                                    </label>
                                    <select
                                        id="exp-cat"
                                        value={expenseForm.data.category}
                                        onChange={(e) => expenseForm.setData('category', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                                    >
                                        <option value="packaging">Kardus, Lakban &amp; Kemasan</option>
                                        <option value="payroll">Gaji &amp; Lembur Tim Gudang</option>
                                        <option value="external_ads">Iklan Luar &amp; Kreator</option>
                                        <option value="utilities">Listrik, Internet &amp; Sewa</option>
                                        <option value="other">Operasional Lainnya</option>
                                    </select>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="exp-vendor" className="font-label text-[12px] text-[#355240]">
                                        Toko / Vendor
                                    </label>
                                    <input
                                        id="exp-vendor"
                                        type="text"
                                        placeholder="Toko Kemasan Jaya"
                                        value={expenseForm.data.vendor_name}
                                        onChange={(e) => expenseForm.setData('vendor_name', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="exp-amount" className="font-label text-[12px] text-[#355240]">
                                        Nominal Biaya (Rp)
                                    </label>
                                    <input
                                        id="exp-amount"
                                        type="number"
                                        min={1}
                                        step={1}
                                        required
                                        value={expenseForm.data.amount_idr}
                                        onChange={(e) => expenseForm.setData('amount_idr', Number(e.target.value))}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={expenseForm.processing}
                                className="credix-btn-purple w-full h-[44px] text-[13px]"
                            >
                                {expenseForm.processing
                                    ? 'Menyimpan...'
                                    : isOwner
                                      ? 'Simpan & Potong Laba Bersih'
                                      : 'Kirim Draft Biaya ke Pemilik Toko'}
                            </button>
                        </form>
                    )}

                    <div className="flex flex-col divide-y divide-[#1F3D2B]/10 pt-1">
                        {operatingExpenses.length === 0 ? (
                            <p className="font-body text-[13px] text-[#355240]">
                                Belum ada catatan biaya operasional luar marketplace.
                            </p>
                        ) : (
                            operatingExpenses.slice(0, 6).map((exp) => (
                                <div
                                    key={exp.id}
                                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                                >
                                    <div>
                                        <p className="font-title font-semibold text-[#1F3D2B]">{exp.title}</p>
                                        <p className="font-mono text-[11.5px] text-[#355240]">
                                            {exp.periodMonth} · {exp.category} · {exp.submittedBy}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                        <span className="font-mono font-semibold text-[#1F3D2B] tabular-nums">
                                            {exp.amountFormatted}
                                        </span>
                                        {exp.status === 'pending' && isOwner ? (
                                            <div className="inline-flex gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `exp-${exp.id}`}
                                                    onClick={() => decideExpenseInline(exp.id, 'approve')}
                                                    className="font-label text-[11.5px] font-semibold text-[#15473E] underline"
                                                >
                                                    Setujui
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `exp-${exp.id}`}
                                                    onClick={() => decideExpenseInline(exp.id, 'reject')}
                                                    className="font-label text-[11.5px] font-semibold text-[#7A1F1A] underline"
                                                >
                                                    Tolak
                                                </button>
                                            </div>
                                        ) : (
                                            <span
                                                className={
                                                    exp.status === 'approved'
                                                        ? 'font-label text-[11.5px] font-semibold text-[#15473E]'
                                                        : exp.status === 'rejected'
                                                          ? 'font-label text-[11.5px] font-semibold text-[#7A1F1A]'
                                                          : 'font-label text-[11.5px] font-semibold text-[#613E0E]'
                                                }
                                            >
                                                {exp.status === 'approved'
                                                    ? 'Disetujui'
                                                    : exp.status === 'rejected'
                                                      ? 'Ditolak'
                                                      : 'Menunggu'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Kalkulator & Pengajuan Paket Promo Bundling (HITL) */}
                <div className="lg:col-span-6 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                    <div className="border-b border-[#1F3D2B]/12 pb-3">
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                            Simulasi &amp; Pengajuan Paket Promo Bundling
                        </h2>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            Uji margin paket bundling lintas SKU. Paket dengan margin tipis di bawah 5% wajib disetujui
                            langsung oleh Pemilik Toko.
                        </p>
                    </div>

                    {canManageFin &&
                        (() => {
                            const p1 = skus.find((s) => s.sku_code === promoForm.data.primary_sku);
                            const p2 = skus.find((s) => s.sku_code === promoForm.data.secondary_sku);
                            const normalTotal =
                                (p1?.current_price_idr ?? 0) * promoForm.data.primary_qty +
                                (p2 && promoForm.data.secondary_qty > 0
                                    ? p2.current_price_idr * promoForm.data.secondary_qty
                                    : 0);
                            const cogsTotal =
                                (p1?.hpp_per_unit_idr ?? 0) * promoForm.data.primary_qty +
                                (p2 && promoForm.data.secondary_qty > 0
                                    ? p2.hpp_per_unit_idr * promoForm.data.secondary_qty
                                    : 0);
                            const estFee = Math.round(promoForm.data.bundle_price_idr * (promoForm.data.fee_pct / 100));
                            const estNet =
                                promoForm.data.bundle_price_idr -
                                estFee -
                                promoForm.data.campaign_subsidy_idr -
                                cogsTotal;
                            const estMarginPct =
                                promoForm.data.bundle_price_idr > 0
                                    ? (estNet / promoForm.data.bundle_price_idr) * 100
                                    : 0;

                            return (
                                <form onSubmit={submitPromoProposal} className="flex flex-col gap-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="flex flex-col gap-1">
                                            <label htmlFor="prm-name" className="font-label text-[12px] text-[#355240]">
                                                Nama Paket Promo
                                            </label>
                                            <input
                                                id="prm-name"
                                                type="text"
                                                required
                                                value={promoForm.data.bundle_name}
                                                onChange={(e) => promoForm.setData('bundle_name', e.target.value)}
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label htmlFor="prm-plat" className="font-label text-[12px] text-[#355240]">
                                                Kanal Kampanye
                                            </label>
                                            <select
                                                id="prm-plat"
                                                value={promoForm.data.platform}
                                                onChange={(e) => promoForm.setData('platform', e.target.value)}
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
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
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[12.5px]"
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
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[12.5px]"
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
                                            <label
                                                htmlFor="prm-price"
                                                className="font-label text-[12px] text-[#355240]"
                                            >
                                                Harga Paket Bundling (Rp)
                                            </label>
                                            <input
                                                id="prm-price"
                                                type="number"
                                                min={1000}
                                                step={1}
                                                value={promoForm.data.bundle_price_idr}
                                                onChange={(e) =>
                                                    promoForm.setData('bundle_price_idr', Number(e.target.value))
                                                }
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label htmlFor="prm-fee" className="font-label text-[12px] text-[#355240]">
                                                Total Komisi &amp; Admin (%)
                                            </label>
                                            <input
                                                id="prm-fee"
                                                type="number"
                                                min={0}
                                                max={45}
                                                step={0.5}
                                                value={promoForm.data.fee_pct}
                                                onChange={(e) => promoForm.setData('fee_pct', Number(e.target.value))}
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                            />
                                        </div>
                                    </div>

                                    <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-3.5 flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <p className="font-mono text-[12px] text-[#355240]">
                                                Harga normal {formatRp(normalTotal)} · HPP {formatRp(cogsTotal)}
                                            </p>
                                            <p className="font-mono text-[14px] font-bold text-[#1F3D2B] tabular-nums mt-0.5">
                                                Estimasi laba paket: {formatRp(estNet)} (
                                                {estMarginPct.toFixed(1).replace('.', ',')}%)
                                            </p>
                                        </div>
                                        {estMarginPct < 5 && (
                                            <span className="font-label text-[11.5px] font-semibold text-[#7A1F1A]">
                                                Wajib Izin Pemilik (&lt;5%)
                                            </span>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={promoForm.processing}
                                        className="credix-btn-purple w-full h-[44px] text-[13px]"
                                    >
                                        {promoForm.processing
                                            ? 'Mengajukan...'
                                            : 'Ajukan Paket Promo ke Kotak Persetujuan'}
                                    </button>
                                </form>
                            );
                        })()}

                    {promoProposals.length > 0 && (
                        <div className="flex flex-col divide-y divide-[#1F3D2B]/10 pt-1">
                            {promoProposals.slice(0, 4).map((p) => (
                                <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-[12.5px]">
                                    <div>
                                        <p className="font-title font-semibold text-[#1F3D2B]">{p.bundleName}</p>
                                        <p className="font-mono text-[11.5px] text-[#355240]">
                                            {formatRp(p.bundlePriceIdr)} · Laba {formatRp(p.netProfitIdr)} (
                                            {p.netMarginPct.toFixed(1).replace('.', ',')}%)
                                        </p>
                                    </div>
                                    <span className="font-label text-[11.5px] font-semibold text-[#4A551F]">
                                        {p.status === 'approved'
                                            ? 'Disetujui'
                                            : p.status === 'rejected'
                                              ? 'Ditolak'
                                              : 'Menunggu Izin'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            {/* Saring Pesanan COD Berisiko Sebelum Kirim & Draf Konfirmasi WhatsApp */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                    <div>
                        <span className="font-label text-[12px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            Pencegahan Paket Gagal Kirim
                        </span>
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B] mt-0.5">
                            Saring Pesanan COD Berisiko &amp; Draf Konfirmasi WhatsApp
                        </h2>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            Periksa pesanan COD baru terhadap rasio retur wilayah toko Anda dan kirim pesan konfirmasi
                            sebelum paket dicetak resinya.
                        </p>
                    </div>
                    <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                        {codRiskReviews.length} pesanan disaring
                    </span>
                </div>

                {canScreenCod && (
                    <form
                        onSubmit={submitCodReview}
                        className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
                    >
                        <div className="lg:col-span-2 flex flex-col gap-1">
                            <label htmlFor="cod-order" className="font-label text-[12px] text-[#355240]">
                                No. Pesanan
                            </label>
                            <input
                                id="cod-order"
                                type="text"
                                required
                                value={codForm.data.order_code}
                                onChange={(e) => codForm.setData('order_code', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12px]"
                            />
                        </div>
                        <div className="lg:col-span-2 flex flex-col gap-1">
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
                        <div className="lg:col-span-2 flex flex-col gap-1">
                            <label htmlFor="cod-phone" className="font-label text-[12px] text-[#355240]">
                                No. WhatsApp
                            </label>
                            <input
                                id="cod-phone"
                                type="text"
                                placeholder="0812..."
                                value={codForm.data.buyer_phone}
                                onChange={(e) => codForm.setData('buyer_phone', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12px]"
                            />
                        </div>
                        <div className="lg:col-span-2 flex flex-col gap-1">
                            <label htmlFor="cod-region" className="font-label text-[12px] text-[#355240]">
                                Provinsi Tujuan
                            </label>
                            <input
                                id="cod-region"
                                type="text"
                                required
                                value={codForm.data.shipping_region}
                                onChange={(e) => codForm.setData('shipping_region', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[12.5px]"
                            />
                        </div>
                        <div className="lg:col-span-2 flex flex-col gap-1">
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
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12px] tabular-nums"
                            />
                        </div>
                        <div className="lg:col-span-2">
                            <button
                                type="submit"
                                disabled={codForm.processing}
                                className="credix-btn-purple w-full h-[42px] text-[13px]"
                            >
                                {codForm.processing ? 'Menyaring...' : 'Saring Risiko COD'}
                            </button>
                        </div>
                    </form>
                )}

                {codRiskReviews.length === 0 ? (
                    <p className="font-body text-[13.5px] text-[#355240]">
                        Belum ada antrean pesanan COD pra-kirim. Masukkan pesanan COD bernilai besar atau tujuan wilayah
                        rawan di atas untuk menyiapkan draf konfirmasi WhatsApp.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {codRiskReviews.map((item) => {
                            const isHigh = item.riskLevel === 'high';
                            const statusMap: Record<string, string> = {
                                pending: 'Menunggu Konfirmasi',
                                wa_confirmed: 'WA Terkonfirmasi (Siap Kirim)',
                                ship_approved: 'Disetujui Kirim',
                                converted_non_cod: 'Dialihkan ke Non-COD',
                                canceled: 'Pesanan Dibatalkan',
                            };
                            return (
                                <article
                                    key={item.id}
                                    className={
                                        isHigh
                                            ? 'rounded-[18px] bg-[#F7E4E2]/55 border border-[#9B2C26]/22 p-4 flex flex-col justify-between gap-3'
                                            : 'rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col justify-between gap-3'
                                    }
                                >
                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[13px] font-bold text-[#1F3D2B]">
                                                {item.orderCode} · {item.buyerName}
                                            </span>
                                            <span
                                                className={
                                                    isHigh
                                                        ? 'font-label text-[11.5px] font-semibold text-[#7A1F1A]'
                                                        : 'font-label text-[11.5px] font-semibold text-[#613E0E]'
                                                }
                                            >
                                                Risiko{' '}
                                                {isHigh ? 'Tinggi' : item.riskLevel === 'medium' ? 'Sedang' : 'Rendah'}{' '}
                                                ({item.regionRtsPct.toFixed(1).replace('.', ',')}%)
                                            </span>
                                        </div>
                                        <p className="font-mono text-[12px] text-[#4A551F]">
                                            {formatRp(item.codTotalIdr)} · {item.shippingRegion} · {item.skuCode} x
                                            {item.quantity}
                                        </p>
                                        <p className="font-body text-[12.5px] text-[#355240]">{item.riskReason}</p>
                                        <div className="rounded-[12px] bg-white/90 border border-[#1F3D2B]/10 p-3 font-body text-[12px] text-[#1F3D2B]">
                                            {item.whatsappDraft}
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-2 pt-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyWaDraft(item.id, item.whatsappDraft)}
                                                    className="credix-btn px-3 h-[38px] text-[12px]"
                                                >
                                                    {copiedReviewId === item.id ? 'Pesan Tersalin' : 'Salin Pesan WA'}
                                                </button>
                                                {item.buyerPhone && item.buyerPhone.replace(/\D/g, '').length >= 8 && (
                                                    <a
                                                        href={`https://wa.me/${item.buyerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(item.whatsappDraft)}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="credix-btn-solid px-3.5 h-[38px] text-[12px]"
                                                    >
                                                        Buka WhatsApp
                                                    </a>
                                                )}
                                            </div>
                                            <span className="font-label text-[11.5px] font-semibold text-[#15473E]">
                                                {statusMap[item.status] ?? item.status}
                                            </span>
                                        </div>

                                        {canScreenCod && item.status === 'pending' && (
                                            <div className="flex flex-wrap gap-2 pt-1 border-t border-[#1F3D2B]/10">
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `cod-${item.id}`}
                                                    onClick={() => decideCodReview(item.id, 'wa_confirmed')}
                                                    className="font-label text-[11.5px] font-semibold text-[#15473E] underline py-1"
                                                >
                                                    Tandai WA Konfirmasi
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `cod-${item.id}`}
                                                    onClick={() => decideCodReview(item.id, 'converted_non_cod')}
                                                    className="font-label text-[11.5px] font-semibold text-[#4A551F] underline py-1"
                                                >
                                                    Ubah Non-COD
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `cod-${item.id}`}
                                                    onClick={() => decideCodReview(item.id, 'canceled')}
                                                    className="font-label text-[11.5px] font-semibold text-[#7A1F1A] underline py-1"
                                                >
                                                    Batalkan Kirim
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </AppShell>
    );
}
