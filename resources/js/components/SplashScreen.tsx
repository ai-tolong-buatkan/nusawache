import { useCallback, useEffect, useRef, useState } from 'react';

import i18n, { INITIAL_LOCALE, STORAGE_KEY, getLanguageMeta, normalizeLocale, type SupportedLocale } from '../i18n';

const WORDMARK_LETTERS = [
    { char: 'N', accent: false },
    { char: 'U', accent: false },
    { char: 'S', accent: false },
    { char: 'A', accent: false },
    { char: 'W', accent: true },
    { char: 'A', accent: true },
    { char: 'C', accent: true },
    { char: 'H', accent: true },
    { char: 'E', accent: true },
] as const;

const SPLASH_COPY: Record<SupportedLocale, { tagline: string; skip: string; skipMobile?: string }> = {
    id: { tagline: 'Kawal Dana, Oleh Nusantara', skip: 'Ketuk atau tekan Esc untuk lewati', skipMobile: 'Ketuk untuk lewati' },
    en: { tagline: 'Guard Funds, By Nusantara', skip: 'Click or press Esc to skip' },
    zh: { tagline: '守护资金，源自努桑塔拉', skip: '点击或按 Esc 跳过' },
    hi: { tagline: 'धन की रक्षा, नुसंतारा द्वारा', skip: 'छोड़ने के लिए क्लिक करें या Esc दबाएँ' },
    es: { tagline: 'Protege los fondos, por Nusantara', skip: 'Clic o Esc para omitir' },
    fr: { tagline: 'Protégez les fonds, par Nusantara', skip: 'Cliquer ou Échap pour passer' },
    ar: { tagline: 'حماية الأموال، من نوسانتارا', skip: 'انقر أو اضغط Esc للتخطي' },
    pt: { tagline: 'Proteja os fundos, por Nusantara', skip: 'Clique ou Esc para pular' },
};

const SESSION_KEY = 'nusawache-splash-seen';

function getInitialSplashLocale(): SupportedLocale {
    if (typeof window === 'undefined') {
        return 'id';
    }
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) {
            return normalizeLocale(stored);
        }
    } catch {
        // Ignore storage restrictions
    }
    return INITIAL_LOCALE;
}

function isMotionPausedInPrefs(): boolean {
    try {
        const raw = window.localStorage.getItem('nusawache-a11y-prefs');
        if (!raw) {
            return false;
        }
        const parsed = JSON.parse(raw) as { pauseMotion?: boolean };
        return Boolean(parsed.pauseMotion);
    } catch {
        return false;
    }
}

const BOT_UA_PATTERN =
    /bot|crawl|spider|slurp|mediapartners|adsbot|lighthouse|chrome-lighthouse|pagespeed|gtmetrix|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot/i;

export function isCrawlerOrAutomatedBrowser(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return true;
    }
    if (navigator.webdriver) {
        return true;
    }
    return BOT_UA_PATTERN.test(navigator.userAgent || '');
}

export function shouldShowSplash(): boolean {
    if (typeof window === 'undefined') {
        return false;
    }
    if (isCrawlerOrAutomatedBrowser()) {
        return false;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return false;
    }
    if (isMotionPausedInPrefs()) {
        return false;
    }

    const path = window.location.pathname;
    if (path === '/' || path === '') {
        try {
            window.sessionStorage.setItem(SESSION_KEY, '1');
        } catch {
            // Ignore storage restrictions
        }
        return true;
    }

    try {
        if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
            return false;
        }
        window.sessionStorage.setItem(SESSION_KEY, '1');
        return true;
    } catch {
        return false;
    }
}

interface SplashScreenProps {
    onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
    const [phase, setPhase] = useState<'enter' | 'exit'>('enter');
    const [locale, setLocale] = useState<SupportedLocale>(getInitialSplashLocale);
    const copy = SPLASH_COPY[locale] ?? SPLASH_COPY.id;
    const textDir = getLanguageMeta(locale).dir;
    const doneTimerRef = useRef<number | null>(null);
    const exitingRef = useRef(false);

    useEffect(() => {
        const handleLangChange = (lng: string) => setLocale(normalizeLocale(lng));
        i18n.on('languageChanged', handleLangChange);
        return () => {
            i18n.off('languageChanged', handleLangChange);
        };
    }, []);

    const triggerExit = useCallback(() => {
        if (exitingRef.current) {
            return;
        }
        exitingRef.current = true;
        setPhase('exit');
        if (doneTimerRef.current !== null) {
            window.clearTimeout(doneTimerRef.current);
        }
        doneTimerRef.current = window.setTimeout(() => {
            onDone();
        }, 840);
    }, [onDone]);

    useEffect(() => {
        const exitTimer = window.setTimeout(() => {
            triggerExit();
        }, 2200);

        return () => {
            window.clearTimeout(exitTimer);
            if (doneTimerRef.current !== null) {
                window.clearTimeout(doneTimerRef.current);
            }
        };
    }, [triggerExit]);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                triggerExit();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [triggerExit]);

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label={`Nusawache - ${copy.tagline}`}
            data-phase={phase}
            onClick={triggerExit}
            className={`nw-splash ${phase === 'exit' ? 'nw-splash-exit pointer-events-none' : 'cursor-pointer'}`}
        >
            <div className="relative flex flex-col items-center px-6 select-none">
                {/* 1. Pure Transparent Emblem Cutout (zero background box, zero rectangular shadow halo) */}
                <div className="nw-splash-mask mb-5">
                    <img
                        src="/images/brand/nusawache-emblem-512.png"
                        alt=""
                        aria-hidden="true"
                        width={224}
                        height={224}
                        data-nw-brand="true"
                        className={`nw-splash-mark w-44 h-44 sm:w-56 sm:h-56 object-contain ${
                            phase === 'exit' ? 'nw-splash-mark-exit' : ''
                        }`}
                    />
                </div>

                {/* 2. Balanced Wordmark Letter Stagger (forced LTR for Arabic RTL safety) */}
                <div
                    dir="ltr"
                    aria-hidden="true"
                    className="flex items-baseline justify-center font-display text-[28px] sm:text-[36px] font-extrabold leading-none tracking-[0.12em] uppercase"
                >
                    {WORDMARK_LETTERS.map((item, idx) => (
                        <span key={`${item.char}-${idx}`} className="nw-splash-letter-mask">
                            <span
                                className={`nw-splash-letter ${
                                    item.accent ? 'text-[#ACBD5E]' : 'text-[#FAF8F3]'
                                } ${phase === 'exit' ? 'nw-splash-letter-exit' : ''}`}
                                style={{
                                    animationDelay: phase === 'exit' ? `${idx * 35}ms` : `${200 + idx * 75}ms`,
                                }}
                            >
                                {item.char}
                            </span>
                        </span>
                    ))}
                </div>

                {/* 3. Precision Lime Hairline */}
                <div
                    aria-hidden="true"
                    className={`nw-splash-line mt-4 h-[2.5px] w-full max-w-[260px] rounded-full bg-[#ACBD5E]/88 ${
                        phase === 'exit' ? 'opacity-0 transition-opacity duration-200' : ''
                    }`}
                />

                {/* 4. Masked Tagline */}
                <div className="nw-splash-mask mt-3.5" dir={textDir}>
                    <p
                        className={`nw-splash-tagline font-body text-[14px] sm:text-[16px] font-medium tracking-[0.09em] uppercase text-[#E8DCC4]/92 text-center ${
                            phase === 'exit' ? 'nw-splash-tagline-exit' : ''
                        }`}
                    >
                        {copy.tagline}
                    </p>
                </div>
            </div>

            <span
                dir={textDir}
                aria-hidden="true"
                className={`absolute bottom-7 left-1/2 -translate-x-1/2 font-mono text-[11.5px] sm:text-[12px] tracking-[0.08em] uppercase text-[#E8DCC4]/68 whitespace-nowrap transition-opacity duration-200 ${
                    phase === 'exit' ? 'opacity-0' : 'opacity-100'
                }`}
            >
                {copy.skipMobile ? (
                    <>
                        <span className="sm:hidden">{copy.skipMobile}</span>
                        <span className="hidden sm:inline">{copy.skip}</span>
                    </>
                ) : (
                    copy.skip
                )}
            </span>
        </div>
    );
}
