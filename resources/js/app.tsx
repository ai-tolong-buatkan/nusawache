import '../css/app.css';
import './i18n';
import { createInertiaApp, router } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';

import { AccessibilityWidget } from './components/AccessibilityWidget';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { LiveErrorOverlay } from './components/LiveErrorOverlay';
import { SplashScreen, isCrawlerOrAutomatedBrowser, shouldShowSplash } from './components/SplashScreen';
import { installGlobalFormExaggeration } from './lib/formExaggerate';

const PUBLIC_NAV_ORDER = ['/', '/features', '/pricing', '/about', '/blog', '/contact', '/login', '/register'] as const;

function normalizePath(raw: string | URL): string {
    try {
        const pathname = typeof raw === 'string' ? new URL(raw, window.location.origin).pathname : raw.pathname;
        if (pathname.length > 1 && pathname.endsWith('/')) {
            return pathname.slice(0, -1);
        }
        return pathname || '/';
    } catch {
        return '/';
    }
}

function getNavIndex(pathname: string): number {
    const normalized = pathname.startsWith('/blog/') ? '/blog' : pathname;
    return PUBLIC_NAV_ORDER.indexOf(normalized as (typeof PUBLIC_NAV_ORDER)[number]);
}

function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined') {
        return false;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
    }
    return typeof document !== 'undefined' && document.documentElement.getAttribute('data-a11y-motion') === 'paused';
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    let cleanupTimer: number | null = null;
    let curtainTimer: number | null = null;
    let activeSweep: { from: string; to: string; dir: 1 | -1; isPublic: boolean } | null = null;
    let currentPath = normalizePath(window.location.href);

    const clearNavState = () => {
        if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
            cleanupTimer = null;
        }
        delete document.documentElement.dataset.kcNav;
    };

    const spawnSweepCurtain = (dir: 1 | -1) => {
        const existing = document.getElementById('kc-sweep-curtain');
        if (existing) {
            existing.remove();
        }
        if (curtainTimer !== null) {
            window.clearTimeout(curtainTimer);
            curtainTimer = null;
        }

        const curtain = document.createElement('div');
        curtain.id = 'kc-sweep-curtain';
        curtain.setAttribute('aria-hidden', 'true');
        curtain.style.setProperty('--kc-sweep-dir', String(dir));
        document.body.appendChild(curtain);

        curtainTimer = window.setTimeout(() => {
            curtain.remove();
            curtainTimer = null;
        }, 560);
    };

    router.on('start', (event) => {
        if (prefersReducedMotion()) {
            activeSweep = null;
            return;
        }

        const visit = event.detail.visit;
        if (visit.method !== 'get') {
            activeSweep = null;
            return;
        }

        const from = normalizePath(currentPath);
        const to = normalizePath(visit.url);
        if (from === to) {
            activeSweep = null;
            return;
        }

        const fromIdx = getNavIndex(from);
        const toIdx = getNavIndex(to);
        const isPublic = fromIdx !== -1 && toIdx !== -1;
        const dir: 1 | -1 = isPublic && toIdx < fromIdx ? -1 : 1;

        activeSweep = { from, to, dir, isPublic };
        document.documentElement.style.setProperty('--kc-sweep-dir', String(dir));
        document.documentElement.dataset.kcNav = isPublic ? 'leave' : 'fade-leave';

        if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
        }
        cleanupTimer = window.setTimeout(clearNavState, 1600);
    });

    router.on('navigate', (event) => {
        const nextPath = normalizePath(event.detail.page.url);
        const prevPath = currentPath;
        currentPath = nextPath;

        if (event.detail.type === 'initial' || prefersReducedMotion() || nextPath === prevPath) {
            activeSweep = null;
            return;
        }

        const fromIdx = getNavIndex(prevPath);
        const toIdx = getNavIndex(nextPath);
        const isPublic = activeSweep ? activeSweep.isPublic : fromIdx !== -1 && toIdx !== -1;
        const dir: 1 | -1 = activeSweep ? activeSweep.dir : isPublic && toIdx < fromIdx ? -1 : 1;
        activeSweep = null;

        document.documentElement.style.setProperty('--kc-sweep-dir', String(dir));
        document.documentElement.dataset.kcNav = isPublic ? 'enter' : 'fade-enter';

        if (isPublic) {
            spawnSweepCurtain(dir);
        }

        if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
        }
        // Clear data-kc-nav right after animation completes so <main> returns to transform: none (preserving position: sticky).
        cleanupTimer = window.setTimeout(clearNavState, isPublic ? 560 : 320);
    });

    const resetOnAbort = () => {
        activeSweep = null;
        if (
            document.documentElement.dataset.kcNav === 'leave' ||
            document.documentElement.dataset.kcNav === 'fade-leave'
        ) {
            clearNavState();
        }
    };

    router.on('cancel', resetOnAbort);
    router.on('error', resetOnAbort);
    router.on('finish', (event) => {
        if (!event.detail.visit.completed) {
            resetOnAbort();
        }
    });
}

const showInitialSplash = typeof document !== 'undefined' && shouldShowSplash();
if (showInitialSplash) {
    document.documentElement.dataset.nwSplash = 'active';
}

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#ACBD5E',
    },
    withApp: (app) => <AppErrorBoundary>{app}</AppErrorBoundary>,
});

if (typeof document !== 'undefined') {
    if (!isCrawlerOrAutomatedBrowser() && !prefersReducedMotion()) {
        document.documentElement.dataset.nwMotion = 'ready';
    }

    installGlobalFormExaggeration();

    const existingErrorRoot = document.getElementById('nw-error-root');
    const errorContainer = existingErrorRoot ?? document.createElement('div');
    if (!existingErrorRoot) {
        errorContainer.id = 'nw-error-root';
        errorContainer.setAttribute('data-nw-error-ui', 'true');
        document.body.appendChild(errorContainer);
    }
    createRoot(errorContainer).render(<LiveErrorOverlay />);

    const existingRoot = document.getElementById('nw-a11y-root');
    const a11yContainer = existingRoot ?? document.createElement('div');
    if (!existingRoot) {
        a11yContainer.id = 'nw-a11y-root';
        a11yContainer.setAttribute('data-nw-a11y-ui', 'true');
        document.body.appendChild(a11yContainer);
    }
    createRoot(a11yContainer).render(<AccessibilityWidget />);

    if (showInitialSplash) {
        const splashContainer = document.createElement('div');
        splashContainer.id = 'nw-splash-root';
        splashContainer.setAttribute('data-nw-a11y-ui', 'true');
        document.body.appendChild(splashContainer);

        const splashRoot = createRoot(splashContainer);
        let unmounted = false;
        const handleSplashDone = () => {
            if (unmounted) {
                return;
            }
            unmounted = true;
            delete document.documentElement.dataset.nwSplash;
            splashRoot.unmount();
            splashContainer.remove();
        };
        splashRoot.render(<SplashScreen onDone={handleSplashDone} />);
    }

    if (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        (window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
        window.addEventListener('load', () => {
            void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
                // Service worker is an optional offline/server-down enhancement.
            });
        });
    }
}

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
