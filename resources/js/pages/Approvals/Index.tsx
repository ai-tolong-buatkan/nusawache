import { Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { AppShell } from '../../layouts/AppShell';

type GateCode = 'GATE_A' | 'GATE_B' | 'GATE_C';
type OpsSubTab = 'returns' | 'expenses' | 'promos' | 'rules';

interface DisputeItemProp {
    row_id: number;
    order_code: string;
    platform: string;
    issue: string;
    claim_amount_idr: number;
    sla_hours_left: number;
    urgent: boolean;
    evidence_label: string;
    evidence_hash?: string | null;
    included: boolean;
}

interface SkuGateItemProp {
    sku_code: string;
    sku_name: string;
    current_price_idr: number;
    recommended_price_idr: number;
    hpp_per_unit_idr: number;
    channel_fee_per_unit_idr: number;
    cod_reserve_per_unit_idr?: number;
    net_margin_pct: number;
    projected_margin_after_pct: number;
    pause_cod_regions: string[];
}

interface TaxGateItemProp {
    order_code: string;
    platform: string;
    reported_dpp_idr: number;
    valid_dpp_idr: number;
    pph22_reported_idr: number;
    pph22_expected_idr: number;
    diff_idr: number;
    issue_note: string;
}

interface GateProp {
    id: number;
    gate_code: GateCode;
    title: string;
    status: string;
    impact_idr: number;
    sla_text: string;
    proposed: Record<string, unknown>;
    decision_note?: string | null;
    approver_name?: string | null;
    decided_at?: string | null;
    can_decide: boolean;
    permission_message?: string | null;
}

interface PackProp {
    id: number;
    approval_gate_id: number;
    pack_type: string;
    title: string;
    file_name: string;
    webhook_status: string;
    download_url: string;
}

interface TaxSummaryProp {
    ytdGrossIdr: number;
    thresholdIdr: number;
    utilizationPct: number;
    remainingQuotaIdr: number;
    quotaStatus: string;
    wrongDppOrders: number;
    unreversedReturnOrders: number;
    reportedPph22Idr: number;
    expectedPph22Idr: number;
    overDeductedDiffIdr: number;
}

interface ReturnReviewProp {
    id: number;
    orderCode: string;
    platform: string;
    skuCode: string;
    awbNumber?: string | null;
    physicalCondition: string;
    weightGrams: number;
    claimAmountIdr: number;
    claimAmountFormatted: string;
    notes: string;
    inspectedBy: string;
    reviewStatus: string;
    reviewedBy?: string | null;
    reviewNote?: string | null;
    evidenceUrl?: string | null;
}

interface ExpenseApprovalProp {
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
    reviewNote?: string | null;
    hasReceipt: boolean;
}

interface PromoApprovalProp {
    id: number;
    bundleName: string;
    platform: string;
    items: { sku_code: string; sku_name: string; qty: number }[];
    normalPriceIdr: number;
    bundlePriceIdr: number;
    campaignSubsidyIdr: number;
    estimatedFeeIdr: number;
    cogsIdr: number;
    netProfitIdr: number;
    netMarginPct: number;
    requiresOwnerOnly: boolean;
    status: string;
    createdBy: string;
    reviewedBy?: string | null;
    reviewNote?: string | null;
}

interface StoreRuleProp {
    id: number;
    ruleType: string;
    targetKey: string;
    valueText: string;
    reason: string;
    active: boolean;
    createdBy: string;
}

interface ApprovalsProps {
    gates: GateProp[];
    packs: PackProp[];
    returnReviews?: ReturnReviewProp[];
    pendingExpenses?: ExpenseApprovalProp[];
    promoProposals?: PromoApprovalProp[];
    storeRules?: StoreRuleProp[];
    taxSummary: TaxSummaryProp | null;
    userRole: string;
    isOwner?: boolean;
    canDecideReturns?: boolean;
    canViewFinancials: boolean;
}

function formatRp(val: number): string {
    const neg = val < 0;
    const formatted = Math.abs(Math.round(val)).toLocaleString('id-ID');
    return neg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function conditionLabel(cond: string): string {
    if (cond === 'damaged_or_swapped') {
        return 'Rusak / Isi Ditukar';
    }
    if (cond === 'lost_in_transit') {
        return 'Hilang di Ekspedisi';
    }
    return 'Utuh (Masuk Stok)';
}

function ruleTypeLabel(ruleType: string): string {
    if (ruleType === 'max_price_increase_pct') {
        return 'Batas Kenaikan Harga (%)';
    }
    if (ruleType === 'sku_price_lock') {
        return 'Kunci Harga Maksimum SKU (Rp)';
    }
    if (ruleType === 'min_claim_amount_idr') {
        return 'Minimum Nilai Klaim (Rp)';
    }
    return 'Catatan Kebijakan Toko';
}

export default function ApprovalsIndex({
    gates,
    packs,
    returnReviews = [],
    pendingExpenses = [],
    promoProposals = [],
    storeRules = [],
    taxSummary,
    userRole,
    isOwner = false,
    canDecideReturns = false,
    canViewFinancials,
}: ApprovalsProps) {
    const [activeCode, setActiveCode] = useState<GateCode>('GATE_A');
    const [opsTab, setOpsTab] = useState<OpsSubTab>('returns');
    const [replanNote, setReplanNote] = useState('Naikkan harga maksimal 6% saja selama masa kampanye toko.');
    const [submitting, setSubmitting] = useState(false);
    const [busyItemKey, setBusyItemKey] = useState<string | null>(null);
    const [editedPrices, setEditedPrices] = useState<Record<string, number>>({});
    const [excludedOrders, setExcludedOrders] = useState<Record<string, boolean>>({});
    const [pauseHighRiskCod, setPauseHighRiskCod] = useState(true);

    const ruleForm = useForm({
        rule_type: 'max_price_increase_pct',
        target_key: 'ALL',
        value_text: '6',
        reason: 'Batasi kenaikan harga selama periode kampanye toko agar konversi terjaga.',
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="approvals" breadcrumb="Approval Inbox" pendingCount={0}>
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Gerbang Persetujuan Khusus Pemilik &amp; Tim Keuangan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Admin Gudang tidak memiliki wewenang menyetujui klaim pencairan, mengubah harga jual SKU, atau
                        mengunci kertas kerja pajak. Silakan buka Brankas Bukti Packing untuk mengunggah foto timbangan.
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

    const pendingReturnCount = returnReviews.filter((r) => r.reviewStatus === 'pending_owner').length;
    const pendingExpenseCount = pendingExpenses.filter((e) => e.status === 'pending').length;
    const pendingPromoCount = promoProposals.filter((p) => p.status === 'pending').length;
    const pendingGateCount = gates.filter((g) => g.status === 'pending').length;
    const pendingCount = pendingGateCount + pendingReturnCount + pendingExpenseCount + pendingPromoCount;
    const activeGate = gates.find((g) => g.gate_code === activeCode) ?? gates[0] ?? null;

    const decideOpsItem = (url: string, action: string, key: string) => {
        setBusyItemKey(key);
        router.post(url, { action }, { preserveScroll: true, onFinish: () => setBusyItemKey(null) });
    };

    const handleAddRule = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!isOwner) {
            return;
        }
        ruleForm.post('/approvals/rules', { preserveScroll: true });
    };

    const handleToggleRule = (ruleId: number) => {
        if (!isOwner) {
            return;
        }
        setBusyItemKey(`rule-${ruleId}`);
        router.post(
            `/approvals/rules/${ruleId}/toggle`,
            {},
            { preserveScroll: true, onFinish: () => setBusyItemKey(null) },
        );
    };

    const gatePacks = activeGate ? packs.filter((p) => p.approval_gate_id === activeGate.id) : [];

    const submitDecision = (action: 'approve' | 'reject') => {
        if (!activeGate) {
            return;
        }
        setSubmitting(true);

        let editedJson: string | undefined;
        if (action === 'approve' && activeGate.gate_code === 'GATE_B') {
            const rawItems = (activeGate.proposed.items as SkuGateItemProp[] | undefined) ?? [];
            const updatedItems = rawItems.map((item) => ({
                ...item,
                recommended_price_idr: editedPrices[item.sku_code] ?? item.recommended_price_idr,
            }));
            editedJson = JSON.stringify({
                ...activeGate.proposed,
                pause_high_risk_cod: pauseHighRiskCod,
                items: updatedItems,
            });
        } else if (action === 'approve' && activeGate.gate_code === 'GATE_A') {
            const rawItems = (activeGate.proposed.items as DisputeItemProp[] | undefined) ?? [];
            const updatedItems = rawItems.map((item) => ({
                ...item,
                included: !excludedOrders[item.order_code],
            }));
            editedJson = JSON.stringify({ ...activeGate.proposed, items: updatedItems });
        }

        router.post(
            `/approvals/${activeGate.id}/decide`,
            {
                action,
                edited_json: editedJson,
                decision_note: action === 'reject' ? replanNote : undefined,
            },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const gateAItems =
        activeGate?.gate_code === 'GATE_A' ? ((activeGate.proposed.items as DisputeItemProp[] | undefined) ?? []) : [];
    const gateBItems =
        activeGate?.gate_code === 'GATE_B' ? ((activeGate.proposed.items as SkuGateItemProp[] | undefined) ?? []) : [];
    const gateCItems =
        activeGate?.gate_code === 'GATE_C' ? ((activeGate.proposed.items as TaxGateItemProp[] | undefined) ?? []) : [];

    const selectedGateAItems = gateAItems.filter((item) => !excludedOrders[item.order_code]);
    const selectedGateATotal = selectedGateAItems.reduce((acc, item) => acc + item.claim_amount_idr, 0);
    const linkedEvidenceCount = selectedGateAItems.filter((item) => Boolean(item.evidence_hash)).length;

    const maxEditedIncreasePct = gateBItems.reduce((maxPct, item) => {
        const nextPrice = editedPrices[item.sku_code] ?? item.recommended_price_idr;
        const pct =
            item.current_price_idr > 0 ? ((nextPrice - item.current_price_idr) / item.current_price_idr) * 100 : 0;
        return pct > maxPct ? pct : maxPct;
    }, 0);

    const financeExceedsCap =
        userRole === 'finance_admin' && activeGate?.gate_code === 'GATE_B' && maxEditedIncreasePct > 10.0;

    const replanSummary =
        typeof activeGate?.proposed.replan_summary === 'string' ? activeGate.proposed.replan_summary : null;

    return (
        <AppShell activeNav="approvals" breadcrumb="Approval Inbox" pendingCount={pendingCount}>
            <div className="flex flex-col gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Persetujuan <span className="text-[#4A551F]">Pemilik &amp; Tim</span>
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        {pendingCount} gerbang menunggu keputusan Anda sebelum berkas resmi diterbitkan, harga SKU
                        diperbarui, atau notifikasi dikirim.
                    </p>
                </div>

                {gates.length > 0 && (
                    <div
                        className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#1F3D2B]/14"
                        role="tablist"
                        aria-label="Pilih gerbang persetujuan"
                    >
                        {gates.map((gate) => {
                            const isActive = gate.gate_code === (activeGate?.gate_code ?? activeCode);
                            return (
                                <button
                                    key={gate.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => setActiveCode(gate.gate_code)}
                                    className={
                                        isActive
                                            ? 'pb-3 border-b-[3px] border-[#4A551F] font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 -mb-px'
                                            : 'pb-3 border-b-[3px] border-transparent font-label text-[13.5px] text-[#355240] hover:text-[#1F3D2B] inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 -mb-px'
                                    }
                                >
                                    <span>{gate.title}</span>
                                    <span
                                        className={
                                            gate.status === 'approved'
                                                ? 'font-body text-[11.5px] font-semibold text-[#15473E]'
                                                : 'font-body text-[11.5px] font-semibold text-[#613E0E]'
                                        }
                                    >
                                        {gate.status === 'approved' ? 'Disetujui' : 'Menunggu'}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {!activeGate ? (
                <section className="credix-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
                    <p className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                        Belum ada gerbang persetujuan aktif
                    </p>
                    <p className="font-body text-[14px] text-[#355240]">
                        Jalankan pengecekan di halaman Agent Command untuk menyusun antrean Gerbang A, B, dan C.
                    </p>
                    <Link href="/agent" className="credix-btn-solid mt-1">
                        Buka Agent Command
                    </Link>
                </section>
            ) : (
                <>
                    {!activeGate.can_decide && activeGate.permission_message && (
                        <div className="rounded-[18px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-5 py-3.5 font-body text-[13.5px] text-[#7A1F1A]">
                            <strong>Batas Wewenang Server (HTTP 403):</strong> {activeGate.permission_message}
                        </div>
                    )}

                    {financeExceedsCap && (
                        <div className="rounded-[18px] bg-[#F7EEDB] border border-[#855718]/25 px-5 py-3.5 font-body text-[13.5px] text-[#613E0E]">
                            <strong>Perhatian Wewenang Admin Keuangan:</strong> Kenaikan harga tertinggi saat ini{' '}
                            {maxEditedIncreasePct.toFixed(1).replace('.', '%')}% (melebihi batas 10% untuk Admin
                            Keuangan). Turunkan usulan ke maksimal 10% atau beralih ke peran Pemilik Toko agar server
                            tidak menolak dengan HTTP 403.
                        </div>
                    )}

                    {replanSummary && (
                        <div className="rounded-[18px] bg-[#EDF1DC] border border-[#4A551F]/25 px-5 py-3.5 font-body text-[13.5px] text-[#1F3D2B]">
                            <strong>Hasil Hitung Ulang Rencana:</strong> {replanSummary}
                        </div>
                    )}

                    {/* GATE A: DISPUTE PACK & CHRONOLOGY PREVIEW */}
                    {activeGate.gate_code === 'GATE_A' && (
                        <div className="flex flex-col gap-4">
                            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                    <div>
                                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                            Daftar Klaim Selisih Pencairan &amp; Retur COD (Gerbang A)
                                        </h2>
                                        <p className="font-body text-[12.5px] text-[#355240]">
                                            Centang pesanan yang ingin disertakan ke dokumen PDF Berkas Banding resmi.
                                        </p>
                                    </div>
                                    <span className="font-mono text-[13px] font-bold text-[#7A1F1A] tabular-nums">
                                        {selectedGateAItems.length} pesanan dipilih · {formatRp(selectedGateATotal)} ·
                                        Sisa {activeGate.sla_text}
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                                <th className="py-2 pr-3">Sertakan</th>
                                                <th className="py-2 pr-4">Pesanan</th>
                                                <th className="py-2 pr-4">Kanal</th>
                                                <th className="py-2 pr-4">Rincian Selisih</th>
                                                <th className="py-2 pr-4">Lampiran Bukti SHA-256</th>
                                                <th className="py-2 pr-4 text-right">Nilai Klaim</th>
                                                <th className="py-2 text-right">Batas Waktu</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px]">
                                            {gateAItems.map((item) => {
                                                const checked = !excludedOrders[item.order_code];
                                                return (
                                                    <tr key={item.order_code} className={checked ? '' : 'opacity-50'}>
                                                        <td className="py-3 pr-3">
                                                            <input
                                                                type="checkbox"
                                                                aria-label={`Sertakan pesanan ${item.order_code}`}
                                                                checked={checked}
                                                                disabled={activeGate.status === 'approved'}
                                                                onChange={(e) =>
                                                                    setExcludedOrders((prev) => ({
                                                                        ...prev,
                                                                        [item.order_code]: !e.target.checked,
                                                                    }))
                                                                }
                                                            />
                                                        </td>
                                                        <td className="py-3 pr-4 font-semibold text-[#1F3D2B]">
                                                            {item.order_code}
                                                        </td>
                                                        <td className="py-3 pr-4 uppercase text-[#4A551F]">
                                                            {item.platform}
                                                        </td>
                                                        <td className="py-3 pr-4 font-body text-[13px] text-[#1F3D2B]">
                                                            {item.issue}
                                                        </td>
                                                        <td className="py-3 pr-4 font-body text-[12px] text-[#355240]">
                                                            {item.evidence_label}
                                                        </td>
                                                        <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                                                            {formatRp(item.claim_amount_idr)}
                                                        </td>
                                                        <td className="py-3 text-right tabular-nums">
                                                            <span
                                                                className={
                                                                    item.urgent
                                                                        ? 'font-semibold text-[#7A1F1A]'
                                                                        : 'text-[#355240]'
                                                                }
                                                            >
                                                                {item.sla_hours_left} jam
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <section className="rounded-[20px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/14 p-5 flex flex-col gap-1.5">
                                <span className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                    Pratinjau Kronologi Berkas Banding PDF
                                </span>
                                <p className="font-body text-[13.5px] leading-[1.6] text-[#1F3D2B]">
                                    Dokumen PDF akan merangkum <strong>{selectedGateAItems.length} pesanan</strong>{' '}
                                    dengan nilai klaim gabungan <strong>{formatRp(selectedGateATotal)}</strong>,
                                    diurutkan dari tenggat SLA paling mendesak beserta{' '}
                                    <strong>
                                        {linkedEvidenceCount} lampiran foto timbangan &amp; resi ber-hash SHA-256
                                    </strong>{' '}
                                    dari Brankas Bukti.
                                </p>
                            </section>
                        </div>
                    )}

                    {/* GATE B: PRICE BEFORE/AFTER + PAUSE COD REGIONS */}
                    {activeGate.gate_code === 'GATE_B' && (
                        <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                <div>
                                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                        Perbandingan Harga Sebelum &amp; Sesudah (Gerbang B)
                                    </h2>
                                    <p className="font-body text-[12.5px] text-[#355240]">
                                        Ubah angka harga usulan secara langsung atau sesuaikan pembatasan COD wilayah
                                        retur tinggi.
                                    </p>
                                </div>
                                <span className="font-mono text-[13px] font-bold text-[#4A551F] tabular-nums">
                                    Potensi penghematan {formatRp(activeGate.impact_idr)}/bulan
                                </span>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-4">SKU Produk</th>
                                            <th className="py-2 pr-4 text-right">HPP + Kemas</th>
                                            <th className="py-2 pr-4 text-right">Harga Lama</th>
                                            <th className="py-2 pr-4 text-right">Harga Baru (Ubah)</th>
                                            <th className="py-2 pr-4 text-right">Margin Lama</th>
                                            <th className="py-2 pr-4 text-right">Margin Baru</th>
                                            <th className="py-2">Wilayah Jeda COD</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                        {gateBItems.map((item) => {
                                            const nextPrice = editedPrices[item.sku_code] ?? item.recommended_price_idr;
                                            const feeRatio =
                                                item.current_price_idr > 0
                                                    ? Math.min(
                                                          0.45,
                                                          Math.max(
                                                              0.05,
                                                              item.channel_fee_per_unit_idr / item.current_price_idr,
                                                          ),
                                                      )
                                                    : 0.18;
                                            const codBonus = pauseHighRiskCod
                                                ? Math.round((item.cod_reserve_per_unit_idr ?? 4_000) * 0.5)
                                                : 0;
                                            const liveUnitProfit =
                                                Math.round(nextPrice * (1 - feeRatio)) -
                                                item.hpp_per_unit_idr +
                                                codBonus;
                                            const liveMarginPct =
                                                nextPrice > 0 ? (liveUnitProfit / nextPrice) * 100 : 0;
                                            const changePct =
                                                item.current_price_idr > 0
                                                    ? ((nextPrice - item.current_price_idr) / item.current_price_idr) *
                                                      100
                                                    : 0;

                                            return (
                                                <tr key={item.sku_code}>
                                                    <td className="py-3 pr-4">
                                                        <p className="font-semibold text-[#1F3D2B]">{item.sku_code}</p>
                                                        <p className="font-body text-[11.5px] text-[#355240]">
                                                            {item.sku_name}
                                                        </p>
                                                    </td>
                                                    <td className="py-3 pr-4 text-right">
                                                        {formatRp(item.hpp_per_unit_idr)}
                                                    </td>
                                                    <td className="py-3 pr-4 text-right">
                                                        {formatRp(item.current_price_idr)}
                                                    </td>
                                                    <td className="py-3 pr-4 text-right">
                                                        <div className="inline-flex flex-col items-end gap-0.5">
                                                            <input
                                                                type="number"
                                                                aria-label={`Harga baru untuk ${item.sku_code}`}
                                                                step={1000}
                                                                disabled={activeGate.status === 'approved'}
                                                                value={nextPrice}
                                                                onChange={(e) =>
                                                                    setEditedPrices((prev) => ({
                                                                        ...prev,
                                                                        [item.sku_code]: Number(e.target.value),
                                                                    }))
                                                                }
                                                                className="w-28 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/18 px-2.5 py-1 text-right font-mono text-[12.5px]"
                                                            />
                                                            <span className="text-[10.5px] text-[#355240]">
                                                                {changePct >= 0 ? '+' : ''}
                                                                {changePct.toFixed(1).replace('.', ',')}%
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 pr-4 text-right font-semibold text-[#7A1F1A]">
                                                        {item.net_margin_pct.toFixed(1).replace('.', ',')}%
                                                    </td>
                                                    <td
                                                        className={`py-3 pr-4 text-right font-semibold ${
                                                            liveMarginPct >= 5 ? 'text-[#15473E]' : 'text-[#613E0E]'
                                                        }`}
                                                    >
                                                        {liveMarginPct >= 0 ? '+' : ''}
                                                        {liveMarginPct.toFixed(1).replace('.', ',')}%
                                                    </td>
                                                    <td className="py-3 font-body text-[12px] text-[#355240]">
                                                        {pauseHighRiskCod && item.pause_cod_regions.length > 0
                                                            ? item.pause_cod_regions.join(', ')
                                                            : 'COD tetap aktif'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <label className="pt-2 border-t border-[#1F3D2B]/10 inline-flex items-center gap-2.5 font-body text-[13.5px] text-[#1F3D2B]">
                                <input
                                    type="checkbox"
                                    checked={pauseHighRiskCod}
                                    disabled={activeGate.status === 'approved'}
                                    onChange={(e) => setPauseHighRiskCod(e.target.checked)}
                                />
                                <span>
                                    Aktifkan jeda COD selektif pada wilayah dengan rasio retur tinggi (sesuai Peta
                                    Wilayah COD)
                                </span>
                            </label>
                        </section>
                    )}

                    {/* GATE C: PMK 37/2025 THRESHOLD + SETTLEMENT VS E-BUPOT RECONCILIATION */}
                    {activeGate.gate_code === 'GATE_C' && (
                        <div className="flex flex-col gap-4">
                            {taxSummary && (
                                <section className="rounded-[24px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/14 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="rounded-[16px] bg-[#FAF8F3] p-4">
                                        <p className="font-label text-[11.5px] text-[#355240]">
                                            Omzet Gabungan Lintas Toko
                                        </p>
                                        <p className="font-mono text-[18px] font-bold text-[#1F3D2B] mt-1 tabular-nums">
                                            {formatRp(taxSummary.ytdGrossIdr)}
                                        </p>
                                        <p className="font-body text-[12px] text-[#4A551F] mt-0.5">
                                            {taxSummary.utilizationPct.toFixed(1).replace('.', ',')}% dari Rp 500 juta
                                            (sisa {formatRp(taxSummary.remainingQuotaIdr)})
                                        </p>
                                    </div>
                                    <div className="rounded-[16px] bg-[#FAF8F3] p-4">
                                        <p className="font-label text-[11.5px] text-[#355240]">
                                            PPh 22 e-Bupot vs Seharusnya
                                        </p>
                                        <p className="font-mono text-[18px] font-bold text-[#1F3D2B] mt-1 tabular-nums">
                                            {formatRp(taxSummary.reportedPph22Idr)} vs{' '}
                                            {formatRp(taxSummary.expectedPph22Idr)}
                                        </p>
                                        <p className="font-body text-[12px] text-[#7A1F1A] font-medium mt-0.5">
                                            Selisih lebih potong {formatRp(taxSummary.overDeductedDiffIdr)}
                                        </p>
                                    </div>
                                    <div className="rounded-[16px] bg-[#FAF8F3] p-4">
                                        <p className="font-label text-[11.5px] text-[#355240]">Rincian Temuan Pajak</p>
                                        <p className="font-mono text-[18px] font-bold text-[#1F3D2B] mt-1 tabular-nums">
                                            {taxSummary.wrongDppOrders + taxSummary.unreversedReturnOrders} pesanan
                                        </p>
                                        <p className="font-body text-[12px] text-[#355240] mt-0.5">
                                            {taxSummary.wrongDppOrders} salah DPP voucher ·{' '}
                                            {taxSummary.unreversedReturnOrders} pajak retur belum kembali
                                        </p>
                                    </div>
                                </section>
                            )}

                            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                    <div>
                                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                            Kertas Kerja Rekonsiliasi PMK 37/2025 &amp; Coretax (Gerbang C)
                                        </h2>
                                        <p className="font-body text-[12.5px] text-[#355240]">
                                            Khusus Pemilik Toko: mengunci CSV rekonsiliasi Coretax DJP dan lampiran PDF
                                            PPh Pasal 22.
                                        </p>
                                    </div>
                                    <span className="font-mono text-[13px] font-bold text-[#613E0E] tabular-nums">
                                        Selisih lebih potong {formatRp(activeGate.impact_idr)}
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                                <th className="py-2 pr-3">Pesanan</th>
                                                <th className="py-2 pr-3">Kanal</th>
                                                <th className="py-2 pr-3 text-right">DPP Platform</th>
                                                <th className="py-2 pr-3 text-right">DPP Valid</th>
                                                <th className="py-2 pr-3 text-right">Selisih PPh 22</th>
                                                <th className="py-2">Catatan Temuan</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                            {gateCItems.slice(0, 16).map((item) => (
                                                <tr key={item.order_code}>
                                                    <td className="py-2.5 pr-3 font-semibold text-[#1F3D2B]">
                                                        {item.order_code}
                                                    </td>
                                                    <td className="py-2.5 pr-3 uppercase text-[#4A551F]">
                                                        {item.platform}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-right">
                                                        {formatRp(item.reported_dpp_idr)}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-right">
                                                        {formatRp(item.valid_dpp_idr)}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-right font-semibold text-[#15473E]">
                                                        {formatRp(item.diff_idr)}
                                                    </td>
                                                    <td className="py-2.5 font-body text-[12px] text-[#355240]">
                                                        {item.issue_note}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </div>
                    )}

                    {/* Action & Re-Plan Strip */}
                    <section className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-6 flex flex-col gap-4">
                        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-end justify-between">
                            <div className="flex-1 flex flex-col gap-1.5">
                                <label htmlFor="replan-note" className="font-label text-[12.5px] text-[#355240]">
                                    Catatan Batasan Baru (dipakai menghitung ulang usulan bila Anda klik Tolak)
                                </label>
                                <input
                                    id="replan-note"
                                    type="text"
                                    value={replanNote}
                                    onChange={(e) => setReplanNote(e.target.value)}
                                    disabled={activeGate.status === 'approved'}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/18 w-full px-3.5 py-2.5 font-body text-[13.5px]"
                                />
                            </div>
                            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                <button
                                    type="button"
                                    disabled={!activeGate.can_decide || activeGate.status === 'approved' || submitting}
                                    onClick={() => submitDecision('reject')}
                                    className="rounded-full bg-[#FAF8F3] border border-[#7A1F1A]/35 px-5 h-[44px] font-label text-[13px] font-semibold text-[#7A1F1A] hover:bg-[#F7E4E2] transition-colors disabled:opacity-50"
                                >
                                    Tolak &amp; Hitung Ulang
                                </button>
                                <button
                                    type="button"
                                    disabled={
                                        !activeGate.can_decide ||
                                        financeExceedsCap ||
                                        activeGate.status === 'approved' ||
                                        submitting
                                    }
                                    onClick={() => submitDecision('approve')}
                                    className="credix-btn-purple px-6 h-[44px] text-[13.5px]"
                                >
                                    {activeGate.status === 'approved'
                                        ? 'Sudah Disetujui'
                                        : submitting
                                          ? 'Membuat Dokumen...'
                                          : 'Setujui & Buat Dokumen'}
                                </button>
                            </div>
                        </div>

                        {gatePacks.length > 0 && (
                            <div className="pt-3 border-t border-[#1F3D2B]/14 flex flex-wrap items-center gap-3">
                                <span className="font-label text-[12.5px] font-semibold text-[#15473E]">
                                    Dokumen siap diunduh:
                                </span>
                                {gatePacks.map((pack) => (
                                    <a
                                        key={pack.id}
                                        href={pack.download_url}
                                        className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/18 px-3.5 py-1.5 font-mono text-[12px] font-semibold text-[#1F3D2B] hover:border-[#4A551F] inline-flex items-center gap-1.5 transition-colors"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            download
                                        </span>
                                        <span>{pack.file_name}</span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </section>
                </>
            )}

            {/* Operational HITL Approvals + Persistent Store Rules */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-5">
                <div className="flex flex-col gap-3 border-b border-[#1F3D2B]/12 pb-3">
                    <div>
                        <span className="font-label text-[12px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            Persetujuan Lintas Tim &amp; Kebijakan Toko
                        </span>
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B] mt-0.5">
                            Tinjauan Retur Gudang, Biaya Luar, Paket Promo, dan Aturan Toko
                        </h2>
                    </div>

                    <div
                        className="flex flex-wrap items-center gap-5"
                        role="tablist"
                        aria-label="Kategori tinjauan tim dan aturan toko"
                    >
                        {(
                            [
                                { key: 'returns', label: `Retur COD (${pendingReturnCount} menunggu)` },
                                { key: 'expenses', label: `Biaya Operasional (${pendingExpenseCount} menunggu)` },
                                { key: 'promos', label: `Paket Promo (${pendingPromoCount} menunggu)` },
                                { key: 'rules', label: `Aturan Toko (${storeRules.length})` },
                            ] as { key: OpsSubTab; label: string }[]
                        ).map((tab) => {
                            const selected = opsTab === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    onClick={() => setOpsTab(tab.key)}
                                    className={
                                        selected
                                            ? 'py-2 border-b-[3px] border-[#4A551F] font-label text-[13px] font-semibold text-[#1F3D2B]'
                                            : 'py-2 border-b-[3px] border-transparent font-label text-[13px] text-[#355240] hover:text-[#1F3D2B]'
                                    }
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {opsTab === 'returns' && (
                    <div className="flex flex-col gap-3">
                        {returnReviews.length === 0 ? (
                            <p className="font-body text-[13.5px] text-[#355240]">
                                Belum ada laporan cek fisik retur COD dari tim gudang. Admin Gudang dapat memindai foto
                                resi retur dengan OCR di menu Impor &amp; Brankas Bukti.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-3">Pesanan</th>
                                            <th className="py-2 pr-3">Kondisi Fisik</th>
                                            <th className="py-2 pr-3">Catatan Gudang</th>
                                            <th className="py-2 pr-3 text-right">Nilai Klaim</th>
                                            <th className="py-2 text-right">Keputusan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                        {returnReviews.map((item) => (
                                            <tr key={item.id}>
                                                <td className="py-3 pr-3">
                                                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">
                                                        {item.orderCode}
                                                    </p>
                                                    <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                                                        {item.platform} · {item.skuCode}
                                                    </p>
                                                </td>
                                                <td className="py-3 pr-3">
                                                    <span
                                                        className={
                                                            item.physicalCondition === 'good_restock'
                                                                ? 'font-semibold text-[#15473E]'
                                                                : 'font-semibold text-[#7A1F1A]'
                                                        }
                                                    >
                                                        {conditionLabel(item.physicalCondition)}
                                                    </span>
                                                    <p className="text-[11.5px] text-[#355240]">{item.inspectedBy}</p>
                                                </td>
                                                <td className="py-3 pr-3 text-[#1F3D2B]">
                                                    <p>{item.notes}</p>
                                                    {item.evidenceUrl && (
                                                        <a
                                                            href={item.evidenceUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-label text-[11.5px] font-semibold text-[#4A551F] underline underline-offset-2"
                                                        >
                                                            Lihat Foto Bukti
                                                        </a>
                                                    )}
                                                </td>
                                                <td className="py-3 pr-3 text-right font-mono text-[12.5px] font-semibold tabular-nums">
                                                    {item.claimAmountFormatted}
                                                </td>
                                                <td className="py-3 text-right">
                                                    {item.reviewStatus === 'pending_owner' ? (
                                                        canDecideReturns ? (
                                                            <div className="inline-flex flex-wrap justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={busyItemKey === `ret-${item.id}`}
                                                                    onClick={() =>
                                                                        decideOpsItem(
                                                                            `/approvals/returns/${item.id}/decide`,
                                                                            'approve',
                                                                            `ret-${item.id}`,
                                                                        )
                                                                    }
                                                                    className="credix-btn-solid px-3.5 h-[38px] text-[12px]"
                                                                >
                                                                    Setujui Klaim
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyItemKey === `ret-${item.id}`}
                                                                    onClick={() =>
                                                                        decideOpsItem(
                                                                            `/approvals/returns/${item.id}/decide`,
                                                                            'dismiss',
                                                                            `ret-${item.id}`,
                                                                        )
                                                                    }
                                                                    className="credix-btn px-3 h-[38px] text-[12px]"
                                                                >
                                                                    Tutup
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span className="text-[12px] text-[#613E0E]">
                                                                Khusus Pemilik/Keuangan
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="font-label text-[12px] font-semibold text-[#15473E]">
                                                            {item.reviewStatus === 'approved_claim'
                                                                ? 'Masuk Berkas Klaim'
                                                                : item.reviewStatus === 'restocked'
                                                                  ? 'Masuk Stok'
                                                                  : 'Ditutup'}
                                                        </span>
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

                {opsTab === 'expenses' && (
                    <div className="flex flex-col gap-3">
                        {pendingExpenses.length === 0 ? (
                            <p className="font-body text-[13.5px] text-[#355240]">
                                Belum ada catatan biaya operasional luar marketplace. Pindai nota struk di halaman
                                Simulasi Margin &amp; COD.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-3">Pengeluaran</th>
                                            <th className="py-2 pr-3">Periode &amp; Kategori</th>
                                            <th className="py-2 pr-3">Pengaju</th>
                                            <th className="py-2 pr-3 text-right">Nominal</th>
                                            <th className="py-2 text-right">Status / Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                        {pendingExpenses.map((exp) => (
                                            <tr key={exp.id}>
                                                <td className="py-3 pr-3">
                                                    <p className="font-semibold text-[#1F3D2B]">{exp.title}</p>
                                                    {exp.vendorName && (
                                                        <p className="text-[11.5px] text-[#355240]">{exp.vendorName}</p>
                                                    )}
                                                </td>
                                                <td className="py-3 pr-3 font-mono text-[12px] text-[#355240]">
                                                    {exp.periodMonth} · {exp.category}
                                                </td>
                                                <td className="py-3 pr-3 text-[12.5px] text-[#355240]">
                                                    {exp.submittedBy}
                                                </td>
                                                <td className="py-3 pr-3 text-right font-mono text-[12.5px] font-semibold tabular-nums">
                                                    {exp.amountFormatted}
                                                </td>
                                                <td className="py-3 text-right">
                                                    {exp.status === 'pending' ? (
                                                        isOwner ? (
                                                            <div className="inline-flex flex-wrap justify-end gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={busyItemKey === `exp-${exp.id}`}
                                                                    onClick={() =>
                                                                        decideOpsItem(
                                                                            `/approvals/expenses/${exp.id}/decide`,
                                                                            'approve',
                                                                            `exp-${exp.id}`,
                                                                        )
                                                                    }
                                                                    className="credix-btn-solid px-3.5 h-[38px] text-[12px]"
                                                                >
                                                                    Setujui
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={busyItemKey === `exp-${exp.id}`}
                                                                    onClick={() =>
                                                                        decideOpsItem(
                                                                            `/approvals/expenses/${exp.id}/decide`,
                                                                            'reject',
                                                                            `exp-${exp.id}`,
                                                                        )
                                                                    }
                                                                    className="credix-btn px-3 h-[38px] text-[12px]"
                                                                >
                                                                    Tolak
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span className="text-[12px] text-[#613E0E]">
                                                                Menunggu Pemilik Toko
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span
                                                            className={
                                                                exp.status === 'approved'
                                                                    ? 'font-label text-[12px] font-semibold text-[#15473E]'
                                                                    : 'font-label text-[12px] font-semibold text-[#7A1F1A]'
                                                            }
                                                        >
                                                            {exp.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                                                        </span>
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

                {opsTab === 'promos' && (
                    <div className="flex flex-col gap-3">
                        {promoProposals.length === 0 ? (
                            <p className="font-body text-[13.5px] text-[#355240]">
                                Belum ada simulasi paket promo bundling yang diajukan. Buat simulasi di halaman Margin
                                &amp; COD Lab.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-3">Nama Paket Promo</th>
                                            <th className="py-2 pr-3 text-right">Harga Paket</th>
                                            <th className="py-2 pr-3 text-right">Laba Bersih</th>
                                            <th className="py-2 pr-3 text-right">Margin</th>
                                            <th className="py-2 text-right">Keputusan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                        {promoProposals.map((promo) => {
                                            const canApproveThis =
                                                isOwner || (userRole === 'finance_admin' && !promo.requiresOwnerOnly);
                                            return (
                                                <tr key={promo.id}>
                                                    <td className="py-3 pr-3">
                                                        <p className="font-semibold text-[#1F3D2B]">
                                                            {promo.bundleName}
                                                        </p>
                                                        <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                                                            {promo.platform} · Normal {formatRp(promo.normalPriceIdr)}
                                                        </p>
                                                        {promo.requiresOwnerOnly && (
                                                            <span className="font-label text-[11px] font-semibold text-[#7A1F1A]">
                                                                Margin &lt;5% · Wajib Izin Pemilik Toko
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="py-3 pr-3 text-right font-mono text-[12.5px] tabular-nums">
                                                        {formatRp(promo.bundlePriceIdr)}
                                                    </td>
                                                    <td
                                                        className={`py-3 pr-3 text-right font-mono text-[12.5px] font-semibold tabular-nums ${
                                                            promo.netProfitIdr >= 0
                                                                ? 'text-[#15473E]'
                                                                : 'text-[#7A1F1A]'
                                                        }`}
                                                    >
                                                        {formatRp(promo.netProfitIdr)}
                                                    </td>
                                                    <td className="py-3 pr-3 text-right font-mono text-[12.5px] tabular-nums">
                                                        {promo.netMarginPct.toFixed(1).replace('.', ',')}%
                                                    </td>
                                                    <td className="py-3 text-right">
                                                        {promo.status === 'pending' ? (
                                                            canApproveThis ? (
                                                                <div className="inline-flex flex-wrap justify-end gap-2">
                                                                    <button
                                                                        type="button"
                                                                        disabled={busyItemKey === `prm-${promo.id}`}
                                                                        onClick={() =>
                                                                            decideOpsItem(
                                                                                `/approvals/promos/${promo.id}/decide`,
                                                                                'approve',
                                                                                `prm-${promo.id}`,
                                                                            )
                                                                        }
                                                                        className="credix-btn-solid px-3.5 h-[38px] text-[12px]"
                                                                    >
                                                                        Setujui Tayang
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={busyItemKey === `prm-${promo.id}`}
                                                                        onClick={() =>
                                                                            decideOpsItem(
                                                                                `/approvals/promos/${promo.id}/decide`,
                                                                                'reject',
                                                                                `prm-${promo.id}`,
                                                                            )
                                                                        }
                                                                        className="credix-btn px-3 h-[38px] text-[12px]"
                                                                    >
                                                                        Tolak
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <span className="text-[12px] text-[#613E0E]">
                                                                    Khusus Pemilik Toko
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span
                                                                className={
                                                                    promo.status === 'approved'
                                                                        ? 'font-label text-[12px] font-semibold text-[#15473E]'
                                                                        : 'font-label text-[12px] font-semibold text-[#7A1F1A]'
                                                                }
                                                            >
                                                                {promo.status === 'approved'
                                                                    ? 'Disetujui Tayang'
                                                                    : 'Ditolak'}
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {opsTab === 'rules' && (
                    <div className="flex flex-col gap-4">
                        <p className="font-body text-[13px] text-[#355240]">
                            Setiap catatan penolakan pada Gerbang A dan Gerbang B disimpan di sini agar perhitungan
                            otomatis berikutnya langsung mematuhi kebijakan toko Anda.
                        </p>

                        {isOwner && (
                            <form
                                onSubmit={handleAddRule}
                                className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
                            >
                                <div className="lg:col-span-3 flex flex-col gap-1">
                                    <label htmlFor="rule-type" className="font-label text-[12px] text-[#355240]">
                                        Jenis Aturan
                                    </label>
                                    <select
                                        id="rule-type"
                                        value={ruleForm.data.rule_type}
                                        onChange={(e) => ruleForm.setData('rule_type', e.target.value)}
                                        className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-label text-[12.5px] text-[#1F3D2B]"
                                    >
                                        <option value="max_price_increase_pct">Batas Kenaikan Harga (%)</option>
                                        <option value="sku_price_lock">Kunci Harga Maksimum SKU (Rp)</option>
                                        <option value="min_claim_amount_idr">Minimum Nilai Klaim (Rp)</option>
                                        <option value="owner_replan_note">Catatan Kebijakan Toko</option>
                                    </select>
                                </div>
                                <div className="lg:col-span-2 flex flex-col gap-1">
                                    <label htmlFor="rule-target" className="font-label text-[12px] text-[#355240]">
                                        Target (ALL / SKU)
                                    </label>
                                    <input
                                        id="rule-target"
                                        type="text"
                                        value={ruleForm.data.target_key}
                                        onChange={(e) => ruleForm.setData('target_key', e.target.value)}
                                        className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="lg:col-span-2 flex flex-col gap-1">
                                    <label htmlFor="rule-val" className="font-label text-[12px] text-[#355240]">
                                        Nilai Batas
                                    </label>
                                    <input
                                        id="rule-val"
                                        type="text"
                                        required
                                        value={ruleForm.data.value_text}
                                        onChange={(e) => ruleForm.setData('value_text', e.target.value)}
                                        className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="lg:col-span-3 flex flex-col gap-1">
                                    <label htmlFor="rule-reason" className="font-label text-[12px] text-[#355240]">
                                        Alasan Kebijakan
                                    </label>
                                    <input
                                        id="rule-reason"
                                        type="text"
                                        required
                                        value={ruleForm.data.reason}
                                        onChange={(e) => ruleForm.setData('reason', e.target.value)}
                                        className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-body text-[12.5px]"
                                    />
                                </div>
                                <div className="lg:col-span-2">
                                    <button
                                        type="submit"
                                        disabled={ruleForm.processing}
                                        className="credix-btn-purple w-full h-[44px] px-4 text-[13px]"
                                    >
                                        Simpan Aturan
                                    </button>
                                </div>
                            </form>
                        )}

                        {storeRules.length === 0 ? (
                            <p className="font-body text-[13.5px] text-[#355240]">
                                Belum ada aturan batasan toko yang tersimpan.
                            </p>
                        ) : (
                            <div className="flex flex-col divide-y divide-[#1F3D2B]/10">
                                {storeRules.map((rule) => (
                                    <div
                                        key={rule.id}
                                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                                    >
                                        <div className="flex flex-col gap-0.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                                    {ruleTypeLabel(rule.ruleType)}
                                                </span>
                                                <span className="font-mono text-[12px] font-bold text-[#4A551F]">
                                                    [{rule.targetKey}: {rule.valueText}]
                                                </span>
                                            </div>
                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                {rule.reason} ({rule.createdBy})
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span
                                                className={
                                                    rule.active
                                                        ? 'font-label text-[12px] font-semibold text-[#15473E]'
                                                        : 'font-label text-[12px] font-semibold text-[#355240]'
                                                }
                                            >
                                                {rule.active ? 'Aktif' : 'Nonaktif'}
                                            </span>
                                            {isOwner && (
                                                <button
                                                    type="button"
                                                    disabled={busyItemKey === `rule-${rule.id}`}
                                                    onClick={() => handleToggleRule(rule.id)}
                                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B] py-1"
                                                >
                                                    {rule.active ? 'Nonaktifkan' : 'Aktifkan'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </section>
        </AppShell>
    );
}
