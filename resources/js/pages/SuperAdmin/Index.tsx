import { Link, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

interface MaintenanceInfo {
    enabled: boolean;
    message: string;
    updated_by?: string | null;
    updated_at?: string | null;
}

interface PlatformMetrics {
    totalUsers: number;
    umkmOwners: number;
    sandboxUsers: number;
    suspendedUsers: number;
    totalStores: number;
    totalOrders: number;
    pendingGates: number;
    auditEntries: number;
}

interface RbacSummary {
    rolesCount: number;
    permissionsCount: number;
    assignmentsCount: number;
}

interface PlatformDiagnostics {
    appName: string;
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    aiModelName: string;
    hasGeminiKey: boolean;
    hasTelegram: boolean;
    hasResend: boolean;
    hasWebhook: boolean;
}

interface SecuritySummary {
    email: string;
    lastLoginAt?: string | null;
    lastLoginIp?: string | null;
    middlewareGuards: string[];
}

interface SuperAdminIndexProps {
    maintenance: MaintenanceInfo;
    metrics: PlatformMetrics;
    rbacSummary: RbacSummary;
    diagnostics: PlatformDiagnostics;
    securitySummary: SecuritySummary;
}

export default function SuperAdminIndex({
    maintenance,
    metrics,
    rbacSummary,
    diagnostics,
    securitySummary,
}: SuperAdminIndexProps) {
    const [maintenanceEnabled, setMaintenanceEnabled] = useState(maintenance.enabled);
    const [maintenanceMessage, setMaintenanceMessage] = useState(maintenance.message);
    const [savingMaintenance, setSavingMaintenance] = useState(false);
    const [seedingSandbox, setSeedingSandbox] = useState(false);

    const handleMaintenanceSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSavingMaintenance(true);
        router.post(
            '/admin/maintenance',
            {
                enabled: maintenanceEnabled,
                message: maintenanceMessage,
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingMaintenance(false),
            },
        );
    };

    const handleSeedSandbox = () => {
        setSeedingSandbox(true);
        router.post(
            '/admin/sandbox/seed',
            {},
            {
                preserveScroll: true,
                onFinish: () => setSeedingSandbox(false),
            },
        );
    };

    return (
        <AppShell activeNav="admin" breadcrumb="Ringkasan Super Admin">
            <SuperAdminSubnav active="index" />

            {/* Header & Active Session Guards */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5 max-w-[680px]">
                        <span className="credix-tag w-fit">Platform Owner · Pemilik Website</span>
                        <h1 className="font-display text-[26px] sm:text-[30px] font-semibold leading-[1.2] text-[#1F3D2B]">
                            Ringkasan Platform &amp; Maintenance
                        </h1>
                        <p className="font-body text-[14px] leading-[1.55] text-[#1F3D2B]/80">
                            Pantau kesehatan platform, aktifkan Mode Maintenance (`HTTP 503`), dan buka menu terpisah
                            untuk mengelola akun atau mengatur matriks hak akses RBAC.
                        </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                        <span
                            className={
                                maintenance.enabled
                                    ? 'tag-urgent rounded-full px-4 py-1.5 font-mono text-[12px] font-semibold'
                                    : 'tag-healthy rounded-full px-4 py-1.5 font-mono text-[12px] font-semibold text-light-on-healthy-soft'
                            }
                        >
                            {maintenance.enabled ? 'HTTP 503 · Maintenance Aktif' : 'Status Website · Online'}
                        </span>
                        <span className="font-mono text-[11.5px] text-[#1F3D2B]/70">
                            {securitySummary.email} · IP: {securitySummary.lastLoginIp ?? 'Sandbox/Test'}
                        </span>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    {securitySummary.middlewareGuards.map((guard) => (
                        <span
                            key={guard}
                            className="optical-well rounded-full px-3 py-1 font-mono text-[11px] text-[#1F3D2B]/85"
                        >
                            {guard}
                        </span>
                    ))}
                </div>
            </section>

            {/* Quick Navigation KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Link
                    href="/admin/users"
                    className="credix-card rounded-[20px] p-5 flex flex-col gap-1.5 hover:border-[#1F3D2B]/35 transition-colors"
                >
                    <span className="font-label text-label-sm text-light-on-surface-muted">Kelola Akun</span>
                    <span className="font-display text-[28px] font-semibold tabular-nums text-[#1F3D2B]">
                        {metrics.totalUsers} Akun
                    </span>
                    <span className="font-body text-[13px] text-[#1F3D2B]/75">
                        {metrics.umkmOwners} UMKM · {metrics.suspendedUsers} Nonaktif · Atur &rarr;
                    </span>
                </Link>

                <Link
                    href="/admin/rbac"
                    className="credix-card rounded-[20px] p-5 flex flex-col gap-1.5 hover:border-[#1F3D2B]/35 transition-colors"
                >
                    <span className="font-label text-label-sm text-light-on-surface-muted">Atur Hak Akses (RBAC)</span>
                    <span className="font-display text-[28px] font-semibold tabular-nums text-[#1F3D2B]">
                        {rbacSummary.rolesCount} Role
                    </span>
                    <span className="font-body text-[13px] text-[#1F3D2B]/75">
                        {rbacSummary.permissionsCount} izin · {rbacSummary.assignmentsCount} terpasang · Atur &rarr;
                    </span>
                </Link>

                <div className="credix-card rounded-[20px] p-5 flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-light-on-surface-muted">
                        Toko &amp; Baris Penjualan
                    </span>
                    <span className="font-display text-[28px] font-semibold tabular-nums text-[#1F3D2B]">
                        {metrics.totalOrders}
                    </span>
                    <span className="font-body text-[13px] text-[#1F3D2B]/75">
                        {metrics.totalStores} toko · {metrics.pendingGates} antrean HITL
                    </span>
                </div>

                <Link
                    href="/admin/audits"
                    className="credix-card rounded-[20px] p-5 flex flex-col gap-1.5 hover:border-[#1F3D2B]/35 transition-colors"
                >
                    <span className="font-label text-label-sm text-light-on-surface-muted">
                        Log Keamanan &amp; Audit
                    </span>
                    <span className="font-display text-[28px] font-semibold tabular-nums text-[#1F3D2B]">
                        {metrics.auditEntries} Log
                    </span>
                    <span className="font-body text-[13px] text-[#1F3D2B]/75">
                        Jejak SHA-256 lintas sistem · Buka &rarr;
                    </span>
                </Link>
            </section>

            {/* Maintenance Mode + AI Diagnostics */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <form onSubmit={handleMaintenanceSubmit} className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                    <div>
                        <h2 className="font-display text-[20px] font-semibold text-[#1F3D2B]">
                            Kontrol Mode Maintenance Website
                        </h2>
                        <p className="mt-1 font-body text-[13.5px] text-[#1F3D2B]/75">
                            Saat aktif, pengunjung dan akun UMKM merespons <code>HTTP 503</code>, sedangkan{' '}
                            <code>/admin</code> dan sesi Super Admin tetap online.
                        </p>
                    </div>

                    <label className="optical-well rounded-xl p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                            <span className="block font-label text-[14px] font-semibold text-[#1F3D2B]">
                                Aktifkan Mode Pemeliharaan (HTTP 503)
                            </span>
                            <span className="font-body text-[12.5px] text-[#1F3D2B]/70">
                                {maintenanceEnabled
                                    ? 'Website terkunci untuk pengunjung & UMKM'
                                    : 'Website terbuka normal untuk semua UMKM'}
                            </span>
                        </div>
                        <input
                            type="checkbox"
                            checked={maintenanceEnabled}
                            onChange={(event) => setMaintenanceEnabled(event.target.checked)}
                            className="w-5 h-5 accent-[#1F3D2B]"
                        />
                    </label>

                    <div className="flex flex-col gap-1.5">
                        <label
                            htmlFor="maintenance-message"
                            className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                        >
                            Pesan Pengumuman Maintenance
                        </label>
                        <textarea
                            id="maintenance-message"
                            rows={3}
                            maxLength={500}
                            value={maintenanceMessage}
                            onChange={(event) => setMaintenanceMessage(event.target.value)}
                            className="w-full rounded-xl border border-[#1F3D2B]/18 bg-white/80 px-3.5 py-2.5 font-body text-[14px] text-[#1F3D2B]"
                        />
                    </div>

                    {maintenance.updated_at && (
                        <p className="font-mono text-[11.5px] text-[#1F3D2B]/65">
                            Pembaruan terakhir: {maintenance.updated_at}
                            {maintenance.updated_by ? ` oleh ${maintenance.updated_by}` : ''}
                        </p>
                    )}

                    <div className="pt-1 flex justify-end">
                        <button type="submit" disabled={savingMaintenance} className="credix-btn-solid">
                            {savingMaintenance ? 'Menyimpan Status...' : 'Simpan Pengaturan Maintenance'}
                        </button>
                    </div>
                </form>

                <div className="credix-card rounded-[24px] p-6 flex flex-col justify-between gap-5">
                    <div className="flex flex-col gap-4">
                        <div>
                            <h2 className="font-display text-[20px] font-semibold text-[#1F3D2B]">
                                Diagnostik Mesin AI &amp; Integrasi
                            </h2>
                            <p className="mt-1 font-body text-[13.5px] text-[#1F3D2B]/75">
                                Status pembacaan environment server untuk agen AI dan kanal notifikasi.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="optical-well rounded-xl p-3.5 flex flex-col gap-1">
                                <span className="font-label text-[12px] text-[#1F3D2B]/70">Mesin AI Aktif</span>
                                <span className="font-mono text-[13px] font-semibold text-[#1F3D2B]">
                                    {diagnostics.aiEngineMode === 'gemini_live'
                                        ? 'Gemini Live Calling'
                                        : 'Fallback Deterministik'}
                                </span>
                                <span className="font-mono text-[11.5px] text-[#1F3D2B]/65">
                                    Model: {diagnostics.aiModelName}
                                </span>
                            </div>

                            <div className="optical-well rounded-xl p-3.5 flex flex-col gap-1">
                                <span className="font-label text-[12px] text-[#1F3D2B]/70">Kanal Peringatan</span>
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    <span
                                        className={
                                            diagnostics.hasTelegram
                                                ? 'tag-healthy rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                                : 'tag-warning rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                        }
                                    >
                                        Telegram: {diagnostics.hasTelegram ? 'Siap' : 'Simulasi'}
                                    </span>
                                    <span
                                        className={
                                            diagnostics.hasResend
                                                ? 'tag-healthy rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                                : 'tag-warning rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                        }
                                    >
                                        Email: {diagnostics.hasResend ? 'Siap' : 'Simulasi'}
                                    </span>
                                    <span
                                        className={
                                            diagnostics.hasWebhook
                                                ? 'tag-healthy rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                                : 'tag-warning rounded-full px-2.5 py-0.5 font-mono text-[11px]'
                                        }
                                    >
                                        Webhook: {diagnostics.hasWebhook ? 'Siap' : 'Simulasi'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 border-t border-[#1F3D2B]/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="max-w-[340px]">
                            <p className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                Semai Ulang Judge Sandbox (450 Order)
                            </p>
                            <p className="font-body text-[12.5px] text-[#1F3D2B]/70">
                                Pulihkan dataset demo Toko Fesyen Nusantara untuk verifikasi atau QA.
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={seedingSandbox}
                            onClick={handleSeedSandbox}
                            className="credix-btn-purple"
                        >
                            {seedingSandbox ? 'Menyemai...' : 'Semai Ulang Sandbox'}
                        </button>
                    </div>
                </div>
            </section>
        </AppShell>
    );
}
