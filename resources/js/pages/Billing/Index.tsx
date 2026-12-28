import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { SaasPricingSection } from '../../components/SaasPricingSection';
import { StatCard } from '../../components/StatCard';
import { PlanTierBadge, StatusBadge, type BadgeTone, type PlanTierDisplay } from '../../components/StatusBadge';
import { AppShell } from '../../layouts/AppShell';
import {
    checkoutSaasPlan,
    openMidtransSnapPopup,
    syncSubscriptionOrder,
    type BillingCycle,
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
    status: string;
    paymentType?: string | null;
    snapToken?: string | null;
    paidAt?: string | null;
    expiresAt?: string | null;
    createdAt?: string | null;
}

interface BillingPageProps {
    currentPlan: PlanTierDisplay;
    activeUntil?: string | null;
    plans: SaasPlanProp[];
    subscriptions: SubscriptionRowProp[];
    canPurchase: boolean;
    midtrans: MidtransClientProp;
}

function formatPaymentType(raw?: string | null): string {
    if (!raw) {
        return 'Menunggu dipilih';
    }
    const clean = raw.trim().toLowerCase();
    const map: Record<string, string> = {
        qris: 'QRIS',
        gopay: 'GoPay',
        shopeepay: 'ShopeePay',
        bank_transfer: 'Virtual Account',
        echannel: 'Mandiri Bill',
        permata: 'VA Permata',
        credit_card: 'Kartu Kredit / Debit',
        cstore: 'Gerai Retail',
    };
    return map[clean] ?? raw.replace(/_/g, ' ');
}

function statusBadgeProps(status: string): { label: string; tone: BadgeTone; icon: string } {
    switch (status) {
        case 'paid':
            return { label: 'Lunas', tone: 'ok', icon: 'check_circle' };
        case 'pending':
            return { label: 'Menunggu', tone: 'warn', icon: 'schedule' };
        case 'expired':
            return { label: 'Kedaluwarsa', tone: 'neutral', icon: 'timer_off' };
        case 'canceled':
            return { label: 'Dibatalkan', tone: 'danger', icon: 'cancel' };
        default:
            return { label: 'Gagal', tone: 'danger', icon: 'error' };
    }
}

export default function BillingIndex({
    currentPlan,
    activeUntil,
    plans,
    subscriptions,
    canPurchase,
    midtrans,
}: BillingPageProps) {
    const [intendedPlan, setIntendedPlan] = useState<'plus' | 'pro' | null>(null);
    const [intendedCycle, setIntendedCycle] = useState<BillingCycle>('monthly');
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [syncingOrder, setSyncingOrder] = useState<string | null>(null);
    const [resumingOrder, setResumingOrder] = useState<string | null>(null);
    const [quickCheckoutBusy, setQuickCheckoutBusy] = useState(false);
    const [selectedSub, setSelectedSub] = useState<SubscriptionRowProp | null>(null);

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
        }
    }, []);

    const handleSyncOrder = async (orderCode: string) => {
        setSyncingOrder(orderCode);
        setNotice(null);
        setError(null);
        try {
            const res = await syncSubscriptionOrder(orderCode);
            setNotice(res.message);
            router.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memeriksa status Midtrans.');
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
            setError(err instanceof Error ? err.message : 'Gagal membuka ulang jendela Midtrans Snap.');
        } finally {
            setResumingOrder(null);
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
            setError(err instanceof Error ? err.message : 'Gagal membuka pembayaran Midtrans.');
        } finally {
            setQuickCheckoutBusy(false);
        }
    };

    const columns: DataTableColumn<SubscriptionRowProp>[] = [
        {
            key: 'order',
            header: 'No. Order',
            render: (row) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{row.orderCode}</span>
                    {row.createdAt && <span className="font-body text-[11.5px] text-[#355240]">{row.createdAt}</span>}
                </div>
            ),
        },
        {
            key: 'plan',
            header: 'Paket',
            render: (row) => (
                <div className="flex items-center gap-2">
                    <PlanTierBadge tier={row.planTier} />
                    <span className="font-body text-[12.5px] text-[#355240]">
                        {row.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}
                    </span>
                </div>
            ),
        },
        {
            key: 'method',
            header: 'Metode',
            render: (row) => (
                <span className="font-body text-[13px] text-[#1F3D2B]">{formatPaymentType(row.paymentType)}</span>
            ),
        },
        {
            key: 'amount',
            header: 'Nominal',
            align: 'right',
            render: (row) => (
                <span className="font-mono text-[13px] font-semibold text-[#1F3D2B] tabular-nums whitespace-nowrap">
                    {row.grossAmountFormatted}
                </span>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (row) => {
                const badge = statusBadgeProps(row.status);
                return (
                    <StatusBadge tone={badge.tone} icon={badge.icon}>
                        {badge.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'actions',
            header: 'Aksi',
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
                            <span>{resumingOrder === row.orderCode ? 'Membuka...' : 'Bayar'}</span>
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
                            <span>{syncingOrder === row.orderCode ? 'Cek...' : 'Cek Status'}</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setSelectedSub(row)}
                        className="min-h-[34px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 text-[#1F3D2B] hover:bg-[#E8DCC4]/60 px-3 font-label text-[12px] font-semibold transition-colors"
                    >
                        Detail
                    </button>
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
        <AppShell activeNav="billing" breadcrumb="Paket & Tagihan" showNotifications>
            <PageHeader
                icon="workspace_premium"
                title="Paket"
                accent="& Tagihan SaaS"
                subtitle="Kelola kapasitas toko, akses fitur PMK 37/2025, dan pembayaran Midtrans."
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
                        Tutup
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
                        Tutup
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
                                Selesaikan Aktivasi Paket {intendedPlan === 'pro' ? 'Pro' : 'Plus'}
                            </p>
                            <p className="font-body text-[13px] text-[#E8DCC4]">
                                Akun toko siap digunakan. Lanjutkan pembayaran aman melalui Midtrans Snap.
                            </p>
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
                                ? 'Membuka Midtrans...'
                                : `Bayar Paket ${intendedPlan === 'pro' ? 'Pro' : 'Plus'}`}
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
                    <span>Paket workspace ini dikelola oleh Owner UMKM dan otomatis berlaku untuk akun staf Anda.</span>
                </div>
            )}

            {/* 3 KPI Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    tone="hero"
                    icon="workspace_premium"
                    label="Paket Workspace"
                    value={planTitle}
                    hint={activeUntil ? `Aktif hingga ${activeUntil}` : 'Berlaku untuk seluruh tim toko'}
                />
                <StatCard
                    icon="event_available"
                    label="Masa Aktif"
                    value={activeUntil ?? 'Tanpa Batas'}
                    hint={
                        currentPlan === 'free'
                            ? 'Paket dasar tanpa tagihan bulanan'
                            : 'Aktivasi instan setelah pembayaran lunas'
                    }
                />
                <StatCard
                    icon="payments"
                    label="Gateway Midtrans"
                    value={
                        midtrans.configured ? (midtrans.isProduction ? 'Live Aktif' : 'Sandbox Aktif') : 'Belum Aktif'
                    }
                    badge={
                        <StatusBadge
                            tone={midtrans.configured ? 'ok' : 'warn'}
                            icon={midtrans.configured ? 'verified' : 'warning'}
                        >
                            {midtrans.configured ? 'Snap JS Siap' : 'Konfigurasi'}
                        </StatusBadge>
                    }
                    hint="QRIS, Virtual Account, e-Wallet, Kartu"
                />
            </div>

            {/* SaaS Plan Selector */}
            <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">Pilih Paket Langganan</h2>
                        <p className="font-body text-[13px] text-[#355240]">
                            Upgrade berlaku otomatis untuk Owner dan seluruh staf dalam workspace yang sama.
                        </p>
                    </div>
                </div>

                <SaasPricingSection
                    plans={plans}
                    signedIn
                    currentPlan={currentPlan}
                    canPurchase={canPurchase}
                    midtrans={midtrans}
                    initialHighlightPlan={intendedPlan}
                    initialCycle={intendedCycle}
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
                            Riwayat Pembayaran Midtrans
                        </h2>
                        <p className="font-body text-[13px] text-[#355240]">
                            Klik Bayar untuk melanjutkan transaksi tertunda atau Cek Status untuk menyinkronkan ke
                            Midtrans.
                        </p>
                    </div>
                    <StatusBadge tone="neutral" icon="receipt_long">
                        {subscriptions.length} transaksi
                    </StatusBadge>
                </div>

                <DataTable
                    caption="Riwayat pembayaran langganan Midtrans"
                    columns={columns}
                    rows={subscriptions}
                    rowKey={(row) => row.id}
                    pageSize={6}
                    itemLabel="transaksi"
                    emptyIcon="receipt_long"
                    emptyTitle="Belum ada transaksi Midtrans"
                    emptyDescription="Pilih paket Plus atau Pro di atas untuk memulai pembayaran aman melalui Midtrans Snap."
                />
            </section>

            <Modal
                open={selectedSub !== null}
                onClose={() => setSelectedSub(null)}
                title="Detail Tagihan Midtrans"
                subtitle={selectedSub?.orderCode}
                icon="receipt_long"
                size="sm"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedSub(null)}
                        className="min-h-[40px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-5 font-label text-[13px] font-semibold transition-colors"
                    >
                        Tutup
                    </button>
                }
            >
                {selectedSub && (
                    <dl className="grid grid-cols-1 gap-3 font-body text-[13.5px]">
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">No. Order</dt>
                            <dd className="font-mono font-semibold text-[#1F3D2B]">{selectedSub.orderCode}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Paket</dt>
                            <dd className="flex items-center gap-2">
                                <PlanTierBadge tier={selectedSub.planTier} />
                                <span className="text-[#1F3D2B]">
                                    {selectedSub.billingCycle === 'yearly' ? 'Tahunan (365 hari)' : 'Bulanan (30 hari)'}
                                </span>
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Nominal</dt>
                            <dd className="font-mono font-bold text-[#1F3D2B] tabular-nums">
                                {selectedSub.grossAmountFormatted}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Metode Pembayaran</dt>
                            <dd className="font-medium text-[#1F3D2B]">{formatPaymentType(selectedSub.paymentType)}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Status</dt>
                            <dd>
                                {(() => {
                                    const badge = statusBadgeProps(selectedSub.status);
                                    return (
                                        <StatusBadge tone={badge.tone} icon={badge.icon}>
                                            {badge.label}
                                        </StatusBadge>
                                    );
                                })()}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Dibuat</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.createdAt ?? '-'}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-b border-[#1F3D2B]/10 pb-2.5">
                            <dt className="text-[#355240]">Dibayar</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.paidAt ?? '-'}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-[#355240]">Berlaku Hingga</dt>
                            <dd className="font-mono text-[12.5px] text-[#1F3D2B]">{selectedSub.expiresAt ?? '-'}</dd>
                        </div>
                    </dl>
                )}
            </Modal>
        </AppShell>
    );
}
