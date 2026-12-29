import { router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FormError } from '../../components/FormError';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { PlanTierBadge, StatusBadge, type BadgeTone, type PlanTierDisplay } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

interface SubscriptionsSummary {
    totalOrders: number;
    paidCount: number;
    pendingCount: number;
    expiredCount: number;
    canceledCount: number;
    refundedCount: number;
    failedCount: number;
    totalRevenueIdr: number;
    totalRevenueFormatted: string;
    activePaidWorkspaces: number;
}

interface AdminSubscriptionRow {
    id: number;
    orderCode: string;
    ownerId: number;
    ownerName: string;
    ownerEmail: string;
    entityName: string;
    ownerCurrentPlan: string;
    planTier: PlanTierDisplay;
    planLabel: string;
    billingCycle: 'monthly' | 'yearly';
    grossAmountIdr: number;
    grossAmountFormatted: string;
    voucherCode?: string | null;
    discountIdr?: number;
    prorateCreditIdr?: number;
    isTrial?: boolean;
    receiptUrl?: string | null;
    status: string;
    paymentType?: string | null;
    midtransTransactionId?: string | null;
    paidAt?: string | null;
    expiresAt?: string | null;
    paymentExpiresAt?: string | null;
    isPaymentExpired?: boolean;
    createdAt?: string | null;
}

interface VoucherRow {
    id: number;
    code: string;
    description: string;
    discountPercent: number;
    discountAmountIdr: number;
    minPlanTier: string;
    maxUses?: number | null;
    usedCount: number;
    validUntil?: string | null;
    active: boolean;
}

interface Props {
    summary: SubscriptionsSummary;
    subscriptions: AdminSubscriptionRow[];
    vouchers?: VoucherRow[];
}

type StatusFilter = 'all' | 'paid' | 'pending' | 'expired' | 'canceled' | 'refunded';

function statusBadgeMeta(status: string): { label: string; tone: BadgeTone; icon: string } {
    switch (status) {
        case 'paid':
            return { label: 'Lunas', tone: 'ok', icon: 'check_circle' };
        case 'pending':
            return { label: 'Menunggu', tone: 'warn', icon: 'schedule' };
        case 'expired':
            return { label: 'Kedaluwarsa', tone: 'neutral', icon: 'timer_off' };
        case 'canceled':
            return { label: 'Dibatalkan', tone: 'danger', icon: 'cancel' };
        case 'refunded':
            return { label: 'Refund', tone: 'warn', icon: 'currency_exchange' };
        default:
            return { label: 'Gagal', tone: 'danger', icon: 'error' };
    }
}

export default function SuperAdminSubscriptions({ summary, subscriptions, vouchers = [] }: Props) {
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [search, setSearch] = useState('');
    const [tablePage, setTablePage] = useState(1);
    const [busyOrder, setBusyOrder] = useState<string | null>(null);
    const [selectedSub, setSelectedSub] = useState<AdminSubscriptionRow | null>(null);
    const [cancelTarget, setCancelTarget] = useState<AdminSubscriptionRow | null>(null);
    const [voucherModalOpen, setVoucherModalOpen] = useState(false);

    const voucherForm = useForm({
        code: '',
        description: '',
        discount_percent: 20,
        discount_amount_idr: 0,
        min_plan_tier: '',
        max_uses: 100,
        valid_days: 30,
    });

    const handleCreateVoucher = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        voucherForm.post('/admin/vouchers', {
            preserveScroll: true,
            onSuccess: () => {
                voucherForm.reset('code', 'description');
                setVoucherModalOpen(false);
            },
        });
    };

    const handleToggleVoucher = (voucherId: number) => {
        router.patch(`/admin/vouchers/${voucherId}/toggle`, {}, { preserveScroll: true });
    };

    const query = search.trim().toLowerCase();
    const filtered = subscriptions.filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) {
            return false;
        }
        if (!query) {
            return true;
        }
        return (
            item.orderCode.toLowerCase().includes(query) ||
            item.ownerName.toLowerCase().includes(query) ||
            item.ownerEmail.toLowerCase().includes(query) ||
            item.entityName.toLowerCase().includes(query)
        );
    });

    const handleSync = (orderCode: string) => {
        setBusyOrder(orderCode);
        router.patch(
            `/admin/subscriptions/${encodeURIComponent(orderCode)}/sync`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyOrder(null),
            },
        );
    };

    const confirmCancel = () => {
        if (!cancelTarget) {
            return;
        }
        const orderCode = cancelTarget.orderCode;
        setBusyOrder(orderCode);
        router.post(
            `/admin/subscriptions/${encodeURIComponent(orderCode)}/cancel`,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusyOrder(null);
                    setCancelTarget(null);
                },
            },
        );
    };

    const filters: { key: StatusFilter; label: string; count: number }[] = [
        { key: 'all', label: 'Semua', count: summary.totalOrders },
        { key: 'paid', label: 'Lunas', count: summary.paidCount },
        { key: 'pending', label: 'Menunggu', count: summary.pendingCount },
        { key: 'expired', label: 'Kedaluwarsa', count: summary.expiredCount },
        { key: 'canceled', label: 'Dibatalkan', count: summary.canceledCount },
        { key: 'refunded', label: 'Refund', count: summary.refundedCount },
    ];

    const columns: DataTableColumn<AdminSubscriptionRow>[] = [
        {
            key: 'order',
            header: 'Order Midtrans',
            render: (row) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{row.orderCode}</span>
                    <span className="font-body text-[11.5px] text-[#355240]">{row.createdAt ?? '-'}</span>
                </div>
            ),
        },
        {
            key: 'tenant',
            header: 'Toko UMKM',
            render: (row) => (
                <div className="flex flex-col">
                    <span className="font-title text-[13px] font-semibold text-[#1F3D2B]">{row.entityName}</span>
                    <span className="font-body text-[11.5px] text-[#355240]">{row.ownerEmail}</span>
                </div>
            ),
        },
        {
            key: 'plan',
            header: 'Paket',
            render: (row) => (
                <div className="flex items-center gap-2">
                    <PlanTierBadge tier={row.planTier} />
                    <span className="font-body text-[12px] text-[#355240]">
                        {row.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}
                    </span>
                </div>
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
                const badge = statusBadgeMeta(row.status);
                return (
                    <div className="flex flex-col items-start gap-1">
                        <StatusBadge tone={badge.tone} icon={badge.icon}>
                            {badge.label}
                        </StatusBadge>
                        {row.status === 'pending' && row.paymentExpiresAt && (
                            <span className="font-body text-[11px] text-[#855718]">s/d {row.paymentExpiresAt}</span>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (row) => (
                <div className="inline-flex items-center justify-end gap-1.5">
                    {row.status !== 'paid' && (
                        <button
                            type="button"
                            disabled={busyOrder === row.orderCode}
                            onClick={() => handleSync(row.orderCode)}
                            className="min-h-[32px] rounded-full bg-[#E8DCC4] text-[#1F3D2B] hover:bg-[#DFD1B4] px-3 font-label text-[11.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                sync
                            </span>
                            <span>Cek</span>
                        </button>
                    )}
                    {row.status === 'pending' && (
                        <button
                            type="button"
                            disabled={busyOrder === row.orderCode}
                            onClick={() => setCancelTarget(row)}
                            className="min-h-[32px] rounded-full bg-[#F7E4E2] text-[#7A1F1A] hover:bg-[#F2D3D0] px-3 font-label text-[11.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                close
                            </span>
                            <span>Batal</span>
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label={`Detail ${row.orderCode}`}
                        onClick={() => setSelectedSub(row)}
                        className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4]"
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            visibility
                        </span>
                    </button>
                    {row.receiptUrl && (
                        <a
                            href={row.receiptUrl}
                            aria-label={`Kwitansi PDF ${row.orderCode}`}
                            className="w-8 h-8 rounded-full border border-[#4A551F]/25 bg-[#EDF1DC] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#DFE6C2]"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                download
                            </span>
                        </a>
                    )}
                </div>
            ),
        },
    ];

    return (
        <AppShell activeNav="admin-subscriptions" breadcrumb="Transaksi SaaS">
            <SuperAdminSubnav active="subscriptions" />

            <PageHeader
                icon="payments"
                title="Monitoring"
                accent="Transaksi SaaS Midtrans"
                subtitle="Pantau pendapatan langganan, invoice pending, dan sinkronisasi status Midtrans lintas toko UMKM."
                badge={
                    <StatusBadge tone="ok" icon="verified">
                        {summary.paidCount} Lunas
                    </StatusBadge>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    tone="hero"
                    icon="account_balance_wallet"
                    label="Pendapatan Lunas"
                    value={summary.totalRevenueFormatted}
                    hint={`${summary.paidCount} transaksi SaaS berhasil`}
                />
                <StatCard
                    icon="workspace_premium"
                    label="Workspace Berbayar"
                    value={String(summary.activePaidWorkspaces)}
                    hint="Akun UMKM aktif paket Plus atau Pro"
                />
                <StatCard
                    icon="schedule"
                    label="Menunggu Pembayaran"
                    value={String(summary.pendingCount)}
                    badge={
                        <StatusBadge tone={summary.pendingCount > 0 ? 'warn' : 'ok'} icon="hourglass_top">
                            {summary.pendingCount > 0 ? 'Pending' : 'Bersih'}
                        </StatusBadge>
                    }
                    hint="Kadaluwarsa otomatis setelah 60 menit"
                />
                <StatCard
                    icon="history"
                    label="Batal / Kedaluwarsa / Refund"
                    value={String(summary.expiredCount + summary.canceledCount + summary.refundedCount)}
                    hint={`${summary.expiredCount} expired · ${summary.canceledCount} batal · ${summary.refundedCount} refund`}
                />
            </div>

            <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter status">
                        {filters.map((item) => {
                            const active = statusFilter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => {
                                        setStatusFilter(item.key);
                                        setTablePage(1);
                                    }}
                                    className={
                                        active
                                            ? 'min-h-[34px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-3.5 font-label text-[12px] font-semibold'
                                            : 'min-h-[34px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 text-[#355240] hover:text-[#1F3D2B] px-3.5 font-label text-[12px] font-medium'
                                    }
                                >
                                    {item.label} ({item.count})
                                </button>
                            );
                        })}
                    </div>

                    <div className="relative w-full sm:w-[260px]">
                        <span
                            className="material-symbols-outlined text-[18px] text-[#4A551F] absolute left-3 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                        >
                            search
                        </span>
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setTablePage(1);
                            }}
                            placeholder="Cari order, email, toko..."
                            className="w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 pl-9 pr-3.5 min-h-[38px] font-body text-[13px] text-[#1F3D2B] focus:outline-none focus:ring-2 focus:ring-[#4A551F]/30"
                        />
                    </div>
                </div>

                <DataTable
                    caption="Daftar transaksi langganan SaaS Midtrans seluruh workspace UMKM"
                    columns={columns}
                    rows={filtered}
                    rowKey={(row) => row.id}
                    page={tablePage}
                    onPageChange={setTablePage}
                    pageSize={8}
                    itemLabel="transaksi"
                    emptyIcon="payments"
                    emptyTitle="Belum ada transaksi yang cocok"
                    emptyDescription="Transaksi checkout SaaS dari pemilik toko UMKM akan tercatat di sini."
                />
            </section>

            {/* Promo Vouchers Management */}
            <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">Voucher Promo SaaS</h2>
                        <p className="font-body text-[12.5px] text-[#355240]">
                            Kode diskon otomatis memotong tagihan sebelum dikirim ke Midtrans Snap.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setVoucherModalOpen(true)}
                        className="min-h-[38px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            add
                        </span>
                        <span>Buat Voucher</span>
                    </button>
                </div>

                {vouchers.length === 0 ? (
                    <p className="font-body text-[13px] text-[#355240]">
                        Belum ada voucher promo dibuat. Klik Buat Voucher untuk menambahkan diskon.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {vouchers.map((voucher) => (
                            <article
                                key={voucher.id}
                                className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col justify-between gap-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <span className="font-mono text-[14px] font-bold text-[#1F3D2B]">
                                            {voucher.code}
                                        </span>
                                        <p className="font-body text-[12.5px] text-[#355240] mt-0.5">
                                            {voucher.description}
                                        </p>
                                    </div>
                                    <StatusBadge tone={voucher.active ? 'ok' : 'neutral'}>
                                        {voucher.active ? 'Aktif' : 'Nonaktif'}
                                    </StatusBadge>
                                </div>
                                <div className="flex items-center justify-between gap-2 border-t border-[#1F3D2B]/10 pt-2.5 text-[12px]">
                                    <span className="font-mono text-[#1F3D2B]">
                                        {voucher.discountPercent > 0 ? `${voucher.discountPercent}% ` : ''}
                                        {voucher.discountAmountIdr > 0
                                            ? `Rp ${voucher.discountAmountIdr.toLocaleString('id-ID')}`
                                            : ''}
                                        {' · '}
                                        {voucher.usedCount}
                                        {voucher.maxUses ? `/${voucher.maxUses}` : ''} pakai
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleToggleVoucher(voucher.id)}
                                        className="font-label font-semibold text-[#4A551F] underline underline-offset-2"
                                    >
                                        {voucher.active ? 'Matikan' : 'Aktifkan'}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <Modal
                open={voucherModalOpen}
                onClose={() => setVoucherModalOpen(false)}
                title="Buat Voucher Promo SaaS"
                icon="sell"
                size="sm"
            >
                <form onSubmit={handleCreateVoucher} className="flex flex-col gap-3">
                    <div>
                        <label htmlFor="voucher-code" className="font-label text-[12px] text-[#355240]">
                            Kode Voucher
                        </label>
                        <input
                            id="voucher-code"
                            type="text"
                            required
                            value={voucherForm.data.code}
                            onChange={(e) => voucherForm.setData('code', e.target.value.toUpperCase())}
                            placeholder="UMKM20"
                            className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px] uppercase"
                        />
                        <FormError message={voucherForm.errors.code} />
                    </div>
                    <div>
                        <label htmlFor="voucher-desc" className="font-label text-[12px] text-[#355240]">
                            Deskripsi Singkat
                        </label>
                        <input
                            id="voucher-desc"
                            type="text"
                            required
                            value={voucherForm.data.description}
                            onChange={(e) => voucherForm.setData('description', e.target.value)}
                            placeholder="Diskon 20% Upgrade Plus & Pro"
                            className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="voucher-pct" className="font-label text-[12px] text-[#355240]">
                                Diskon (%)
                            </label>
                            <input
                                id="voucher-pct"
                                type="number"
                                min={0}
                                max={100}
                                value={voucherForm.data.discount_percent}
                                onChange={(e) => voucherForm.setData('discount_percent', Number(e.target.value) || 0)}
                                className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                            />
                        </div>
                        <div>
                            <label htmlFor="voucher-idr" className="font-label text-[12px] text-[#355240]">
                                Potongan Rp
                            </label>
                            <input
                                id="voucher-idr"
                                type="number"
                                min={0}
                                step={1000}
                                value={voucherForm.data.discount_amount_idr}
                                onChange={(e) =>
                                    voucherForm.setData('discount_amount_idr', Number(e.target.value) || 0)
                                }
                                className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="voucher-min-tier" className="font-label text-[12px] text-[#355240]">
                                Minimal Paket
                            </label>
                            <select
                                id="voucher-min-tier"
                                value={voucherForm.data.min_plan_tier}
                                onChange={(e) => voucherForm.setData('min_plan_tier', e.target.value)}
                                className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                            >
                                <option value="">Semua Paket Berbayar</option>
                                <option value="plus">Minimal Plus</option>
                                <option value="pro">Khusus Pro</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="voucher-max-uses" className="font-label text-[12px] text-[#355240]">
                                Kuota Pakai
                            </label>
                            <input
                                id="voucher-max-uses"
                                type="number"
                                min={1}
                                value={voucherForm.data.max_uses}
                                onChange={(e) => voucherForm.setData('max_uses', Number(e.target.value) || 1)}
                                className="mt-1 w-full rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                            />
                        </div>
                    </div>
                    <FormError message={voucherForm.errors.discount_percent} />
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setVoucherModalOpen(false)}
                            className="min-h-[38px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-4 font-label text-[12.5px] font-semibold"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={voucherForm.processing}
                            className="min-h-[38px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-5 font-label text-[12.5px] font-semibold"
                        >
                            {voucherForm.processing ? 'Menyimpan...' : 'Simpan Voucher'}
                        </button>
                    </div>
                </form>
            </Modal>

            <Modal
                open={selectedSub !== null}
                onClose={() => setSelectedSub(null)}
                title="Detail Transaksi SaaS"
                subtitle={selectedSub?.orderCode}
                icon="receipt_long"
                size="sm"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedSub(null)}
                        className="min-h-[40px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-5 font-label text-[13px] font-semibold"
                    >
                        Tutup
                    </button>
                }
            >
                {selectedSub && (
                    <dl className="grid grid-cols-1 gap-2.5 font-body text-[13px]">
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Usaha</dt>
                            <dd className="font-semibold text-[#1F3D2B] text-right">{selectedSub.entityName}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Pemilik</dt>
                            <dd className="text-[#1F3D2B] text-right">
                                {selectedSub.ownerName} ({selectedSub.ownerEmail})
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Paket Dibeli</dt>
                            <dd className="text-[#1F3D2B]">
                                {selectedSub.planLabel} ({selectedSub.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}
                                )
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Nominal</dt>
                            <dd className="font-mono font-bold text-[#1F3D2B]">{selectedSub.grossAmountFormatted}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">ID Midtrans</dt>
                            <dd className="font-mono text-[#1F3D2B]">{selectedSub.midtransTransactionId ?? '-'}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Batas Bayar</dt>
                            <dd className="font-mono text-[#1F3D2B]">{selectedSub.paymentExpiresAt ?? '-'}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/10 pb-2">
                            <dt className="text-[#355240]">Lunas Pada</dt>
                            <dd className="font-mono text-[#1F3D2B]">{selectedSub.paidAt ?? '-'}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#355240]">Masa Aktif Hingga</dt>
                            <dd className="font-mono text-[#1F3D2B]">{selectedSub.expiresAt ?? '-'}</dd>
                        </div>
                    </dl>
                )}
            </Modal>

            <Modal
                open={cancelTarget !== null}
                onClose={() => !busyOrder && setCancelTarget(null)}
                title="Batalkan Invoice Pending?"
                subtitle={cancelTarget?.orderCode}
                icon="cancel"
                size="sm"
                footer={
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            autoFocus
                            disabled={busyOrder !== null}
                            onClick={() => setCancelTarget(null)}
                            className="min-h-[40px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 text-[#1F3D2B] px-4 font-label text-[13px] font-semibold"
                        >
                            Kembali
                        </button>
                        <button
                            type="button"
                            disabled={busyOrder !== null}
                            onClick={confirmCancel}
                            className="min-h-[40px] rounded-full bg-[#9B2C26] text-[#FAF8F3] hover:bg-[#7A1F1A] px-5 font-label text-[13px] font-semibold disabled:opacity-60"
                        >
                            {busyOrder ? 'Memproses...' : 'Ya, Batalkan'}
                        </button>
                    </div>
                }
            >
                {cancelTarget && (
                    <p className="font-body text-[13.5px] text-[#355240]">
                        Transaksi <strong className="font-mono text-[#1F3D2B]">{cancelTarget.orderCode}</strong> milik{' '}
                        <strong className="text-[#1F3D2B]">{cancelTarget.entityName}</strong> akan dibatalkan di
                        Midtrans dan ditandai dibatalkan.
                    </p>
                )}
            </Modal>
        </AppShell>
    );
}
