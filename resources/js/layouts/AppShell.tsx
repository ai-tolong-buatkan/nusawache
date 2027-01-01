import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NusawacheLogo } from '../components/NusawacheLogo';
import { WorkspacePageSkeleton } from '../components/PreviewSkeletons';
import { PlanTierBadge, type PlanTierDisplay } from '../components/StatusBadge';
import { usePrefersReducedMotion } from '../hooks/useScrollMotion';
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

function resolveWorkspaceNavFromPath(pathname: string): NavKey | null {
    const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
    if (clean === '/dashboard') return 'dashboard';
    if (clean.startsWith('/ingest')) return 'ingest';
    if (clean.startsWith('/agent')) return 'agent';
    if (clean.startsWith('/approvals')) return 'approvals';
    if (clean.startsWith('/analytics')) return 'analytics';
    if (clean.startsWith('/audit')) return 'audit';
    if (clean.startsWith('/billing')) return 'billing';
    if (clean.startsWith('/security')) return 'security';
    if (clean === '/admin') return 'admin';
    if (clean.startsWith('/admin/users')) return 'admin-users';
    if (clean.startsWith('/admin/rbac')) return 'admin-rbac';
    if (clean.startsWith('/admin/features')) return 'admin-features';
    if (clean.startsWith('/admin/subscriptions')) return 'admin-subscriptions';
    if (clean.startsWith('/admin/settings')) return 'admin-settings';
    if (clean.startsWith('/admin/audits')) return 'admin-audits';
    return null;
}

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

    const reducedMotion = usePrefersReducedMotion();
    const [resetting, setResetting] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [pendingNav, setPendingNav] = useState<NavKey | null>(null);
    const [routeSkeleton, setRouteSkeleton] = useState(false);
    const [flashEpoch, setFlashEpoch] = useState(0);
    const skeletonTimerRef = useRef<number | null>(null);

    const [toastItem, setToastItem] = useState<{ id: number; text: string; leaving: boolean } | null>(null);
    const [toastPaused, setToastPaused] = useState(false);
    const [toastDrag, setToastDrag] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const toastSeqRef = useRef(0);
    const lastShownFlashKeyRef = useRef<string | null>(null);
    const toastDismissTimerRef = useRef<number | null>(null);
    const toastLeaveTimerRef = useRef<number | null>(null);
    const toastTouchRef = useRef<{ startX: number; startY: number; dragging: boolean } | null>(null);

    useEffect(() => {
        const clearSkeletonTimer = () => {
            if (skeletonTimerRef.current !== null) {
                window.clearTimeout(skeletonTimerRef.current);
                skeletonTimerRef.current = null;
            }
        };

        const unsubStart = router.on('start', (event) => {
            const visit = event.detail.visit;
            if (visit.method !== 'get' || (visit.only && visit.only.length > 0)) {
                return;
            }
            const targetKey = resolveWorkspaceNavFromPath(visit.url.pathname);
            if (!targetKey || visit.url.pathname === window.location.pathname) {
                return;
            }
            setPendingNav(targetKey);
            clearSkeletonTimer();
            skeletonTimerRef.current = window.setTimeout(() => {
                skeletonTimerRef.current = null;
                setRouteSkeleton(true);
            }, 90);
        });

        const unsubFinish = router.on('finish', () => {
            clearSkeletonTimer();
            setRouteSkeleton(false);
            setPendingNav(null);
            setFlashEpoch((n) => n + 1);
        });

        const clearPending = () => {
            clearSkeletonTimer();
            setRouteSkeleton(false);
            setPendingNav(null);
        };

        const unsubCancel = router.on('cancel', clearPending);
        const unsubError = router.on('error', clearPending);

        return () => {
            clearSkeletonTimer();
            unsubStart();
            unsubFinish();
            unsubCancel();
            unsubError();
        };
    }, []);

    const clearToastTimers = () => {
        if (toastDismissTimerRef.current !== null) {
            window.clearTimeout(toastDismissTimerRef.current);
            toastDismissTimerRef.current = null;
        }
        if (toastLeaveTimerRef.current !== null) {
            window.clearTimeout(toastLeaveTimerRef.current);
            toastLeaveTimerRef.current = null;
        }
    };

    const dismissToast = () => {
        if (toastDismissTimerRef.current !== null) {
            window.clearTimeout(toastDismissTimerRef.current);
            toastDismissTimerRef.current = null;
        }
        if (reducedMotion) {
            if (toastLeaveTimerRef.current !== null) {
                window.clearTimeout(toastLeaveTimerRef.current);
                toastLeaveTimerRef.current = null;
            }
            setToastDrag({ x: 0, y: 0 });
            setToastItem(null);
            return;
        }
        setToastDrag({ x: 0, y: 0 });
        setToastItem((prev) => (prev && !prev.leaving ? { ...prev, leaving: true } : prev));
        if (toastLeaveTimerRef.current !== null) {
            window.clearTimeout(toastLeaveTimerRef.current);
        }
        toastLeaveTimerRef.current = window.setTimeout(() => {
            toastLeaveTimerRef.current = null;
            setToastItem(null);
        }, 190);
    };

    useEffect(() => {
        if (!flashToast) {
            return;
        }
        const key = `${flashEpoch}:${flashToast}`;
        if (key === lastShownFlashKeyRef.current) {
            return;
        }
        lastShownFlashKeyRef.current = key;
        clearToastTimers();
        setToastPaused(false);
        setToastDrag({ x: 0, y: 0 });
        toastSeqRef.current += 1;
        setToastItem({ id: toastSeqRef.current, text: flashToast, leaving: false });
    }, [flashToast, flashEpoch]);

    useEffect(() => {
        if (!toastItem || toastItem.leaving || toastPaused) {
            return;
        }
        toastDismissTimerRef.current = window.setTimeout(() => {
            toastDismissTimerRef.current = null;
            dismissToast();
        }, 4800);
        return () => {
            if (toastDismissTimerRef.current !== null) {
                window.clearTimeout(toastDismissTimerRef.current);
                toastDismissTimerRef.current = null;
            }
        };
    }, [toastItem, toastPaused, reducedMotion]);

    useEffect(() => {
        return () => clearToastTimers();
    }, []);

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

    const [drawerDragX, setDrawerDragX] = useState(0);
    const drawerTouchRef = useRef<{ startX: number; startY: number; dragging: boolean } | null>(null);

    useEffect(() => {
        setDrawerDragX(0);
        if (!mobileMenuOpen) {
            drawerTouchRef.current = null;
            return;
        }
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const mq = window.matchMedia?.('(min-width: 1024px)');
        const onMediaChange = (event: MediaQueryListEvent) => {
            if (event.matches) {
                setMobileMenuOpen(false);
            }
        };
        mq?.addEventListener('change', onMediaChange);

        return () => {
            document.body.style.overflow = prevOverflow;
            mq?.removeEventListener('change', onMediaChange);
        };
    }, [mobileMenuOpen]);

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

    const effectiveActiveNav = pendingNav ?? activeNav;
    const showWorkspaceSkeleton = routeSkeleton || resetting;

    const bottomPrimaryItems: { key: NavKey; href: string; icon: string; label: string; badge?: number }[] =
        isSuperAdmin
            ? [
                  { key: 'admin', href: '/admin', icon: 'admin_panel_settings', label: t('app.adminSummary') },
                  { key: 'admin-users', href: '/admin/users', icon: 'manage_accounts', label: t('app.adminUsers') },
                  { key: 'admin-rbac', href: '/admin/rbac', icon: 'key', label: t('app.adminRbac') },
                  { key: 'admin-audits', href: '/admin/audits', icon: 'policy', label: t('app.adminAudits') },
              ]
            : [
                  { key: 'dashboard', href: '/dashboard', icon: 'space_dashboard', label: t('app.bottomDashboard') },
                  { key: 'ingest', href: '/ingest', icon: 'inventory_2', label: t('app.bottomIngest') },
                  { key: 'agent', href: '/agent', icon: 'fact_check', label: t('app.bottomAgent') },
                  {
                      key: 'approvals',
                      href: '/approvals',
                      icon: 'verified_user',
                      label: t('app.bottomApprovals'),
                      badge: badgeCount,
                  },
              ];

    const isBottomMoreActive = mobileMenuOpen || !bottomPrimaryItems.some((item) => item.key === effectiveActiveNav);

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
                                const isActive = item.key === effectiveActiveNav;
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
                <div
                    inert={!mobileMenuOpen}
                    data-open={mobileMenuOpen ? 'true' : 'false'}
                    className="nw-mobile-drawer-shell fixed inset-0 z-50 lg:hidden flex"
                >
                    <div
                        data-open={mobileMenuOpen ? 'true' : 'false'}
                        className="nw-mobile-overlay fixed inset-0 bg-[#13261B]/55 backdrop-blur-xs"
                        aria-hidden="true"
                        onClick={() => setMobileMenuOpen(false)}
                    />
                    <aside
                        aria-label={t('app.mobileNavAria')}
                        style={
                            mobileMenuOpen && drawerDragX !== 0
                                ? { transform: `translate3d(${drawerDragX}px, 0, 0)`, transition: 'none' }
                                : undefined
                        }
                        onTouchStart={(event) => {
                            const touch = event.touches[0];
                            if (!touch) {
                                return;
                            }
                            drawerTouchRef.current = { startX: touch.clientX, startY: touch.clientY, dragging: false };
                        }}
                        onTouchMove={(event) => {
                            const state = drawerTouchRef.current;
                            const touch = event.touches[0];
                            if (!state || !touch) {
                                return;
                            }
                            const dx = touch.clientX - state.startX;
                            const dy = touch.clientY - state.startY;
                            if (!state.dragging && Math.abs(dy) > Math.abs(dx)) {
                                drawerTouchRef.current = null;
                                return;
                            }
                            const isRtl = document.documentElement.dir === 'rtl';
                            const closingDelta = isRtl ? Math.max(0, dx) : Math.min(0, dx);
                            if (Math.abs(closingDelta) > 6) {
                                state.dragging = true;
                                setDrawerDragX(closingDelta);
                            }
                        }}
                        onTouchEnd={() => {
                            if (Math.abs(drawerDragX) > 56) {
                                setMobileMenuOpen(false);
                            }
                            drawerTouchRef.current = null;
                            setDrawerDragX(0);
                        }}
                        onTouchCancel={() => {
                            drawerTouchRef.current = null;
                            setDrawerDragX(0);
                        }}
                        className="nw-mobile-drawer-panel relative w-[268px] max-w-[85vw] h-full bg-[#E8DCC4] border-e border-[#1F3D2B]/14 flex flex-col p-5 pb-4 z-10 overflow-hidden"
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

                {/* Rounded Alabaster Inner Workspace Stage */}
                <div className="flex-1 min-w-0 overflow-x-clip flex flex-col gap-5 bg-[#FAF8F3] lg:my-3 lg:me-3 lg:rounded-[28px] lg:border lg:border-[#1F3D2B]/12 p-4 sm:p-6 lg:p-7 pb-[calc(96px+env(safe-area-inset-bottom,0px))] lg:pb-20">
                    {/* Top Workspace Bar */}
                    <header className="min-h-11 sm:min-h-14 sticky top-3 z-30 rounded-full bg-white border border-[#1F3D2B]/12 px-2 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-3 shadow-[0_2px_10px_rgba(31,61,43,0.04)]">
                        <div className="flex items-center gap-2 font-label text-[13px] text-[#355240] min-w-0 shrink">
                            <button
                                type="button"
                                aria-label={t('app.openMobileMenuAria')}
                                aria-expanded={mobileMenuOpen}
                                onClick={() => setMobileMenuOpen(true)}
                                className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#E8DCC4]/75 inline-flex items-center justify-center text-[#1F3D2B] shrink-0"
                            >
                                <span
                                    className="material-symbols-outlined text-[16px]! sm:text-[18px]!"
                                    aria-hidden="true"
                                >
                                    menu
                                </span>
                            </button>
                            <Link href="/" className="hidden sm:inline hover:text-[#1F3D2B] transition-colors">
                                Nusawache
                            </Link>
                            <span className="hidden sm:inline text-[#1F3D2B]/35">/</span>
                            <span className="hidden sm:inline font-semibold text-[#1F3D2B] truncate">{breadcrumb}</span>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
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
                                        className="h-8 sm:h-auto max-w-[116px] sm:max-w-none truncate rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 px-2 sm:px-3.5 py-0 sm:py-1.5 font-label text-[11px] sm:text-[12.5px] font-medium text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors"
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
                                    className="hidden sm:inline-flex rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]"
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
                                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] transition-colors relative"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[16px]! sm:text-[18px]!"
                                            aria-hidden="true"
                                        >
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

                    {showWorkspaceSkeleton ? <WorkspacePageSkeleton label={t('common.loading')} /> : children}
                </div>
            </div>

            {/* Mobile Quick Bottom Navigation (< lg) */}
            <nav
                data-nw-bottom-nav="true"
                aria-label={t('app.bottomNavAria')}
                className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FAF8F3]/96 backdrop-blur-md border-t border-[#1F3D2B]/14 px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] shadow-[0_-4px_20px_rgba(19,38,27,0.06)]"
            >
                <div className="grid grid-cols-5 items-center gap-0.5 max-w-[540px] mx-auto">
                    {bottomPrimaryItems.map((item) => {
                        const isActive = effectiveActiveNav === item.key;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                aria-current={isActive ? 'page' : undefined}
                                className={
                                    isActive
                                        ? 'relative flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-[14px] text-[#1F3D2B] min-h-[48px]'
                                        : 'relative flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-[14px] text-[#355240] hover:text-[#1F3D2B] min-h-[48px]'
                                }
                            >
                                <span
                                    className={
                                        isActive
                                            ? 'relative inline-flex items-center justify-center w-10 h-6 rounded-full bg-[#ACBD5E]/40 transition-colors'
                                            : 'relative inline-flex items-center justify-center w-10 h-6 rounded-full transition-colors'
                                    }
                                >
                                    <span
                                        className={`material-symbols-outlined text-[20px] ${
                                            isActive ? 'text-[#1F3D2B]' : 'text-[#355240]'
                                        }`}
                                        aria-hidden="true"
                                    >
                                        {item.icon}
                                    </span>
                                    {typeof item.badge === 'number' && item.badge > 0 && (
                                        <span className="absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#9B2C26] text-[#FAF8F3] font-mono text-[9.5px] font-bold leading-none flex items-center justify-center tabular-nums">
                                            {item.badge > 99 ? '99+' : item.badge}
                                        </span>
                                    )}
                                </span>
                                <span
                                    className={`font-label text-[10.5px] leading-tight truncate max-w-full ${
                                        isActive ? 'font-bold text-[#1F3D2B]' : 'font-medium text-[#355240]'
                                    }`}
                                >
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                    <button
                        type="button"
                        aria-expanded={mobileMenuOpen}
                        aria-label={t('app.openMobileMenuAria')}
                        onClick={() => setMobileMenuOpen((prev) => !prev)}
                        className={
                            isBottomMoreActive
                                ? 'relative flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-[14px] text-[#1F3D2B] min-h-[48px]'
                                : 'relative flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-[14px] text-[#355240] hover:text-[#1F3D2B] min-h-[48px]'
                        }
                    >
                        <span
                            className={
                                isBottomMoreActive
                                    ? 'relative inline-flex items-center justify-center w-10 h-6 rounded-full bg-[#ACBD5E]/40 transition-colors'
                                    : 'relative inline-flex items-center justify-center w-10 h-6 rounded-full transition-colors'
                            }
                        >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                {mobileMenuOpen ? 'close' : 'apps'}
                            </span>
                        </span>
                        <span
                            className={`font-label text-[10.5px] leading-tight truncate max-w-full ${
                                isBottomMoreActive ? 'font-bold text-[#1F3D2B]' : 'font-medium text-[#355240]'
                            }`}
                        >
                            {t('app.bottomMore')}
                        </span>
                    </button>
                </div>
            </nav>

            {/* Floating Animated Toast / Snackbar */}
            <div
                data-nw-toast-active={toastItem && !toastItem.leaving ? 'true' : undefined}
                className="fixed inset-x-3 sm:inset-x-0 bottom-[calc(74px+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-[9993] flex justify-center pointer-events-none"
            >
                {toastItem && (
                    <div
                        role="status"
                        aria-live="polite"
                        data-leaving={toastItem.leaving ? 'true' : undefined}
                        data-paused={toastPaused ? 'true' : undefined}
                        data-dragging={toastDrag.x !== 0 || toastDrag.y !== 0 ? 'true' : undefined}
                        style={
                            toastDrag.x !== 0 || toastDrag.y !== 0
                                ? {
                                      transform: `translate3d(${toastDrag.x}px, ${toastDrag.y}px, 0)`,
                                      transition: 'none',
                                  }
                                : undefined
                        }
                        onMouseEnter={() => setToastPaused(true)}
                        onMouseLeave={() => setToastPaused(false)}
                        onTouchStart={(event) => {
                            const touch = event.touches[0];
                            if (!touch) {
                                return;
                            }
                            setToastPaused(true);
                            toastTouchRef.current = { startX: touch.clientX, startY: touch.clientY, dragging: false };
                        }}
                        onTouchMove={(event) => {
                            const state = toastTouchRef.current;
                            const touch = event.touches[0];
                            if (!state || !touch) {
                                return;
                            }
                            const dx = touch.clientX - state.startX;
                            const dy = Math.max(0, touch.clientY - state.startY);
                            if (Math.abs(dx) > 6 || dy > 6) {
                                state.dragging = true;
                                setToastDrag({ x: dx, y: dy });
                            }
                        }}
                        onTouchEnd={() => {
                            toastTouchRef.current = null;
                            if (Math.abs(toastDrag.x) > 56 || toastDrag.y > 38) {
                                dismissToast();
                            } else {
                                setToastDrag({ x: 0, y: 0 });
                                setToastPaused(false);
                            }
                        }}
                        onTouchCancel={() => {
                            toastTouchRef.current = null;
                            setToastDrag({ x: 0, y: 0 });
                            setToastPaused(false);
                        }}
                        className="nw-toast-snackbar pointer-events-auto relative overflow-hidden flex items-center gap-3 w-full sm:w-auto sm:min-w-[340px] sm:max-w-[460px] rounded-[16px] bg-[#13261B] text-[#FAF8F3] border border-[#ACBD5E]/35 shadow-[0_14px_34px_rgba(19,38,27,0.28)] px-4 py-3"
                    >
                        <span className="w-7 h-7 rounded-full bg-[#ACBD5E]/20 text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                check_circle
                            </span>
                        </span>
                        <span className="flex-1 min-w-0 font-body text-[13.5px] leading-snug">
                            {translateBackendText(toastItem.text, t)}
                        </span>
                        <button
                            type="button"
                            onClick={dismissToast}
                            className="font-label text-[12px] font-semibold text-[#ACBD5E] hover:text-[#FAF8F3] transition-colors shrink-0 px-1.5 py-1 rounded-[8px]"
                        >
                            {t('common.close')}
                        </button>
                        <span
                            key={toastItem.id}
                            aria-hidden="true"
                            className="nw-toast-bar absolute inset-x-0 bottom-0 h-[2.5px] bg-[#ACBD5E]/80"
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
