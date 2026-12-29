import { Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FeatureGate, useFeatureAccess } from '../../components/FeatureGate';
import { IconTabs, type IconTabItem } from '../../components/IconTabs';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { AppShell } from '../../layouts/AppShell';

type GateCode = 'GATE_A' | 'GATE_B' | 'GATE_C';
type ApprovalTopTab = GateCode | 'OPS';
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

function summarizeDisputeIssue(issue: string): { label: string; icon: string; tone: BadgeTone } {
    const lower = issue.toLowerCase();
    if (lower.includes('volumetrik') || lower.includes('berat') || lower.includes('timbang')) {
        return { label: 'Selisih Berat/Ongkir', icon: 'scale', tone: 'danger' };
    }
    if (lower.includes('retur') || lower.includes('cod')) {
        return { label: 'Ongkir Retur Ganda', icon: 'assignment_return', tone: 'danger' };
    }
    if (lower.includes('pph') || lower.includes('pajak') || lower.includes('voucher')) {
        return { label: 'Pajak PPh 22', icon: 'percent', tone: 'warn' };
    }
    if (lower.includes('admin') || lower.includes('komisi')) {
        return { label: 'Komisi Admin', icon: 'payments', tone: 'warn' };
    }
    return { label: 'Selisih Cair', icon: 'receipt_long', tone: 'accent' };
}

function summarizeTaxIssue(note: string): { label: string; icon: string; tone: BadgeTone } {
    const lower = note.toLowerCase();
    if (lower.includes('retur')) {
        return { label: 'Retur COD', icon: 'assignment_return', tone: 'danger' };
    }
    if (lower.includes('voucher') || lower.includes('dpp')) {
        return { label: 'Voucher DPP', icon: 'sell', tone: 'warn' };
    }
    return { label: 'Koreksi PPh 22', icon: 'percent', tone: 'accent' };
}

function conditionMeta(cond: string): { label: string; tone: BadgeTone; icon: string } {
    if (cond === 'damaged_or_swapped') {
        return { label: 'Rusak / Ditukar', tone: 'danger', icon: 'broken_image' };
    }
    if (cond === 'lost_in_transit') {
        return { label: 'Hilang Ekspedisi', tone: 'danger', icon: 'search_off' };
    }
    return { label: 'Utuh (Restock)', tone: 'ok', icon: 'inventory_2' };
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
    const [activeTab, setActiveTab] = useState<ApprovalTopTab>('GATE_A');
    const [opsTab, setOpsTab] = useState<OpsSubTab>('returns');
    const [replanNote, setReplanNote] = useState('Naikkan harga maksimal 6% saja selama masa kampanye toko.');
    const [submitting, setSubmitting] = useState(false);
    const [busyItemKey, setBusyItemKey] = useState<string | null>(null);
    const [editedPrices, setEditedPrices] = useState<Record<string, number>>({});
    const [excludedOrders, setExcludedOrders] = useState<Record<string, boolean>>({});
    const [pauseHighRiskCod, setPauseHighRiskCod] = useState(true);

    // Pagination states
    const [gateAPage, setGateAPage] = useState(1);
    const [gateCPage, setGateCPage] = useState(1);

    // Reusable Modal states
    const [replanModalOpen, setReplanModalOpen] = useState(false);
    const [ruleModalOpen, setRuleModalOpen] = useState(false);
    const [selectedDispute, setSelectedDispute] = useState<DisputeItemProp | null>(null);
    const [selectedTaxItem, setSelectedTaxItem] = useState<TaxGateItemProp | null>(null);
    const [selectedReturn, setSelectedReturn] = useState<ReturnReviewProp | null>(null);

    const gateAAccess = useFeatureAccess({ permission: 'gate.approve_low', minTier: 'free' });
    const gateBAccess = useFeatureAccess({ permission: 'gate.approve_b', minTier: 'plus' });
    const gateCAccess = useFeatureAccess({ permission: 'gate.approve_c', minTier: 'pro' });
    const opsAccess = useFeatureAccess({ permission: 'ops.manage', minTier: 'plus' });

    const ruleForm = useForm({
        rule_type: 'max_price_increase_pct',
        target_key: 'ALL',
        value_text: '6',
        reason: 'Batasi kenaikan harga selama periode kampanye toko agar konversi terjaga.',
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="approvals" breadcrumb="Approval Inbox" pendingCount={0}>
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
                                Persetujuan Khusus Pemilik &amp; Keuangan
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">
                                Gunakan menu Impor &amp; Vault untuk foto timbangan dan inspeksi retur.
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

    const pendingReturnCount = returnReviews.filter((r) => r.reviewStatus === 'pending_owner').length;
    const pendingExpenseCount = pendingExpenses.filter((e) => e.status === 'pending').length;
    const pendingPromoCount = promoProposals.filter((p) => p.status === 'pending').length;
    const pendingOpsCount = pendingReturnCount + pendingExpenseCount + pendingPromoCount;
    const pendingGateCount = gates.filter((g) => g.status === 'pending').length;
    const pendingCount = pendingGateCount + pendingOpsCount;

    const gateA = gates.find((g) => g.gate_code === 'GATE_A') ?? null;
    const gateB = gates.find((g) => g.gate_code === 'GATE_B') ?? null;
    const gateC = gates.find((g) => g.gate_code === 'GATE_C') ?? null;
    const activeGate =
        activeTab === 'GATE_A' ? gateA : activeTab === 'GATE_B' ? gateB : activeTab === 'GATE_C' ? gateC : null;

    const gateAItems = (gateA?.proposed.items as DisputeItemProp[] | undefined) ?? [];
    const gateBItems = (gateB?.proposed.items as SkuGateItemProp[] | undefined) ?? [];
    const gateCItems = (gateC?.proposed.items as TaxGateItemProp[] | undefined) ?? [];

    const selectedGateAItems = gateAItems.filter((item) => !excludedOrders[item.order_code]);
    const selectedGateATotal = selectedGateAItems.reduce((acc, item) => acc + item.claim_amount_idr, 0);
    const linkedEvidenceCount = selectedGateAItems.filter((item) => Boolean(item.evidence_hash)).length;
    const allGateASelected = gateAItems.length > 0 && selectedGateAItems.length === gateAItems.length;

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
    const gatePacks = activeGate ? packs.filter((p) => p.approval_gate_id === activeGate.id) : [];

    const decideOpsItem = (url: string, action: string, key: string) => {
        setBusyItemKey(key);
        router.post(url, { action }, { preserveScroll: true, onFinish: () => setBusyItemKey(null) });
    };

    const handleAddRule = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!isOwner) {
            return;
        }
        ruleForm.post('/approvals/rules', {
            preserveScroll: true,
            onSuccess: () => setRuleModalOpen(false),
        });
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

    const submitDecision = (action: 'approve' | 'reject') => {
        if (!activeGate) {
            return;
        }
        setSubmitting(true);

        let editedJson: string | undefined;
        if (action === 'approve' && activeGate.gate_code === 'GATE_B') {
            const updatedItems = gateBItems.map((item) => ({
                ...item,
                recommended_price_idr: editedPrices[item.sku_code] ?? item.recommended_price_idr,
            }));
            editedJson = JSON.stringify({
                ...activeGate.proposed,
                pause_high_risk_cod: pauseHighRiskCod,
                items: updatedItems,
            });
        } else if (action === 'approve' && activeGate.gate_code === 'GATE_A') {
            const updatedItems = gateAItems.map((item) => ({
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
                onFinish: () => {
                    setSubmitting(false);
                    setReplanModalOpen(false);
                },
            },
        );
    };

    const toggleSelectAllGateA = () => {
        if (allGateASelected) {
            const next: Record<string, boolean> = {};
            for (const item of gateAItems) {
                next[item.order_code] = true;
            }
            setExcludedOrders(next);
        } else {
            setExcludedOrders({});
        }
    };

    const topTabs: IconTabItem<ApprovalTopTab>[] = [
        {
            key: 'GATE_A',
            label: 'Gerbang A · Klaim',
            icon: 'gavel',
            count: gateAItems.length,
            tone: gateA?.status === 'approved' ? 'ok' : 'warn',
            locked: !gateAAccess.canAct,
        },
        {
            key: 'GATE_B',
            label: 'Gerbang B · Harga',
            icon: 'sell',
            count: gateBItems.length,
            tone: gateB?.status === 'approved' ? 'ok' : 'warn',
            locked: !gateBAccess.canAct,
            tierBadge: gateBAccess.requiredTier,
        },
        {
            key: 'GATE_C',
            label: 'Gerbang C · Pajak',
            icon: 'account_balance',
            count: gateCItems.length,
            tone: gateC?.status === 'approved' ? 'ok' : 'warn',
            locked: !gateCAccess.canAct,
            tierBadge: gateCAccess.requiredTier,
        },
        {
            key: 'OPS',
            label: 'Tim & Aturan',
            icon: 'rule_folder',
            count: pendingOpsCount,
            tone: pendingOpsCount > 0 ? 'warn' : 'ok',
            locked: !opsAccess.canAct,
            tierBadge: opsAccess.requiredTier,
        },
    ];

    const gateAColumns: DataTableColumn<DisputeItemProp>[] = [
        {
            key: 'include',
            header: (
                <input
                    type="checkbox"
                    aria-label="Pilih semua pesanan Gerbang A"
                    checked={allGateASelected}
                    disabled={gateA?.status === 'approved'}
                    onChange={toggleSelectAllGateA}
                />
            ),
            render: (item) => {
                const checked = !excludedOrders[item.order_code];
                return (
                    <input
                        type="checkbox"
                        aria-label={`Sertakan pesanan ${item.order_code}`}
                        checked={checked}
                        disabled={gateA?.status === 'approved'}
                        onChange={(e) =>
                            setExcludedOrders((prev) => ({
                                ...prev,
                                [item.order_code]: !e.target.checked,
                            }))
                        }
                    />
                );
            },
        },
        {
            key: 'order',
            header: 'Pesanan',
            render: (item) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{item.order_code}</span>
                    <span className="font-mono text-[11px] uppercase text-[#4A551F]">{item.platform}</span>
                </div>
            ),
        },
        {
            key: 'issue',
            header: 'Masalah',
            render: (item) => {
                const summary = summarizeDisputeIssue(item.issue);
                return (
                    <StatusBadge tone={summary.tone} icon={summary.icon}>
                        {summary.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'evidence',
            header: 'Bukti',
            render: (item) =>
                item.evidence_hash ? (
                    <StatusBadge tone="ok" icon="photo_camera">
                        Foto SHA-256
                    </StatusBadge>
                ) : (
                    <StatusBadge tone="neutral" icon="receipt">
                        Mutasi
                    </StatusBadge>
                ),
        },
        {
            key: 'amount',
            header: 'Nilai Klaim',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B] tabular-nums whitespace-nowrap">
                    {formatRp(item.claim_amount_idr)}
                </span>
            ),
        },
        {
            key: 'sla',
            header: 'Batas SLA',
            align: 'right',
            render: (item) => (
                <StatusBadge tone={item.urgent ? 'danger' : 'neutral'} icon="schedule">
                    {item.sla_hours_left}j
                </StatusBadge>
            ),
        },
        {
            key: 'detail',
            header: 'Detail',
            align: 'right',
            render: (item) => (
                <button
                    type="button"
                    aria-label={`Detail klaim ${item.order_code}`}
                    onClick={() => setSelectedDispute(item)}
                    className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors"
                >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        visibility
                    </span>
                </button>
            ),
        },
    ];

    const gateBColumns: DataTableColumn<SkuGateItemProp>[] = [
        {
            key: 'sku',
            header: 'Produk',
            render: (item) => (
                <div>
                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{item.sku_code}</p>
                    <p className="font-body text-[12px] text-[#355240]">{item.sku_name}</p>
                </div>
            ),
        },
        {
            key: 'hpp',
            header: 'HPP + Kemas',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(item.hpp_per_unit_idr)}</span>
            ),
        },
        {
            key: 'oldPrice',
            header: 'Harga Lama',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(item.current_price_idr)}</span>
            ),
        },
        {
            key: 'newPrice',
            header: 'Harga Baru',
            align: 'right',
            render: (item) => {
                const nextPrice = editedPrices[item.sku_code] ?? item.recommended_price_idr;
                const changePct =
                    item.current_price_idr > 0
                        ? ((nextPrice - item.current_price_idr) / item.current_price_idr) * 100
                        : 0;
                return (
                    <div className="inline-flex items-center gap-2">
                        <input
                            type="number"
                            aria-label={`Harga baru untuk ${item.sku_code}`}
                            step={1000}
                            disabled={gateB?.status === 'approved'}
                            value={nextPrice}
                            onChange={(e) =>
                                setEditedPrices((prev) => ({
                                    ...prev,
                                    [item.sku_code]: Number(e.target.value),
                                }))
                            }
                            className="w-28 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/18 px-2.5 py-1.5 text-right font-mono text-[12.5px]"
                        />
                        <span className="font-mono text-[11px] font-semibold text-[#4A551F] w-12 text-right tabular-nums">
                            {changePct >= 0 ? '+' : ''}
                            {changePct.toFixed(1).replace('.', ',')}%
                        </span>
                    </div>
                );
            },
        },
        {
            key: 'margin',
            header: 'Margin',
            align: 'right',
            render: (item) => {
                const nextPrice = editedPrices[item.sku_code] ?? item.recommended_price_idr;
                const feeRatio =
                    item.current_price_idr > 0
                        ? Math.min(0.45, Math.max(0.05, item.channel_fee_per_unit_idr / item.current_price_idr))
                        : 0.18;
                const codBonus = pauseHighRiskCod ? Math.round((item.cod_reserve_per_unit_idr ?? 4_000) * 0.5) : 0;
                const liveUnitProfit = Math.round(nextPrice * (1 - feeRatio)) - item.hpp_per_unit_idr + codBonus;
                const liveMarginPct = nextPrice > 0 ? (liveUnitProfit / nextPrice) * 100 : 0;
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-[12px] text-[#7A1F1A] line-through">
                            {item.net_margin_pct.toFixed(1).replace('.', ',')}%
                        </span>
                        <StatusBadge tone={liveMarginPct >= 5 ? 'ok' : 'warn'}>
                            {liveMarginPct >= 0 ? '+' : ''}
                            {liveMarginPct.toFixed(1).replace('.', ',')}%
                        </StatusBadge>
                    </div>
                );
            },
        },
        {
            key: 'cod',
            header: 'Jeda COD',
            render: (item) =>
                pauseHighRiskCod && item.pause_cod_regions.length > 0 ? (
                    <StatusBadge tone="warn" icon="block">
                        {item.pause_cod_regions.length} wilayah
                    </StatusBadge>
                ) : (
                    <StatusBadge tone="neutral">Tetap aktif</StatusBadge>
                ),
        },
    ];

    const gateCColumns: DataTableColumn<TaxGateItemProp>[] = [
        {
            key: 'order',
            header: 'Pesanan',
            render: (item) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{item.order_code}</span>
                    <span className="font-mono text-[11px] uppercase text-[#4A551F]">{item.platform}</span>
                </div>
            ),
        },
        {
            key: 'reported',
            header: 'DPP Platform',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(item.reported_dpp_idr)}</span>
            ),
        },
        {
            key: 'valid',
            header: 'DPP Valid',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(item.valid_dpp_idr)}</span>
            ),
        },
        {
            key: 'diff',
            header: 'Selisih PPh 22',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold text-[#15473E] tabular-nums">
                    {formatRp(item.diff_idr)}
                </span>
            ),
        },
        {
            key: 'type',
            header: 'Temuan',
            render: (item) => {
                const badge = summarizeTaxIssue(item.issue_note);
                return (
                    <StatusBadge tone={badge.tone} icon={badge.icon}>
                        {badge.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'detail',
            header: 'Detail',
            align: 'right',
            render: (item) => (
                <button
                    type="button"
                    aria-label={`Detail pajak ${item.order_code}`}
                    onClick={() => setSelectedTaxItem(item)}
                    className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors"
                >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        visibility
                    </span>
                </button>
            ),
        },
    ];

    const returnColumns: DataTableColumn<ReturnReviewProp>[] = [
        {
            key: 'order',
            header: 'Pesanan',
            render: (item) => (
                <div>
                    <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">{item.orderCode}</p>
                    <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                        {item.platform} · {item.skuCode}
                    </p>
                </div>
            ),
        },
        {
            key: 'cond',
            header: 'Kondisi',
            render: (item) => {
                const meta = conditionMeta(item.physicalCondition);
                return (
                    <StatusBadge tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                    </StatusBadge>
                );
            },
        },
        {
            key: 'claim',
            header: 'Klaim',
            align: 'right',
            render: (item) => (
                <span className="font-mono text-[12.5px] font-semibold tabular-nums">{item.claimAmountFormatted}</span>
            ),
        },
        {
            key: 'action',
            header: 'Keputusan',
            align: 'right',
            render: (item) => (
                <div className="inline-flex items-center justify-end gap-2">
                    <button
                        type="button"
                        aria-label={`Detail retur ${item.orderCode}`}
                        onClick={() => setSelectedReturn(item)}
                        className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4]"
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            visibility
                        </span>
                    </button>
                    {item.reviewStatus === 'pending_owner' ? (
                        canDecideReturns ? (
                            <>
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
                                    className="credix-btn-solid px-3 h-[34px] text-[12px]"
                                >
                                    Setujui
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
                                    className="credix-btn px-3 h-[34px] text-[12px]"
                                >
                                    Tutup
                                </button>
                            </>
                        ) : (
                            <StatusBadge tone="warn">Pemilik / Keuangan</StatusBadge>
                        )
                    ) : (
                        <StatusBadge tone="ok" icon="check_circle">
                            {item.reviewStatus === 'approved_claim'
                                ? 'Masuk Klaim'
                                : item.reviewStatus === 'restocked'
                                  ? 'Restock'
                                  : 'Ditutup'}
                        </StatusBadge>
                    )}
                </div>
            ),
        },
    ];

    const expenseColumns: DataTableColumn<ExpenseApprovalProp>[] = [
        {
            key: 'title',
            header: 'Pengeluaran',
            render: (exp) => (
                <div>
                    <p className="font-semibold text-[#1F3D2B]">{exp.title}</p>
                    <p className="font-mono text-[11.5px] text-[#355240]">
                        {exp.periodMonth} · {exp.category}
                    </p>
                </div>
            ),
        },
        {
            key: 'submitter',
            header: 'Pengaju',
            render: (exp) => <span className="text-[12.5px] text-[#355240]">{exp.submittedBy}</span>,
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
            key: 'action',
            header: 'Keputusan',
            align: 'right',
            render: (exp) =>
                exp.status === 'pending' ? (
                    isOwner ? (
                        <div className="inline-flex items-center gap-2">
                            <button
                                type="button"
                                disabled={busyItemKey === `exp-${exp.id}`}
                                onClick={() =>
                                    decideOpsItem(`/approvals/expenses/${exp.id}/decide`, 'approve', `exp-${exp.id}`)
                                }
                                className="credix-btn-solid px-3 h-[34px] text-[12px]"
                            >
                                Setujui
                            </button>
                            <button
                                type="button"
                                disabled={busyItemKey === `exp-${exp.id}`}
                                onClick={() =>
                                    decideOpsItem(`/approvals/expenses/${exp.id}/decide`, 'reject', `exp-${exp.id}`)
                                }
                                className="credix-btn px-3 h-[34px] text-[12px]"
                            >
                                Tolak
                            </button>
                        </div>
                    ) : (
                        <StatusBadge tone="warn">Menunggu Pemilik</StatusBadge>
                    )
                ) : (
                    <StatusBadge tone={exp.status === 'approved' ? 'ok' : 'danger'}>
                        {exp.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                    </StatusBadge>
                ),
        },
    ];

    const promoColumns: DataTableColumn<PromoApprovalProp>[] = [
        {
            key: 'name',
            header: 'Paket Promo',
            render: (promo) => (
                <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-[#1F3D2B]">{promo.bundleName}</span>
                    <span className="font-mono text-[11px] uppercase text-[#4A551F]">
                        {promo.platform} · Normal {formatRp(promo.normalPriceIdr)}
                    </span>
                </div>
            ),
        },
        {
            key: 'price',
            header: 'Harga Paket',
            align: 'right',
            render: (promo) => (
                <span className="font-mono text-[12.5px] tabular-nums">{formatRp(promo.bundlePriceIdr)}</span>
            ),
        },
        {
            key: 'profit',
            header: 'Laba & Margin',
            align: 'right',
            render: (promo) => (
                <StatusBadge tone={promo.netMarginPct >= 5 ? 'ok' : promo.netProfitIdr >= 0 ? 'warn' : 'danger'}>
                    {formatRp(promo.netProfitIdr)} ({promo.netMarginPct.toFixed(1).replace('.', ',')}%)
                </StatusBadge>
            ),
        },
        {
            key: 'action',
            header: 'Keputusan',
            align: 'right',
            render: (promo) => {
                const canApproveThis = isOwner || (userRole === 'finance_admin' && !promo.requiresOwnerOnly);
                if (promo.status !== 'pending') {
                    return (
                        <StatusBadge tone={promo.status === 'approved' ? 'ok' : 'danger'}>
                            {promo.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                        </StatusBadge>
                    );
                }
                if (!canApproveThis) {
                    return <StatusBadge tone="warn">Khusus Pemilik</StatusBadge>;
                }
                return (
                    <div className="inline-flex items-center gap-2">
                        <button
                            type="button"
                            disabled={busyItemKey === `prm-${promo.id}`}
                            onClick={() =>
                                decideOpsItem(`/approvals/promos/${promo.id}/decide`, 'approve', `prm-${promo.id}`)
                            }
                            className="credix-btn-solid px-3 h-[34px] text-[12px]"
                        >
                            Setujui
                        </button>
                        <button
                            type="button"
                            disabled={busyItemKey === `prm-${promo.id}`}
                            onClick={() =>
                                decideOpsItem(`/approvals/promos/${promo.id}/decide`, 'reject', `prm-${promo.id}`)
                            }
                            className="credix-btn px-3 h-[34px] text-[12px]"
                        >
                            Tolak
                        </button>
                    </div>
                );
            },
        },
    ];

    const ruleColumns: DataTableColumn<StoreRuleProp>[] = [
        {
            key: 'rule',
            header: 'Aturan',
            render: (rule) => (
                <div>
                    <p className="font-semibold text-[#1F3D2B]">{ruleTypeLabel(rule.ruleType)}</p>
                    <p className="text-[12px] text-[#355240]">{rule.reason}</p>
                </div>
            ),
        },
        {
            key: 'target',
            header: 'Target & Batas',
            render: (rule) => (
                <StatusBadge tone="accent" icon="tune">
                    {rule.targetKey}: {rule.valueText}
                </StatusBadge>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (rule) => (
                <StatusBadge tone={rule.active ? 'ok' : 'neutral'}>{rule.active ? 'Aktif' : 'Nonaktif'}</StatusBadge>
            ),
        },
        {
            key: 'action',
            header: 'Aksi',
            align: 'right',
            render: (rule) =>
                isOwner ? (
                    <button
                        type="button"
                        disabled={busyItemKey === `rule-${rule.id}`}
                        onClick={() => handleToggleRule(rule.id)}
                        className="credix-btn px-3 h-[34px] text-[12px]"
                    >
                        {rule.active ? 'Matikan' : 'Aktifkan'}
                    </button>
                ) : (
                    <span className="text-[12px] text-[#355240]">{rule.createdBy}</span>
                ),
        },
    ];

    const renderGateDecisionBar = (gate: GateProp, metricText: string) => (
        <div className="rounded-[20px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                    tone={gate.status === 'approved' ? 'ok' : 'warn'}
                    icon={gate.status === 'approved' ? 'check_circle' : 'schedule'}
                >
                    {gate.status === 'approved' ? 'Disetujui' : `SLA ${gate.sla_text}`}
                </StatusBadge>
                <span className="font-mono text-[13px] font-bold text-[#1F3D2B] tabular-nums">{metricText}</span>
                {gatePacks.map((pack) => (
                    <a
                        key={pack.id}
                        href={pack.download_url}
                        className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-1 font-mono text-[11.5px] font-semibold text-[#1F3D2B] hover:border-[#4A551F] inline-flex items-center gap-1"
                    >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            download
                        </span>
                        <span>{pack.file_name}</span>
                    </a>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    disabled={!gate.can_decide || gate.status === 'approved' || submitting}
                    onClick={() => setReplanModalOpen(true)}
                    className="rounded-full bg-[#FAF8F3] border border-[#7A1F1A]/35 px-4 h-[40px] font-label text-[12.5px] font-semibold text-[#7A1F1A] hover:bg-[#F7E4E2] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        refresh
                    </span>
                    <span>Tolak &amp; Hitung Ulang</span>
                </button>
                <button
                    type="button"
                    disabled={!gate.can_decide || financeExceedsCap || gate.status === 'approved' || submitting}
                    onClick={() => submitDecision('approve')}
                    className="credix-btn-purple px-5 h-[40px] text-[13px]"
                >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        check_circle
                    </span>
                    <span>
                        {gate.status === 'approved'
                            ? 'Sudah Disetujui'
                            : submitting
                              ? 'Memproses...'
                              : 'Setujui & Terbitkan'}
                    </span>
                </button>
            </div>
        </div>
    );

    return (
        <AppShell activeNav="approvals" breadcrumb="Approval Inbox" pendingCount={pendingCount}>
            <PageHeader
                icon="verified_user"
                title="Kotak"
                accent="Persetujuan"
                subtitle="Putuskan klaim banding, harga SKU, pajak PMK 37, dan pengajuan tim."
                badge={
                    <StatusBadge tone={pendingCount > 0 ? 'warn' : 'ok'} icon="pending_actions">
                        {pendingCount} menunggu
                    </StatusBadge>
                }
            />

            <IconTabs
                ariaLabel="Kategori gerbang persetujuan"
                tabs={topTabs}
                activeKey={activeTab}
                onChange={setActiveTab}
                idPrefix="approvals"
            />

            {/* Banners for active gate (only when unlocked at tier level, so FeatureGate upgrade header is not duplicated) */}
            {activeGate &&
                !activeGate.can_decide &&
                activeGate.permission_message &&
                ((activeTab === 'GATE_A' && gateAAccess.canAct) ||
                    (activeTab === 'GATE_B' && gateBAccess.canAct) ||
                    (activeTab === 'GATE_C' && gateCAccess.canAct)) && (
                    <div className="rounded-[16px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-4 py-3 flex items-center gap-2.5 font-body text-[13px] text-[#7A1F1A]">
                        <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                            gpp_bad
                        </span>
                        <span>{activeGate.permission_message}</span>
                    </div>
                )}

            {financeExceedsCap && (
                <div className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/25 px-4 py-3 flex items-center gap-2.5 font-body text-[13px] text-[#613E0E]">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                        warning
                    </span>
                    <span>
                        Kenaikan {maxEditedIncreasePct.toFixed(1).replace('.', ',')}% melebihi batas 10% Admin Keuangan.
                    </span>
                </div>
            )}

            {replanSummary && (
                <div className="rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/25 px-4 py-3 flex items-center gap-2.5 font-body text-[13px] text-[#1F3D2B]">
                    <span className="material-symbols-outlined text-[18px] text-[#4A551F] shrink-0" aria-hidden="true">
                        refresh
                    </span>
                    <span>{replanSummary}</span>
                </div>
            )}

            {/* GATE A */}
            {activeTab === 'GATE_A' && (
                <div role="tabpanel" aria-labelledby="approvals-tab-GATE_A" className="flex flex-col gap-4">
                    {!gateA ? (
                        <section className="credix-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
                            <span className="material-symbols-outlined text-[32px] text-[#4A551F]" aria-hidden="true">
                                gavel
                            </span>
                            <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                Belum ada antrean Gerbang A
                            </p>
                            <Link href="/agent" className="credix-btn-solid">
                                Jalankan Cek Toko
                            </Link>
                        </section>
                    ) : (
                        <FeatureGate featureKey="gates.dispute_a" permission="gate.approve_low" minTier="free">
                            <div className="flex flex-col gap-4">
                                {renderGateDecisionBar(
                                    gateA,
                                    `${selectedGateAItems.length} pesanan dipilih · ${formatRp(selectedGateATotal)} · ${linkedEvidenceCount} foto SHA-256`,
                                )}

                                <section className="credix-card rounded-[24px] p-5 sm:p-6">
                                    <DataTable
                                        caption="Daftar klaim selisih pencairan dan retur COD Gerbang A"
                                        columns={gateAColumns}
                                        rows={gateAItems}
                                        rowKey={(item) => item.order_code}
                                        rowClassName={(item) => (excludedOrders[item.order_code] ? 'opacity-45' : '')}
                                        page={gateAPage}
                                        pageSize={8}
                                        onPageChange={setGateAPage}
                                        itemLabel="klaim"
                                        emptyIcon="gavel"
                                        emptyTitle="Tidak ada klaim selisih"
                                    />
                                </section>
                            </div>
                        </FeatureGate>
                    )}
                </div>
            )}

            {/* GATE B */}
            {activeTab === 'GATE_B' && (
                <div role="tabpanel" aria-labelledby="approvals-tab-GATE_B" className="flex flex-col gap-4">
                    <FeatureGate
                        featureKey="gates.pricing_b"
                        permission="gate.approve_b"
                        minTier="plus"
                        title="Gerbang B: Koreksi Harga SKU & Jeda COD Wilayah"
                    >
                        {!gateB ? (
                            <section className="credix-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
                                <span
                                    className="material-symbols-outlined text-[32px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    sell
                                </span>
                                <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                    Belum ada usulan penyesuaian harga
                                </p>
                                <Link href="/agent" className="credix-btn-solid">
                                    Jalankan Cek Toko
                                </Link>
                            </section>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {renderGateDecisionBar(gateB, `Potensi hemat ${formatRp(gateB.impact_idr)}/bulan`)}

                                <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                                    <DataTable
                                        caption="Perbandingan harga SKU Gerbang B"
                                        columns={gateBColumns}
                                        rows={gateBItems}
                                        rowKey={(item) => item.sku_code}
                                        pageSize={6}
                                        itemLabel="SKU"
                                        emptyIcon="sell"
                                        emptyTitle="Semua SKU memiliki margin sehat"
                                    />
                                    <label className="pt-3 border-t border-[#1F3D2B]/10 inline-flex items-center gap-2.5 font-body text-[13px] text-[#1F3D2B]">
                                        <input
                                            type="checkbox"
                                            checked={pauseHighRiskCod}
                                            disabled={gateB.status === 'approved'}
                                            onChange={(e) => setPauseHighRiskCod(e.target.checked)}
                                        />
                                        <span>Jeda COD pada wilayah dengan rasio retur tinggi</span>
                                    </label>
                                </section>
                            </div>
                        )}
                    </FeatureGate>
                </div>
            )}

            {/* GATE C */}
            {activeTab === 'GATE_C' && (
                <div role="tabpanel" aria-labelledby="approvals-tab-GATE_C" className="flex flex-col gap-4">
                    <FeatureGate
                        featureKey="gates.tax_c"
                        permission="gate.approve_c"
                        minTier="pro"
                        title="Gerbang C: Kunci Kertas Kerja Pajak PMK 37/2025"
                    >
                        {!gateC ? (
                            <section className="credix-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
                                <span
                                    className="material-symbols-outlined text-[32px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    account_balance
                                </span>
                                <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                    Belum ada kertas kerja pajak PMK 37/2025
                                </p>
                                <Link href="/agent" className="credix-btn-solid">
                                    Jalankan Cek Toko
                                </Link>
                            </section>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {taxSummary && (
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <StatCard
                                            tone="sand"
                                            icon="account_balance"
                                            label="Omzet Gabungan"
                                            value={formatRp(taxSummary.ytdGrossIdr)}
                                            badge={
                                                <StatusBadge tone="accent">
                                                    {taxSummary.utilizationPct.toFixed(1).replace('.', ',')}%
                                                </StatusBadge>
                                            }
                                            hint={`Sisa ${formatRp(taxSummary.remainingQuotaIdr)}`}
                                        />
                                        <StatCard
                                            tone="sand"
                                            icon="percent"
                                            label="Lebih Potong PPh 22"
                                            value={formatRp(taxSummary.overDeductedDiffIdr)}
                                            badge={<StatusBadge tone="danger">Koreksi</StatusBadge>}
                                            hint={`Terpotong ${formatRp(taxSummary.reportedPph22Idr)}`}
                                        />
                                        <StatCard
                                            tone="sand"
                                            icon="receipt_long"
                                            label="Pesanan Terdampak"
                                            value={`${taxSummary.wrongDppOrders + taxSummary.unreversedReturnOrders} pesanan`}
                                            hint={`${taxSummary.wrongDppOrders} voucher · ${taxSummary.unreversedReturnOrders} retur`}
                                        />
                                    </div>
                                )}

                                {renderGateDecisionBar(gateC, `Selisih PPh 22 ${formatRp(gateC.impact_idr)}`)}

                                <section className="credix-card rounded-[24px] p-5 sm:p-6">
                                    <DataTable
                                        caption="Kertas kerja rekonsiliasi PPh 22 Gerbang C"
                                        columns={gateCColumns}
                                        rows={gateCItems}
                                        rowKey={(item) => item.order_code}
                                        page={gateCPage}
                                        pageSize={8}
                                        onPageChange={setGateCPage}
                                        itemLabel="pesanan"
                                        emptyIcon="account_balance"
                                        emptyTitle="Tidak ada selisih PPh 22"
                                    />
                                </section>
                            </div>
                        )}
                    </FeatureGate>
                </div>
            )}

            {/* TEAM & RULES TAB */}
            {activeTab === 'OPS' && (
                <div role="tabpanel" aria-labelledby="approvals-tab-OPS" className="flex flex-col gap-4">
                    <FeatureGate
                        featureKey="approvals.ops_team"
                        permission="ops.manage"
                        minTier="plus"
                        title="Persetujuan Operasional Tim, Promo & Aturan Toko"
                    >
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                                <div
                                    className="flex flex-wrap items-center gap-2"
                                    role="group"
                                    aria-label="Kategori tim"
                                >
                                    {(
                                        [
                                            {
                                                key: 'returns',
                                                label: 'Retur COD',
                                                icon: 'assignment_return',
                                                count: pendingReturnCount,
                                            },
                                            {
                                                key: 'expenses',
                                                label: 'Biaya Luar',
                                                icon: 'receipt_long',
                                                count: pendingExpenseCount,
                                            },
                                            { key: 'promos', label: 'Promo', icon: 'redeem', count: pendingPromoCount },
                                            {
                                                key: 'rules',
                                                label: 'Aturan Toko',
                                                icon: 'tune',
                                                count: storeRules.length,
                                            },
                                        ] as { key: OpsSubTab; label: string; icon: string; count: number }[]
                                    ).map((item) => {
                                        const active = opsTab === item.key;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setOpsTab(item.key)}
                                                className={
                                                    active
                                                        ? 'inline-flex items-center gap-1.5 rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#FAF8F3]'
                                                        : 'inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12.5px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                                }
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[16px]"
                                                    aria-hidden="true"
                                                >
                                                    {item.icon}
                                                </span>
                                                <span>{item.label}</span>
                                                <span className="font-mono text-[11px] opacity-85">({item.count})</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {opsTab === 'rules' && isOwner && (
                                    <button
                                        type="button"
                                        onClick={() => setRuleModalOpen(true)}
                                        className="credix-btn-purple h-[38px] px-4 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            add
                                        </span>
                                        <span>Tambah Aturan</span>
                                    </button>
                                )}
                            </div>

                            {opsTab === 'returns' && (
                                <DataTable
                                    caption="Tinjauan retur fisik COD dari tim gudang"
                                    columns={returnColumns}
                                    rows={returnReviews}
                                    rowKey={(item) => item.id}
                                    pageSize={6}
                                    itemLabel="retur"
                                    emptyIcon="assignment_return"
                                    emptyTitle="Belum ada laporan retur gudang"
                                />
                            )}

                            {opsTab === 'expenses' && (
                                <DataTable
                                    caption="Pengajuan biaya operasional luar marketplace"
                                    columns={expenseColumns}
                                    rows={pendingExpenses}
                                    rowKey={(item) => item.id}
                                    pageSize={6}
                                    itemLabel="biaya"
                                    emptyIcon="receipt_long"
                                    emptyTitle="Belum ada pengajuan biaya luar"
                                />
                            )}

                            {opsTab === 'promos' && (
                                <DataTable
                                    caption="Pengajuan paket promo bundling"
                                    columns={promoColumns}
                                    rows={promoProposals}
                                    rowKey={(item) => item.id}
                                    pageSize={6}
                                    itemLabel="promo"
                                    emptyIcon="redeem"
                                    emptyTitle="Belum ada pengajuan paket promo"
                                />
                            )}

                            {opsTab === 'rules' && (
                                <DataTable
                                    caption="Daftar aturan kebijakan toko"
                                    columns={ruleColumns}
                                    rows={storeRules}
                                    rowKey={(item) => item.id}
                                    pageSize={6}
                                    itemLabel="aturan"
                                    emptyIcon="tune"
                                    emptyTitle="Belum ada aturan toko tersimpan"
                                />
                            )}
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* Modal: Reject & Re-plan */}
            <Modal
                open={replanModalOpen}
                onClose={() => setReplanModalOpen(false)}
                icon="refresh"
                title="Tolak & Hitung Ulang Usulan"
                subtitle="Masukkan batasan baru agar sistem menyusun ulang rekomendasi."
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setReplanModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => submitDecision('reject')}
                            className="rounded-full bg-[#9B2C26] text-white px-5 h-[40px] font-label text-[12.5px] font-semibold hover:bg-[#7A1F1A] disabled:opacity-60"
                        >
                            {submitting ? 'Memproses...' : 'Hitung Ulang'}
                        </button>
                    </>
                }
            >
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="replan-note" className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                        Catatan Batasan
                    </label>
                    <input
                        id="replan-note"
                        type="text"
                        value={replanNote}
                        onChange={(e) => setReplanNote(e.target.value)}
                        className="rounded-[12px] bg-white border border-[#1F3D2B]/18 w-full px-3.5 min-h-[44px] font-body text-[13.5px]"
                    />
                </div>
            </Modal>

            {/* Modal: Gate A Claim Detail */}
            <Modal
                open={Boolean(selectedDispute)}
                onClose={() => setSelectedDispute(null)}
                icon="gavel"
                title={selectedDispute ? `Klaim ${selectedDispute.order_code}` : ''}
                subtitle={
                    selectedDispute
                        ? `${selectedDispute.platform.toUpperCase()} · SLA ${selectedDispute.sla_hours_left} jam`
                        : undefined
                }
                size="sm"
            >
                {selectedDispute && (
                    <div className="flex flex-col gap-3">
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex items-center justify-between">
                            <span className="font-label text-[12px] text-[#355240]">Nilai Klaim</span>
                            <span className="font-mono text-[16px] font-bold text-[#1F3D2B] tabular-nums">
                                {formatRp(selectedDispute.claim_amount_idr)}
                            </span>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11.5px] uppercase text-[#4A551F]">Rincian Selisih</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedDispute.issue}</p>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11.5px] uppercase text-[#4A551F]">Lampiran Bukti</p>
                            <p className="font-body text-[13px] text-[#355240] mt-1">
                                {selectedDispute.evidence_label}
                            </p>
                            {selectedDispute.evidence_hash && (
                                <code className="block mt-2 rounded-[8px] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-[11px] text-[#4A551F] break-all">
                                    SHA-256: {selectedDispute.evidence_hash}
                                </code>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Modal: Gate C Tax Detail */}
            <Modal
                open={Boolean(selectedTaxItem)}
                onClose={() => setSelectedTaxItem(null)}
                icon="account_balance"
                title={selectedTaxItem ? `Pajak ${selectedTaxItem.order_code}` : ''}
                subtitle={selectedTaxItem ? selectedTaxItem.platform.toUpperCase() : undefined}
                size="sm"
            >
                {selectedTaxItem && (
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">DPP Platform</p>
                                <p className="font-mono text-[14px] font-bold text-[#1F3D2B] mt-0.5">
                                    {formatRp(selectedTaxItem.reported_dpp_idr)}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">DPP Valid</p>
                                <p className="font-mono text-[14px] font-bold text-[#15473E] mt-0.5">
                                    {formatRp(selectedTaxItem.valid_dpp_idr)}
                                </p>
                            </div>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11.5px] uppercase text-[#4A551F]">Catatan Temuan</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedTaxItem.issue_note}</p>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Modal: Return Inspection Detail */}
            <Modal
                open={Boolean(selectedReturn)}
                onClose={() => setSelectedReturn(null)}
                icon="assignment_return"
                title={selectedReturn ? `Retur ${selectedReturn.orderCode}` : ''}
                subtitle={
                    selectedReturn ? `${selectedReturn.platform.toUpperCase()} · ${selectedReturn.skuCode}` : undefined
                }
                size="sm"
            >
                {selectedReturn && (
                    <div className="flex flex-col gap-3">
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex items-center justify-between">
                            <span className="font-label text-[12px] text-[#355240]">Diperiksa oleh</span>
                            <span className="font-semibold text-[13px] text-[#1F3D2B]">
                                {selectedReturn.inspectedBy}
                            </span>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11.5px] uppercase text-[#4A551F]">Catatan Fisik</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedReturn.notes}</p>
                        </div>
                        {selectedReturn.evidenceUrl && (
                            <a
                                href={selectedReturn.evidenceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="credix-btn-solid w-fit h-[40px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    photo_camera
                                </span>
                                <span>Buka Foto Bukti</span>
                            </a>
                        )}
                    </div>
                )}
            </Modal>

            {/* Modal: Add Store Rule */}
            <Modal
                open={ruleModalOpen}
                onClose={() => setRuleModalOpen(false)}
                icon="tune"
                title="Tambah Aturan Toko"
                subtitle="Dipakai otomatis pada perhitungan Gerbang A dan B berikutnya."
                size="sm"
            >
                <form onSubmit={handleAddRule} className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1">
                        <label htmlFor="rule-type" className="font-label text-[12px] text-[#355240]">
                            Jenis Aturan
                        </label>
                        <select
                            id="rule-type"
                            value={ruleForm.data.rule_type}
                            onChange={(e) => ruleForm.setData('rule_type', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                        >
                            <option value="max_price_increase_pct">Batas Kenaikan Harga (%)</option>
                            <option value="sku_price_lock">Kunci Harga Maksimum SKU (Rp)</option>
                            <option value="min_claim_amount_idr">Minimum Nilai Klaim (Rp)</option>
                            <option value="owner_replan_note">Catatan Kebijakan Toko</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="rule-target" className="font-label text-[12px] text-[#355240]">
                                Target (ALL / SKU)
                            </label>
                            <input
                                id="rule-target"
                                type="text"
                                value={ruleForm.data.target_key}
                                onChange={(e) => ruleForm.setData('target_key', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="rule-val" className="font-label text-[12px] text-[#355240]">
                                Nilai Batas
                            </label>
                            <input
                                id="rule-val"
                                type="text"
                                required
                                value={ruleForm.data.value_text}
                                onChange={(e) => ruleForm.setData('value_text', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                        </div>
                    </div>
                    <div className="flex flex-col gap-1">
                        <label htmlFor="rule-reason" className="font-label text-[12px] text-[#355240]">
                            Alasan Kebijakan
                        </label>
                        <input
                            id="rule-reason"
                            type="text"
                            required
                            value={ruleForm.data.reason}
                            onChange={(e) => ruleForm.setData('reason', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setRuleModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={ruleForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {ruleForm.processing ? 'Menyimpan...' : 'Simpan Aturan'}
                        </button>
                    </div>
                </form>
            </Modal>
        </AppShell>
    );
}
