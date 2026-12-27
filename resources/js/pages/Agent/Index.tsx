import { Link, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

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

const CHECK_MODES = [
    {
        id: 'payout',
        icon: 'receipt_long',
        title: 'Cek Selisih Pencairan',
        description: 'Cocokkan potongan admin, ongkir retur COD, dan klaim paket hilang di atas Rp 500.',
        prompt: 'Periksa seluruh pencairan Desember, dahulukan klaim sisa waktu di bawah 48 jam, lalu berhenti di 3 gerbang persetujuan pemilik.',
    },
    {
        id: 'tax',
        icon: 'account_balance',
        title: 'Cek Pajak PMK 37/2025',
        description: 'Pantau akumulasi omzet gabungan lintas toko terhadap batas Rp 500 juta dan e-Bupot PPh 22.',
        prompt: 'Hitung gabungan omzet lintas toko terhadap batas bebas PPh 22 Rp 500 juta, cocokkan e-Bupot, lalu berhenti di 3 gerbang persetujuan pemilik.',
    },
    {
        id: 'margin',
        icon: 'trending_down',
        title: 'Cek Produk Rugi & Retur COD',
        description: 'Cari SKU dengan margin minus setelah promo, afiliasi, biaya iklan, dan retur COD.',
        prompt: 'Cari SKU yang sedang merugi akibat promo dan retur COD, lalu siapkan usulan harga baru di Gerbang B dan berhenti di 3 gerbang persetujuan pemilik.',
    },
] as const;

const STEP_LABELS: Record<string, string> = {
    ingest_settlement_files: 'Membaca Data Transaksi',
    run_payout_forensics: 'Memeriksa Selisih Pencairan',
    audit_pmk37_tax: 'Memeriksa Pajak PMK 37/2025',
    detect_bleeding_skus: 'Menghitung Laba per Produk',
    compute_cod_heatmap: 'Menganalisis Wilayah Retur COD',
    prepare_approval_gates: 'Menyiapkan 3 Gerbang Persetujuan',
    hitl_gate_checkpoint: 'Menyiapkan 3 Gerbang Persetujuan',
    adaptive_replan: 'Menghitung Ulang Usulan',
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

function stepStatusLabel(status: string): { label: string; colorClass: string } {
    if (status === 'ok') {
        return { label: 'Selesai', colorClass: 'text-[#15473E]' };
    }
    if (status === 'paused') {
        return { label: 'Menunggu izin', colorClass: 'text-[#4A551F]' };
    }
    return { label: 'Perlu ditinjau', colorClass: 'text-[#613E0E]' };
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
    const [openStepIds, setOpenStepIds] = useState<Record<number, boolean>>({});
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
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Pemeriksaan Keuangan Khusus Pemilik &amp; Tim Keuangan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Akun Admin Gudang tidak memiliki akses menjalankan pemeriksaan pencairan maupun membaca
                        ringkasan omzet dan pajak. Silakan buka Brankas Bukti Packing untuk mengunggah foto timbangan
                        dan resi pengiriman.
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

    const toggleDrawer = (stepId: number) => {
        setOpenStepIds((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
    };

    const statusLabel =
        latestRun?.status === 'completed'
            ? 'Semua gerbang sudah disetujui'
            : latestRun?.status === 'awaiting_approval'
              ? 'Menunggu persetujuan Anda di 3 gerbang'
              : 'Siap diperiksa';

    return (
        <AppShell activeNav="agent" breadcrumb="Cek Toko Otomatis">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Cek Toko <span className="text-[#4A551F]">Otomatis</span>
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        Pilih fokus pemeriksaan tanpa perlu menulis perintah teknis. Semua hasil berhenti dulu di 3
                        gerbang persetujuan sebelum dokumen diterbitkan.
                    </p>
                </div>
                <span className="font-body text-[13px] font-medium text-[#4A551F]">
                    {aiEngineMode === 'gemini_live' ? 'Asisten Ringkasan Gemini Aktif' : 'Mode Perhitungan Lokal Aktif'}
                </span>
            </div>

            {/* 5-Stage Plain Language Progress Strip */}
            <section aria-label="Tahapan pemeriksaan toko" className="credix-card rounded-[24px] px-6 py-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 divide-y md:divide-y-0 md:divide-x divide-[#1F3D2B]/10">
                    {AGENT_STEPS.map((item, idx) => {
                        const paddingClass =
                            idx === 0
                                ? 'flex items-center gap-2.5 md:pr-3'
                                : idx === AGENT_STEPS.length - 1
                                  ? 'flex items-center gap-2.5 md:pl-3 pt-2 md:pt-0'
                                  : 'flex items-center gap-2.5 md:px-3 pt-2 md:pt-0';

                        return (
                            <div key={item.step} className={paddingClass}>
                                <span
                                    className={
                                        item.tone === 'healthy'
                                            ? 'font-mono text-[12.5px] text-[#15473E] font-bold tabular-nums'
                                            : 'font-mono text-[12.5px] text-[#613E0E] font-bold tabular-nums'
                                    }
                                >
                                    {item.step}
                                </span>
                                <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                                    {item.label}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Plain-Language Actionable Seller Findings Cards */}
            {findingsCards.length > 0 && (
                <section
                    aria-label="Kartu temuan toko siap tindak"
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                >
                    {findingsCards.map((card) => {
                        const badgeColor =
                            card.tone === 'urgent'
                                ? 'text-[#7A1F1A]'
                                : card.tone === 'warning'
                                  ? 'text-[#613E0E]'
                                  : 'text-[#15473E]';
                        return (
                            <article
                                key={card.id}
                                className="rounded-[22px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/12 p-5 flex flex-col justify-between gap-3"
                            >
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`font-label text-[11.5px] font-semibold ${badgeColor}`}>
                                            {card.badge}
                                        </span>
                                        <span className="font-mono text-[15px] font-bold text-[#1F3D2B] tabular-nums">
                                            {card.metric}
                                        </span>
                                    </div>
                                    <h2 className="font-title text-[15.5px] font-semibold text-[#1F3D2B]">
                                        {card.title}
                                    </h2>
                                    <p className="font-body text-[12.5px] text-[#355240] leading-snug">
                                        {card.summary}
                                    </p>
                                </div>
                                <Link
                                    href={card.href}
                                    className="font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] w-fit py-1"
                                >
                                    {card.ctaLabel}
                                </Link>
                            </article>
                        );
                    })}
                </section>
            )}

            {/* Seller-First One-Click Cards + Clean Results */}
            <section className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <form
                    onSubmit={handleRun}
                    className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4"
                >
                    <div className="flex flex-col gap-3.5">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Pilih Pemeriksaan
                            </h2>
                            <span className="font-body text-[12px] font-medium text-[#4A551F]">
                                1 klik langsung jalan
                            </span>
                        </div>

                        <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Fokus pemeriksaan toko">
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
                                                ? 'rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/45 px-4 py-3.5 text-left flex items-start gap-3 transition-colors'
                                                : 'rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-4 py-3.5 text-left flex items-start gap-3 hover:border-[#4A551F]/40 transition-colors'
                                        }
                                    >
                                        <span
                                            className={`material-symbols-outlined text-[20px] mt-0.5 shrink-0 ${
                                                selected ? 'text-[#1F3D2B]' : 'text-[#4A551F]'
                                            }`}
                                            aria-hidden="true"
                                        >
                                            {mode.icon}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="font-title text-[14.5px] font-semibold text-[#1F3D2B]">
                                                {mode.title}
                                            </p>
                                            <p className="font-body text-[12.5px] text-[#355240] leading-snug mt-0.5">
                                                {mode.description}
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
                                    Filter Kanal Marketplace
                                </label>
                                <select
                                    id="agent-platform-filter"
                                    value={form.data.platform}
                                    onChange={(e) => form.setData('platform', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[44px] font-label text-[13px] text-[#1F3D2B]"
                                >
                                    <option value="all">Semua Kanal</option>
                                    <option value="shopee">Shopee</option>
                                    <option value="tiktok">TikTok Shop</option>
                                    <option value="tokopedia">Tokopedia</option>
                                </select>
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="agent-period-filter" className="font-label text-[12px] text-[#355240]">
                                    Filter Periode Bulan
                                </label>
                                <select
                                    id="agent-period-filter"
                                    value={form.data.period_month}
                                    onChange={(e) => form.setData('period_month', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[44px] font-label text-[13px] text-[#1F3D2B]"
                                >
                                    <option value="all">Semua Periode</option>
                                    {availablePeriods.map((period) => (
                                        <option key={period} value={period}>
                                            Periode {period}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 pt-3 border-t border-[#1F3D2B]/12">
                        {!canRunAgent && (
                            <p className="font-body text-[12.5px] font-medium text-[#613E0E]">
                                Akuntan Eksternal hanya memiliki akses baca. Pemeriksaan toko khusus Pemilik Toko atau
                                Admin Keuangan.
                            </p>
                        )}
                        <label className="flex items-center gap-2.5 font-body text-[13px] text-[#355240]">
                            <input
                                type="checkbox"
                                checked={form.data.lock_ledger_only}
                                onChange={(event) => form.setData('lock_ledger_only', event.target.checked)}
                            />
                            <span>Gunakan angka murni dari mutasi toko di basis data</span>
                        </label>
                        <button
                            type="submit"
                            id="run-agent-btn"
                            disabled={!canRunAgent || form.processing}
                            className="credix-btn-purple w-full h-[46px]"
                        >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                fact_check
                            </span>
                            <span>{form.processing ? 'Memeriksa transaksi...' : 'Periksa Semua Toko Sekarang'}</span>
                        </button>
                    </div>
                </form>

                <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                        <div>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Ringkasan Pemeriksaan Terakhir
                            </h2>
                            <p className="font-body text-[12.5px] text-[#4A551F] font-medium mt-0.5">
                                {latestRun ? `${latestRun.orders_audited} pesanan diperiksa · ` : ''}
                                {statusLabel}
                            </p>
                        </div>
                        <Link
                            href="/approvals"
                            className="rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-4 py-1.5 font-label text-[12px] font-semibold hover:bg-[#152B1E] transition-colors"
                        >
                            Buka Approval Inbox
                        </Link>
                    </div>

                    <div className="flex flex-col divide-y divide-[#1F3D2B]/10">
                        {liveSteps.length === 0 ? (
                            <p className="py-8 text-center font-body text-[14px] text-[#355240]">
                                {streaming
                                    ? 'Memuat ulang hasil pemeriksaan...'
                                    : 'Klik tombol Periksa Semua Toko Sekarang untuk mengecek selisih pencairan, pajak, dan produk rugi.'}
                            </p>
                        ) : (
                            liveSteps.map((entry) => {
                                const st = stepStatusLabel(entry.status);
                                const humanLabel = STEP_LABELS[entry.tool_name] ?? 'Pemeriksaan Data Toko';
                                return (
                                    <div
                                        key={entry.id}
                                        className="py-3.5 flex flex-wrap items-start justify-between gap-3"
                                    >
                                        <div className="flex items-start gap-3 flex-1 min-w-0">
                                            <span className="font-mono text-[12px] font-bold text-[#4A551F] shrink-0 tabular-nums mt-0.5">
                                                0{entry.step_order}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="font-title text-[14.5px] font-semibold text-[#1F3D2B]">
                                                    {humanLabel}
                                                </p>
                                                <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                                    {formatSummaryRupiah(entry.summary)}
                                                </p>
                                            </div>
                                        </div>
                                        <span
                                            className={`font-body text-[12px] font-semibold shrink-0 ${st.colorClass}`}
                                        >
                                            {st.label}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <p className="font-body text-[12.5px] text-[#355240] bg-[#FAF8F3] border border-[#1F3D2B]/10 rounded-[14px] px-4 py-3">
                        Tidak ada perubahan harga atau pengiriman klaim otomatis. Setiap rekomendasi akan menunggu
                        persetujuan Anda di halaman Approval Inbox.
                    </p>
                </div>
            </section>

            {/* Collapsed Optional Technical Details for Developers / Judges */}
            <details className="rounded-[22px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/12 px-6 py-4 group">
                <summary className="cursor-pointer font-label text-[13px] font-semibold text-[#1F3D2B] flex items-center justify-between list-none">
                    <span>Detail Teknis &amp; Catatan Sistem (Opsional)</span>
                    <span className="font-body text-[12px] text-[#4A551F] font-medium">
                        {latestRun
                            ? `ID Sesi ${latestRun.run_code} · SHA-256 ${latestRun.short_hash}`
                            : 'Belum ada sesi'}
                    </span>
                </summary>

                <div className="mt-4 pt-4 border-t border-[#1F3D2B]/12 flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                        <label htmlFor="agent-goal" className="font-label text-[12px] text-[#355240]">
                            Instruksi Khusus (jika ingin mengubah fokus pemeriksaan secara manual)
                        </label>
                        <textarea
                            id="agent-goal"
                            rows={3}
                            value={form.data.goal}
                            onChange={(event) => form.setData('goal', event.target.value)}
                            className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/16 w-full px-3.5 py-2.5 font-body text-[13px] text-[#1F3D2B]"
                        />
                    </div>

                    {latestRun && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={streaming}
                                onClick={handleStreamReplay}
                                className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/20 px-4 py-1.5 font-label text-[12px] font-semibold text-[#1F3D2B] hover:bg-white transition-colors disabled:opacity-60"
                            >
                                {streaming ? 'Memutar Stream SSE...' : 'Putar Ulang Stream SSE'}
                            </button>
                            <span className="font-mono text-[11.5px] text-[#355240]" title={latestRun.trace_sha256}>
                                Hash lengkap tersedia pada hover
                            </span>
                        </div>
                    )}

                    {liveSteps.length > 0 && (
                        <div className="flex flex-col divide-y divide-[#1F3D2B]/10 rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-4">
                            {liveSteps.map((entry) => {
                                const isOpen = Boolean(openStepIds[entry.id]);
                                return (
                                    <div key={`tech-${entry.id}`} className="py-2.5 flex flex-col gap-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[12px] font-semibold text-[#1F3D2B]">
                                                {entry.tool_name}() ({entry.latency_ms} ms)
                                            </span>
                                            {(entry.input_json || entry.output_json) && (
                                                <button
                                                    type="button"
                                                    aria-expanded={isOpen}
                                                    onClick={() => toggleDrawer(entry.id)}
                                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                                                >
                                                    {isOpen ? 'Tutup JSON' : 'Lihat JSON'}
                                                </button>
                                            )}
                                        </div>
                                        {isOpen && (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px] bg-white rounded-[12px] p-3 border border-[#1F3D2B]/10">
                                                <pre className="max-h-40 overflow-auto text-[#1F3D2B]">
                                                    {formatPrettyJson(entry.input_json)}
                                                </pre>
                                                <pre className="max-h-40 overflow-auto text-[#1F3D2B]">
                                                    {formatPrettyJson(entry.output_json)}
                                                </pre>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div className="bg-[#13261B] text-[#FAF8F3] rounded-[18px] p-4 font-mono text-[11.5px] overflow-x-auto">
                        <div className="flex items-center justify-between text-[#ACBD5E] border-b border-[#E8DCC4]/15 pb-2 mb-2">
                            <span>Ringkasan Sesi JSON</span>
                            <span>{latestRun?.run_code ?? '-'}</span>
                        </div>
                        <pre className="leading-relaxed text-[#E8DCC4]/92">{latestRun?.summary_json ?? '{}'}</pre>
                    </div>
                </div>
            </details>
        </AppShell>
    );
}
