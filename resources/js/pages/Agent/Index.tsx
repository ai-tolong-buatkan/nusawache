import { Link, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { AGENT_PRESETS, AGENT_STEPS } from '../../data/nusawacheStatic';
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

interface AgentProps {
    latestRun: LatestRun | null;
    steps: RunStep[];
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    canRunAgent: boolean;
    canViewFinancials: boolean;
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

export default function AgentIndex({ latestRun, steps, aiEngineMode, canRunAgent, canViewFinancials }: AgentProps) {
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
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="agent" breadcrumb="Agent Command">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Eksekusi Agen Audit Khusus Pemilik &amp; Tim Keuangan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Akun Admin Gudang tidak memiliki akses menjalankan agen keuangan maupun membaca ringkasan omzet
                        dan pajak. Silakan gunakan halaman Brankas Bukti Packing untuk mengunggah foto timbangan dan
                        resi pengiriman.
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
              ? 'Menunggu persetujuan di 3 gerbang'
              : 'Siap dijalankan';

    return (
        <AppShell activeNav="agent" breadcrumb="Agent Command">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Perintah <span className="text-[#4A551F]">Audit Agen</span>
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        Pecah satu instruksi bahasa sehari-hari menjadi pengecekan selisih pencairan, pajak PMK 37/2025,
                        dan margin SKU di server Rust.
                    </p>
                </div>
                <span className="font-body text-[13px] font-medium text-[#4A551F]">
                    {aiEngineMode === 'gemini_live'
                        ? 'Terhubung ke Google Gemini Live'
                        : 'Mode simulasi aktif (isi GEMINI_API_KEY untuk Live LLM)'}
                </span>
            </div>

            {/* 5-Stage Decomposition Stepper */}
            <section aria-label="Tahapan kerja agen" className="credix-card rounded-[24px] px-6 py-4">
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

            {/* Goal Composer + Live SSE Trace & JSON Inspector */}
            <section className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <form
                    onSubmit={handleRun}
                    className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4"
                >
                    <div className="flex flex-col gap-3.5">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Tulis Perintah Audit
                            </h2>
                            <span className="font-mono text-[12px] font-semibold text-[#4A551F]">6 fungsi Rust</span>
                        </div>

                        <div className="flex flex-col gap-2">
                            <span className="font-label text-[12px] text-[#355240]">Contoh Skenario Cepat</span>
                            <div className="flex flex-col gap-2">
                                {AGENT_PRESETS.map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() =>
                                            form.setData(
                                                'goal',
                                                `${preset}, lalu berhenti di 3 gerbang persetujuan pemilik.`,
                                            )
                                        }
                                        className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-3.5 py-2.5 text-left font-body text-[13px] text-[#1F3D2B] hover:border-[#4A551F] transition-colors"
                                    >
                                        {preset}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="agent-goal" className="font-label text-[12px] text-[#355240]">
                                Instruksi Audit Anda
                            </label>
                            <textarea
                                id="agent-goal"
                                rows={4}
                                value={form.data.goal}
                                onChange={(event) => form.setData('goal', event.target.value)}
                                className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/16 w-full px-3.5 py-2.5 font-body text-[13.5px] text-[#1F3D2B] focus:border-[#4A551F]"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 pt-3 border-t border-[#1F3D2B]/12">
                        {!canRunAgent && (
                            <p className="font-body text-[12.5px] font-medium text-[#613E0E]">
                                Akuntan Eksternal hanya memiliki akses baca. Menjalankan audit agen khusus Pemilik Toko
                                atau Admin Keuangan.
                            </p>
                        )}
                        <label className="flex items-center gap-2.5 font-body text-[13px] text-[#355240]">
                            <input
                                type="checkbox"
                                checked={form.data.lock_ledger_only}
                                onChange={(event) => form.setData('lock_ledger_only', event.target.checked)}
                            />
                            <span>Hitung seluruh nominal langsung dari basis data transaksi</span>
                        </label>
                        <button
                            type="submit"
                            id="run-agent-btn"
                            disabled={!canRunAgent || form.processing}
                            className="credix-btn-purple w-full h-[46px]"
                        >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                play_circle
                            </span>
                            <span>{form.processing ? 'Menjalankan fungsi audit...' : 'Jalankan Audit Sekarang'}</span>
                        </button>
                    </div>
                </form>

                <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                        <div>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Riwayat Langkah Agen ({latestRun?.run_code ?? 'Belum ada sesi'})
                            </h2>
                            <p className="font-body text-[12.5px] text-[#4A551F] font-medium mt-0.5">{statusLabel}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {latestRun && (
                                <button
                                    type="button"
                                    disabled={streaming}
                                    onClick={handleStreamReplay}
                                    className="rounded-full bg-[#E8DCC4] border border-[#1F3D2B]/20 px-3.5 py-1.5 font-label text-[12px] font-semibold text-[#1F3D2B] hover:bg-[#DFD1B4] transition-colors disabled:opacity-60"
                                >
                                    {streaming ? 'Streaming SSE...' : 'Putar Stream SSE'}
                                </button>
                            )}
                            <Link
                                href="/approvals"
                                className="rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-3.5 py-1.5 font-label text-[12px] font-semibold hover:bg-[#152B1E] transition-colors"
                            >
                                Buka Approval Inbox
                            </Link>
                        </div>
                    </div>

                    <div className="flex flex-col divide-y divide-[#1F3D2B]/10">
                        {liveSteps.length === 0 ? (
                            <p className="py-8 text-center font-body text-[14px] text-[#355240]">
                                {streaming
                                    ? 'Menerima aliran langkah SSE dari server Rust...'
                                    : 'Klik tombol Jalankan Audit Sekarang untuk memeriksa data transaksi di basis data.'}
                            </p>
                        ) : (
                            liveSteps.map((entry) => {
                                const isOpen = Boolean(openStepIds[entry.id]);
                                const st = stepStatusLabel(entry.status);
                                return (
                                    <div key={entry.id} className="py-3 flex flex-col gap-2">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                                <span className="font-mono text-[12px] font-semibold text-[#4A551F] shrink-0 tabular-nums">
                                                    {entry.time || `0${entry.step_order}`}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-mono text-[13px] font-bold text-[#1F3D2B]">
                                                        {entry.tool_name}()
                                                    </p>
                                                    <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                                        {entry.summary}{' '}
                                                        <span className="font-mono text-[11.5px] text-[#4A551F]">
                                                            ({entry.latency_ms} ms)
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3 shrink-0">
                                                <span
                                                    className={`font-body text-[12px] font-semibold ${st.colorClass}`}
                                                >
                                                    {st.label}
                                                </span>
                                                {(entry.input_json || entry.output_json) && (
                                                    <button
                                                        type="button"
                                                        aria-expanded={isOpen}
                                                        onClick={() => toggleDrawer(entry.id)}
                                                        className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B]"
                                                    >
                                                        {isOpen ? 'Tutup JSON' : 'Lihat JSON'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {isOpen && (
                                            <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11.5px]">
                                                <div className="min-w-0">
                                                    <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-[#4A551F] mb-1">
                                                        Input Argumen
                                                    </p>
                                                    <pre className="max-h-40 overflow-auto text-[#1F3D2B] leading-relaxed">
                                                        {formatPrettyJson(entry.input_json)}
                                                    </pre>
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-[#4A551F] mb-1">
                                                        Output Fungsi Rust
                                                    </p>
                                                    <pre className="max-h-40 overflow-auto text-[#1F3D2B] leading-relaxed">
                                                        {formatPrettyJson(entry.output_json)}
                                                    </pre>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="bg-[#13261B] text-[#FAF8F3] rounded-[20px] p-5 border border-[#E8DCC4]/15 font-mono text-[12px] overflow-x-auto">
                        <div className="flex items-center justify-between text-[#ACBD5E] border-b border-[#E8DCC4]/15 pb-2.5 mb-3">
                            <span>Ringkasan Hasil Sesi JSON</span>
                            <span title={latestRun?.trace_sha256 ?? ''}>SHA-256: {latestRun?.short_hash ?? '-'}</span>
                        </div>
                        <pre className="leading-relaxed text-[#E8DCC4]/92">{latestRun?.summary_json ?? '{}'}</pre>
                    </div>
                </div>
            </section>
        </AppShell>
    );
}
