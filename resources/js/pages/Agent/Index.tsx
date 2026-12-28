import { Link, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { FeatureGate } from '../../components/FeatureGate';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { AGENT_STEPS } from '../../data/nusawacheStatic';
import { AppShell } from '../../layouts/AppShell';

interface RunStep {
    id: number;
    step_order: number;
    tool_name: string;
    status: string;
    summary: string;
    input_json?: string;
    output_json?: string;
    latency_ms: number;
    time: string;
}

interface LatestRun {
    id: number;
    run_code: string;
    goal_prompt: string;
    engine_mode: 'gemini_live' | 'deterministic_fallback';
    status: string;
    orders_audited: number;
    summary_json: string;
    trace_sha256: string;
    short_hash: string;
}

interface FindingCardProp {
    id: string;
    badge: string;
    tone: 'urgent' | 'warning' | 'healthy' | 'info';
    title: string;
    metric: string;
    summary: string;
    ctaLabel: string;
    href: string;
}

interface AgentProps {
    latestRun: LatestRun | null;
    steps: RunStep[];
    findingsCards?: FindingCardProp[];
    availablePeriods?: string[];
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    canRunAgent: boolean;
    canViewFinancials: boolean;
}

const STEP_STAGE_ICONS = ['upload_file', 'receipt_long', 'account_balance', 'trending_down', 'verified_user'] as const;

const FINDING_ICONS = ['gavel', 'trending_down', 'account_balance', 'inventory_2'] as const;

const CHECK_MODES = [
    {
        id: 'payout',
        icon: 'receipt_long',
        title: 'Selisih Pencairan',
        caption: 'Potongan admin, ongkir retur COD, dan klaim selisih.',
        prompt: 'Periksa seluruh pencairan Desember, dahulukan klaim sisa waktu di bawah 48 jam, lalu berhenti di 3 gerbang persetujuan pemilik.',
    },
    {
        id: 'tax',
        icon: 'account_balance',
        title: 'Pajak PMK 37/2025',
        caption: 'Kuota omzet Rp 500 juta dan selisih e-Bupot PPh 22.',
        prompt: 'Hitung gabungan omzet lintas toko terhadap batas bebas PPh 22 Rp 500 juta, cocokkan e-Bupot, lalu berhenti di 3 gerbang persetujuan pemilik.',
    },
    {
        id: 'margin',
        icon: 'trending_down',
        title: 'SKU Rugi & COD',
        caption: 'Produk margin minus akibat promo, afiliasi, dan retur.',
        prompt: 'Cari SKU yang sedang merugi akibat promo dan retur COD, lalu siapkan usulan harga baru di Gerbang B dan berhenti di 3 gerbang persetujuan pemilik.',
    },
] as const;

const STEP_LABELS: Record<string, { label: string; icon: string }> = {
    ingest_settlement_files: { label: 'Membaca Data Transaksi', icon: 'upload_file' },
    run_payout_forensics: { label: 'Cek Selisih Pencairan', icon: 'receipt_long' },
    audit_pmk37_tax: { label: 'Cek Pajak PMK 37/2025', icon: 'account_balance' },
    detect_bleeding_skus: { label: 'Hitung Margin Produk', icon: 'trending_down' },
    compute_cod_heatmap: { label: 'Peta Wilayah Retur COD', icon: 'local_shipping' },
    prepare_approval_gates: { label: 'Siapkan 3 Gerbang Izin', icon: 'verified_user' },
    hitl_gate_checkpoint: { label: 'Siapkan 3 Gerbang Izin', icon: 'verified_user' },
    adaptive_replan: { label: 'Hitung Ulang Usulan', icon: 'refresh' },
};

function formatSummaryRupiah(text: string): string {
    return text.replace(/Rp\s+(\d{4,})/g, (_match, digits: string) => {
        const num = Number(digits);
        return Number.isFinite(num) ? `Rp ${num.toLocaleString('id-ID')}` : `Rp ${digits}`;
    });
}

function formatPrettyJson(raw?: string): string {
    if (!raw) {
        return '{}';
    }
    try {
        return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
        return raw;
    }
}

function findingBadgeTone(tone: FindingCardProp['tone']): BadgeTone {
    if (tone === 'urgent') {
        return 'danger';
    }
    if (tone === 'warning') {
        return 'warn';
    }
    if (tone === 'healthy') {
        return 'ok';
    }
    return 'accent';
}

function stepBadge(status: string): { label: string; tone: BadgeTone; icon: string } {
    if (status === 'ok') {
        return { label: 'Selesai', tone: 'ok', icon: 'check_circle' };
    }
    if (status === 'paused') {
        return { label: 'Menunggu Izin', tone: 'accent', icon: 'pending_actions' };
    }
    return { label: 'Perlu Cek', tone: 'warn', icon: 'warning' };
}

export default function AgentIndex({
    latestRun,
    steps,
    findingsCards = [],
    availablePeriods = [],
    aiEngineMode,
    canRunAgent,
    canViewFinancials,
}: AgentProps) {
    const [selectedModeId, setSelectedModeId] = useState<string>('payout');
    const [techModalOpen, setTechModalOpen] = useState(false);
    const [selectedStep, setSelectedStep] = useState<RunStep | null>(null);
    const [streaming, setStreaming] = useState(false);
    const [liveSteps, setLiveSteps] = useState<RunStep[]>(steps);
    const esRef = useRef<EventSource | null>(null);

    useEffect(() => {
        setLiveSteps(steps);
    }, [steps]);

    useEffect(() => {
        return () => {
            if (esRef.current) {
                esRef.current.close();
            }
        };
    }, []);

    const form = useForm({
        goal:
            latestRun?.goal_prompt ??
            'Periksa 450 pesanan Shopee, TikTok Shop, dan Tokopedia periode 1 sampai 24 Des 2026. Tandai selisih potongan di atas Rp 500, cek pajak PMK 37/2025, dan berhenti di 3 gerbang persetujuan.',
        lock_ledger_only: true,
        platform: 'all',
        period_month: 'all',
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="agent" breadcrumb="Cek Toko Otomatis">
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
                                Pemeriksaan Keuangan Khusus Pemilik &amp; Keuangan
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">
                                Gunakan menu Impor &amp; Vault untuk foto timbangan dan cek retur COD.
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

    const handleRun = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/agent/runs', { preserveScroll: true });
    };

    const handleSelectMode = (modeId: string, prompt: string) => {
        setSelectedModeId(modeId);
        form.setData('goal', prompt);
    };

    const handleStreamReplay = () => {
        if (!latestRun || streaming) {
            return;
        }
        if (esRef.current) {
            esRef.current.close();
        }
        setLiveSteps([]);
        setStreaming(true);

        const source = new EventSource(`/agent/runs/${latestRun.id}/stream`);
        esRef.current = source;

        source.onmessage = (evt) => {
            try {
                const data = JSON.parse(evt.data) as Record<string, unknown>;
                if (data.event === 'step') {
                    const nextStep: RunStep = {
                        id: typeof data.id === 'number' ? data.id : Date.now(),
                        step_order: typeof data.step_order === 'number' ? data.step_order : 1,
                        tool_name: typeof data.tool_name === 'string' ? data.tool_name : '',
                        status: typeof data.status === 'string' ? data.status : 'ok',
                        summary: typeof data.summary === 'string' ? data.summary : '',
                        input_json: typeof data.input_json === 'string' ? data.input_json : undefined,
                        output_json: typeof data.output_json === 'string' ? data.output_json : undefined,
                        latency_ms: typeof data.latency_ms === 'number' ? data.latency_ms : 1,
                        time: typeof data.time === 'string' ? data.time : '',
                    };
                    setLiveSteps((prev) => [...prev, nextStep]);
                } else if (data.event === 'done') {
                    source.close();
                    esRef.current = null;
                    setStreaming(false);
                }
            } catch {
                source.close();
                esRef.current = null;
                setStreaming(false);
                setLiveSteps(steps);
            }
        };

        source.onerror = () => {
            source.close();
            esRef.current = null;
            setStreaming(false);
            setLiveSteps((prev) => (prev.length > 0 ? prev : steps));
        };
    };

    const statusLabel =
        latestRun?.status === 'completed'
            ? 'Semua gerbang disetujui'
            : latestRun?.status === 'awaiting_approval'
              ? 'Menunggu izin di 3 gerbang'
              : 'Siap diperiksa';

    return (
        <AppShell activeNav="agent" breadcrumb="Cek Toko Otomatis">
            <PageHeader
                icon="fact_check"
                title="Cek Toko"
                accent="Otomatis"
                subtitle="Audit selisih dana cair, pajak PMK 37/2025, dan margin SKU."
                badge={
                    <StatusBadge tone="accent" icon="memory">
                        {aiEngineMode === 'gemini_live' ? 'Gemini Aktif' : 'Mesin Lokal'}
                    </StatusBadge>
                }
                actions={
                    <button
                        type="button"
                        onClick={() => setTechModalOpen(true)}
                        className="credix-btn h-[40px] px-4 text-[12.5px]"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            tune
                        </span>
                        <span>Log &amp; Instruksi</span>
                    </button>
                }
            />

            {/* 5-Stage Visual Icon Stepper */}
            <section aria-label="Alur pemeriksaan otomatis" className="credix-card rounded-[20px] px-4 py-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {AGENT_STEPS.map((item, idx) => (
                        <div
                            key={item.step}
                            className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-3 py-2.5 flex items-center gap-2.5"
                        >
                            <div
                                className={`w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
                                    item.tone === 'healthy'
                                        ? 'bg-[#E1F0ED] text-[#15473E]'
                                        : 'bg-[#F7EEDB] text-[#613E0E]'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                    {STEP_STAGE_ICONS[idx] ?? 'check'}
                                </span>
                            </div>
                            <div className="min-w-0">
                                <span className="block font-mono text-[10.5px] font-bold text-[#4A551F] leading-none">
                                    Tahap {item.step}
                                </span>
                                <span className="block font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate mt-0.5">
                                    {item.label}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* 4 Scannable Finding Cards */}
            {findingsCards.length > 0 && (
                <section
                    aria-label="Ringkasan temuan toko"
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                >
                    {findingsCards.map((card, idx) => (
                        <StatCard
                            key={card.id}
                            tone="sand"
                            icon={FINDING_ICONS[idx] ?? 'insights'}
                            label={card.title}
                            value={card.metric}
                            badge={<StatusBadge tone={findingBadgeTone(card.tone)}>{card.badge}</StatusBadge>}
                            hint={card.ctaLabel}
                            href={card.href}
                        />
                    ))}
                </section>
            )}

            {/* Main 2-Column Audit Workspace */}
            <FeatureGate featureKey="agent.audit_runner" permission="agent.run" minTier="free">
                {({ hasPermission }) => {
                    const effectiveCanRun = canRunAgent && hasPermission;
                    return (
                        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                            <form
                                onSubmit={handleRun}
                                className="lg:col-span-5 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4"
                            >
                                <div className="flex flex-col gap-3.5">
                                    <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                                aria-hidden="true"
                                            >
                                                checklist_rtl
                                            </span>
                                            <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                                Pilih Fokus Audit
                                            </h2>
                                        </div>
                                        <StatusBadge tone="accent">1 Klik</StatusBadge>
                                    </div>

                                    <div
                                        className="flex flex-col gap-2.5"
                                        role="radiogroup"
                                        aria-label="Fokus pemeriksaan toko"
                                    >
                                        {CHECK_MODES.map((mode) => {
                                            const selected = selectedModeId === mode.id;
                                            return (
                                                <button
                                                    key={mode.id}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={selected}
                                                    onClick={() => handleSelectMode(mode.id, mode.prompt)}
                                                    className={
                                                        selected
                                                            ? 'rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/45 px-4 py-3 text-left flex items-center gap-3 transition-colors'
                                                            : 'rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-4 py-3 text-left flex items-center gap-3 hover:border-[#4A551F]/40 transition-colors'
                                                    }
                                                >
                                                    <div
                                                        className={`w-9 h-9 rounded-[11px] inline-flex items-center justify-center shrink-0 ${
                                                            selected
                                                                ? 'bg-[#1F3D2B] text-[#ACBD5E]'
                                                                : 'bg-[#E8DCC4] text-[#1F3D2B]'
                                                        }`}
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[19px]"
                                                            aria-hidden="true"
                                                        >
                                                            {mode.icon}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                                            {mode.title}
                                                        </p>
                                                        <p className="font-body text-[12px] text-[#355240] truncate">
                                                            {mode.caption}
                                                        </p>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                        <div className="flex flex-col gap-1">
                                            <label
                                                htmlFor="agent-platform-filter"
                                                className="font-label text-[12px] text-[#355240]"
                                            >
                                                Marketplace
                                            </label>
                                            <select
                                                id="agent-platform-filter"
                                                value={form.data.platform}
                                                onChange={(e) => form.setData('platform', e.target.value)}
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                                            >
                                                <option value="all">Semua Kanal</option>
                                                <option value="shopee">Shopee</option>
                                                <option value="tiktok">TikTok Shop</option>
                                                <option value="tokopedia">Tokopedia</option>
                                            </select>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label
                                                htmlFor="agent-period-filter"
                                                className="font-label text-[12px] text-[#355240]"
                                            >
                                                Periode
                                            </label>
                                            <select
                                                id="agent-period-filter"
                                                value={form.data.period_month}
                                                onChange={(e) => form.setData('period_month', e.target.value)}
                                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                                            >
                                                <option value="all">Semua Periode</option>
                                                {availablePeriods.map((period) => (
                                                    <option key={period} value={period}>
                                                        {period}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-3 pt-3 border-t border-[#1F3D2B]/12">
                                    {!effectiveCanRun && (
                                        <StatusBadge tone="warn" icon="lock" className="w-fit">
                                            Mode baca saja (khusus Pemilik / Keuangan)
                                        </StatusBadge>
                                    )}
                                    <label className="flex items-center gap-2.5 font-body text-[12.5px] text-[#355240]">
                                        <input
                                            type="checkbox"
                                            checked={form.data.lock_ledger_only}
                                            onChange={(event) => form.setData('lock_ledger_only', event.target.checked)}
                                        />
                                        <span>Gunakan angka murni mutasi tersimpan</span>
                                    </label>
                                    <button
                                        type="submit"
                                        id="run-agent-btn"
                                        disabled={!effectiveCanRun || form.processing}
                                        className="credix-btn-purple w-full h-[46px]"
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            fact_check
                                        </span>
                                        <span>{form.processing ? 'Memeriksa...' : 'Periksa Toko Sekarang'}</span>
                                    </button>
                                </div>
                            </form>

                            <div className="lg:col-span-7 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                    <div className="flex items-center gap-2.5">
                                        <span
                                            className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                            aria-hidden="true"
                                        >
                                            analytics
                                        </span>
                                        <div>
                                            <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                                Hasil Pemeriksaan Terakhir
                                            </h2>
                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                {latestRun ? `${latestRun.orders_audited} pesanan · ` : ''}
                                                {statusLabel}
                                            </p>
                                        </div>
                                    </div>
                                    <Link
                                        href="/approvals"
                                        className="credix-btn-solid h-[38px] px-4 text-[12.5px] shrink-0"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            verified_user
                                        </span>
                                        <span>Kotak Persetujuan</span>
                                    </Link>
                                </div>

                                <div className="flex flex-col divide-y divide-[#1F3D2B]/10">
                                    {liveSteps.length === 0 ? (
                                        <div className="py-10 text-center flex flex-col items-center gap-2">
                                            <span
                                                className="material-symbols-outlined text-[28px] text-[#4A551F]"
                                                aria-hidden="true"
                                            >
                                                hourglass_empty
                                            </span>
                                            <p className="font-body text-[13.5px] text-[#355240]">
                                                {streaming
                                                    ? 'Memuat ulang langkah pemeriksaan...'
                                                    : 'Klik Periksa Toko Sekarang untuk memulai audit.'}
                                            </p>
                                        </div>
                                    ) : (
                                        liveSteps.map((entry) => {
                                            const badge = stepBadge(entry.status);
                                            const meta = STEP_LABELS[entry.tool_name] ?? {
                                                label: 'Pemeriksaan Data',
                                                icon: 'fact_check',
                                            };
                                            return (
                                                <div
                                                    key={entry.id}
                                                    className="py-3 flex items-center justify-between gap-3"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-8 h-8 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/12 text-[#4A551F] inline-flex items-center justify-center shrink-0">
                                                            <span
                                                                className="material-symbols-outlined text-[17px]"
                                                                aria-hidden="true"
                                                            >
                                                                {meta.icon}
                                                            </span>
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                                                {meta.label}
                                                            </p>
                                                            <p className="font-body text-[12.5px] text-[#355240] truncate">
                                                                {formatSummaryRupiah(entry.summary)}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <StatusBadge tone={badge.tone} icon={badge.icon}>
                                                            {badge.label}
                                                        </StatusBadge>
                                                        {(entry.input_json || entry.output_json) && (
                                                            <button
                                                                type="button"
                                                                aria-label={`Lihat detail teknis ${meta.label}`}
                                                                onClick={() => setSelectedStep(entry)}
                                                                className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#355240] hover:bg-[#E8DCC4] hover:text-[#1F3D2B] transition-colors"
                                                            >
                                                                <span
                                                                    className="material-symbols-outlined text-[16px]"
                                                                    aria-hidden="true"
                                                                >
                                                                    code
                                                                </span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-2.5 flex items-center gap-2 font-body text-[12.5px] text-[#355240]">
                                    <span
                                        className="material-symbols-outlined text-[17px] text-[#15473E] shrink-0"
                                        aria-hidden="true"
                                    >
                                        verified_user
                                    </span>
                                    <span>Semua perubahan harga dan dokumen tetap menunggu izin Anda.</span>
                                </div>
                            </div>
                        </section>
                    );
                }}
            </FeatureGate>

            {/* Technical & Custom Instruction Modal */}
            <Modal
                open={techModalOpen}
                onClose={() => setTechModalOpen(false)}
                icon="tune"
                title="Instruksi Kustom & Log Sesi"
                subtitle={latestRun ? `${latestRun.run_code} · SHA-256 ${latestRun.short_hash}` : 'Belum ada sesi'}
                size="lg"
            >
                <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="agent-goal" className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                            Instruksi Pemeriksaan Manual
                        </label>
                        <textarea
                            id="agent-goal"
                            rows={3}
                            value={form.data.goal}
                            onChange={(event) => form.setData('goal', event.target.value)}
                            className="rounded-[14px] bg-white border border-[#1F3D2B]/18 w-full px-3.5 py-2.5 font-body text-[13px] text-[#1F3D2B]"
                        />
                    </div>

                    {latestRun && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                disabled={streaming}
                                onClick={() => {
                                    setTechModalOpen(false);
                                    handleStreamReplay();
                                }}
                                className="credix-btn h-[38px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    replay
                                </span>
                                <span>{streaming ? 'Memutar Stream...' : 'Putar Ulang Stream SSE'}</span>
                            </button>
                            <span className="font-mono text-[11.5px] text-[#355240]" title={latestRun.trace_sha256}>
                                Hash: {latestRun.short_hash}
                            </span>
                        </div>
                    )}

                    <div className="bg-[#13261B] text-[#FAF8F3] rounded-[16px] p-4 font-mono text-[11.5px] overflow-x-auto">
                        <div className="flex items-center justify-between text-[#ACBD5E] border-b border-[#E8DCC4]/15 pb-2 mb-2">
                            <span>Ringkasan Sesi JSON</span>
                            <span>{latestRun?.run_code ?? '-'}</span>
                        </div>
                        <pre className="leading-relaxed text-[#E8DCC4]/92 max-h-60 overflow-auto">
                            {latestRun?.summary_json ?? '{}'}
                        </pre>
                    </div>
                </div>
            </Modal>

            {/* Step JSON Inspector Modal */}
            <Modal
                open={Boolean(selectedStep)}
                onClose={() => setSelectedStep(null)}
                icon="code"
                title={selectedStep ? (STEP_LABELS[selectedStep.tool_name]?.label ?? selectedStep.tool_name) : ''}
                subtitle={selectedStep ? `${selectedStep.tool_name}() · ${selectedStep.latency_ms} ms` : undefined}
                size="lg"
            >
                {selectedStep && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11.5px]">
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                            <p className="font-label text-[11px] uppercase text-[#4A551F] mb-1.5">Input</p>
                            <pre className="max-h-64 overflow-auto text-[#1F3D2B]">
                                {formatPrettyJson(selectedStep.input_json)}
                            </pre>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                            <p className="font-label text-[11px] uppercase text-[#4A551F] mb-1.5">Output</p>
                            <pre className="max-h-64 overflow-auto text-[#1F3D2B]">
                                {formatPrettyJson(selectedStep.output_json)}
                            </pre>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
