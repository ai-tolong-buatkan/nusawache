import { router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { FormError } from '../../components/FormError';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

interface MaintenanceDetailProp {
    enabled: boolean;
    manual_enabled: boolean;
    auto_enable: boolean;
    is_upcoming: boolean;
    bypass_active: boolean;
    message: string;
    estimated_duration: string;
    scheduled_start_wib?: string | null;
    scheduled_end_wib?: string | null;
    scheduled_start_input: string;
    scheduled_end_input: string;
    updated_by?: string | null;
    updated_at?: string | null;
}

interface SiteSettingsProp {
    siteName: string;
    siteTagline: string;
    supportEmail: string;
    contactWhatsapp: string;
    footerCopyright: string;
    announcementEnabled: boolean;
    announcementText: string;
    registrationEnabled: boolean;
    sandboxEnabled: boolean;
    googleOauthEnabled: boolean;
    enforceEmailVerification: boolean;
    maxUploadMb: number;
    loginMaxAttempts: number;
    loginLockoutMinutes: number;
    apiRateLimitPerMinute: number;
    timezoneDisplay: string;
    logRetentionDays: number;
    maintenanceRetryAfterSecs: number;
    updatedBy?: string | null;
    updatedAt?: string | null;
}

interface ServerStatusProp {
    dbOk: boolean;
    dbLatencyMs: number;
    laravelVersion: string;
    appEnv: string;
    cacheDriver: string;
    queueDriver: string;
    mailDriver: string;
    aiEngineMode: string;
    aiModelName: string;
    hasGemini: boolean;
    hasResend: boolean;
    hasTelegram: boolean;
    midtransMode: string;
    counts: {
        users: number;
        stores: number;
        orders: number;
        subscriptions: number;
        audits: number;
        expiredTokens: number;
        pendingSaas: number;
    };
}

interface SettingsPageProps {
    maintenance: MaintenanceDetailProp;
    bypassSecret: string;
    bypassPath: string;
    bypassUrl: string;
    siteSettings: SiteSettingsProp;
    serverStatus: ServerStatusProp;
}

type ConfigTab = 'maintenance' | 'website' | 'server';

export default function SuperAdminSettings({
    maintenance,
    bypassPath,
    bypassUrl,
    siteSettings,
    serverStatus,
}: SettingsPageProps) {
    const [activeTab, setActiveTab] = useState<ConfigTab>('maintenance');
    const [showSecret, setShowSecret] = useState(false);
    const [copiedBypass, setCopiedBypass] = useState(false);
    const [serverBusy, setServerBusy] = useState<string | null>(null);

    const maintForm = useForm({
        enabled: maintenance.manual_enabled,
        auto_enable: maintenance.auto_enable,
        message: maintenance.message,
        estimated_duration: maintenance.estimated_duration ?? '',
        scheduled_start_local: maintenance.scheduled_start_input ?? '',
        scheduled_end_local: maintenance.scheduled_end_input ?? '',
    });

    const siteForm = useForm({
        site_name: siteSettings.siteName,
        site_tagline: siteSettings.siteTagline,
        support_email: siteSettings.supportEmail,
        contact_whatsapp: siteSettings.contactWhatsapp,
        footer_copyright: siteSettings.footerCopyright,
        announcement_enabled: siteSettings.announcementEnabled,
        announcement_text: siteSettings.announcementText,
        registration_enabled: siteSettings.registrationEnabled,
        sandbox_enabled: siteSettings.sandboxEnabled,
        google_oauth_enabled: siteSettings.googleOauthEnabled,
        enforce_email_verification: siteSettings.enforceEmailVerification,
        max_upload_mb: siteSettings.maxUploadMb,
        login_max_attempts: siteSettings.loginMaxAttempts,
        login_lockout_minutes: siteSettings.loginLockoutMinutes,
        api_rate_limit_per_minute: siteSettings.apiRateLimitPerMinute,
        timezone_display: siteSettings.timezoneDisplay,
        log_retention_days: siteSettings.logRetentionDays,
        maintenance_retry_after_secs: siteSettings.maintenanceRetryAfterSecs,
    });

    const handleCopyBypass = async () => {
        try {
            await navigator.clipboard.writeText(bypassUrl);
            setCopiedBypass(true);
            window.setTimeout(() => setCopiedBypass(false), 2000);
        } catch {
            setCopiedBypass(false);
        }
    };

    const handleMaintenanceSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        maintForm.post('/admin/settings/maintenance', { preserveScroll: true });
    };

    const handleWebsiteSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        siteForm.post('/admin/settings/website', { preserveScroll: true });
    };

    const handleRotateSecret = () => {
        setServerBusy('rotate');
        router.post(
            '/admin/settings/maintenance/rotate-secret',
            {},
            { preserveScroll: true, onFinish: () => setServerBusy(null) },
        );
    };

    const runServerAction = (actionKey: string, url: string) => {
        setServerBusy(actionKey);
        router.post(url, {}, { preserveScroll: true, onFinish: () => setServerBusy(null) });
    };

    const statusBadge = maintenance.enabled ? (
        <StatusBadge tone="danger" icon="construction">
            Maintenance 503 Aktif
        </StatusBadge>
    ) : maintenance.is_upcoming ? (
        <StatusBadge tone="warn" icon="schedule">
            Terjadwal {maintenance.scheduled_start_wib ?? ''}
        </StatusBadge>
    ) : (
        <StatusBadge tone="ok" icon="check_circle">
            Website Online
        </StatusBadge>
    );

    return (
        <AppShell activeNav="admin-settings" breadcrumb="Konfigurasi Server & Website">
            <SuperAdminSubnav active="settings" />

            <PageHeader
                icon="settings"
                title="Konfigurasi"
                accent="Website, Server & Maintenance"
                subtitle="Atur jadwal pemeliharaan otomatis, URL bypass rahasia admin, identitas situs, dan kebijakan server."
                badge={statusBadge}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    tone="hero"
                    icon="dns"
                    label="Database MariaDB"
                    value={serverStatus.dbOk ? `${serverStatus.dbLatencyMs} ms` : 'Terputus'}
                    badge={<StatusBadge tone={serverStatus.dbOk ? 'ok' : 'danger'}>{serverStatus.appEnv}</StatusBadge>}
                    hint={`Laravel Rust ${serverStatus.laravelVersion}`}
                />
                <StatCard
                    icon="security"
                    label="Keamanan & Upload"
                    value={`${siteSettings.loginMaxAttempts}x · ${siteSettings.maxUploadMb} MB`}
                    hint={`Lockout ${siteSettings.loginLockoutMinutes} menit · ${siteSettings.timezoneDisplay}`}
                />
                <StatCard
                    icon="public"
                    label="Akses Publik"
                    value={siteSettings.registrationEnabled ? 'Daftar Dibuka' : 'Daftar Ditutup'}
                    badge={
                        <StatusBadge tone={siteSettings.sandboxEnabled ? 'ok' : 'warn'}>
                            {siteSettings.sandboxEnabled ? 'Sandbox Aktif' : 'Sandbox Nonaktif'}
                        </StatusBadge>
                    }
                    hint={`Google OAuth: ${siteSettings.googleOauthEnabled ? 'Aktif' : 'Nonaktif'}`}
                />
                <StatCard
                    icon="cleaning_services"
                    label="Token Kedaluwarsa"
                    value={String(serverStatus.counts.expiredTokens)}
                    hint={`${serverStatus.counts.users} akun · ${serverStatus.counts.orders} order`}
                />
            </div>

            {/* Section Tabs */}
            <div
                role="tablist"
                aria-label="Kategori konfigurasi platform"
                className="flex flex-nowrap max-w-full overflow-x-auto snap-x snap-proximity nw-snap-strip items-center rounded-full bg-white border border-[#1F3D2B]/12 p-1.5 gap-1 w-fit"
            >
                {(
                    [
                        { key: 'maintenance', icon: 'construction', label: 'Maintenance & Bypass' },
                        { key: 'website', icon: 'language', label: 'Website & Akses Publik' },
                        { key: 'server', icon: 'terminal', label: 'Server & Pemeliharaan' },
                    ] as const
                ).map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={(event) => {
                                setActiveTab(tab.key);
                                event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                            }}
                            className={
                                active
                                    ? 'snap-start shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-4 py-2 font-label text-[12.5px] font-semibold'
                                    : 'snap-start shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-full text-[#355240] hover:bg-[#FAF8F3] px-4 py-2 font-label text-[12.5px] font-medium'
                            }
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                {tab.icon}
                            </span>
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {activeTab === 'maintenance' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                        onSubmit={handleMaintenanceSubmit}
                        className="lg:col-span-7 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4"
                    >
                        <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex items-center gap-2.5">
                                <span
                                    className="material-symbols-outlined text-[20px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    schedule
                                </span>
                                <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                    Status &amp; Jadwal Pemeliharaan Otomatis
                                </h2>
                            </div>
                            {statusBadge}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <label className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                                <div>
                                    <span className="block font-title text-[13.5px] font-semibold text-[#1F3D2B]">
                                        Kunci Manual (503) Sekarang
                                    </span>
                                    <span className="font-body text-[12px] text-[#355240]">
                                        Langsung alihkan pengunjung ke halaman perbaikan.
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={maintForm.data.enabled}
                                    onChange={(e) => maintForm.setData('enabled', e.target.checked)}
                                    className="w-5 h-5 accent-[#1F3D2B] shrink-0"
                                />
                            </label>

                            <label className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex items-center justify-between gap-3 cursor-pointer">
                                <div>
                                    <span className="block font-title text-[13.5px] font-semibold text-[#1F3D2B]">
                                        Jadwal Otomatis
                                    </span>
                                    <span className="font-body text-[12px] text-[#355240]">
                                        Tampilkan info sebelum mulai &amp; aktif otomatis saat jam tiba.
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={maintForm.data.auto_enable}
                                    onChange={(e) => maintForm.setData('auto_enable', e.target.checked)}
                                    className="w-5 h-5 accent-[#1F3D2B] shrink-0"
                                />
                            </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1">
                                <label
                                    htmlFor="maint-start"
                                    className="font-label text-[12px] font-semibold text-[#355240]"
                                >
                                    Waktu Mulai ({siteSettings.timezoneDisplay})
                                </label>
                                <input
                                    id="maint-start"
                                    type="datetime-local"
                                    value={maintForm.data.scheduled_start_local}
                                    onChange={(e) => maintForm.setData('scheduled_start_local', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                />
                                <FormError message={maintForm.errors.scheduled_start_local} />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label
                                    htmlFor="maint-end"
                                    className="font-label text-[12px] font-semibold text-[#355240]"
                                >
                                    Estimasi Selesai ({siteSettings.timezoneDisplay})
                                </label>
                                <input
                                    id="maint-end"
                                    type="datetime-local"
                                    value={maintForm.data.scheduled_end_local}
                                    onChange={(e) => maintForm.setData('scheduled_end_local', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                />
                                <FormError message={maintForm.errors.scheduled_end_local} />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <label
                                htmlFor="maint-duration"
                                className="font-label text-[12px] font-semibold text-[#355240]"
                            >
                                Label Estimasi Durasi (Opsional)
                            </label>
                            <input
                                id="maint-duration"
                                type="text"
                                maxLength={64}
                                placeholder="Contoh: 45 menit (Upgrade database MariaDB)"
                                value={maintForm.data.estimated_duration}
                                onChange={(e) => maintForm.setData('estimated_duration', e.target.value)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="maint-msg" className="font-label text-[12px] font-semibold text-[#355240]">
                                Pesan Pengumuman ke Pengunjung &amp; UMKM
                            </label>
                            <textarea
                                id="maint-msg"
                                rows={3}
                                maxLength={500}
                                value={maintForm.data.message}
                                onChange={(e) => maintForm.setData('message', e.target.value)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 py-2.5 font-body text-[13px]"
                            />
                        </div>

                        <div className="pt-2 border-t border-[#1F3D2B]/10 flex items-center justify-between gap-3">
                            <span className="font-mono text-[11.5px] text-[#355240]">
                                {maintenance.updated_at ? `Diubah ${maintenance.updated_at}` : 'Pengaturan default'}
                            </span>
                            <button
                                type="submit"
                                disabled={maintForm.processing}
                                className="credix-btn-solid h-[40px] px-5 text-[13px]"
                            >
                                {maintForm.processing ? 'Menyimpan...' : 'Simpan Pengaturan Maintenance'}
                            </button>
                        </div>
                    </form>

                    {/* Secret Bypass URL Card */}
                    <section className="lg:col-span-5 rounded-[24px] bg-[#1F3D2B] text-[#FAF8F3] p-5 sm:p-6 flex flex-col gap-4 credix-shadow">
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span
                                    className="material-symbols-outlined text-[22px] text-[#ACBD5E]"
                                    aria-hidden="true"
                                >
                                    vpn_key
                                </span>
                                <div>
                                    <h2 className="font-title text-[16.5px] font-semibold text-[#FAF8F3]">
                                        URL Bypass Rahasia
                                    </h2>
                                    <p className="font-body text-[12px] text-[#E8DCC4]">
                                        Khusus Super Admin / tim QA untuk mengakses situs normal saat terkunci 503.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-[16px] bg-white/10 border border-[#E8DCC4]/20 p-3.5 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-label text-[11px] uppercase tracking-wider text-[#ACBD5E]">
                                    Tautan Bypass Terenkripsi
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowSecret((v) => !v)}
                                    className="font-label text-[11.5px] font-semibold text-[#E8DCC4] underline underline-offset-2"
                                >
                                    {showSecret ? 'Sembunyikan' : 'Tampilkan'}
                                </button>
                            </div>
                            <p className="font-mono text-[12px] break-all text-[#FAF8F3] select-all">
                                {showSecret ? bypassUrl : `${bypassUrl.slice(0, 34)}••••••••••••••••••••••••`}
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => void handleCopyBypass()}
                                className="min-h-[38px] rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    {copiedBypass ? 'check' : 'content_copy'}
                                </span>
                                <span>{copiedBypass ? 'Tersalin' : 'Salin URL'}</span>
                            </button>

                            <a
                                href={bypassPath}
                                className="min-h-[38px] rounded-full bg-white/15 text-[#FAF8F3] hover:bg-white/25 px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    open_in_new
                                </span>
                                <span>Aktifkan di Browser Ini</span>
                            </a>
                        </div>

                        <div className="border-t border-white/15 pt-3.5 flex items-center justify-between gap-3">
                            <p className="font-body text-[12px] text-[#E8DCC4]/90">
                                Memutar token langsung mencabut seluruh sesi bypass lama.
                            </p>
                            <button
                                type="button"
                                disabled={serverBusy === 'rotate'}
                                onClick={handleRotateSecret}
                                className="min-h-[36px] rounded-full border border-[#E8DCC4]/35 text-[#FAF8F3] hover:bg-white/10 px-3.5 font-label text-[12px] font-semibold shrink-0 disabled:opacity-60"
                            >
                                {serverBusy === 'rotate' ? 'Memutar...' : 'Putar Token'}
                            </button>
                        </div>
                    </section>
                </div>
            )}

            {activeTab !== 'maintenance' && (
                <form onSubmit={handleWebsiteSubmit} className="flex flex-col gap-5">
                    {activeTab === 'website' && (
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-5">
                            <div className="border-b border-[#1F3D2B]/12 pb-3 flex items-center justify-between gap-2">
                                <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                    Identitas Website, Pengumuman, &amp; Akses Publik
                                </h2>
                                <StatusBadge tone="accent">Konfigurasi Live</StatusBadge>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1">
                                    <label
                                        htmlFor="site-name"
                                        className="font-label text-[12px] font-semibold text-[#355240]"
                                    >
                                        Nama Website / Platform
                                    </label>
                                    <input
                                        id="site-name"
                                        type="text"
                                        required
                                        maxLength={64}
                                        value={siteForm.data.site_name}
                                        onChange={(e) => siteForm.setData('site_name', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-body text-[13.5px]"
                                    />
                                    <FormError message={siteForm.errors.site_name} />
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label
                                        htmlFor="site-tagline"
                                        className="font-label text-[12px] font-semibold text-[#355240]"
                                    >
                                        Tagline Platform
                                    </label>
                                    <input
                                        id="site-tagline"
                                        type="text"
                                        maxLength={120}
                                        value={siteForm.data.site_tagline}
                                        onChange={(e) => siteForm.setData('site_tagline', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-body text-[13.5px]"
                                    />
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label
                                        htmlFor="support-email"
                                        className="font-label text-[12px] font-semibold text-[#355240]"
                                    >
                                        Email Dukungan Resmi
                                    </label>
                                    <input
                                        id="support-email"
                                        type="email"
                                        maxLength={160}
                                        value={siteForm.data.support_email}
                                        onChange={(e) => siteForm.setData('support_email', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-body text-[13.5px]"
                                    />
                                </div>

                                <div className="flex flex-col gap-1">
                                    <label
                                        htmlFor="support-wa"
                                        className="font-label text-[12px] font-semibold text-[#355240]"
                                    >
                                        WhatsApp Bantuan / Admin (Opsional)
                                    </label>
                                    <input
                                        id="support-wa"
                                        type="text"
                                        maxLength={32}
                                        placeholder="6281234567890"
                                        value={siteForm.data.contact_whatsapp}
                                        onChange={(e) => siteForm.setData('contact_whatsapp', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-mono text-[13px]"
                                    />
                                </div>

                                <div className="md:col-span-2 flex flex-col gap-1">
                                    <label
                                        htmlFor="footer-copy"
                                        className="font-label text-[12px] font-semibold text-[#355240]"
                                    >
                                        Teks Hak Cipta Footer
                                    </label>
                                    <input
                                        id="footer-copy"
                                        type="text"
                                        maxLength={200}
                                        value={siteForm.data.footer_copyright}
                                        onChange={(e) => siteForm.setData('footer_copyright', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-body text-[13px]"
                                    />
                                </div>
                            </div>

                            {/* Announcement banner */}
                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col gap-3">
                                <label className="flex items-center justify-between gap-3 cursor-pointer">
                                    <div>
                                        <span className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                            Banner Pengumuman Global Workspace
                                        </span>
                                        <p className="font-body text-[12px] text-[#355240]">
                                            Menampilkan informasi rilis atau pembaruan regulasi PMK kepada pengguna.
                                        </p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={siteForm.data.announcement_enabled}
                                        onChange={(e) => siteForm.setData('announcement_enabled', e.target.checked)}
                                        className="w-5 h-5 accent-[#1F3D2B] shrink-0"
                                    />
                                </label>
                                <input
                                    type="text"
                                    maxLength={300}
                                    placeholder="Contoh: Pembaruan format ekspor Coretax DJP Q1 sudah tersedia di Audit & Arsip."
                                    value={siteForm.data.announcement_text}
                                    onChange={(e) => siteForm.setData('announcement_text', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3.5 min-h-[40px] font-body text-[13px]"
                                />
                            </div>

                            {/* Public Access Toggles */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {[
                                    {
                                        key: 'registration_enabled' as const,
                                        title: 'Buka Pendaftaran Akun (/register)',
                                        desc: 'Matikan sementara untuk membatasi pendaftaran UMKM baru.',
                                    },
                                    {
                                        key: 'sandbox_enabled' as const,
                                        title: 'Buka Mode Sandbox 450 Order',
                                        desc: 'Izinkan pengunjung mencoba simulasi Sandbox tanpa daftar.',
                                    },
                                    {
                                        key: 'google_oauth_enabled' as const,
                                        title: 'Login via Google OAuth',
                                        desc: 'Tampilkan & izinkan autentikasi OAuth Google di Login/Daftar.',
                                    },
                                    {
                                        key: 'enforce_email_verification' as const,
                                        title: 'Wajibkan Pengingat Verifikasi Email',
                                        desc: 'Tandai akun yang belum verifikasi email di workspace.',
                                    },
                                ].map((item) => (
                                    <label
                                        key={item.key}
                                        className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex items-center justify-between gap-3 cursor-pointer"
                                    >
                                        <div>
                                            <span className="block font-title text-[13.5px] font-semibold text-[#1F3D2B]">
                                                {item.title}
                                            </span>
                                            <span className="font-body text-[12px] text-[#355240]">{item.desc}</span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={siteForm.data[item.key]}
                                            onChange={(e) => siteForm.setData(item.key, e.target.checked)}
                                            className="w-5 h-5 accent-[#1F3D2B] shrink-0"
                                        />
                                    </label>
                                ))}
                            </div>

                            <div className="flex justify-end pt-2 border-t border-[#1F3D2B]/10">
                                <button
                                    type="submit"
                                    disabled={siteForm.processing}
                                    className="credix-btn-solid h-[42px] px-6 text-[13.5px]"
                                >
                                    {siteForm.processing ? 'Menyimpan...' : 'Simpan Konfigurasi Website'}
                                </button>
                            </div>
                        </section>
                    )}

                    {activeTab === 'server' && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                            <section className="lg:col-span-7 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                                <div className="border-b border-[#1F3D2B]/12 pb-3 flex items-center justify-between gap-2">
                                    <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                        Kebijakan Server, Keamanan, &amp; Zona Waktu
                                    </h2>
                                    <StatusBadge tone="ok">{serverStatus.appEnv}</StatusBadge>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-upload"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Maksimal Upload File (MB)
                                        </label>
                                        <input
                                            id="srv-upload"
                                            type="number"
                                            min={1}
                                            max={50}
                                            value={siteForm.data.max_upload_mb}
                                            onChange={(e) =>
                                                siteForm.setData('max_upload_mb', Number(e.target.value) || 10)
                                            }
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-tz"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Zona Waktu Tampilan
                                        </label>
                                        <select
                                            id="srv-tz"
                                            value={siteForm.data.timezone_display}
                                            onChange={(e) => siteForm.setData('timezone_display', e.target.value)}
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                                        >
                                            <option value="Asia/Jakarta">WIB · Asia/Jakarta (UTC+7)</option>
                                            <option value="Asia/Makassar">WITA · Asia/Makassar (UTC+8)</option>
                                            <option value="Asia/Jayapura">WIT · Asia/Jayapura (UTC+9)</option>
                                        </select>
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-attempts"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Batas Gagal Login (Kali)
                                        </label>
                                        <input
                                            id="srv-attempts"
                                            type="number"
                                            min={3}
                                            max={15}
                                            value={siteForm.data.login_max_attempts}
                                            onChange={(e) =>
                                                siteForm.setData('login_max_attempts', Number(e.target.value) || 5)
                                            }
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-lockout"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Durasi Lockout Akun (Menit)
                                        </label>
                                        <input
                                            id="srv-lockout"
                                            type="number"
                                            min={1}
                                            max={120}
                                            value={siteForm.data.login_lockout_minutes}
                                            onChange={(e) =>
                                                siteForm.setData('login_lockout_minutes', Number(e.target.value) || 15)
                                            }
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-retry"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Header Retry-After 503 (Detik)
                                        </label>
                                        <input
                                            id="srv-retry"
                                            type="number"
                                            min={60}
                                            max={86400}
                                            value={siteForm.data.maintenance_retry_after_secs}
                                            onChange={(e) =>
                                                siteForm.setData(
                                                    'maintenance_retry_after_secs',
                                                    Number(e.target.value) || 3600,
                                                )
                                            }
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="srv-ret"
                                            className="font-label text-[12px] font-semibold text-[#355240]"
                                        >
                                            Retensi Arsip Log (Hari)
                                        </label>
                                        <input
                                            id="srv-ret"
                                            type="number"
                                            min={30}
                                            max={3650}
                                            value={siteForm.data.log_retention_days}
                                            onChange={(e) =>
                                                siteForm.setData('log_retention_days', Number(e.target.value) || 90)
                                            }
                                            className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[13px]"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end pt-2 border-t border-[#1F3D2B]/10">
                                    <button
                                        type="submit"
                                        disabled={siteForm.processing}
                                        className="credix-btn-solid h-[42px] px-6 text-[13.5px]"
                                    >
                                        {siteForm.processing ? 'Menyimpan...' : 'Simpan Kebijakan Server'}
                                    </button>
                                </div>
                            </section>

                            <section className="lg:col-span-5 rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-4">
                                <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B] border-b border-[#1F3D2B]/12 pb-3">
                                    Runtime &amp; Pemeliharaan Server
                                </h2>

                                <dl className="grid grid-cols-1 gap-2 font-body text-[13px]">
                                    <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/8 pb-1.5">
                                        <dt className="text-[#355240]">Cache / Queue</dt>
                                        <dd className="font-mono font-semibold text-[#1F3D2B]">
                                            {serverStatus.cacheDriver} / {serverStatus.queueDriver}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/8 pb-1.5">
                                        <dt className="text-[#355240]">Mail / Resend</dt>
                                        <dd className="font-mono font-semibold text-[#1F3D2B]">
                                            {serverStatus.mailDriver} ·{' '}
                                            {serverStatus.hasResend ? 'Resend Aktif' : 'Lokal'}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2 border-b border-[#1F3D2B]/8 pb-1.5">
                                        <dt className="text-[#355240]">AI Engine</dt>
                                        <dd className="font-mono font-semibold text-[#1F3D2B]">
                                            {serverStatus.aiModelName} ({serverStatus.hasGemini ? 'Live' : 'Fallback'})
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#355240]">Midtrans</dt>
                                        <dd className="font-mono font-semibold text-[#1F3D2B]">
                                            {serverStatus.midtransMode}
                                        </dd>
                                    </div>
                                </dl>

                                <div className="flex flex-col gap-2.5 pt-2 border-t border-[#1F3D2B]/10">
                                    <button
                                        type="button"
                                        disabled={serverBusy !== null}
                                        onClick={() => runServerAction('cache', '/admin/settings/server/clear-cache')}
                                        className="min-h-[40px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/18 text-[#1F3D2B] hover:bg-[#E8DCC4] px-4 font-label text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            cached
                                        </span>
                                        <span>
                                            {serverBusy === 'cache' ? 'Membersihkan...' : 'Bersihkan Cache Aplikasi'}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        disabled={serverBusy !== null}
                                        onClick={() => runServerAction('tokens', '/admin/settings/server/prune-tokens')}
                                        className="min-h-[40px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/18 text-[#1F3D2B] hover:bg-[#E8DCC4] px-4 font-label text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            cleaning_services
                                        </span>
                                        <span>
                                            {serverBusy === 'tokens'
                                                ? 'Menghapus...'
                                                : `Hapus Token Kedaluwarsa (${serverStatus.counts.expiredTokens})`}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        disabled={serverBusy !== null}
                                        onClick={() => runServerAction('saas', '/admin/settings/server/sync-saas')}
                                        className="min-h-[40px] w-full rounded-full bg-[#EDF1DC] border border-[#4A551F]/28 text-[#1F3D2B] hover:bg-[#DFE6C2] px-4 font-label text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            sync
                                        </span>
                                        <span>
                                            {serverBusy === 'saas'
                                                ? 'Menyinkronkan...'
                                                : 'Jalankan Sinkron Expiry SaaS'}
                                        </span>
                                    </button>
                                </div>
                            </section>
                        </div>
                    )}
                </form>
            )}
        </AppShell>
    );
}
