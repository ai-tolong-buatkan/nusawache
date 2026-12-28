import { useState } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

interface AuditEntryRow {
    id: number;
    userId: number;
    actorType: string;
    actorName: string;
    category: string;
    action: string;
    entityRef: string;
    status: string;
    sha256Short: string;
    createdAt?: string | null;
}

function statusTone(status: string): BadgeTone {
    const lower = status.toLowerCase();
    if (lower.includes('block') || lower.includes('fail') || lower.includes('deny') || lower.includes('reject')) {
        return 'danger';
    }
    if (lower.includes('warn') || lower.includes('pending')) {
        return 'warn';
    }
    return 'ok';
}

export default function SuperAdminAudits({ audits }: { audits: AuditEntryRow[] }) {
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [search, setSearch] = useState('');
    const [tablePage, setTablePage] = useState(1);
    const [selectedEntry, setSelectedEntry] = useState<AuditEntryRow | null>(null);

    const categories = Array.from(new Set(audits.map((entry) => entry.category)));
    const query = search.trim().toLowerCase();

    const filteredAudits = audits.filter((entry) => {
        if (selectedCategory !== 'all' && entry.category !== selectedCategory) return false;
        if (!query) return true;
        return (
            entry.actorName.toLowerCase().includes(query) ||
            entry.action.toLowerCase().includes(query) ||
            entry.entityRef.toLowerCase().includes(query)
        );
    });

    const columns: DataTableColumn<AuditEntryRow>[] = [
        {
            key: 'time',
            header: 'Waktu',
            render: (entry) => (
                <span className="font-mono text-[12px] text-[#355240] whitespace-nowrap">{entry.createdAt ?? '-'}</span>
            ),
        },
        {
            key: 'actor',
            header: 'Pelaku',
            render: (entry) => (
                <div className="inline-flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#4A551F]" aria-hidden="true">
                        {entry.actorType === 'system' || entry.actorType === 'agent' ? 'smart_toy' : 'person'}
                    </span>
                    <span className="font-title text-[13px] font-semibold text-[#1F3D2B]">{entry.actorName}</span>
                </div>
            ),
        },
        {
            key: 'category',
            header: 'Kategori',
            render: (entry) => <StatusBadge tone="accent">{entry.category.toUpperCase()}</StatusBadge>,
        },
        {
            key: 'action',
            header: 'Aktivitas',
            render: (entry) => (
                <p className="font-body text-[13px] text-[#1F3D2B] max-w-[340px] truncate" title={entry.action}>
                    {entry.action}
                </p>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (entry) => <StatusBadge tone={statusTone(entry.status)}>{entry.status}</StatusBadge>,
        },
        {
            key: 'detail',
            header: 'Detail',
            align: 'right',
            render: (entry) => (
                <button
                    type="button"
                    aria-label={`Detail log ${entry.id}`}
                    onClick={() => setSelectedEntry(entry)}
                    className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4]"
                >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        visibility
                    </span>
                </button>
            ),
        },
    ];

    return (
        <AppShell activeNav="admin-audits" breadcrumb="Log Keamanan">
            <SuperAdminSubnav active="audits" />

            <PageHeader
                icon="policy"
                title="Log"
                accent="Keamanan Sistem"
                subtitle="Jejak audit login, perubahan hak akses, dan aktivitas lintas akun."
                badge={
                    <StatusBadge tone="accent" icon="fingerprint">
                        {audits.length} catatan
                    </StatusBadge>
                }
            />

            <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter kategori log">
                        <button
                            type="button"
                            aria-pressed={selectedCategory === 'all'}
                            onClick={() => {
                                setSelectedCategory('all');
                                setTablePage(1);
                            }}
                            className={
                                selectedCategory === 'all'
                                    ? 'rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                    : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12px] text-[#355240] hover:bg-[#E8DCC4]/60'
                            }
                        >
                            Semua ({audits.length})
                        </button>
                        {categories.map((cat) => {
                            const active = selectedCategory === cat;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                        setSelectedCategory(cat);
                                        setTablePage(1);
                                    }}
                                    className={
                                        active
                                            ? 'rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12px] font-semibold uppercase text-[#FAF8F3]'
                                            : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12px] uppercase text-[#355240] hover:bg-[#E8DCC4]/60'
                                    }
                                >
                                    {cat}
                                </button>
                            );
                        })}
                    </div>

                    <input
                        type="search"
                        aria-label="Cari aktivitas audit"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setTablePage(1);
                        }}
                        placeholder="Cari pelaku, aksi, referensi..."
                        className="w-full sm:w-64 rounded-full border border-[#1F3D2B]/18 bg-[#FAF8F3] px-4 py-1.5 font-body text-[13px] text-[#1F3D2B]"
                    />
                </div>

                <DataTable
                    caption="Log keamanan dan audit lintas tenant"
                    columns={columns}
                    rows={filteredAudits}
                    rowKey={(entry) => entry.id}
                    page={tablePage}
                    pageSize={10}
                    onPageChange={setTablePage}
                    itemLabel="log"
                    emptyIcon="policy"
                    emptyTitle="Belum ada catatan untuk filter ini"
                />
            </section>

            {/* Audit Detail Modal */}
            <Modal
                open={Boolean(selectedEntry)}
                onClose={() => setSelectedEntry(null)}
                icon="policy"
                title="Detail Log Keamanan"
                subtitle={selectedEntry ? `${selectedEntry.createdAt ?? '-'} · ${selectedEntry.actorName}` : undefined}
                size="sm"
            >
                {selectedEntry && (
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">Aktor</p>
                                <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B] mt-0.5">
                                    {selectedEntry.actorType} · #{selectedEntry.userId}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">Referensi</p>
                                <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B] mt-0.5 truncate">
                                    {selectedEntry.entityRef}
                                </p>
                            </div>
                        </div>

                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">Aktivitas Lengkap</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedEntry.action}</p>
                        </div>

                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex items-center justify-between">
                            <span className="font-label text-[11.5px] text-[#355240]">Sidik Jari SHA-256</span>
                            <code className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                {selectedEntry.sha256Short}...
                            </code>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
