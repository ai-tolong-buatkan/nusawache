import { useState } from 'react';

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

export default function SuperAdminAudits({ audits }: { audits: AuditEntryRow[] }) {
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [search, setSearch] = useState('');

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

    return (
        <AppShell activeNav="admin-audits" breadcrumb="Log Keamanan & Audit">
            <SuperAdminSubnav active="audits" />

            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                <div>
                    <h1 className="font-display text-[26px] font-semibold text-[#1F3D2B]">
                        Log Keamanan, RBAC &amp; Audit Lintas Tenant
                    </h1>
                    <p className="mt-1 font-body text-[14px] text-[#1F3D2B]/75">
                        Menampilkan 60 catatan aktivitas terbaru lengkap dengan sidik jari hash SHA-256 untuk melacak
                        login, blokir sesi, perubahan RBAC, dan aktivitas sistem.
                    </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSelectedCategory('all')}
                            className={
                                selectedCategory === 'all'
                                    ? 'rounded-full bg-[#ACBD5E] px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]'
                                    : 'rounded-full optical-well px-3.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]/75 hover:text-[#1F3D2B]'
                            }
                        >
                            Semua ({audits.length})
                        </button>
                        {categories.map((cat) => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setSelectedCategory(cat)}
                                className={
                                    selectedCategory === cat
                                        ? 'rounded-full bg-[#ACBD5E] px-3.5 py-1.5 font-label text-[12.5px] font-semibold uppercase text-[#1F3D2B]'
                                        : 'rounded-full optical-well px-3.5 py-1.5 font-label text-[12.5px] uppercase text-[#1F3D2B]/75 hover:text-[#1F3D2B]'
                                }
                            >
                                {cat}
                            </button>
                        ))}
                    </div>

                    <input
                        type="search"
                        aria-label="Cari aktivitas audit"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Cari aktor, aksi, atau referensi..."
                        className="w-full sm:w-64 rounded-full border border-[#1F3D2B]/18 bg-white/80 px-4 py-1.5 font-body text-[13.5px] text-[#1F3D2B]"
                    />
                </div>
            </section>

            <section className="credix-card rounded-[24px] p-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[12px] uppercase tracking-[0.04em] text-[#1F3D2B]/65">
                                <th className="py-2.5 pr-4">Waktu</th>
                                <th className="py-2.5 pr-4">Aktor</th>
                                <th className="py-2.5 pr-4">Kategori</th>
                                <th className="py-2.5 pr-4">Aktivitas</th>
                                <th className="py-2.5 pr-4">Referensi</th>
                                <th className="py-2.5">SHA-256</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1F3D2B]/8 font-body text-[13px]">
                            {filteredAudits.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-8 text-center text-[#1F3D2B]/65">
                                        Belum ada catatan aktivitas untuk filter yang dipilih.
                                    </td>
                                </tr>
                            ) : (
                                filteredAudits.map((entry) => (
                                    <tr key={entry.id}>
                                        <td className="py-2.5 pr-4 font-mono text-[11.5px] text-[#1F3D2B]/70 whitespace-nowrap">
                                            {entry.createdAt ?? '-'}
                                        </td>
                                        <td className="py-2.5 pr-4">
                                            <span className="font-semibold text-[#1F3D2B]">{entry.actorName}</span>
                                            <span className="block font-mono text-[11px] text-[#1F3D2B]/65">
                                                {entry.actorType} · User #{entry.userId}
                                            </span>
                                        </td>
                                        <td className="py-2.5 pr-4 font-mono text-[12px] uppercase">
                                            {entry.category}
                                        </td>
                                        <td className="py-2.5 pr-4 text-[#1F3D2B]">{entry.action}</td>
                                        <td className="py-2.5 pr-4 font-mono text-[12px]">
                                            {entry.entityRef} ({entry.status})
                                        </td>
                                        <td className="py-2.5 font-mono text-[12px] text-[#4A551F]">
                                            {entry.sha256Short}...
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </AppShell>
    );
}
