import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NusawacheLogo } from '../components/NusawacheLogo';
import { PlanTierBadge, type PlanTierDisplay } from '../components/StatusBadge';
import { translateBackendText } from '../i18n/backendMapper';

export type NavKey =
    | 'dashboard'
    | 'ingest'
    | 'agent'
    | 'approvals'
    | 'analytics'
    | 'audit'
    | 'billing'
    | 'security'
    | 'admin'
    | 'admin-users'
    | 'admin-rbac'
    | 'admin-features'
    | 'admin-subscriptions'
    | 'admin-settings'
    | 'admin-audits';

interface SharedUser {
    id: number;
    name: string;
    email: string;
    provider?: string | null;
    avatar_url?: string | null;
    role: 'super_admin' | 'owner' | 'finance_admin' | 'warehouse_admin' | 'accountant';
    entity_name: string;
    npwp16: string;
    tax_status: string;
    email_verified_at?: string | null;
    is_sandbox: boolean;
}

interface PendingGatePreview {
    id: number;
    gate_code: string;
    title: string;
    detail: string;
    sla: string;
}

interface MaintenanceBannerState {
    enabled: boolean;
    manual_enabled?: boolean;
    auto_enable?: boolean;
    is_upcoming?: boolean;
    bypass_active?: boolean;
    message: string;
    estimated_duration?: string;
    scheduled_start_wib?: string | null;
    scheduled_end_wib?: string | null;
    updated_by?: string | null;
    updated_at?: string | null;
}

export interface PlatformConfigProp {
    siteName?: string;
    siteTagline?: string;
    supportEmail?: string;
    contactWhatsapp?: string;
    footerCopyright?: string;
    announcementEnabled?: boolean;
    announcementText?: string;
    registrationEnabled?: boolean;
    sandboxEnabled?: boolean;
    googleOauthEnabled?: boolean;
    enforceEmailVerification?: boolean;
    maxUploadMb?: number;
    timezoneDisplay?: string;
}

export type SaasPlanTier = 'free' | 'plus' | 'pro';

export interface SharedPageProps {
    [key: string]: unknown;
    name?: string;
    auth?: {
        user?: SharedUser | null;
        permissions?: string[];
        rolePermissions?: string[];
        userAllowedPermissions?: string[];
        userDeniedPermissions?: string[];
        planTier?: SaasPlanTier;
        accessTier?: PlanTierDisplay;
        permissionTiers?: Record<string, PlanTierDisplay>;
    };
    pendingGatesCount?: number;
    pendingGatesPreview?: PendingGatePreview[];
    storeCount?: number;
    aiEngineMode?: 'gemini_live' | 'deterministic_fallback';
    aiModelName?: string;
    maintenanceMode?: MaintenanceBannerState | null;
    platformConfig?: PlatformConfigProp | null;
    status?: string | null;
}

interface AppShellProps {
    activeNav: NavKey;
    breadcrumb: string;
    showNotifications?: boolean;
    pendingCount?: number;
    children: ReactNode;
}

const ROLE_OPTIONS: {
    value: SharedUser['role'];
    labelKey: string;
}[] = [
    { value: 'super_admin', labelKey: 'app.superAdminRole' },
    { value: 'owner', labelKey: 'landing.roleOwner' },
    { value: 'finance_admin', labelKey: 'landing.roleFinance' },
    { value: 'warehouse_admin', labelKey: 'landing.roleWarehouse' },
    { value: 'accountant', labelKey: 'landing.roleAccountant' },
];

const SANDBOX_ROLE_OPTIONS = ROLE_OPTIONS.filter((item) => item.value !== 'super_admin');

const NAV_GROUPS: {
    labelKey?: string;
    label?: string;
    items: { key: NavKey; href: string; icon: string; labelKey?: string; label?: string }[];
}[] = [
    {
        labelKey: 'preview.groupOps',
        items: [
            { key: 'dashboard', href: '/dashboard', icon: 'space_dashboard', labelKey: 'preview.tabDashboard' },
            { key: 'ingest', href: '/ingest', icon: 'inventory_2', labelKey: 'preview.tabIngest' },
            { key: 'agent', href: '/agent', icon: 'fact_check', labelKey: 'preview.tabAgent' },
            { key: 'approvals', href: '/approvals', icon: 'verified_user', labelKey: 'preview.tabApprovals' },
        ],
    },
    {
        labelKey: 'preview.groupCompliance',
        items: [
            { key: 'analytics', href: '/analytics', icon: 'analytics', labelKey: 'preview.tabAnalytics' },
            { key: 'audit', href: '/audit', icon: 'history_edu', labelKey: 'preview.tabAudit' },
            { key: 'billing', href: '/billing', icon: 'workspace_premium', labelKey: 'app.billingTab' },
            { key: 'security', href: '/security', icon: 'security', labelKey: 'app.securityTab' },
        ],
    },
];

function initialsOf(name?: string): string {
    if (!name) {
        return 'NW';
    }
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
}

export function AppShell({ activeNav, breadcrumb, showNotifications = false, pendingCount, children }: AppShellProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const user = page.props.auth?.user ?? null;
    const badgeCount = pendingCount ?? page.props.pendingGatesCount ?? 0;
    const previewQueue = page.props.pendingGatesPreview ?? [];
    const storeCount = page.props.storeCount ?? 0;
    const maintenanceMode = page.props.maintenanceMode ?? null;
    const platformConfig = page.props.platformConfig ?? null;
    const flashToast = typeof page.flash?.toast === 'string' ? page.flash.toast : null;
    const isSuperAdmin = user?.role === 'super_admin';
    const isSandbox = Boolean(user?.is_sandbox);
    const resolvedAccessTier: PlanTierDisplay =
        page.props.auth?.accessTier ??
        (user?.role === 'super_admin'
            ? 'internal'
            : user?.role === 'owner'
              ? 'pro'
              : user?.role === 'finance_admin'
                ? 'plus'
                : 'free');
    const activeRoleOption = ROLE_OPTIONS.find((item) => item.value === user?.role);
    const activeRoleLabel = activeRoleOption ? t(activeRoleOption.labelKey) : t('landing.roleOwner');
    const navGroups: typeof NAV_GROUPS = isSuperAdmin
        ? [
              {
                  labelKey: 'app.superAdminNavGroup',
                  items: [
                      {
                          key: 'admin',
                          href: '/admin',
                          icon: 'admin_panel_settings',
                          labelKey: 'app.adminSummary',
                      },
                      {
                          key: 'admin-users',
                          href: '/admin/users',
                          icon: 'manage_accounts',
                          labelKey: 'app.adminUsers',
                      },
                      {
                          key: 'admin-rbac',
                          href: '/admin/rbac',
                          icon: 'key',
                          labelKey: 'app.adminRbac',
                      },
                      {
                          key: 'admin-features',
                          href: '/admin/features',
                          icon: 'tune',
                          label: 'Atur Fitur User',
                      },
                      {
                          key: 'admin-subscriptions',
                          href: '/admin/subscriptions',
                          icon: 'payments',
                          label: 'Transaksi SaaS',
                      },
                      {
                          key: 'admin-settings',
                          href: '/admin/settings',
                          icon: 'settings',
                          label: 'Konfigurasi',
                      },
                      {
                          key: 'admin-audits',
                          href: '/admin/audits',
                          icon: 'policy',
                          labelKey: 'app.adminAudits',
                      },
                  ],
              },
          ]
        : NAV_GROUPS;

    const [resetting, setResetting] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [dismissedToast, setDismissedToast] = useState<string | null>(null);

    useEffect(() => {
        if (!mobileMenuOpen && !notifOpen) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setMobileMenuOpen(false);
                setNotifOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [mobileMenuOpen, notifOpen]);

    const userId = user?.id ?? null;

    useEffect(() => {
        if (userId === null) {
            return;
        }

        const IDLE_LIMIT_MS = 60 * 60 * 1000 + 3_000;
        const THROTTLE_MS = 15_000;
        const STORAGE_KEY = 'nw_last_active_at';
        let timerId: number | null = null;
        let lastWritten = 0;

        const readLastActive = () => {
            try {
                const parsed = Number(window.localStorage.getItem(STORAGE_KEY));
                return Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
            } catch {
                return lastWritten || Date.now();
            }
        };

        const writeLastActive = (now: number) => {
            lastWritten = now;
            try {
                window.localStorage.setItem(STORAGE_KEY, String(now));
            } catch {
                // ignore storage restrictions in private browsing
            }
        };

        const scheduleCheck = () => {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
            const remaining = IDLE_LIMIT_MS - (Date.now() - readLastActive());
            if (remaining <= 0) {
                window.location.reload();
                return;
            }
            timerId = window.setTimeout(scheduleCheck, remaining);
        };

        const recordActivity = () => {
            const now = Date.now();
            if (now - lastWritten < THROTTLE_MS) {
                return;
            }
            writeLastActive(now);
            scheduleCheck();
        };

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                scheduleCheck();
            }
        };

        writeLastActive(Date.now());
        scheduleCheck();

        const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'mousemove', 'touchstart'];
        for (const eventName of events) {
            window.addEventListener(eventName, recordActivity, { passive: true });
        }
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
            for (const eventName of events) {
                window.removeEventListener(eventName, recordActivity);
            }
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [userId]);

    const handleRoleChange = (nextRole: string) => {
        if (isSandbox && !isSuperAdmin) {
            router.patch('/sandbox/role', { role: nextRole }, { preserveScroll: true });
        }
    };

    const handleResetSandbox = () => {
        setResetting(true);
        router.post(
            '/sandbox/reset',
            {},
            {
                preserveScroll: true,
                onFinish: () => setResetting(false),
            },
        );
    };

    const handleLogout = () => {
        router.post('/logout');
    };

    const activeToast = flashToast && flashToast !== dismissedToast ? flashToast : null;

    const renderSidebarContent = (onNavigate?: () => void) => (
        <>
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-6">
                <Link href="/" onClick={onNavigate} className="px-1 shrink-0">
                    <NusawacheLogo variant="adaptive" />
                </Link>

                <nav className="flex flex-col gap-5" aria-label={t('nav.mainAria')}>
                    {navGroups.map((group) => (
                        <div key={group.labelKey ?? group.label} className="flex flex-col gap-1">
                            <span className="px-3 pb-1 font-label text-[11px] font-semibold uppercase tracking-[0.06em] text-[#355240]/85">
                                {group.labelKey ? t(group.labelKey) : group.label}
                            </span>
                            {group.items.map((item) => {
                                const isActive = item.key === activeNav;
                                const activeClass =
                                    'flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full font-label text-[13px] font-semibold bg-white text-[#1F3D2B] shadow-[0_2px_8px_rgba(31,61,43,0.08)] transition-[background-color,color,box-shadow] duration-200';
                                const inactiveClass =
                                    'flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full font-label text-[13px] font-medium text-[#355240] hover:bg-white/60 hover:text-[#1F3D2B] transition-colors';

                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        onClick={onNavigate}
                                        aria-current={isActive ? 'page' : undefined}
                                        className={isActive ? activeClass : inactiveClass}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`material-symbols-outlined text-[18px] shrink-0 ${
                                                    isActive ? 'text-[#4A551F]' : 'text-[#355240]'
                                                }`}
                                                aria-hidden="true"
                                            >
                                                {item.icon}
                                            </span>
                                            <span className="truncate">
                                                {item.labelKey ? t(item.labelKey) : item.label}
                                            </span>
                                        </span>
                                        {item.key === 'approvals' && badgeCount > 0 && (
                                            <span className="font-mono text-[12px] font-bold text-[#4A551F] leading-none tabular-nums shrink-0">
                                                {badgeCount}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>
            </div>

            <div className="mt-auto shrink-0 pt-3 flex flex-col gap-3">
                <div className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {user?.avatar_url ? (
                            <img
                                src={user.avatar_url}
                                alt={user.name}
                                width={32}
                                height={32}
                                referrerPolicy="no-referrer"
                                data-nw-brand="true"
                                className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#1F3D2B]/14"
                            />
                        ) : (
                            <div className="w-8 h-8 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                                {initialsOf(user?.entity_name || user?.name)}
                            </div>
                        )}
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate">
                                    {user?.entity_name || user?.name || t('preview.storeFallback')}
                                </p>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                <PlanTierBadge tier={resolvedAccessTier} />
                                <span className="font-mono text-[10.5px] text-[#355240] truncate">
                                    {isSuperAdmin
                                        ? t('app.platformScope')
                                        : t('app.activeStores', { count: storeCount })}
                                </span>
                                {user?.role === 'owner' &&
                                    page.props.auth?.planTier &&
                                    page.props.auth.planTier !== 'pro' && (
                                        <Link
                                            href="/billing?plan=pro"
                                            onClick={onNavigate}
                                            className="font-label text-[10.5px] font-semibold text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B]"
                                        >
                                            Upgrade
                                        </Link>
                                    )}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label={t('app.logoutAria')}
                        title={t('common.logout')}
                        onClick={handleLogout}
                        className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#355240] hover:bg-[#E8DCC4]/60 hover:text-[#7A1F1A] transition-colors shrink-0"
                    >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            logout
                        </span>
                    </button>
                </div>
            </div>
        </>
    );

    return (
        <div className="bg-[#E8DCC4] text-[#1F3D2B] font-body antialiased min-h-dvh">
            <div className="min-h-dvh flex">
                {/* Desktop Left Rail matching Landing HeroSandboxPreview */}
                <aside className="hidden lg:flex w-[244px] shrink-0 bg-[#E8DCC4] flex-col p-5 pb-4 sticky top-0 h-dvh lg:h-[calc(100dvh/var(--app-scale,1))] overflow-hidden">
                    {renderSidebarContent()}
                </aside>

                {/* Mobile Slide-Over Rail */}
                {mobileMenuOpen && (
                    <div className="fixed inset-0 z-50 lg:hidden flex">
                        <div
                            className="fixed inset-0 bg-[#13261B]/55 backdrop-blur-xs"
                            aria-hidden="true"
                            onClick={() => setMobileMenuOpen(false)}
                        />
                        <aside
                            aria-label={t('app.mobileNavAria')}
                            className="relative w-[268px] max-w-[85vw] h-full bg-[#E8DCC4] border-e border-[#1F3D2B]/14 flex flex-col p-5 pb-4 z-10 overflow-hidden"
                        >
                            <button
                                type="button"
                                aria-label={t('app.closeMobileMenuAria')}
                                onClick={() => setMobileMenuOpen(false)}
                                className="self-end mb-2 w-10 h-10 rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 inline-flex items-center justify-center text-[#1F3D2B] shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                    close
                                </span>
                            </button>
                            <div className="flex-1 flex flex-col min-h-0">
                                {renderSidebarContent(() => setMobileMenuOpen(false))}
                            </div>
                        </aside>
                    </div>
                )}

                {/* Rounded Alabaster Inner Workspace Stage */}
                <div className="flex-1 min-w-0 overflow-x-clip flex flex-col gap-5 bg-[#FAF8F3] lg:my-3 lg:me-3 lg:rounded-[28px] lg:border lg:border-[#1F3D2B]/12 p-4 sm:p-6 lg:p-7 pb-20 lg:pb-20">
                    {/* Top Workspace Bar */}
                    <header className="min-h-14 sticky top-3 z-30 rounded-full bg-white border border-[#1F3D2B]/12 px-4 sm:px-5 py-2 flex items-center justify-between gap-3 shadow-[0_2px_10px_rgba(31,61,43,0.04)]">
                        <div className="flex items-center gap-2 font-label text-[13px] text-[#355240] min-w-0">
                            <button
                                type="button"
                                aria-label={t('app.openMobileMenuAria')}
                                aria-expanded={mobileMenuOpen}
                                onClick={() => setMobileMenuOpen(true)}
                                className="lg:hidden w-9 h-9 rounded-full bg-[#E8DCC4]/75 inline-flex items-center justify-center text-[#1F3D2B] shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                    menu
                                </span>
                            </button>
                            <Link href="/" className="hidden sm:inline hover:text-[#1F3D2B] transition-colors">
                                Nusawache
                            </Link>
                            <span className="hidden sm:inline text-[#1F3D2B]/35">/</span>
                            <span className="font-semibold text-[#1F3D2B] truncate">{breadcrumb}</span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <LanguageSwitcher variant="app" />

                            {isSandbox && !isSuperAdmin ? (
                                <>
                                    <label htmlFor="rbac-role" className="sr-only">
                                        {t('app.activeRoleAria')}
                                    </label>
                                    <select
                                        id="rbac-role"
                                        value={user?.role ?? 'owner'}
                                        onChange={(event) => handleRoleChange(event.target.value)}
                                        className="rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 px-3.5 py-1.5 font-label text-[12.5px] font-medium text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors"
                                    >
                                        {SANDBOX_ROLE_OPTIONS.map((item) => (
                                            <option key={item.value} value={item.value}>
                                                {t(item.labelKey)}
                                            </option>
                                        ))}
                                    </select>
                                </>
                            ) : (
                                <span
                                    title={isSuperAdmin ? t('app.platformOwner') : t('app.ownerAccountTitle')}
                                    className="rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]"
                                >
                                    {activeRoleLabel}
                                </span>
                            )}

                            {(isSandbox || isSuperAdmin) && (
                                <button
                                    type="button"
                                    disabled={resetting}
                                    onClick={handleResetSandbox}
                                    className="hidden sm:inline-flex items-center rounded-full bg-[#E8DCC4] border border-[#1F3D2B]/20 px-4 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] hover:bg-[#DFD1B4] transition-colors disabled:opacity-60"
                                >
                                    {resetting ? t('app.reloading') : t('app.reloadSandbox')}
                                </button>
                            )}

                            {showNotifications && (
                                <div className="relative">
                                    <button
                                        type="button"
                                        aria-label={t('app.pendingApprovals', { count: badgeCount })}
                                        aria-expanded={notifOpen}
                                        onClick={() => setNotifOpen((prev) => !prev)}
                                        className="w-9 h-9 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors relative"
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            notifications
                                        </span>
                                        {badgeCount > 0 && (
                                            <span
                                                aria-hidden="true"
                                                className="w-2 h-2 rounded-full bg-[#9B2C26] absolute top-1.5 end-1.5"
                                            />
                                        )}
                                    </button>

                                    {notifOpen && (
                                        <div className="absolute end-0 mt-2 w-76 rounded-[20px] bg-white border border-[#1F3D2B]/14 p-4 credix-shadow z-40 flex flex-col gap-2.5">
                                            <div className="flex items-center justify-between border-b border-[#1F3D2B]/10 pb-2">
                                                <span className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                                                    {t('app.pendingApprovals', { count: badgeCount })}
                                                </span>
                                                <Link
                                                    href="/approvals"
                                                    onClick={() => setNotifOpen(false)}
                                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                                                >
                                                    {t('app.openInbox')}
                                                </Link>
                                            </div>
                                            {previewQueue.length === 0 ? (
                                                <p className="font-body text-[13px] text-[#355240]">
                                                    {t('app.allGatesDone')}
                                                </p>
                                            ) : (
                                                previewQueue.map((gate) => (
                                                    <Link
                                                        key={gate.id}
                                                        href="/approvals"
                                                        onClick={() => setNotifOpen(false)}
                                                        className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-2.5 flex flex-col gap-0.5 hover:border-[#ACBD5E] transition-colors"
                                                    >
                                                        <span className="font-label text-[12.5px] font-semibold text-[#1F3D2B] truncate">
                                                            {translateBackendText(gate.title, t)}
                                                        </span>
                                                        <span className="font-body text-[12px] text-[#355240]">
                                                            {translateBackendText(gate.detail, t)} ·{' '}
                                                            {translateBackendText(gate.sla, t)}
                                                        </span>
                                                    </Link>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </header>

                    {maintenanceMode?.bypass_active && (
                        <div
                            role="status"
                            className="rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] px-5 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-[13px]"
                        >
                            <div className="flex items-center gap-2">
                                <span
                                    className="material-symbols-outlined text-[18px] text-[#ACBD5E]"
                                    aria-hidden="true"
                                >
                                    vpn_key
                                </span>
                                <span>
                                    Mode Bypass Maintenance AKTIF di browser ini (publik tetap melihat halaman 503).
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => router.post('/maintenance/bypass/clear')}
                                className="rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] px-3.5 py-1.5 font-label text-[12px] font-semibold shrink-0"
                            >
                                Cabut Bypass
                            </button>
                        </div>
                    )}

                    {maintenanceMode?.enabled && isSuperAdmin && (
                        <div
                            role="status"
                            className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/28 px-5 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-[13.5px] text-[#613E0E]"
                        >
                            <span>{t('app.maintenanceBanner')}</span>
                            {activeNav !== 'admin-settings' && (
                                <Link
                                    href="/admin/settings"
                                    className="font-label text-[12.5px] font-semibold underline underline-offset-2"
                                >
                                    {t('app.manageMaintenance')}
                                </Link>
                            )}
                        </div>
                    )}

                    {!maintenanceMode?.enabled && maintenanceMode?.is_upcoming && (
                        <div
                            role="status"
                            className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/28 px-5 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-[13px] text-[#613E0E]"
                        >
                            <div className="flex items-center gap-2.5">
                                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                                    schedule
                                </span>
                                <span>
                                    <strong>Pemeliharaan Terjadwal:</strong> dimulai{' '}
                                    {maintenanceMode.scheduled_start_wib ?? 'segera'}
                                    {maintenanceMode.scheduled_end_wib
                                        ? ` s/d ${maintenanceMode.scheduled_end_wib}`
                                        : ''}
                                    {maintenanceMode.estimated_duration
                                        ? ` (${maintenanceMode.estimated_duration})`
                                        : ''}
                                    . {maintenanceMode.message}
                                </span>
                            </div>
                        </div>
                    )}

                    {platformConfig?.announcementEnabled && platformConfig?.announcementText && (
                        <div
                            role="status"
                            className="rounded-[16px] bg-white border border-[#4A551F]/22 px-5 py-3 flex items-center gap-2.5 font-body text-[13px] text-[#1F3D2B]"
                        >
                            <span
                                className="material-symbols-outlined text-[18px] text-[#4A551F] shrink-0"
                                aria-hidden="true"
                            >
                                campaign
                            </span>
                            <span>{platformConfig.announcementText}</span>
                        </div>
                    )}

                    {user &&
                        !user.is_sandbox &&
                        !user.email_verified_at &&
                        activeNav !== 'security' &&
                        !isSuperAdmin && (
                            <div
                                role="status"
                                className="rounded-[16px] bg-[#F7EEDB] border border-[#855718]/28 px-5 py-3 flex flex-wrap items-center justify-between gap-3 font-body text-[13.5px] text-[#613E0E]"
                            >
                                <span>
                                    {t('app.verifyEmailPrefix')} <strong>{user.email}</strong>{' '}
                                    {t('app.verifyEmailSuffix')}
                                </span>
                                <Link
                                    href="/security"
                                    className="inline-flex min-h-[36px] items-center rounded-full bg-[#1F3D2B] px-4 font-label text-[12.5px] font-semibold text-[#FAF8F3] hover:bg-[#13261B] shrink-0"
                                >
                                    {t('app.verifyEmailCta')}
                                </Link>
                            </div>
                        )}

                    {activeToast && (
                        <div
                            role="status"
                            className="rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/22 px-5 py-3 flex items-center justify-between gap-3 font-body text-[13.5px] text-[#1F3D2B]"
                        >
                            <span>{translateBackendText(activeToast, t)}</span>
                            <button
                                type="button"
                                onClick={() => setDismissedToast(activeToast)}
                                className="font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2 shrink-0"
                            >
                                {t('common.close')}
                            </button>
                        </div>
                    )}

                    {children}
                </div>
            </div>
        </div>
    );
}
