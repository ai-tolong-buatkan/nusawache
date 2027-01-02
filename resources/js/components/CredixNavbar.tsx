import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import type { SharedPageProps } from '../layouts/AppShell';
import { NusawacheLogo } from './NusawacheLogo';
import { LanguageSwitcher } from './LanguageSwitcher';

export type PublicNavRoute = 'home' | 'features' | 'pricing' | 'about' | 'blog' | 'contact' | 'login' | 'register';

interface CredixNavbarProps {
    mode?: 'hero-overlay' | 'solid';
    activeRoute?: PublicNavRoute;
    signedIn?: boolean;
}

const NAV_LINKS: {
    key: 'home' | 'features' | 'pricing' | 'about' | 'blog' | 'contact';
    href: string;
    match: PublicNavRoute;
}[] = [
    { key: 'home', href: '/', match: 'home' },
    { key: 'features', href: '/features', match: 'features' },
    { key: 'pricing', href: '/pricing', match: 'pricing' },
    { key: 'about', href: '/about', match: 'about' },
    { key: 'blog', href: '/blog', match: 'blog' },
    { key: 'contact', href: '/contact', match: 'contact' },
];

export function CredixNavbar({ mode = 'solid', activeRoute = 'home', signedIn = false }: CredixNavbarProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const maintenanceMode = page.props.maintenanceMode ?? null;
    const platformConfig = page.props.platformConfig ?? null;
    const [scrolled, setScrolled] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        if (mode === 'solid') {
            setScrolled(true);
            return;
        }
        const onScroll = () => setScrolled(window.scrollY > 36);
        const rafId = window.requestAnimationFrame(onScroll);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            window.cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', onScroll);
        };
    }, [mode]);

    useEffect(() => {
        if (!mobileOpen) {
            return;
        }
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setMobileOpen(false);
            }
        };
        const mq = window.matchMedia?.('(min-width: 1024px)');
        const onMediaChange = (event: MediaQueryListEvent) => {
            if (event.matches) {
                setMobileOpen(false);
            }
        };

        window.addEventListener('keydown', onKey);
        mq?.addEventListener('change', onMediaChange);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', onKey);
            mq?.removeEventListener('change', onMediaChange);
        };
    }, [mobileOpen]);

    const isSolid = mode === 'solid' || scrolled || mobileOpen;

    const renderCta = (isMobile = false) => {
        const sizeClass = isMobile ? 'flex-1 justify-center max-sm:px-4! max-sm:text-[14px]!' : '';
        if (signedIn) {
            return (
                <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className={`credix-btn ${isMobile ? 'w-full max-w-[220px] justify-center' : ''}`}
                >
                    {t('common.openDashboard')}
                </Link>
            );
        }
        if (activeRoute === 'register') {
            return null;
        }
        return (
            <Link href="/register" onClick={() => setMobileOpen(false)} className={`credix-btn ${sizeClass}`}>
                {t('common.registerSme')}
            </Link>
        );
    };

    const desktopCta = renderCta(false);
    const mobileCta = renderCta(true);

    return (
        <header
            className={
                isSolid
                    ? 'fixed top-0 inset-x-0 z-50 h-[70px] bg-[#FAF8F3] border-b border-[#1F3D2B]/25 transition-colors duration-300'
                    : 'fixed top-0 inset-x-0 z-50 h-[70px] bg-white/[0.06] border-b border-white/[0.1] backdrop-blur-[10px] transition-colors duration-300'
            }
        >
            <div className="credix-container h-full flex items-center justify-between gap-4">
                <Link href="/" className="shrink-0">
                    <NusawacheLogo variant={isSolid ? 'adaptive' : 'on-dark'} />
                </Link>

                {/* Clean 5-page Credix Center Nav (no pill bg, no underline) */}
                <nav aria-label={t('nav.mainAria')} className="hidden lg:flex items-center gap-[8px]">
                    {NAV_LINKS.map((item) => {
                        const isCurrent = item.match === activeRoute;
                        const textClass = isSolid
                            ? isCurrent
                                ? 'text-[#1F3D2B] font-extrabold'
                                : 'text-[#1F3D2B]/78 font-normal hover:text-[#1F3D2B]'
                            : isCurrent
                              ? 'text-[#FAF8F3] font-extrabold'
                              : 'text-[#FAF8F3]/80 font-normal hover:text-[#FAF8F3]';

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={isCurrent ? 'page' : undefined}
                                className={`px-3.5 py-[8px] font-body text-[15px] leading-[1.2] tracking-[0.02em] transition-colors duration-250 whitespace-nowrap ${textClass}`}
                            >
                                {t(`nav.${item.key}`)}
                            </Link>
                        );
                    })}
                </nav>

                <div className="flex items-center gap-2.5 shrink-0">
                    <div className="hidden lg:block">
                        <LanguageSwitcher variant={isSolid ? 'nav-solid' : 'nav-overlay'} />
                    </div>

                    {!signedIn && (
                        <Link
                            href="/login"
                            aria-current={activeRoute === 'login' ? 'page' : undefined}
                            className={
                                isSolid
                                    ? `hidden sm:inline-flex px-3 py-1.5 font-body text-[14.5px] whitespace-nowrap transition-colors ${
                                          activeRoute === 'login'
                                              ? 'font-extrabold text-[#1F3D2B]'
                                              : 'font-medium text-[#1F3D2B]/85 hover:text-[#4A551F]'
                                      }`
                                    : 'hidden sm:inline-flex px-3 py-1.5 font-body text-[14.5px] font-medium text-[#FAF8F3]/92 hover:text-[#FAF8F3] whitespace-nowrap transition-colors'
                            }
                        >
                            {t('common.login')}
                        </Link>
                    )}

                    {desktopCta && <div className="hidden lg:block">{desktopCta}</div>}

                    <button
                        type="button"
                        aria-label={t('nav.toggleMenu')}
                        aria-expanded={mobileOpen}
                        onClick={() => setMobileOpen((prev) => !prev)}
                        className={
                            mobileOpen
                                ? 'lg:hidden w-[44px] h-[44px] rounded-[8px] border-2 border-[#1F3D2B] inline-flex items-center justify-center text-[#1F3D2B]'
                                : isSolid
                                  ? 'lg:hidden w-[44px] h-[44px] rounded-[8px] border-2 border-transparent inline-flex items-center justify-center text-[#1F3D2B]'
                                  : 'lg:hidden w-[44px] h-[44px] rounded-[8px] border-2 border-transparent inline-flex items-center justify-center text-[#FAF8F3]'
                        }
                    >
                        <span
                            className={`material-symbols-outlined text-[24px] transition-transform duration-200 ${
                                mobileOpen ? 'rotate-90' : 'rotate-0'
                            }`}
                            aria-hidden="true"
                        >
                            {mobileOpen ? 'close' : 'menu'}
                        </span>
                    </button>
                </div>
            </div>

            <div
                aria-hidden="true"
                data-open={mobileOpen ? 'true' : 'false'}
                onClick={() => setMobileOpen(false)}
                className="nw-mobile-overlay lg:hidden fixed top-[70px] inset-x-0 bottom-0 z-40 bg-[#13261B]/35 backdrop-blur-[2px]"
            />

            <div
                inert={!mobileOpen}
                data-open={mobileOpen ? 'true' : 'false'}
                className="nw-mobile-dropdown lg:hidden fixed top-[70px] inset-x-0 z-50 bg-[#FAF8F3] border-b border-[#1F3D2B]/20 p-[27px] flex flex-col items-center gap-[20px] shadow-lg max-h-[calc(100dvh-70px)] overflow-y-auto"
            >
                <nav aria-label={t('nav.mobileAria')} className="w-full flex flex-col items-center gap-1.5">
                    {NAV_LINKS.map((item, idx) => {
                        const isCurrent = item.match === activeRoute;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={isCurrent ? 'page' : undefined}
                                onClick={() => setMobileOpen(false)}
                                style={{ '--nw-nav-i': idx } as CSSProperties}
                                className={
                                    isCurrent
                                        ? 'nw-mobile-nav-item w-full max-w-[260px] rounded-[12px] px-4 py-2.5 text-center active:bg-[#E8DCC4]/65 font-body text-[16px] font-extrabold text-[#1F3D2B]'
                                        : 'nw-mobile-nav-item w-full max-w-[260px] rounded-[12px] px-4 py-2.5 text-center active:bg-[#E8DCC4]/65 font-body text-[16px] font-normal text-[#1F3D2B]/85'
                                }
                            >
                                {t(`nav.${item.key}`)}
                            </Link>
                        );
                    })}
                </nav>
                <div className="nw-mobile-nav-item" style={{ '--nw-nav-i': NAV_LINKS.length } as CSSProperties}>
                    <LanguageSwitcher variant="mobile" onSelect={() => setMobileOpen(false)} />
                </div>
                {(!signedIn || mobileCta) && (
                    <div
                        className="nw-mobile-nav-item pt-1 w-full max-w-[320px] flex items-center justify-center gap-2.5"
                        style={{ '--nw-nav-i': NAV_LINKS.length + 1 } as CSSProperties}
                    >
                        {!signedIn && (
                            <Link
                                href="/login"
                                aria-current={activeRoute === 'login' ? 'page' : undefined}
                                onClick={() => setMobileOpen(false)}
                                className={
                                    activeRoute === 'login'
                                        ? 'flex-1 h-[44px] px-4 rounded-full border border-[#1F3D2B] bg-[#1F3D2B] text-[#FAF8F3] font-label text-[14px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors'
                                        : 'flex-1 h-[44px] px-4 rounded-full border border-[#1F3D2B]/28 bg-transparent text-[#1F3D2B] hover:bg-[#E8DCC4]/55 font-label text-[14px] font-medium inline-flex items-center justify-center whitespace-nowrap transition-colors'
                                }
                            >
                                {t('common.login')}
                            </Link>
                        )}
                        {mobileCta}
                    </div>
                )}
            </div>

            {(maintenanceMode?.bypass_active ||
                (!maintenanceMode?.enabled && maintenanceMode?.is_upcoming) ||
                (platformConfig?.announcementEnabled && platformConfig?.announcementText)) && (
                <div className="fixed top-[74px] inset-x-0 z-40 px-4 flex flex-col items-center gap-1.5 pointer-events-none">
                    {maintenanceMode?.bypass_active && (
                        <div className="pointer-events-auto rounded-full bg-[#1F3D2B] text-[#FAF8F3] border border-[#ACBD5E]/40 px-4 py-1.5 shadow-md flex items-center gap-3 font-body text-[12px]">
                            <span>Bypass Maintenance Aktif</span>
                            <button
                                type="button"
                                onClick={() => router.post('/maintenance/bypass/clear')}
                                className="rounded-full bg-[#ACBD5E] text-[#13261B] px-2.5 py-0.5 font-label text-[11px] font-semibold"
                            >
                                Cabut
                            </button>
                        </div>
                    )}
                    {!maintenanceMode?.enabled && maintenanceMode?.is_upcoming && (
                        <div className="pointer-events-auto rounded-full bg-[#F7EEDB] text-[#613E0E] border border-[#855718]/30 px-4 py-1.5 shadow-sm font-body text-[12px] text-center max-w-[92vw] truncate">
                            Info Maintenance: {maintenanceMode.scheduled_start_wib ?? ''}
                            {maintenanceMode.estimated_duration ? ` (${maintenanceMode.estimated_duration})` : ''}
                        </div>
                    )}
                    {platformConfig?.announcementEnabled && platformConfig?.announcementText && (
                        <div className="pointer-events-auto rounded-full bg-[#EDF1DC] text-[#1F3D2B] border border-[#4A551F]/28 px-4 py-1.5 shadow-sm font-body text-[12px] text-center max-w-[92vw] truncate">
                            {platformConfig.announcementText}
                        </div>
                    )}
                </div>
            )}
        </header>
    );
}
