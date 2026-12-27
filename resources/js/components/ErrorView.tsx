import type { IconProps } from '@phosphor-icons/react';
import { ArrowCounterClockwiseIcon as ArrowCounterClockwise } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { ArrowLeftIcon as ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft';
import { ArrowsClockwiseIcon as ArrowsClockwise } from '@phosphor-icons/react/dist/csr/ArrowsClockwise';
import { BrowserIcon as Browser } from '@phosphor-icons/react/dist/csr/Browser';
import { CaretDownIcon as CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { ChatCircleTextIcon as ChatCircleText } from '@phosphor-icons/react/dist/csr/ChatCircleText';
import { ChatTextIcon as ChatText } from '@phosphor-icons/react/dist/csr/ChatText';
import { CheckCircleIcon as CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle';
import { ClockIcon as Clock } from '@phosphor-icons/react/dist/csr/Clock';
import { CloudSlashIcon as CloudSlash } from '@phosphor-icons/react/dist/csr/CloudSlash';
import { CompassIcon as Compass } from '@phosphor-icons/react/dist/csr/Compass';
import { DatabaseIcon as Database } from '@phosphor-icons/react/dist/csr/Database';
import { FileArrowUpIcon as FileArrowUp } from '@phosphor-icons/react/dist/csr/FileArrowUp';
import { GaugeIcon as Gauge } from '@phosphor-icons/react/dist/csr/Gauge';
import { HandPalmIcon as HandPalm } from '@phosphor-icons/react/dist/csr/HandPalm';
import { HardDrivesIcon as HardDrives } from '@phosphor-icons/react/dist/csr/HardDrives';
import { HashIcon as Hash } from '@phosphor-icons/react/dist/csr/Hash';
import { HeartbeatIcon as Heartbeat } from '@phosphor-icons/react/dist/csr/Heartbeat';
import { HourglassMediumIcon as HourglassMedium } from '@phosphor-icons/react/dist/csr/HourglassMedium';
import { HouseIcon as House } from '@phosphor-icons/react/dist/csr/House';
import { LinkSimpleIcon as LinkSimple } from '@phosphor-icons/react/dist/csr/LinkSimple';
import { ListIcon as List } from '@phosphor-icons/react/dist/csr/List';
import { LockKeyIcon as LockKey } from '@phosphor-icons/react/dist/csr/LockKey';
import { NotePencilIcon as NotePencil } from '@phosphor-icons/react/dist/csr/NotePencil';
import { PlugsConnectedIcon as PlugsConnected } from '@phosphor-icons/react/dist/csr/PlugsConnected';
import { ProhibitIcon as Prohibit } from '@phosphor-icons/react/dist/csr/Prohibit';
import { QuestionIcon as Question } from '@phosphor-icons/react/dist/csr/Question';
import { SignInIcon as SignIn } from '@phosphor-icons/react/dist/csr/SignIn';
import { SquaresFourIcon as SquaresFour } from '@phosphor-icons/react/dist/csr/SquaresFour';
import { StackIcon as Stack } from '@phosphor-icons/react/dist/csr/Stack';
import { TerminalWindowIcon as TerminalWindow } from '@phosphor-icons/react/dist/csr/TerminalWindow';
import { TimerIcon as Timer } from '@phosphor-icons/react/dist/csr/Timer';
import { WarningOctagonIcon as WarningOctagon } from '@phosphor-icons/react/dist/csr/WarningOctagon';
import { WifiHighIcon as WifiHigh } from '@phosphor-icons/react/dist/csr/WifiHigh';
import { WifiSlashIcon as WifiSlash } from '@phosphor-icons/react/dist/csr/WifiSlash';
import { WrenchIcon as Wrench } from '@phosphor-icons/react/dist/csr/Wrench';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import { XCircleIcon as XCircle } from '@phosphor-icons/react/dist/csr/XCircle';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';

import { getLanguageMeta, INITIAL_LOCALE, normalizeLocale, type SupportedLocale } from '../i18n';
import { getErrorCopy, type ErrorKind } from '../i18n/errorCopy';
import { probeSystemStatus, type SystemProbeResult } from '../lib/systemHealth';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NusawacheLogo } from './NusawacheLogo';

export interface ErrorViewProps {
    kind: ErrorKind;
    statusCode?: number | null;
    detailMessage?: string | null;
    path?: string;
    signedIn?: boolean;
    retryAfterSeconds?: number | null;
    onDismiss?: () => void;
    onRetry?: () => void;
    isOverlay?: boolean;
}

const AUTO_MONITOR_KINDS = new Set<ErrorKind>(['500', '502', '503', '504', 'offline', 'server_down', 'timeout']);
const AUTO_RELOAD_KINDS = new Set<ErrorKind>(['502', '503', '504', 'offline', 'server_down', 'timeout']);
const BACKOFF_DELAYS = [3, 5, 8, 15, 30] as const;

const ICON_BY_KIND: Record<ErrorKind, ComponentType<IconProps>> = {
    '400': WarningOctagon,
    '401': LockKey,
    '403': Prohibit,
    '404': Compass,
    '405': HandPalm,
    '408': Timer,
    '413': FileArrowUp,
    '419': HourglassMedium,
    '422': NotePencil,
    '429': Gauge,
    '500': WarningOctagon,
    '502': PlugsConnected,
    '503': Wrench,
    '504': Timer,
    offline: WifiSlash,
    server_down: CloudSlash,
    timeout: Timer,
    client_crash: Browser,
};

function sanitizeMessage(msg?: string | null): string | null {
    if (!msg) return null;
    const trimmed = msg.trim();
    if (!trimmed) return null;
    const generic = new Set([
        'Not Found',
        'Forbidden',
        'Unauthorized',
        'Method Not Allowed',
        'Too Many Requests',
        'Server Error',
        'Internal Server Error',
        'Service Unavailable',
        'Bad Gateway',
        'Gateway Timeout',
        'Page Expired',
        'Bad Request',
    ]);
    if (generic.has(trimmed)) return null;
    return trimmed.slice(0, 260);
}

function getToneClasses(
    effectiveKind: ErrorKind,
    recovered: boolean,
): { code: string; emblem: string; emblemIcon: string } {
    if (recovered) {
        return {
            code: 'text-[#15473E]',
            emblem: 'bg-[#E1F0ED] border border-[#1E5C50]/30',
            emblemIcon: 'text-[#15473E]',
        };
    }
    if (
        effectiveKind === '500' ||
        effectiveKind === '502' ||
        effectiveKind === '503' ||
        effectiveKind === '504' ||
        effectiveKind === 'server_down' ||
        effectiveKind === 'client_crash' ||
        effectiveKind === '403'
    ) {
        return {
            code: 'text-[#1F3D2B]',
            emblem: 'bg-[#F7E4E2] border border-[#9B2C26]/28',
            emblemIcon: 'text-[#7A1F1A]',
        };
    }
    return {
        code: 'text-[#1F3D2B]',
        emblem: 'bg-[#F7EEDB] border border-[#855718]/28',
        emblemIcon: 'text-[#613E0E]',
    };
}

function StateGlyph({ state }: { state: 'ok' | 'err' | 'warn' | 'unknown' }) {
    if (state === 'ok') {
        return <CheckCircle weight="duotone" size={16} aria-hidden="true" className="shrink-0 text-[#15473E]" />;
    }
    if (state === 'err') {
        return <XCircle weight="duotone" size={16} aria-hidden="true" className="shrink-0 text-[#7A1F1A]" />;
    }
    if (state === 'warn') {
        return <HourglassMedium weight="duotone" size={16} aria-hidden="true" className="shrink-0 text-[#613E0E]" />;
    }
    return <Question weight="duotone" size={16} aria-hidden="true" className="shrink-0 text-[#613E0E]" />;
}

const NAV_LINKS: { key: 'home' | 'features' | 'about' | 'blog' | 'contact'; href: string }[] = [
    { key: 'home', href: '/' },
    { key: 'features', href: '/features' },
    { key: 'about', href: '/about' },
    { key: 'blog', href: '/blog' },
    { key: 'contact', href: '/contact' },
];

export function ErrorView({
    kind,
    statusCode,
    detailMessage,
    path,
    signedIn = false,
    retryAfterSeconds = null,
    onDismiss,
    onRetry,
    isOverlay = false,
}: ErrorViewProps) {
    const { i18n, t } = useTranslation();
    const initialLocale = normalizeLocale(i18n.language || INITIAL_LOCALE);
    const [locale, setLocale] = useState<SupportedLocale>(initialLocale);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        setLocale(normalizeLocale(i18n.language));
    }, [i18n.language]);

    const copy = getErrorCopy(locale);
    const dir = getLanguageMeta(locale).dir;

    const [probe, setProbe] = useState<SystemProbeResult | null>(null);
    const [checking, setChecking] = useState(false);
    const [recheckLeft, setRecheckLeft] = useState<number | null>(null);
    const [retryWait, setRetryWait] = useState<number>(retryAfterSeconds ?? 0);
    const [autoReload, setAutoReload] = useState(AUTO_RELOAD_KINDS.has(kind));
    const [recovered, setRecovered] = useState(false);

    const attemptRef = useRef(0);
    const probingRef = useRef(false);
    const countdownTimerRef = useRef<number | null>(null);
    const reloadTimerRef = useRef<number | null>(null);

    const shouldMonitor = AUTO_MONITOR_KINDS.has(kind);
    const currentPath = path || (typeof window !== 'undefined' ? window.location.pathname : '/');
    const cleanDetail = sanitizeMessage(detailMessage);

    const clearTimers = useCallback(() => {
        if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
        }
        if (reloadTimerRef.current !== null) {
            window.clearTimeout(reloadTimerRef.current);
            reloadTimerRef.current = null;
        }
    }, []);

    const handleRetryAction = useCallback(() => {
        if (onRetry) {
            onRetry();
            return;
        }
        if (typeof window !== 'undefined') {
            window.location.reload();
        }
    }, [onRetry]);

    const runProbe = useCallback(
        async (manual = false) => {
            if (typeof window === 'undefined' || probingRef.current) return;
            probingRef.current = true;
            setChecking(true);
            if (manual) {
                attemptRef.current = 0;
            }
            if (countdownTimerRef.current !== null) {
                window.clearInterval(countdownTimerRef.current);
                countdownTimerRef.current = null;
            }
            setRecheckLeft(null);

            const result = await probeSystemStatus(3500);
            setProbe(result);
            setChecking(false);
            probingRef.current = false;

            if (shouldMonitor) {
                if (result.healthy) {
                    setRecovered(true);
                    if (autoReload && AUTO_RELOAD_KINDS.has(kind)) {
                        reloadTimerRef.current = window.setTimeout(() => {
                            handleRetryAction();
                        }, 1000);
                    }
                    return;
                }
                setRecovered(false);
                const delay = BACKOFF_DELAYS[Math.min(attemptRef.current, BACKOFF_DELAYS.length - 1)];
                attemptRef.current += 1;
                setRecheckLeft(delay);
                countdownTimerRef.current = window.setInterval(() => {
                    setRecheckLeft((prev) => {
                        if (prev === null) return null;
                        if (prev <= 1) {
                            if (countdownTimerRef.current !== null) {
                                window.clearInterval(countdownTimerRef.current);
                                countdownTimerRef.current = null;
                            }
                            void runProbe(false);
                            return null;
                        }
                        return prev - 1;
                    });
                }, 1000);
            }
        },
        [autoReload, handleRetryAction, kind, shouldMonitor],
    );

    useEffect(() => {
        void runProbe(false);
        const onOnline = () => void runProbe(true);
        const onOffline = () => void runProbe(true);
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        return () => {
            clearTimers();
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
        };
    }, [clearTimers, runProbe]);

    useEffect(() => {
        if (!retryAfterSeconds || retryAfterSeconds <= 0) {
            setRetryWait(0);
            return;
        }
        setRetryWait(retryAfterSeconds);
        const interval = window.setInterval(() => {
            setRetryWait((prev) => {
                if (prev <= 1) {
                    window.clearInterval(interval);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => window.clearInterval(interval);
    }, [retryAfterSeconds]);

    let effectiveKind: ErrorKind = kind;
    if (shouldMonitor && probe && !recovered) {
        if (!probe.online) {
            effectiveKind = 'offline';
        } else if (!probe.serverReachable) {
            effectiveKind = 'server_down';
        } else if (probe.databaseState === 'error') {
            effectiveKind = '503';
        }
    }

    const entry = copy.entries[effectiveKind] ?? copy.entries['500'];
    const dbDown = !recovered && probe?.serverReachable === true && probe.databaseState === 'error' && shouldMonitor;

    const titleText = recovered ? copy.recoveredTitle : dbDown ? copy.dbDownTitle : entry.title;
    const bodyText = recovered
        ? copy.recoveredBody
        : dbDown
          ? copy.dbDownBody
          : effectiveKind === '403' && cleanDetail
            ? cleanDetail
            : entry.body;

    const bigCode = recovered
        ? '200'
        : effectiveKind === 'offline'
          ? 'OFFLINE'
          : effectiveKind === 'server_down'
            ? 'DOWN'
            : effectiveKind === 'timeout'
              ? 'TIMEOUT'
              : effectiveKind === 'client_crash'
                ? 'ERR'
                : String(statusCode ?? effectiveKind);

    const tone = getToneClasses(effectiveKind, recovered);
    const HeroIcon = recovered ? CheckCircle : ICON_BY_KIND[effectiveKind];

    useEffect(() => {
        if (!isOverlay && typeof document !== 'undefined') {
            document.title = `${bigCode} · ${titleText} · Nusawache`;
        }
    }, [bigCode, isOverlay, titleText]);

    useEffect(() => {
        if (!isOverlay || !onDismiss || typeof window === 'undefined') return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onDismiss();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOverlay, onDismiss]);

    useEffect(() => {
        if (!mobileOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setMobileOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [mobileOpen]);

    const handleGoBack = () => {
        if (onDismiss) {
            onDismiss();
            return;
        }
        if (typeof window !== 'undefined' && window.history.length > 1) {
            window.history.back();
        } else if (typeof window !== 'undefined') {
            window.location.href = '/';
        }
    };

    const onlineState: 'ok' | 'err' | 'warn' = probe
        ? probe.online
            ? 'ok'
            : 'err'
        : typeof navigator !== 'undefined' && !navigator.onLine
          ? 'err'
          : 'warn';
    const onlineLabel =
        onlineState === 'ok' ? copy.connected : onlineState === 'err' ? copy.disconnected : copy.checking;
    const onlineTone =
        onlineState === 'ok' ? 'text-[#15473E]' : onlineState === 'err' ? 'text-[#7A1F1A]' : 'text-[#613E0E]';

    const srvState: 'ok' | 'err' | 'warn' = checking || !probe ? 'warn' : probe.serverReachable ? 'ok' : 'err';
    const srvLabel =
        srvState === 'warn'
            ? copy.checking
            : probe?.serverReachable
              ? `${copy.active}${probe.latencyMs !== null ? ` · ${probe.latencyMs} ms` : ''}`
              : copy.unreachable;
    const srvTone = srvState === 'ok' ? 'text-[#15473E]' : srvState === 'err' ? 'text-[#7A1F1A]' : 'text-[#613E0E]';

    const dbState: 'ok' | 'err' | 'warn' | 'unknown' = checking
        ? 'warn'
        : probe?.databaseState === 'ok'
          ? 'ok'
          : probe?.databaseState === 'error'
            ? 'err'
            : 'unknown';
    const dbLabel =
        dbState === 'warn'
            ? copy.checking
            : dbState === 'ok'
              ? copy.connected
              : dbState === 'err'
                ? copy.disconnected
                : copy.unknown;
    const dbTone = dbState === 'ok' ? 'text-[#15473E]' : dbState === 'err' ? 'text-[#7A1F1A]' : 'text-[#613E0E]';

    const showReloadPrimary =
        recovered ||
        effectiveKind === 'offline' ||
        effectiveKind === 'server_down' ||
        effectiveKind === 'timeout' ||
        effectiveKind === 'client_crash' ||
        effectiveKind === '408' ||
        effectiveKind === '419' ||
        effectiveKind === '429' ||
        effectiveKind === '500' ||
        effectiveKind === '502' ||
        effectiveKind === '503' ||
        effectiveKind === '504';

    const NetIcon = onlineState === 'err' ? WifiSlash : WifiHigh;
    const SrvIcon = srvState === 'err' ? CloudSlash : HardDrives;

    return (
        <div
            dir={dir}
            role={isOverlay ? 'dialog' : undefined}
            aria-modal={isOverlay ? 'true' : undefined}
            aria-labelledby={isOverlay ? 'nw-error-heading' : undefined}
            className={`${isOverlay ? 'fixed inset-0 z-[100] overflow-y-auto' : 'min-h-dvh'} bg-[#FAF8F3] text-[#1F3D2B] font-body`}
        >
            <header
                className={`fixed top-0 inset-x-0 h-[70px] bg-[#FAF8F3] border-b border-[#1F3D2B]/25 ${isOverlay ? 'z-[110]' : 'z-50'}`}
            >
                <div className="credix-container h-full flex items-center justify-between gap-4">
                    <a href="/" className="shrink-0">
                        <NusawacheLogo variant="adaptive" />
                    </a>

                    <nav aria-label={t('nav.mainAria')} className="hidden lg:flex items-center gap-[8px]">
                        {NAV_LINKS.map((item) => (
                            <a
                                key={item.href}
                                href={item.href}
                                className="px-3.5 py-[8px] font-body text-[15px] leading-[1.2] tracking-[0.02em] font-normal text-[#1F3D2B]/78 hover:text-[#1F3D2B] transition-colors duration-250 whitespace-nowrap"
                            >
                                {t(`nav.${item.key}`)}
                            </a>
                        ))}
                    </nav>

                    <div className="flex items-center gap-2.5 shrink-0">
                        <div className="hidden lg:block">
                            <LanguageSwitcher variant="nav-solid" />
                        </div>

                        {signedIn ? (
                            <div className="hidden lg:block">
                                <a href="/dashboard" className="credix-btn">
                                    {t('common.openDashboard')}
                                </a>
                            </div>
                        ) : (
                            <a
                                href="/login"
                                className="hidden sm:inline-flex px-3 py-1.5 font-body text-[14.5px] font-medium text-[#1F3D2B]/85 hover:text-[#4A551F] whitespace-nowrap transition-colors"
                            >
                                {t('common.login')}
                            </a>
                        )}

                        <button
                            type="button"
                            aria-label={t('nav.toggleMenu')}
                            aria-expanded={mobileOpen}
                            onClick={() => setMobileOpen((prev) => !prev)}
                            className={`lg:hidden w-[44px] h-[44px] rounded-[8px] border-2 inline-flex items-center justify-center text-[#1F3D2B] ${
                                mobileOpen ? 'border-[#1F3D2B]' : 'border-transparent'
                            }`}
                        >
                            {mobileOpen ? (
                                <X weight="bold" size={22} aria-hidden="true" />
                            ) : (
                                <List weight="bold" size={22} aria-hidden="true" />
                            )}
                        </button>
                    </div>
                </div>

                {mobileOpen && (
                    <div className="lg:hidden fixed top-[70px] inset-x-0 bg-[#FAF8F3] border-b border-[#1F3D2B]/20 p-[27px] flex flex-col items-center gap-[20px] shadow-lg max-h-[calc(100dvh-70px)] overflow-y-auto">
                        <nav aria-label={t('nav.mobileAria')} className="w-full flex flex-col items-center gap-[18px]">
                            {NAV_LINKS.map((item) => (
                                <a
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className="font-body text-[16px] font-normal text-[#1F3D2B]/85 hover:text-[#1F3D2B]"
                                >
                                    {t(`nav.${item.key}`)}
                                </a>
                            ))}
                            {!signedIn && (
                                <a
                                    href="/login"
                                    onClick={() => setMobileOpen(false)}
                                    className="font-body text-[16px] font-normal text-[#1F3D2B]/85 hover:text-[#1F3D2B]"
                                >
                                    {t('common.login')}
                                </a>
                            )}
                        </nav>
                        <LanguageSwitcher variant="mobile" onSelect={() => setMobileOpen(false)} />
                        {signedIn && (
                            <div className="pt-1 w-full flex justify-center">
                                <a
                                    href="/dashboard"
                                    onClick={() => setMobileOpen(false)}
                                    className="credix-btn w-full max-w-[220px] justify-center"
                                >
                                    {t('common.openDashboard')}
                                </a>
                            </div>
                        )}
                    </div>
                )}
            </header>

            <div className="mx-auto flex min-h-dvh max-w-[1080px] flex-col px-5 pt-[92px] pb-24 sm:px-8 sm:pt-[98px] lg:pb-8">
                <main className="grid flex-1 grid-cols-1 items-center gap-7 py-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:py-12">
                    <section aria-labelledby="nw-error-heading" className="min-w-0">
                        <div className="mb-5 flex items-center gap-4">
                            <div
                                aria-hidden="true"
                                className={`inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] sm:h-[72px] sm:w-[72px] ${tone.emblem}`}
                            >
                                <HeroIcon weight="duotone" size={36} className={tone.emblemIcon} />
                            </div>
                            <div className="min-w-0">
                                <p
                                    className={`text-start font-numeric text-[clamp(44px,7.5vw,78px)] font-extrabold leading-[0.95] tracking-[-0.04em] tabular-nums ${tone.code}`}
                                >
                                    <span dir="ltr" className="inline-block">
                                        {bigCode}
                                    </span>
                                </p>
                            </div>
                        </div>

                        <h1
                            id="nw-error-heading"
                            className="mb-3 font-display text-[clamp(24px,3.6vw,36px)] font-bold leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]"
                        >
                            {titleText}
                        </h1>

                        <p className="mb-7 max-w-[54ch] text-[15px] leading-[1.65] text-[#355240] sm:text-[16px]">
                            {bodyText}
                        </p>

                        <div className="flex flex-wrap items-center gap-3">
                            {showReloadPrimary ? (
                                <button
                                    type="button"
                                    onClick={handleRetryAction}
                                    disabled={retryWait > 0}
                                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1F3D2B] bg-[#1F3D2B] px-6 text-[15px] font-semibold text-[#FAF8F3] transition-colors hover:bg-[#13261B] disabled:opacity-65"
                                >
                                    <ArrowsClockwise weight="bold" size={18} aria-hidden="true" />
                                    <span>
                                        {retryWait > 0
                                            ? copy.waitRetry.replace('{{seconds}}', String(retryWait))
                                            : effectiveKind === 'server_down' || effectiveKind === 'offline'
                                              ? copy.reconnectNow
                                              : copy.reloadPage}
                                    </span>
                                </button>
                            ) : effectiveKind === '401' ? (
                                <a
                                    href="/login"
                                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1F3D2B] bg-[#1F3D2B] px-6 text-[15px] font-semibold text-[#FAF8F3] transition-colors hover:bg-[#13261B]"
                                >
                                    <SignIn weight="duotone" size={19} aria-hidden="true" />
                                    <span>{copy.signIn}</span>
                                </a>
                            ) : (
                                <a
                                    href={signedIn ? '/dashboard' : '/'}
                                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1F3D2B] bg-[#1F3D2B] px-6 text-[15px] font-semibold text-[#FAF8F3] transition-colors hover:bg-[#13261B]"
                                >
                                    {signedIn ? (
                                        <SquaresFour weight="duotone" size={19} aria-hidden="true" />
                                    ) : (
                                        <House weight="duotone" size={19} aria-hidden="true" />
                                    )}
                                    <span>{signedIn ? copy.openDashboard : copy.backHome}</span>
                                </a>
                            )}

                            {onDismiss ? (
                                <button
                                    type="button"
                                    onClick={onDismiss}
                                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1F3D2B]/24 bg-[#E8DCC4] px-5 text-[15px] font-semibold text-[#1F3D2B] transition-colors hover:bg-[#DFD1B4]"
                                >
                                    <Browser weight="duotone" size={18} aria-hidden="true" />
                                    <span>{copy.viewPreviousOffline}</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleGoBack}
                                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1F3D2B]/24 bg-[#E8DCC4] px-5 text-[15px] font-semibold text-[#1F3D2B] transition-colors hover:bg-[#DFD1B4]"
                                >
                                    <ArrowLeft weight="bold" size={17} aria-hidden="true" className="rtl:rotate-180" />
                                    <span>{copy.goBack}</span>
                                </button>
                            )}
                        </div>

                        <nav
                            aria-label={copy.quickNavAria}
                            className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px]"
                        >
                            <a
                                href="/"
                                className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-[#1F3D2B] underline decoration-[#1F3D2B]/40 underline-offset-4 hover:decoration-[#1F3D2B]"
                            >
                                <House weight="duotone" size={16} aria-hidden="true" className="text-[#4A551F]" />
                                <span>{copy.backHome}</span>
                            </a>
                            <a
                                href="/features"
                                className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-[#1F3D2B] underline decoration-[#1F3D2B]/40 underline-offset-4 hover:decoration-[#1F3D2B]"
                            >
                                <Stack weight="duotone" size={16} aria-hidden="true" className="text-[#4A551F]" />
                                <span>{copy.featuresLink}</span>
                            </a>
                            <a
                                href="/contact"
                                className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-[#1F3D2B] underline decoration-[#1F3D2B]/40 underline-offset-4 hover:decoration-[#1F3D2B]"
                            >
                                <ChatCircleText
                                    weight="duotone"
                                    size={16}
                                    aria-hidden="true"
                                    className="text-[#4A551F]"
                                />
                                <span>{copy.contactLink}</span>
                            </a>
                        </nav>
                    </section>

                    <aside
                        aria-labelledby="nw-diag-heading"
                        aria-live="polite"
                        className="min-w-0 rounded-[22px] border border-[#1F3D2B]/14 bg-[#F3ECDE] p-5 sm:p-6"
                    >
                        <div className="mb-3 flex items-center gap-2.5">
                            <span
                                aria-hidden="true"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[#1F3D2B]/12 bg-white text-[#1F3D2B]"
                            >
                                <Heartbeat weight="duotone" size={18} />
                            </span>
                            <h2 id="nw-diag-heading" className="font-display text-[15px] font-bold text-[#1F3D2B]">
                                {copy.diagTitle}
                            </h2>
                        </div>

                        <dl className="divide-y divide-[#1F3D2B]/12 text-[14px]">
                            <div className="flex items-center justify-between gap-3 py-3">
                                <dt className="flex min-w-0 items-center gap-2.5 text-[#355240]">
                                    <span
                                        aria-hidden="true"
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#1F3D2B]/10 bg-white text-[#1F3D2B]"
                                    >
                                        <NetIcon weight="duotone" size={17} />
                                    </span>
                                    <span className="truncate">{copy.netLabel}</span>
                                </dt>
                                <dd
                                    className={`inline-flex shrink-0 items-center gap-1.5 text-end font-bold tabular-nums ${onlineTone}`}
                                >
                                    <StateGlyph state={onlineState} />
                                    <span>{onlineLabel}</span>
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-3">
                                <dt className="flex min-w-0 items-center gap-2.5 text-[#355240]">
                                    <span
                                        aria-hidden="true"
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#1F3D2B]/10 bg-white text-[#1F3D2B]"
                                    >
                                        <SrvIcon weight="duotone" size={17} />
                                    </span>
                                    <span className="truncate">{copy.srvLabel}</span>
                                </dt>
                                <dd
                                    dir="auto"
                                    className={`inline-flex shrink-0 items-center gap-1.5 text-end font-bold tabular-nums ${srvTone}`}
                                >
                                    <StateGlyph state={srvState} />
                                    <span>{srvLabel}</span>
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-3">
                                <dt className="flex min-w-0 items-center gap-2.5 text-[#355240]">
                                    <span
                                        aria-hidden="true"
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#1F3D2B]/10 bg-white text-[#1F3D2B]"
                                    >
                                        <Database weight="duotone" size={17} />
                                    </span>
                                    <span className="truncate">{copy.dbLabel}</span>
                                </dt>
                                <dd
                                    className={`inline-flex shrink-0 items-center gap-1.5 text-end font-bold tabular-nums ${dbTone}`}
                                >
                                    <StateGlyph state={dbState} />
                                    <span>{dbLabel}</span>
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-3">
                                <dt className="flex min-w-0 items-center gap-2.5 text-[#355240]">
                                    <span
                                        aria-hidden="true"
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#1F3D2B]/10 bg-white text-[#1F3D2B]"
                                    >
                                        <Clock weight="duotone" size={17} />
                                    </span>
                                    <span className="truncate">{copy.timeLabel}</span>
                                </dt>
                                <dd dir="ltr" className="shrink-0 text-end font-semibold tabular-nums text-[#1F3D2B]">
                                    {probe?.checkedAt ?? '-'}
                                </dd>
                            </div>
                        </dl>

                        {shouldMonitor && !recovered && recheckLeft !== null && (
                            <p className="mt-3 flex items-center gap-2 text-[13px] font-medium tabular-nums text-[#355240]">
                                <Timer
                                    weight="duotone"
                                    size={16}
                                    aria-hidden="true"
                                    className="shrink-0 text-[#4A551F]"
                                />
                                <span>{copy.recheckIn.replace('{{seconds}}', String(recheckLeft))}</span>
                            </p>
                        )}

                        <button
                            type="button"
                            disabled={checking}
                            onClick={() => void runProbe(true)}
                            className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-[#1F3D2B]/24 bg-white px-4 text-[14px] font-semibold text-[#1F3D2B] transition-colors hover:bg-[#E8DCC4] disabled:opacity-65"
                        >
                            <ArrowsClockwise weight="bold" size={17} aria-hidden="true" />
                            <span>{checking ? copy.checking : copy.checkNow}</span>
                        </button>

                        {shouldMonitor && AUTO_RELOAD_KINDS.has(kind) && (
                            <label className="mt-3 flex min-h-[44px] items-center gap-2.5 text-[13px] text-[#355240]">
                                <input
                                    type="checkbox"
                                    checked={autoReload}
                                    onChange={(e) => setAutoReload(e.target.checked)}
                                    className="h-4 w-4 shrink-0 rounded border-[#1F3D2B]/40 accent-[#4A551F]"
                                />
                                <ArrowCounterClockwise
                                    weight="duotone"
                                    size={16}
                                    aria-hidden="true"
                                    className="shrink-0 text-[#4A551F]"
                                />
                                <span>{copy.autoReloadLabel}</span>
                            </label>
                        )}

                        <details className="group mt-3 text-[13px] text-[#355240]">
                            <summary className="flex min-h-[44px] list-none items-center justify-between gap-2 font-semibold text-[#1F3D2B] [&::-webkit-details-marker]:hidden">
                                <span className="inline-flex items-center gap-2">
                                    <TerminalWindow
                                        weight="duotone"
                                        size={17}
                                        aria-hidden="true"
                                        className="text-[#4A551F]"
                                    />
                                    <span>{copy.detailsSummary}</span>
                                </span>
                                <CaretDown
                                    weight="bold"
                                    size={14}
                                    aria-hidden="true"
                                    className="transition-transform group-open:rotate-180"
                                />
                            </summary>
                            <div className="mt-1 space-y-2 rounded-[12px] border border-[#1F3D2B]/14 bg-white p-3.5 text-start leading-[1.5] break-words">
                                <p className="flex items-center gap-2">
                                    <Hash
                                        weight="duotone"
                                        size={15}
                                        aria-hidden="true"
                                        className="shrink-0 text-[#4A551F]"
                                    />
                                    <span className="font-semibold text-[#1F3D2B]">{copy.statusLabel}:</span>{' '}
                                    <span dir="ltr" className="inline-block font-numeric">
                                        {bigCode}
                                    </span>
                                </p>
                                <p className="flex items-start gap-2">
                                    <LinkSimple
                                        weight="duotone"
                                        size={15}
                                        aria-hidden="true"
                                        className="mt-0.5 shrink-0 text-[#4A551F]"
                                    />
                                    <span className="min-w-0">
                                        <span className="font-semibold text-[#1F3D2B]">{copy.pathLabel}:</span>{' '}
                                        <code dir="ltr" className="inline-block font-numeric">
                                            {currentPath}
                                        </code>
                                    </span>
                                </p>
                                {cleanDetail && (
                                    <p className="flex items-start gap-2">
                                        <ChatText
                                            weight="duotone"
                                            size={15}
                                            aria-hidden="true"
                                            className="mt-0.5 shrink-0 text-[#4A551F]"
                                        />
                                        <span className="min-w-0">
                                            <span className="font-semibold text-[#1F3D2B]">{copy.detailLabel}:</span>{' '}
                                            {cleanDetail}
                                        </span>
                                    </p>
                                )}
                            </div>
                        </details>
                    </aside>
                </main>
            </div>
        </div>
    );
}
