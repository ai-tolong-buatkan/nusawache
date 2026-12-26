import { Link, router } from '@inertiajs/react';
import { useState } from 'react';

import { AppShell } from '../../layouts/AppShell';

type FilterCategory = 'all' | 'hitl' | 'claim' | 'tax' | 'pricing' | 'ingest';

interface PackProp {
    id: number;
    category: string;
    title: string;
    fileName: string;
    description: string;
    status: string;
    fullHash: string;
    downloadUrl: string;
    primaryAction: boolean;
}

interface AuditLogProp {
    id: number;
    time: string;
    actor: string;
    actorType: string;
    action: string;
    hash: string;
    fullHash: string;
    status: string;
    category: string;
}

interface AuditProps {
    packs: PackProp[];
    logs: AuditLogProp[];
    canExportTax: boolean;
    canDispatchAlerts: boolean;
    canViewFinancials: boolean;
}

export default function AuditIndex({ packs, logs, canDispatchAlerts, canViewFinancials }: AuditProps) {
    const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
    const [sendingAlert, setSendingAlert] = useState(false);

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="audit" breadcrumb="Audit & Arsip">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Arsip Pajak &amp; Berkas Keuangan Disembunyikan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Riwayat nilai klaim, perubahan harga, dan unduhan CSV Coretax hanya dapat diakses oleh Pemilik
                        Toko, Admin Keuangan, atau Akuntan Eksternal. Untuk memeriksa hash foto resi gudang, silakan
                        buka Brankas Bukti Packing.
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

    const visibleLogs = activeFilter === 'all' ? logs : logs.filter((row) => row.category === activeFilter);

    const filterTabs: { key: FilterCategory; label: string }[] = [
        { key: 'all', label: `Semua (${logs.length})` },
        { key: 'hitl', label: 'Persetujuan' },
        { key: 'claim', label: 'Klaim Banding' },
        { key: 'tax', label: 'Pajak PMK 37' },
        { key: 'pricing', label: 'Harga SKU' },
        { key: 'ingest', label: 'Impor Data' },
    ];

    const handleTriggerAlerts = () => {
        if (!canDispatchAlerts) {
            return;
        }
        setSendingAlert(true);
        router.post('/audit/alerts/dispatch', {}, { preserveScroll: true, onFinish: () => setSendingAlert(false) });
    };

    return (
        <AppShell activeNav="audit" breadcrumb="Audit & Arsip">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Riwayat Audit &amp; <span className="text-[#4A551F]">Arsip Dokumen</span>
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        Catatan permanen ber-hash SHA-256 beserta unduhan PDF banding dan CSV Coretax yang sudah
                        disetujui.
                    </p>
                </div>
                <div className="flex flex-col items-start md:items-end gap-1">
                    <button
                        type="button"
                        disabled={!canDispatchAlerts || sendingAlert}
                        onClick={handleTriggerAlerts}
                        className="credix-btn-purple px-5 h-[44px] text-[13px] w-fit disabled:opacity-50"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            notifications_active
                        </span>
                        <span>
                            {sendingAlert ? 'Mengirim Peringatan...' : 'Kirim Peringatan SLA & Kuota Rp 500 Juta'}
                        </span>
                    </button>
                    {!canDispatchAlerts && (
                        <span className="font-body text-[11.5px] text-[#613E0E]">
                            Pengiriman webhook khusus Pemilik Toko &amp; Admin Keuangan
                        </span>
                    )}
                </div>
            </div>

            {/* Generated PDF / CSV Artifacts */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {packs.length === 0 ? (
                    <article className="md:col-span-3 credix-card rounded-[24px] p-6 text-center flex flex-col items-center gap-2">
                        <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                            Belum ada berkas PDF atau CSV yang diterbitkan
                        </p>
                        <p className="font-body text-[13.5px] text-[#355240]">
                            Setujui Gerbang A (PDF Banding), Gerbang B (Lampiran Harga SKU), atau Gerbang C (CSV Coretax
                            &amp; Surat PMK 37/2025) di halaman Approval Inbox.
                        </p>
                        <Link href="/approvals" className="credix-btn-solid mt-2">
                            Buka Approval Inbox
                        </Link>
                    </article>
                ) : (
                    packs.map((artifact) => (
                        <article
                            key={artifact.id}
                            className="credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4"
                        >
                            <div className="flex flex-col gap-1.5">
                                <span className="font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                    {artifact.category}
                                </span>
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    {artifact.title}
                                </h2>
                                <p className="font-body text-[13px] text-[#355240]">{artifact.description}</p>
                            </div>
                            <div className="flex items-center justify-between pt-3 border-t border-[#1F3D2B]/12 gap-2">
                                <span
                                    className="font-mono text-[11.5px] font-medium text-[#15473E] truncate"
                                    title={artifact.fullHash}
                                >
                                    {artifact.status}
                                </span>
                                <a
                                    href={artifact.downloadUrl}
                                    className={
                                        artifact.primaryAction
                                            ? 'credix-btn-solid px-4 h-[38px] text-[13px] shrink-0'
                                            : 'credix-btn px-4 h-[38px] text-[13px] shrink-0'
                                    }
                                >
                                    Unduh Berkas
                                </a>
                            </div>
                        </article>
                    ))
                )}
            </section>

            {/* Filter Strip */}
            <div
                className="flex flex-wrap items-center gap-6 border-b border-[#1F3D2B]/12"
                role="tablist"
                aria-label="Filter kategori catatan audit"
            >
                {filterTabs.map((tab) => {
                    const isActive = tab.key === activeFilter;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveFilter(tab.key)}
                            className={
                                isActive
                                    ? 'pb-3 border-b-[3px] border-[#4A551F] font-label text-[13.5px] font-semibold text-[#1F3D2B] -mb-px'
                                    : 'pb-3 border-b-[3px] border-transparent font-label text-[13.5px] text-[#355240] hover:text-[#1F3D2B] -mb-px'
                            }
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Append-Only Ledger */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                        Catatan Tindakan Agen &amp; Manusia
                    </h2>
                    <span className="font-body text-[12.5px] font-medium text-[#4A551F]">
                        Tersimpan permanen (append-only SHA-256)
                    </span>
                </div>

                {visibleLogs.length === 0 ? (
                    <p className="py-6 text-center font-body text-[14px] text-[#355240]">
                        Belum ada catatan pada kategori ini.
                    </p>
                ) : (
                    <div
                        tabIndex={0}
                        role="region"
                        aria-label="Tabel catatan audit permanen"
                        className="overflow-x-auto"
                    >
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                    <th className="py-2.5 pr-4">Waktu (UTC)</th>
                                    <th className="py-2.5 pr-4">Pelaku</th>
                                    <th className="py-2.5 pr-4">Rincian Tindakan</th>
                                    <th className="py-2.5 pr-4">Hash SHA-256</th>
                                    <th className="py-2.5 pl-3 pr-2 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                {visibleLogs.map((row) => (
                                    <tr key={row.id}>
                                        <td className="py-3.5 pr-4 text-[#355240]">{row.time}</td>
                                        <td className="py-3.5 pr-4 font-title font-semibold text-[#1F3D2B]">
                                            {row.actor}
                                        </td>
                                        <td className="py-3.5 pr-4 font-body text-[13.5px] text-[#1F3D2B]">
                                            {row.action}
                                        </td>
                                        <td className="py-3.5 pr-4 text-[#4A551F]" title={row.fullHash}>
                                            {row.hash}
                                        </td>
                                        <td className="py-3.5 pl-3 pr-2 text-right whitespace-nowrap font-body text-[12.5px] font-semibold text-[#15473E]">
                                            {row.status}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </AppShell>
    );
}
