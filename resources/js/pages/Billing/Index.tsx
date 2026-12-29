import { Link, router } from '@inertiajs/react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { SaasPricingSection } from '../../components/SaasPricingSection';
import { StatCard } from '../../components/StatCard';
import { PlanTierBadge, StatusBadge, type BadgeTone, type PlanTierDisplay } from '../../components/StatusBadge';
import { AppShell } from '../../layouts/AppShell';
import {
    cancelSubscriptionOrder,
    checkoutSaasPlan,
    fetchCheckoutQuote,
    openMidtransSnapPopup,
    startSaasFreeTrial,
    syncSubscriptionOrder,
    type BillingCycle,
    type CheckoutQuoteResponse,
    type MidtransClientProp,
    type SaasPlanProp,
} from '../../lib/midtransSnap';

interface SubscriptionRowProp {
    id: number;
    orderCode: string;
    planTier: 'free' | 'plus' | 'pro';
    planLabel: string;
    billingCycle: BillingCycle;
    grossAmountIdr: number;
    grossAmountFormatted: string;
    voucherCode?: string | null;
    discountIdr?: number;
    prorateCreditIdr?: number;
    isTrial?: boolean;
    status: string;
    paymentType?: string | null;
    snapToken?: string | null;
    receiptUrl?: string | null;
    paidAt?: string | null;
    expiresAt?: string | null;
    paymentExpiresAt?: string | null;
    isPaymentExpired?: boolean;
    createdAt?: string | null;
}

interface BillingPageProps {
    currentPlan: PlanTierDisplay;
    activeUntil?: string | null;
    daysRemaining?: number | null;
    storeCount?: number;
    maxStores?: number | null;
    staffCount?: number;
    maxStaff?: number | null;
    isOverQuota?: boolean;
    canStartTrial?: boolean;
    hasUsedTrial?: boolean;
    plans: SaasPlanProp[];
    subscriptions: SubscriptionRowProp[];
    canPurchase: boolean;
    midtrans: MidtransClientProp;
}

function formatPaymentType(raw: string | null | undefined, t: (key: string) => string): string {
    if (!raw) {
        return t('billing.methodPending');
    }
    const clean = raw.trim().toLowerCase();
    const map: Record<string, string> = {
        free_trial: 'Trial Gratis 7 Hari',
        voucher_100: 'Voucher 100%',
        qris: 'QRIS',
        gopay: 'GoPay',
        shopeepay: 'ShopeePay',
        bank_transfer: 'Virtual Account',
        echannel: 'Mandiri Bill',
        permata: 'VA Permata',
        credit_card: t('billing.methodCard'),
        cstore: t('billing.methodRetail'),
    };
    return map[clean] ?? raw.replace(/_/g, ' ');
}

function statusBadgeProps(
    status: string,
    t: (key: string) => string,
): { label: string; tone: BadgeTone; icon: string } {
    switch (status) {
        case 'paid':
            return { label: t('billing.statusPaid'), tone: 'ok', icon: 'check_circle' };
        case 'pending':
            return { label: t('billing.statusPending'), tone: 'warn', icon: 'schedule' };
        case 'expired':
            return { label: t('billing.statusExpired'), tone: 'neutral', icon: 'timer_off' };
        case 'canceled':
            return { label: t('billing.statusCanceled'), tone: 'danger', icon: 'cancel' };
        case 'refunded':
            return { label: 'Refund', tone: 'warn', icon: 'currency_exchange' };
        default:
            return { label: t('billing.statusFailed'), tone: 'danger', icon: 'error' };
    }
}

export default function BillingIndex({
    currentPlan,
    activeUntil,
    daysRemaining,
    storeCount = 0,
    maxStores = null,
    staffCount = 0,
    maxStaff = null,
    isOverQuota = false,
    canStartTrial = false,
    plans,
    subscriptions,
    canPurchase,
    midtrans,
}: BillingPageProps) {
    const { t } = useTranslation();
    const [intendedPlan, setIntendedPlan] = useState<'plus' | 'pro' | null>(null);
    const [intendedCycle, setIntendedCycle] = useState<BillingCycle>('monthly');
    const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('monthly');
    const [voucherDraft, setVoucherDraft] = useState('');
    const [appliedVoucher, setAppliedVoucher] = useState('');
    const [voucherNote, setVoucherNote] = useState<string | null>(null);
    const [quotesByTier, setQuotesByTier] = useState<Partial<Record<'plus' | 'pro', CheckoutQuoteResponse | null>>>({});
    const [applyingVoucher, setApplyingVoucher] = useState(false);
    const [trialBusy, setTrialBusy] = useState<'plus' | 'pro' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [syncingOrder, setSyncingOrder] = useState<string | null>(null);
    const [resumingOrder, setResumingOrder] = useState<string | null>(null);
    const [cancelingOrder, setCancelingOrder] = useState<string | null>(null);
    const [confirmCancelSub, setConfirmCancelSub] = useState<SubscriptionRowProp | null>(null);
    const [quickCheckoutBusy, setQuickCheckoutBusy] = useState(false);
    const [selectedSub, setSelectedSub] = useState<SubscriptionRowProp | null>(null);

    const refreshQuotes = useCallback(
        async (cycleValue: BillingCycle, codeValue: string, showFeedback: boolean) => {
            if (!canPurchase) {
                return;
            }
            if (showFeedback) {
                setApplyingVoucher(true);
                setError(null);
            }
            try {
                const [plusQ, proQ] = await Promise.all([
                    fetchCheckoutQuote({ planTier: 'plus', billingCycle: cycleValue, voucherCode: codeValue }),
                    fetchCheckoutQuote({ planTier: 'pro', billingCycle: cycleValue, voucherCode: codeValue }),
                ]);
                setQuotesByTier({ plus: plusQ, pro: proQ });
                const normalized = proQ.voucherCode ?? plusQ.voucherCode ?? '';
                setAppliedVoucher(normalized);
                const desc = proQ.voucherDescription ?? plusQ.voucherDescription;
                setVoucherNote(normalized ? `${normalized}${desc ? ` · ${desc}` : ''}` : null);
            } catch (err) {
                if (showFeedback) {
                    setError(err instanceof Error ? err.message : 'Kode voucher tidak valid.');
                    setAppliedVoucher('');
                    setVoucherNote(null);
                    setQuotesByTier({});
                }
            } finally {
                if (showFeedback) {
                    setApplyingVoucher(false);
                }
            }
        },
        [canPurchase],
    );

    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }
        const params = new URLSearchParams(window.location.search);
        const planParam = params.get('plan')?.trim().toLowerCase();
        if (planParam === 'plus' || planParam === 'pro') {
            setIntendedPlan(planParam);
        }
        const cycleParam = params.get('cycle')?.trim().toLowerCase();
        if (cycleParam === 'yearly') {
            setIntendedCycle('yearly');
            setSelectedCycle('yearly');
        }
    }, []);

    useEffect(() => {
        if (canPurchase) {
            void refreshQuotes(selectedCycle, appliedVoucher, false);
        }
    }, [canPurchase, selectedCycle, appliedVoucher, currentPlan, refreshQuotes]);

    const handleApplyVoucher = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const code = voucherDraft.trim().toUpperCase();
        if (!code) {
            setAppliedVoucher('');
            setVoucherNote(null);
            void refreshQuotes(selectedCycle, '', false);
            return;
        }
        void refreshQuotes(selectedCycle, code, true);
    };

    const handleStartTrial = async (tier: 'plus' | 'pro') => {
        setTrialBusy(tier);
        setNotice(null);
        setError(null);
        try {
            const res = await startSaasFreeTrial(tier);
            setNotice(res.message);
            router.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memulai uji coba gratis.');
        } finally {
            setTrialBusy(null);
        }
    };

    const handleSyncOrder = async (orderCode: string) => {
        setSyncingOrder(orderCode);
        setNotice(null);
        setError(null);
        try {
            const res = await syncSubscriptionOrder(orderCode);
            setNotice(res.message);
            router.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('billing.errCheckStatus'));
        } finally {
            setSyncingOrder(null);
        }
    };

    const handleResumePayment = async (row: SubscriptionRowProp) => {
        if (!row.snapToken) {
            return;
        }
        setResumingOrder(row.orderCode);
        setNotice(null);
        setError(null);
        try {
            await openMidtransSnapPopup({
                token: row.snapToken,
                orderCode: row.orderCode,
                midtrans,
                onNotice: (msg) => setNotice(msg),
                onError: (msg) => setError(msg),
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('billing.errReopenSnap'));
        } finally {
            setResumingOrder(null);
        }
    };

    const handleConfirmCancelOrder = async () => {
        if (!confirmCancelSub) {
            return;
        }
        const targetCode = confirmCancelSub.orderCode;
        setCancelingOrder(targetCode);
        setNotice(null);
        setError(null);
        try {
            const res = await cancelSubscriptionOrder(targetCode);
            setNotice(res.message);
            setConfirmCancelSub(null);
            router.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membatalkan invoice Midtrans.');
            setConfirmCancelSub(null);
        } finally {
            setCancelingOrder(null);
        }
    };

    const handleQuickIntendedCheckout = async () => {
        if (!intendedPlan) {
            return;
        }
        setQuickCheckoutBusy(true);
        setNotice(null);
        setError(null);
        try {
            await checkoutSaasPlan({
                planTier: intendedPlan,
                billingCycle: intendedCycle,
                midtrans,
                onNotice: (msg) => setNotice(msg),
                onError: (msg) => setError(msg),
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('billing.errOpenMidtrans'));
        } finally {
            setQuickCheckoutBusy(false);
        }
    };

    const columns: DataTableColumn<SubscriptionRowProp>[] = [
        {
            key: 'order',
            header: t('billing.colOrderNo'),
            render: (row) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{row.orderCode}</span>
                    {row.createdAt && <span className="font-body text-[11.5px] text-[#355240]">{row.createdAt}</span>}
                    {row.status === 'pending' && row.paymentExpiresAt && (
                        <span className="font-body text-[11px] text-[#855718]">
                            Batas bayar: {row.paymentExpiresAt}
                        </span>
                    )}
                </div>
            ),
        },
        {
            key: 'plan',
            header: t('billing.colPlan'),
            render: (row) => (
                <div className="flex items-center gap-2">
                    <PlanTierBadge tier={row.planTier} />
                    <span className="font-body text-[12.5px] text-[#355240]">
                        {row.billingCycle === 'yearly' ? t('billing.cycleYearly') : t('billing.cycleMonthly')}
                    </span>
                </div>
            ),
        },
        {
            key: 'method',
            header: t('billing.colMethod'),
            render: (row) => (
                <span className="font-body text-[13px] text-[#1F3D2B]">{formatPaymentType(row.paymentType, t)}</span>
            ),
        },
        {
            key: 'amount',
            header: t('billing.colAmount'),
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[13px] font-semibold text-[#1F3D2B] tabular-nums whitespace-nowrap">
                    {row.grossAmountFormatted}
                </span>
            ),
        },
        {
            key: 'status',
            header: t('adminUi.colStatus'),
            render: (row) => {
                const badge = statusBadgeProps(row.status, t);
                return (
                    <StatusBadge tone={badge.tone} icon={badge.icon}>
                        {badge.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'actions',
            header: t('adminUi.colActions'),
            align: 'right',
            render: (row) => (
                <div className="inline-flex items-center justify-end gap-2">
                    {canPurchase && row.status === 'pending' && row.snapToken && (
                        <button
                            type="button"
                            disabled={resumingOrder === row.orderCode}
                            onClick={() => void handleResumePayment(row)}
                            className="min-h-[34px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-3.5 font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                payments
                            </span>
                            <span>
                                {resumingOrder === row.orderCode ? t('billing.openingBtn') : t('billing.payBtn')}
                            </span>
                        </button>
                    )}

                    {canPurchase && row.status === 'pending' && (
                        <button
                            type="button"
                            disabled={syncingOrder === row.orderCode}
                            onClick={() => void handleSyncOrder(row.orderCode)}
                            className="min-h-[34px] rounded-full bg-[#E8DCC4] text-[#1F3D2B] hover:bg-[#DFD1B4] px-3 font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                sync
                            </span>
                            <span>
                                {syncingOrder === row.orderCode
                                    ? t('billing.checkingBtn')
                                    : t('billing.checkStatusBtn')}
                            </span>
                        </button>
                    )}

                    {canPurchase && row.status === 'pending' && (
                        <button
                            type="button"
                            disabled={cancelingOrder === row.orderCode}
                            onClick={() => setConfirmCancelSub(row)}
                            className="min-h-[34px] rounded-full bg-[#F7E4E2] text-[#7A1F1A] hover:bg-[#F2D3D0] px-3 font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                close
                            </span>
                            <span>Batalkan</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setSelectedSub(row)}
                        className="min-h-[34px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 text-[#1F3D2B] hover:bg-[#E8DCC4]/60 px-3 font-label text-[12px] font-semibold transition-colors"
                    >
                        {t('adminUi.colDetail')}
                    </button>

                    {row.receiptUrl && (
                        <a
                            href={row.receiptUrl}
                            className="min-h-[34px] rounded-full bg-[#EDF1DC] text-[#1F3D2B] hover:bg-[#DFE6C2] px-3 font-label text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                receipt
                            </span>
                            <span>Kwitansi</span>
                        </a>
                    )}
                </div>
            ),
        },
    ];

    const planTitle =
        currentPlan === 'pro'
            ? 'Pro'
            : currentPlan === 'plus'
              ? 'Plus'
              : currentPlan === 'internal'
                ? 'Internal'
                : 'Free';

    return (
        <AppShell activeNav="billing" breadcrumb={t('billing.breadcrumb')} showNotifications>
            <PageHeader
                icon="workspace_premium"
                title={t('billing.title')}
                accent={t('billing.accent')}
                subtitle={t('billing.subtitle')}
                badge={<PlanTierBadge tier={currentPlan} />}
            />

            {notice && (
                <div
                    role="status"
                    className="rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/25 px-5 py-3 flex items-center justify-between gap-3 font-body text-[13.5px] text-[#1F3D2B]"
                >
                    <span>{notice}</span>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 shrink-0"
                    >
                        {t('common.close')}
                    </button>
                </div>
            )}

            {error && (
                <div
                    role="alert"
                    className="rounded-[16px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-5 py-3 flex items-center justify-between gap-3 font-body text-[13.5px] text-[#7A1F1A]"
                >
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => setError(null)}
                        className="font-label text-[12px] font-semibold text-[#7A1F1A] underline underline-offset-2 shrink-0"
                    >
                        {t('common.close')}
                    </button>
                </div>
            )}

            {canPurchase && intendedPlan && intendedPlan !== currentPlan && (
                <div className="rounded-[20px] bg-[#1F3D2B] text-[#FAF8F3] p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-[12px] bg-white/12 text-[#C2D275] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                payments
                            </span>
                        </div>
                        <div className="min-w-0">
                            <p className="font-title text-[15px] font-semibold text-[#FAF8F3]">
                                {t('billing.finishPlanTitle', { plan: intendedPlan === 'pro' ? 'Pro' : 'Plus' })}
                            </p>
                            <p className="font-body text-[13px] text-[#E8DCC4]">{t('billing.finishPlanSub')}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={quickCheckoutBusy}
                        onClick={() => void handleQuickIntendedCheckout()}
                        className="min-h-[44px] rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] px-5 font-label text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 shrink-0"
                    >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            payments
                        </span>
                        <span>
                            {quickCheckoutBusy
                                ? t('billing.openingMidtrans')
                                : t('billing.payPlanBtn', { plan: intendedPlan === 'pro' ? 'Pro' : 'Plus' })}
                        </span>
                    </button>
                </div>
            )}

            {!canPurchase && (
                <div
                    role="status"
                    className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/25 px-5 py-3 flex items-center gap-3 font-body text-[13.5px] text-[#613E0E]"
                >
                    <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                        info
                    </span>
                    <span>{t('billing.staffNotice')}</span>
                </div>
            )}

            {canPurchase && canStartTrial && (
                <div className="rounded-[20px] bg-[#EDF1DC] border border-[#4A551F]/30 p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-[12px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                rocket_launch
                            </span>
                        </div>
                        <div className="min-w-0">
                            <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                Coba Gratis 7 Hari Tanpa Kartu Kredit
                            </p>
                            <p className="font-body text-[13px] text-[#355240]">
                                Aktifkan masa uji coba Plus atau Pro sekarang. Setelah 7 hari otomatis kembali ke Free
                                bila belum berlangganan.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            disabled={trialBusy !== null}
                            onClick={() => void handleStartTrial('plus')}
                            className="min-h-[42px] rounded-full bg-white border border-[#1F3D2B]/20 text-[#1F3D2B] hover:bg-[#E8DCC4] px-4 font-label text-[13px] font-semibold transition-colors disabled:opacity-60"
                        >
                            {trialBusy === 'plus' ? 'Mengaktifkan...' : 'Trial Plus 7 Hari'}
                        </button>
                        <button
                            type="button"
                            disabled={trialBusy !== null}
                            onClick={() => void handleStartTrial('pro')}
                            className="min-h-[42px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-5 font-label text-[13px] font-semibold transition-colors disabled:opacity-60"
                        >
                            {trialBusy === 'pro' ? 'Mengaktifkan...' : 'Trial Pro 7 Hari'}
                        </button>
                    </div>
                </div>
            )}

            {/* Quota warning after auto-downgrade or exceeding limits */}
            {isOverQuota && (
                <div
                    role="status"
                    className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/25 px-5 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-[13.5px] text-[#613E0E]"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                            warning
                        </span>
                        <span>
                            Penggunaan toko ({storeCount}/{maxStores ?? 'Tak terbatas'}) atau staf ({staffCount}/
                            {maxStaff ?? 'Tak terbatas'}) melebihi kuota paket {planTitle}. Data lama tetap aman, namun
                            penambahan toko atau staf baru dikunci hingga upgrade paket atau penyesuaian toko.
                        </span>
                    </div>
                    <Link
                        href="/ingest"
                        className="min-h-[36px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-4 font-label text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            store
                        </span>
                        <span>Atur Toko Aktif</span>
                    </Link>
                </div>
            )}

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    tone="hero"
                    icon="workspace_premium"
                    label={t('billing.kpiPlan')}
                    value={planTitle}
                    hint={activeUntil ? t('billing.activeUntil', { date: activeUntil }) : t('billing.appliesToTeam')}
                />
                <StatCard
                    icon="event_available"
                    label={t('billing.kpiValidity')}
                    value={
                        typeof daysRemaining === 'number'
                            ? `${daysRemaining} Hari`
                            : (activeUntil ?? t('billing.unlimited'))
                    }
                    hint={
                        currentPlan === 'free'
                            ? t('billing.freeHint')
                            : activeUntil
                              ? `Perpanjangan sebelum ${activeUntil}`
                              : t('billing.paidHint')
                    }
                />
                <StatCard
                    icon="storefront"
                    label="Kuota Toko & Tim"
                    value={`${storeCount}/${typeof maxStores === 'number' ? maxStores : 'Tak terbatas'} toko`}
                    badge={
                        <StatusBadge tone={isOverQuota ? 'warn' : 'ok'} icon={isOverQuota ? 'warning' : 'groups'}>
                            {`${staffCount}/${typeof maxStaff === 'number' ? maxStaff : 'Tak terbatas'} staf`}
                        </StatusBadge>
                    }
                    hint="Kapasitas kanal marketplace & akun staf"
                />
                <StatCard
                    icon="payments"
                    label={t('billing.kpiGateway')}
                    value={
                        midtrans.configured
                            ? midtrans.isProduction
                                ? t('billing.liveActive')
                                : t('billing.sandboxActive')
                            : t('billing.notActive')
                    }
                    badge={
                        <StatusBadge
                            tone={midtrans.configured ? 'ok' : 'warn'}
                            icon={midtrans.configured ? 'verified' : 'warning'}
                        >
                            {midtrans.configured ? t('billing.snapReady') : t('billing.configureBadge')}
                        </StatusBadge>
                    }
                    hint="Anti-ganda & kedaluwarsa otomatis 60 menit"
                />
            </div>

            {/* SaaS Plan Selector */}
            <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                            {t('billing.choosePlanTitle')}
                        </h2>
                        <p className="font-body text-[13px] text-[#355240]">
                            Upgrade berlaku otomatis untuk Owner dan seluruh staf; upgrade dari Plus aktif otomatis
                            memotong sisa hari prorate.
                        </p>
                    </div>

                    {canPurchase && (
                        <form onSubmit={handleApplyVoucher} className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={voucherDraft}
                                onChange={(e) => setVoucherDraft(e.target.value.toUpperCase())}
                                placeholder="Kode voucher promo..."
                                aria-label="Kode voucher promo"
                                className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/18 px-4 min-h-[38px] font-mono text-[12.5px] uppercase text-[#1F3D2B] w-[190px]"
                            />
                            <button
                                type="submit"
                                disabled={applyingVoucher}
                                className="min-h-[38px] rounded-full bg-[#E8DCC4] text-[#1F3D2B] hover:bg-[#DFD1B4] px-4 font-label text-[12.5px] font-semibold disabled:opacity-60"
                            >
                                {applyingVoucher ? 'Cek...' : 'Terapkan'}
                            </button>
                            {voucherNote && (
                                <StatusBadge tone="ok" icon="sell">
                                    {voucherNote}
                                </StatusBadge>
                            )}
                        </form>
                    )}
                </div>

                <SaasPricingSection
                    plans={plans}
                    signedIn
                    currentPlan={currentPlan}
                    canPurchase={canPurchase}
                    midtrans={midtrans}
                    initialHighlightPlan={intendedPlan}
                    initialCycle={intendedCycle}
                    voucherCode={appliedVoucher}
                    quotesByTier={quotesByTier}
                    onCycleChange={(next) => setSelectedCycle(next)}
                    variant="workspace"
                    onNotice={(msg) => setNotice(msg)}
                    onError={(msg) => setError(msg)}
                />
            </section>

            {/* Billing & Invoice History */}
            <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                            {t('billing.historyTitle')}
                        </h2>
                        <p className="font-body text-[13px] text-[#355240]">{t('billing.historySub')}</p>
                    </div>
                    <StatusBadge tone="neutral" icon="receipt_long">
                        {t('billing.txCount', { count: subscriptions.length })}
                    </StatusBadge>
                </div>

                <DataTable
                    caption={t('billing.historyCaption')}
                    columns={columns}
                    rows={subscriptions}
                    rowKey={(row) => row.id}
                    pageSize={6}
                    itemLabel={t('billing.txItemLabel')}
                    emptyIcon="receipt_long"
                    emptyTitle={t('billing.historyEmptyTitle')}
                    emptyDescription={t('billing.historyEmptyDesc')}
                />
            </section>

            <Modal
                open={selectedSub !== null}
                onClose={() => setSelectedSub(null)}
                title={t('billing.invoiceDetailTitle')}
                subtitle={selectedSub?.orderCode}
                icon="receipt_long"
                size="sm"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedSub(null)}
                        className="min-h-[40px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-5 font-label text-[13px] font-semibold transition-colors"
                    >
                        {t('common.close')}
                    </button>
                }
            >
                {selectedSub && (
                    <dl className="grid grid-cols-1 gap-3 font-body text-[13.5px]">
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.colOrderNo')}</dt>
                            <dd className="font-mono font-semibold text-[#1F3D2B]">{selectedSub.orderCode}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.colPlan')}</dt>
                            <dd className="flex items-center gap-2">
                                <PlanTierBadge tier={selectedSub.planTier} />
                                <span className="text-[#1F3D2B]">
                                    {selectedSub.billingCycle === 'yearly'
                                        ? t('billing.cycleYearlyDays')
                                        : t('billing.cycleMonthlyDays')}
                                </span>
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.colAmount')}</dt>
                            <dd className="font-mono font-bold text-[#1F3D2B] tabular-nums">
                                {selectedSub.grossAmountFormatted}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.paymentMethodLabel')}</dt>
                            <dd className="font-medium text-[#1F3D2B]">
                                {formatPaymentType(selectedSub.paymentType, t)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('adminUi.colStatus')}</dt>
                            <dd>
                                {(() => {
                                    const badge = statusBadgeProps(selectedSub.status, t);
                                    return (
                                        <StatusBadge tone={badge.tone} icon={badge.icon}>
                                            {badge.label}
                                        </StatusBadge>
                                    );
                                })()}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.createdAtLabel')}</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.createdAt ?? '-'}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Batas Bayar</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">
                                {selectedSub.paymentExpiresAt ?? '-'}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">{t('billing.paidAtLabel')}</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.paidAt ?? '-'}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-[#355240]">{t('billing.expiresAtLabel')}</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.expiresAt ?? '-'}</dd>
                        </div>
                        {(selectedSub.prorateCreditIdr ?? 0) > 0 && (
                            <div className="flex items-center justify-between gap-3 border-t border-[#1F3D2B]/10 pt-2.5">
                                <dt className="text-[#355240]">Kredit Prorate Plus</dt>
                                <dd className="font-mono text-[12.5px] text-[#15473E]">
                                    -Rp {(selectedSub.prorateCreditIdr ?? 0).toLocaleString('id-ID')}
                                </dd>
                            </div>
                        )}
                        {(selectedSub.discountIdr ?? 0) > 0 && (
                            <div className="flex items-center justify-between gap-3 border-t border-[#1F3D2B]/10 pt-2.5">
                                <dt className="text-[#355240]">
                                    Diskon Voucher {selectedSub.voucherCode ? `(${selectedSub.voucherCode})` : ''}
                                </dt>
                                <dd className="font-mono text-[12.5px] text-[#15473E]">
                                    -Rp {(selectedSub.discountIdr ?? 0).toLocaleString('id-ID')}
                                </dd>
                            </div>
                        )}
                        {selectedSub.receiptUrl && (
                            <div className="pt-2 flex justify-end">
                                <a
                                    href={selectedSub.receiptUrl}
                                    className="min-h-[38px] rounded-full bg-[#EDF1DC] text-[#1F3D2B] hover:bg-[#DFE6C2] px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                        download
                                    </span>
                                    <span>Unduh Kwitansi PDF</span>
                                </a>
                            </div>
                        )}
                    </dl>
                )}
            </Modal>

            <Modal
                open={confirmCancelSub !== null}
                onClose={() => !cancelingOrder && setConfirmCancelSub(null)}
                title="Batalkan Tagihan Tertunda?"
                subtitle={confirmCancelSub?.orderCode}
                icon="cancel"
                size="sm"
                footer={
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            autoFocus
                            disabled={cancelingOrder !== null}
                            onClick={() => setConfirmCancelSub(null)}
                            className="min-h-[40px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 text-[#1F3D2B] hover:bg-[#E8DCC4]/60 px-4 font-label text-[13px] font-semibold"
                        >
                            Kembali
                        </button>
                        <button
                            type="button"
                            disabled={cancelingOrder !== null}
                            onClick={() => void handleConfirmCancelOrder()}
                            className="min-h-[40px] rounded-full bg-[#9B2C26] text-[#FAF8F3] hover:bg-[#7A1F1A] px-5 font-label text-[13px] font-semibold disabled:opacity-60"
                        >
                            {cancelingOrder ? 'Membatalkan...' : 'Ya, Batalkan'}
                        </button>
                    </div>
                }
            >
                {confirmCancelSub && (
                    <p className="font-body text-[13.5px] text-[#355240]">
                        Tagihan <strong className="font-mono text-[#1F3D2B]">{confirmCancelSub.orderCode}</strong>{' '}
                        senilai <strong className="text-[#1F3D2B]">{confirmCancelSub.grossAmountFormatted}</strong> akan
                        dibatalkan di Midtrans dan di database agar VA/QRIS lama tidak terbayar secara tidak sengaja.
                    </p>
                )}
            </Modal>
        </AppShell>
    );
}
