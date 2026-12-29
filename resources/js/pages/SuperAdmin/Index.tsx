import { Link, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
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
    const { t } = useTranslation();
    const [maintenanceEnabled, setMaintenanceEnabled] = useState(maintenance.enabled);
    const [maintenanceMessage, setMaintenanceMessage] = useState(maintenance.message);
    const [savingMaintenance, setSavingMaintenance] = useState(false);
    const [seedingSandbox, setSeedingSandbox] = useState(false);
    const [diagModalOpen, setDiagModalOpen] = useState(false);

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
        <AppShell activeNav="admin" breadcrumb={t('adminUi.indexBreadcrumb')}>
            <SuperAdminSubnav active="index" />

            <PageHeader
                icon="admin_panel_settings"
                title={t('adminUi.indexTitle')}
                accent={t('adminUi.indexAccent')}
                subtitle={t('adminUi.indexSubtitle')}
                badge={
                    <StatusBadge
                        tone={maintenance.enabled ? 'danger' : 'ok'}
                        icon={maintenance.enabled ? 'construction' : 'check_circle'}
                    >
                        {maintenance.enabled ? t('adminUi.maintenance503') : t('adminUi.systemOnline')}
                    </StatusBadge>
                }
                actions={
                    <button
                        type="button"
                        onClick={() => setDiagModalOpen(true)}
                        className="credix-btn h-[40px] px-4 text-[12.5px]"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            terminal
                        </span>
                        <span>{t('adminUi.serverDiagnostics')}</span>
                    </button>
                }
            />

            {/* 4 Scannable Platform KPIs */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                    tone="sand"
                    icon="manage_accounts"
                    label={t('adminUi.kpiUsers')}
                    value={metrics.totalUsers}
                    badge={
                        metrics.suspendedUsers > 0 ? (
                            <StatusBadge tone="danger">
                                {t('adminUi.suspendedCount', { count: metrics.suspendedUsers })}
                            </StatusBadge>
                        ) : (
                            <StatusBadge tone="ok">{t('adminUi.safeBadge')}</StatusBadge>
                        )
                    }
                    hint={t('adminUi.kpiUsersHint', { owners: metrics.umkmOwners, sandbox: metrics.sandboxUsers })}
                    href="/admin/users"
                />

                <StatCard
                    tone="sand"
                    icon="key"
                    label={t('adminUi.kpiRbac')}
                    value={t('adminUi.rolesCount', { count: rbacSummary.rolesCount })}
                    badge={
                        <StatusBadge tone="accent">
                            {t('adminUi.permsCount', { count: rbacSummary.permissionsCount })}
                        </StatusBadge>
                    }
                    hint={t('adminUi.assignmentsCount', { count: rbacSummary.assignmentsCount })}
                    href="/admin/rbac"
                />

                <StatCard
                    tone="sand"
                    icon="storefront"
                    label={t('adminUi.kpiOrders')}
                    value={metrics.totalOrders.toLocaleString('id-ID')}
                    badge={
                        <StatusBadge tone="neutral">
                            {t('adminUi.storesCount', { count: metrics.totalStores })}
                        </StatusBadge>
                    }
                    hint={t('adminUi.pendingGatesHint', { count: metrics.pendingGates })}
                />

                <StatCard
                    tone="sand"
                    icon="policy"
                    label={t('adminUi.kpiAudits')}
                    value={metrics.auditEntries}
                    badge={<StatusBadge tone="ok">SHA-256</StatusBadge>}
                    hint={t('adminUi.crossSystemHistory')}
                    href="/admin/audits"
                />
            </section>

            {/* 2-Column Operations Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Maintenance Mode */}
                <form
                    onSubmit={handleMaintenanceSubmit}
                    className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4"
                >
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex items-center gap-2.5">
                                <span
                                    className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    construction
                                </span>
                                <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                    {t('adminUi.maintTitle')}
                                </h2>
                            </div>
                            <StatusBadge tone={maintenanceEnabled ? 'danger' : 'ok'}>
                                {maintenanceEnabled ? t('adminUi.locked503') : t('adminUi.openBadge')}
                            </StatusBadge>
                        </div>

                        <label className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                            <div>
                                <span className="block font-title text-[14px] font-semibold text-[#1F3D2B]">
                                    {t('adminUi.maintToggleTitle')}
                                </span>
                                <span className="font-body text-[12.5px] text-[#355240]">
                                    {t('adminUi.maintToggleHint')}
                                </span>
                            </div>
                            <input
                                type="checkbox"
                                checked={maintenanceEnabled}
                                onChange={(event) => setMaintenanceEnabled(event.target.checked)}
                                className="w-5 h-5 accent-[#1F3D2B] shrink-0"
                            />
                        </label>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="maintenance-message"
                                className="font-label text-[12.5px] font-semibold text-[#355240]"
                            >
                                {t('adminUi.maintMsgLabel')}
                            </label>
                            <textarea
                                id="maintenance-message"
                                rows={2}
                                maxLength={500}
                                value={maintenanceMessage}
                                onChange={(event) => setMaintenanceMessage(event.target.value)}
                                className="w-full rounded-[12px] border border-[#1F3D2B]/18 bg-[#FAF8F3] px-3.5 py-2.5 font-body text-[13.5px] text-[#1F3D2B]"
                            />
                        </div>
                    </div>

                    <div className="pt-2 border-t border-[#1F3D2B]/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-col gap-0.5">
                            <span className="font-mono text-[11.5px] text-[#355240]">
                                {maintenance.updated_at
                                    ? t('adminUi.updatedAt', { time: maintenance.updated_at })
                                    : t('adminUi.neverUpdated')}
                            </span>
                            <Link
                                href="/admin/settings"
                                className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                            >
                                Atur Jadwal Otomatis &amp; URL Bypass Rahasia
                            </Link>
                        </div>
                        <button
                            type="submit"
                            disabled={savingMaintenance}
                            className="credix-btn-solid h-[40px] px-5 text-[13px]"
                        >
                            {savingMaintenance ? t('security.saving') : t('adminUi.saveStatus')}
                        </button>
                    </div>
                </form>

                {/* Integrations & Sandbox Reset */}
                <div className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-5">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex items-center gap-2.5">
                                <span
                                    className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    dns
                                </span>
                                <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                    {t('adminUi.integrationsTitle')}
                                </h2>
                            </div>
                            <StatusBadge tone="accent">{diagnostics.aiModelName}</StatusBadge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[18px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        smart_toy
                                    </span>
                                    <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                                        {t('adminUi.aiEngine')}
                                    </span>
                                </div>
                                <StatusBadge tone={diagnostics.aiEngineMode === 'gemini_live' ? 'ok' : 'warn'}>
                                    {diagnostics.aiEngineMode === 'gemini_live'
                                        ? 'Gemini Live'
                                        : t('adminUi.localBadge')}
                                </StatusBadge>
                            </div>

                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[18px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        mail
                                    </span>
                                    <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">Email</span>
                                </div>
                                <StatusBadge tone={diagnostics.hasResend ? 'ok' : 'warn'}>
                                    {diagnostics.hasResend ? t('adminUi.activeBadge') : t('adminUi.simBadge')}
                                </StatusBadge>
                            </div>

                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[18px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        send
                                    </span>
                                    <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                                        Telegram
                                    </span>
                                </div>
                                <StatusBadge tone={diagnostics.hasTelegram ? 'ok' : 'warn'}>
                                    {diagnostics.hasTelegram ? t('adminUi.activeBadge') : t('adminUi.simBadge')}
                                </StatusBadge>
                            </div>

                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className="material-symbols-outlined text-[18px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        webhook
                                    </span>
                                    <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">Webhook</span>
                                </div>
                                <StatusBadge tone={diagnostics.hasWebhook ? 'ok' : 'warn'}>
                                    {diagnostics.hasWebhook ? t('adminUi.activeBadge') : t('adminUi.simBadge')}
                                </StatusBadge>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 border-t border-[#1F3D2B]/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="material-symbols-outlined text-[20px] text-[#4A551F]" aria-hidden="true">
                                science
                            </span>
                            <div>
                                <p className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                    {t('adminUi.sandboxDatasetTitle')}
                                </p>
                                <p className="font-body text-[12px] text-[#355240]">{t('adminUi.sandboxDatasetSub')}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            disabled={seedingSandbox}
                            onClick={handleSeedSandbox}
                            className="credix-btn-purple h-[40px] px-4 text-[12.5px]"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                refresh
                            </span>
                            <span>{seedingSandbox ? t('adminUi.seeding') : t('adminUi.reseedBtn')}</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* Server & Security Diagnostics Modal */}
            <Modal
                open={diagModalOpen}
                onClose={() => setDiagModalOpen(false)}
                icon="terminal"
                title={t('adminUi.diagTitle')}
                subtitle={securitySummary.email}
                size="md"
            >
                <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">
                                {t('security.lastLoginLabel')}
                            </p>
                            <p className="font-mono text-[13px] font-semibold text-[#1F3D2B] mt-0.5">
                                {securitySummary.lastLoginAt ?? t('adminUi.activeSession')}
                            </p>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">{t('adminUi.ipLabel')}</p>
                            <p className="font-mono text-[13px] font-semibold text-[#1F3D2B] mt-0.5">
                                {securitySummary.lastLoginIp ?? t('adminUi.localTestIp')}
                            </p>
                        </div>
                    </div>

                    <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-4 flex flex-col gap-2">
                        <p className="font-label text-[12px] font-semibold text-[#1F3D2B]">
                            {t('adminUi.activeMiddleware')}
                        </p>
                        <ul className="flex flex-col gap-1.5">
                            {securitySummary.middlewareGuards.map((guard) => (
                                <li
                                    key={guard}
                                    className="font-mono text-[12px] text-[#355240] flex items-center gap-2"
                                >
                                    <span
                                        className="material-symbols-outlined text-[15px] text-[#15473E]"
                                        aria-hidden="true"
                                    >
                                        check_circle
                                    </span>
                                    <span>{guard}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </Modal>
        </AppShell>
    );
}
