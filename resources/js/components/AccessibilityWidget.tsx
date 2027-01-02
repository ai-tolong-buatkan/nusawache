import { router } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SUPPORTED_LANGUAGES, normalizeLocale, type SupportedLocale } from '../i18n';
import {
    STUDIO_VOICES,
    VOICE_SAMPLE_TEXT,
    clearSpeechHighlight,
    collectMainReadableQueue,
    extractReadableText,
    fetchTtsAudioBlob,
    getSpeechLangTag,
    getVoiceProfile,
    isSpeechSupported,
    pickVoiceForLang,
    setSpeechHighlight,
    splitIntoChunks,
    type SpeechQueueItem,
    type StudioVoiceId,
    type TtsFailureReason,
} from '../lib/speechReader';

type ColorMode = 'default' | 'high-contrast' | 'grayscale' | 'warm';
type SpeechState = 'idle' | 'speaking' | 'paused';
type SpeechEngine = 'idle' | 'studio' | 'browser';
type VoiceLangPref = 'auto' | SupportedLocale;

const SPEECH_RATES = [0.85, 1, 1.2, 1.4] as const;

interface A11yPrefs {
    textScale: number;
    dyslexiaFont: boolean;
    textSpacing: boolean;
    alignLeft: boolean;
    colorMode: ColorMode;
    highlightLinks: boolean;
    largeCursor: boolean;
    readingGuide: boolean;
    readingMask: boolean;
    pauseMotion: boolean;
    hideImages: boolean;
    speechRate: number;
    voiceId: StudioVoiceId;
    voiceLang: VoiceLangPref;
}

const STORAGE_KEY = 'nusawache-a11y-prefs';
const STORAGE_POS_KEY = 'nusawache-a11y-pos';
const A11Y_BTN_SIZE = 48;
const A11Y_EDGE_MARGIN = 12;
const TEXT_STEPS = [90, 100, 112, 125, 140, 155] as const;

interface TriggerPos {
    x: number;
    y: number;
}

function clampTriggerPos(pos: TriggerPos): TriggerPos {
    if (typeof window === 'undefined') {
        return pos;
    }
    const maxX = Math.max(A11Y_EDGE_MARGIN, window.innerWidth - A11Y_BTN_SIZE - A11Y_EDGE_MARGIN);
    const bottomReserve = document.querySelector('[data-nw-bottom-nav]') ? 74 : A11Y_EDGE_MARGIN;
    const maxY = Math.max(A11Y_EDGE_MARGIN, window.innerHeight - A11Y_BTN_SIZE - bottomReserve);
    return {
        x: Math.round(Math.min(maxX, Math.max(A11Y_EDGE_MARGIN, pos.x))),
        y: Math.round(Math.min(maxY, Math.max(A11Y_EDGE_MARGIN, pos.y))),
    };
}

function readStoredTriggerPos(): TriggerPos | null {
    if (typeof window === 'undefined') {
        return null;
    }
    try {
        const raw = window.localStorage.getItem(STORAGE_POS_KEY);
        if (!raw) {
            return null;
        }
        const parsed = JSON.parse(raw) as Partial<TriggerPos>;
        if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') {
            return null;
        }
        if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) {
            return null;
        }
        return clampTriggerPos({ x: parsed.x, y: parsed.y });
    } catch {
        return null;
    }
}

const DEFAULT_PREFS: A11yPrefs = {
    textScale: 100,
    dyslexiaFont: false,
    textSpacing: false,
    alignLeft: false,
    colorMode: 'default',
    highlightLinks: false,
    largeCursor: false,
    readingGuide: false,
    readingMask: false,
    pauseMotion: false,
    hideImages: false,
    speechRate: 1,
    voiceId: 'Kore',
    voiceLang: 'auto',
};

const TEXT_TARGET_SELECTOR =
    '#app h1, #app h2, #app h3, #app h4, #app h5, #app h6, #app p, #app li, #app a, #app button, #app label, #app input, #app textarea, #app select, #app td, #app th, #app span, #app blockquote, #app figcaption';

function readStoredPrefs(): A11yPrefs {
    if (typeof window === 'undefined') {
        return DEFAULT_PREFS;
    }

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return DEFAULT_PREFS;
        }
        const parsed = JSON.parse(raw) as Partial<A11yPrefs>;
        const validScale = TEXT_STEPS.includes(parsed.textScale as (typeof TEXT_STEPS)[number])
            ? (parsed.textScale as number)
            : 100;
        const validColor: ColorMode =
            parsed.colorMode === 'high-contrast' || parsed.colorMode === 'grayscale' || parsed.colorMode === 'warm'
                ? parsed.colorMode
                : 'default';
        const validRate = SPEECH_RATES.includes(parsed.speechRate as (typeof SPEECH_RATES)[number])
            ? (parsed.speechRate as number)
            : 1;
        const validVoice: StudioVoiceId =
            parsed.voiceId === 'Kore' ||
            parsed.voiceId === 'Aoede' ||
            parsed.voiceId === 'Charon' ||
            parsed.voiceId === 'Puck'
                ? parsed.voiceId
                : 'Kore';
        const validVoiceLang: VoiceLangPref =
            parsed.voiceLang === 'auto' || SUPPORTED_LANGUAGES.some((l) => l.code === parsed.voiceLang)
                ? (parsed.voiceLang as VoiceLangPref)
                : 'auto';

        return {
            textScale: validScale,
            dyslexiaFont: Boolean(parsed.dyslexiaFont),
            textSpacing: Boolean(parsed.textSpacing),
            alignLeft: Boolean(parsed.alignLeft),
            colorMode: validColor,
            highlightLinks: Boolean(parsed.highlightLinks),
            largeCursor: Boolean(parsed.largeCursor),
            readingGuide: Boolean(parsed.readingGuide),
            readingMask: Boolean(parsed.readingMask),
            pauseMotion: Boolean(parsed.pauseMotion),
            hideImages: Boolean(parsed.hideImages),
            speechRate: validRate,
            voiceId: validVoice,
            voiceLang: validVoiceLang,
        };
    } catch {
        return DEFAULT_PREFS;
    }
}

function applyTextScale(scalePct: number) {
    if (typeof document === 'undefined') {
        return;
    }

    const factor = scalePct / 100;
    const nodes = document.querySelectorAll<HTMLElement>(TEXT_TARGET_SELECTOR);

    for (const el of nodes) {
        if (el.closest('[data-nw-a11y-ui="true"]') || el.classList.contains('material-symbols-outlined')) {
            continue;
        }

        // RotatingWord nodes swap keys dynamically and inherit their parent's scaled font-size cleanly.
        if (el.closest('.nw-rotate-slot')) {
            if (el.dataset.nwOrigFs) {
                el.style.fontSize = '';
                delete el.dataset.nwOrigFs;
            }
            continue;
        }

        if (scalePct === 100) {
            if (el.dataset.nwOrigFs) {
                el.style.fontSize = '';
                delete el.dataset.nwOrigFs;
            }
            continue;
        }

        // Skip empty structural containers whose descendants carry their own font size.
        if (el.children.length > 0 && el.tagName !== 'BUTTON' && el.tagName !== 'A') {
            const hasDirectText = Array.from(el.childNodes).some(
                (child) => child.nodeType === Node.TEXT_NODE && (child.textContent?.trim().length ?? 0) > 0,
            );
            if (!hasDirectText) {
                continue;
            }
        }

        let orig = Number.parseFloat(el.dataset.nwOrigFs ?? '');
        if (!Number.isFinite(orig) || orig <= 0) {
            const computed = window.getComputedStyle(el).fontSize;
            orig = Number.parseFloat(computed);
            if (!Number.isFinite(orig) || orig <= 0) {
                continue;
            }
            el.dataset.nwOrigFs = String(orig);
        }

        el.style.fontSize = `${(orig * factor).toFixed(2)}px`;
    }
}

function countActivePrefs(prefs: A11yPrefs, clickToRead: boolean, speechState: SpeechState): number {
    let count = 0;
    if (prefs.textScale !== 100) count += 1;
    if (prefs.dyslexiaFont) count += 1;
    if (prefs.textSpacing) count += 1;
    if (prefs.alignLeft) count += 1;
    if (prefs.colorMode !== 'default') count += 1;
    if (prefs.highlightLinks) count += 1;
    if (prefs.largeCursor) count += 1;
    if (prefs.readingGuide) count += 1;
    if (prefs.readingMask) count += 1;
    if (prefs.pauseMotion) count += 1;
    if (prefs.hideImages) count += 1;
    if (clickToRead || speechState !== 'idle') count += 1;
    return count;
}

function freezeActivePageAnimations() {
    if (typeof document === 'undefined') {
        return;
    }
    const curtain = document.getElementById('kc-sweep-curtain');
    curtain?.remove();

    const appRoot = document.getElementById('app');
    if (appRoot && typeof appRoot.getAnimations === 'function') {
        for (const anim of appRoot.getAnimations({ subtree: true })) {
            try {
                anim.finish();
            } catch {
                anim.cancel();
            }
        }
    }
}

function setDataAttr(name: string, enabled: boolean, value = 'true') {
    if (enabled) {
        document.documentElement.setAttribute(name, value);
    } else {
        document.documentElement.removeAttribute(name);
    }
}

function AccessibilityIcon() {
    return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="4.5" r="2" fill="currentColor" />
            <path
                d="M4.5 9.25h15M12 9.25v5.5m0 0-3 5.25m3-5.25 3 5.25"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function ToggleTile({
    pressed,
    onToggle,
    icon,
    label,
}: {
    pressed: boolean;
    onToggle: () => void;
    icon: string;
    label: string;
}) {
    return (
        <button
            type="button"
            aria-pressed={pressed}
            onClick={onToggle}
            className={`min-h-[54px] rounded-[12px] border px-3 py-2 flex items-center gap-2.5 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F] ${
                pressed
                    ? 'bg-[#1F3D2B] text-[#FAF8F3] border-[#1F3D2B]'
                    : 'bg-white text-[#1F3D2B] border-[#1F3D2B]/18 hover:bg-[#F3ECDE] hover:border-[#1F3D2B]/40'
            }`}
        >
            <span
                className={`material-symbols-outlined shrink-0 ${pressed ? 'text-[#ACBD5E]' : 'text-[#4A551F]'}`}
                style={{ fontSize: '18px' }}
                aria-hidden="true"
            >
                {icon}
            </span>
            <span className="font-label text-[12.5px] font-semibold leading-[1.25]">{label}</span>
        </button>
    );
}

const APP_WORKSPACE_PREFIXES = [
    '/dashboard',
    '/ingest',
    '/agent',
    '/approvals',
    '/analytics',
    '/audit',
    '/security',
] as const;

function isAuthenticatedAppPath(pathname: string): boolean {
    const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname || '/';
    return APP_WORKSPACE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export function AccessibilityWidget() {
    const { t, i18n } = useTranslation();
    const [prefs, setPrefs] = useState<A11yPrefs>(readStoredPrefs);
    const [open, setOpen] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const [clickToRead, setClickToRead] = useState(false);
    const [speechState, setSpeechState] = useState<SpeechState>('idle');
    const [speechEngine, setSpeechEngine] = useState<SpeechEngine>('idle');
    const [fallbackReason, setFallbackReason] = useState<TtsFailureReason>('device');
    const [activeLocale, setActiveLocale] = useState<SupportedLocale>('id');
    const [dockRight, setDockRight] = useState<boolean>(() =>
        typeof window !== 'undefined' ? isAuthenticatedAppPath(window.location.pathname) : false,
    );
    const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
        typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 1023px)').matches : false,
    );
    const [mobilePos, setMobilePos] = useState<TriggerPos | null>(readStoredTriggerPos);
    const [isDragging, setIsDragging] = useState(false);

    const dragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        origLeft: number;
        origTop: number;
        moved: boolean;
    } | null>(null);
    const suppressClickRef = useRef(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) {
            return;
        }
        const mq = window.matchMedia('(max-width: 1023px)');
        const syncViewport = () => {
            setIsMobileViewport(mq.matches);
            if (mq.matches) {
                setMobilePos((prev) => (prev ? clampTriggerPos(prev) : prev));
            }
        };
        syncViewport();
        mq.addEventListener('change', syncViewport);
        window.addEventListener('resize', syncViewport, { passive: true });
        return () => {
            mq.removeEventListener('change', syncViewport);
            window.removeEventListener('resize', syncViewport);
        };
    }, []);

    const pageLocale = normalizeLocale(i18n.resolvedLanguage || i18n.language);
    const targetLocale: SupportedLocale = prefs.voiceLang === 'auto' ? pageLocale : prefs.voiceLang;
    const activeSpeechTag = getSpeechLangTag(targetLocale);
    const statusLangTag =
        speechState === 'idle' && speechEngine === 'idle' ? activeSpeechTag : getSpeechLangTag(activeLocale);

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);
    const guideRef = useRef<HTMLDivElement | null>(null);
    const maskTopRef = useRef<HTMLDivElement | null>(null);
    const maskBottomRef = useRef<HTMLDivElement | null>(null);
    const pointerYRef = useRef<number>(typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.42) : 280);
    const queueRef = useRef<SpeechQueueItem[]>([]);
    const queueIdxRef = useRef<number>(0);
    const sessionRef = useRef<number>(0);
    const rateRef = useRef<number>(prefs.speechRate);
    const pausedRef = useRef<boolean>(false);
    const activeLocaleRef = useRef<SupportedLocale>(targetLocale);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const objectUrlRef = useRef<string | null>(null);
    const fetchAbortRef = useRef<AbortController | null>(null);
    const prefetchAbortRef = useRef<AbortController | null>(null);
    const usingAudioApiRef = useRef<boolean>(false);

    const activeCount = useMemo(
        () => countActivePrefs(prefs, clickToRead, speechState),
        [prefs, clickToRead, speechState],
    );

    const releaseAudio = useCallback(() => {
        if (fetchAbortRef.current) {
            fetchAbortRef.current.abort();
            fetchAbortRef.current = null;
        }
        if (prefetchAbortRef.current) {
            prefetchAbortRef.current.abort();
            prefetchAbortRef.current = null;
        }
        if (audioRef.current) {
            audioRef.current.onended = null;
            audioRef.current.onerror = null;
            audioRef.current.pause();
            audioRef.current.src = '';
            audioRef.current = null;
        }
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
        usingAudioApiRef.current = false;
    }, []);

    const stopSpeech = useCallback(() => {
        sessionRef.current += 1;
        pausedRef.current = false;
        queueRef.current = [];
        queueIdxRef.current = 0;
        releaseAudio();
        if (isSpeechSupported()) {
            try {
                window.speechSynthesis.cancel();
            } catch {
                // Ignore synthesis cancellation errors
            }
        }
        clearSpeechHighlight();
        setSpeechState('idle');
        setSpeechEngine('idle');
        setFallbackReason('device');
    }, [releaseAudio]);

    const speakFallbackFrom = useCallback(
        (
            items: SpeechQueueItem[],
            startIdx: number,
            voiceId: StudioVoiceId,
            localeCode: SupportedLocale,
            sessionId: number,
            reason: TtsFailureReason = 'device',
        ) => {
            if (sessionId !== sessionRef.current) {
                return;
            }
            if (!isSpeechSupported()) {
                clearSpeechHighlight();
                setSpeechState('idle');
                setSpeechEngine('idle');
                return;
            }
            if (startIdx >= items.length) {
                clearSpeechHighlight();
                setSpeechState('idle');
                return;
            }

            const entry = items[startIdx];
            queueIdxRef.current = startIdx;
            setFallbackReason(reason);
            if (pausedRef.current) {
                setSpeechState('paused');
                setSpeechEngine('browser');
                return;
            }
            const profile = getVoiceProfile(voiceId);
            const langTag = getSpeechLangTag(localeCode);
            const utterance = new SpeechSynthesisUtterance(entry.text);
            utterance.lang = langTag;
            utterance.rate = Math.max(0.65, Math.min(1.6, rateRef.current * profile.fallbackRateMult));
            utterance.pitch = profile.fallbackPitch;
            const voice = pickVoiceForLang(langTag, profile.gender);
            if (voice) {
                utterance.voice = voice;
            }

            setSpeechEngine('browser');

            utterance.onstart = () => {
                if (sessionId !== sessionRef.current) {
                    return;
                }
                setSpeechState('speaking');
                setSpeechHighlight(entry.el, true);
            };
            utterance.onend = () => {
                if (sessionId !== sessionRef.current) {
                    return;
                }
                speakFallbackFrom(items, startIdx + 1, voiceId, localeCode, sessionId, reason);
            };
            utterance.onerror = (event) => {
                if (sessionId !== sessionRef.current) {
                    return;
                }
                if (event.error === 'interrupted' || event.error === 'canceled') {
                    return;
                }
                speakFallbackFrom(items, startIdx + 1, voiceId, localeCode, sessionId, reason);
            };

            try {
                window.speechSynthesis.speak(utterance);
            } catch {
                clearSpeechHighlight();
                setSpeechState('idle');
            }
        },
        [],
    );

    const speakQueueFrom = useCallback(
        async (
            items: SpeechQueueItem[],
            startIdx: number,
            voiceId: StudioVoiceId,
            localeCode: SupportedLocale,
            sessionId: number,
        ) => {
            if (sessionId !== sessionRef.current) {
                return;
            }
            if (startIdx >= items.length) {
                releaseAudio();
                clearSpeechHighlight();
                setSpeechState('idle');
                return;
            }

            const entry = items[startIdx];
            queueIdxRef.current = startIdx;

            setSpeechState(pausedRef.current ? 'paused' : 'speaking');
            setSpeechHighlight(entry.el, true);

            const controller = new AbortController();
            fetchAbortRef.current = controller;
            const { blob, reason } = await fetchTtsAudioBlob(entry.text, localeCode, voiceId, controller.signal);
            if (sessionId !== sessionRef.current) {
                return;
            }
            fetchAbortRef.current = null;

            if (!blob) {
                // Graceful fallback to OS Web Speech API with distinct gender/pitch/rate per selected voice.
                usingAudioApiRef.current = false;
                const failReason = reason ?? 'device';
                if (pausedRef.current) {
                    setFallbackReason(failReason);
                    setSpeechState('paused');
                    setSpeechEngine('browser');
                    return;
                }
                speakFallbackFrom(items, startIdx, voiceId, localeCode, sessionId, failReason);
                return;
            }

            setSpeechEngine('studio');
            // Release prior audio and prefetch before queueing the next chunk's AbortController.
            releaseAudio();

            if (!pausedRef.current && startIdx + 1 < items.length) {
                const prefetchCtrl = new AbortController();
                prefetchAbortRef.current = prefetchCtrl;
                void fetchTtsAudioBlob(items[startIdx + 1].text, localeCode, voiceId, prefetchCtrl.signal);
            }

            usingAudioApiRef.current = true;
            const url = URL.createObjectURL(blob);
            objectUrlRef.current = url;
            const audio = new Audio(url);
            audio.playbackRate = rateRef.current;
            audioRef.current = audio;

            audio.onended = () => {
                if (sessionId !== sessionRef.current) {
                    return;
                }
                void speakQueueFrom(items, startIdx + 1, voiceId, localeCode, sessionId);
            };
            audio.onerror = () => {
                if (sessionId !== sessionRef.current) {
                    return;
                }
                releaseAudio();
                speakFallbackFrom(items, startIdx, voiceId, localeCode, sessionId, 'device');
            };

            if (pausedRef.current) {
                setSpeechState('paused');
                return;
            }

            try {
                await audio.play();
            } catch {
                if (sessionId === sessionRef.current) {
                    releaseAudio();
                    speakFallbackFrom(items, startIdx, voiceId, localeCode, sessionId, 'device');
                }
            }
        },
        [releaseAudio, speakFallbackFrom],
    );

    const startSpeechQueue = useCallback(
        (items: SpeechQueueItem[], overrideLocale?: SupportedLocale) => {
            if (items.length === 0) {
                return;
            }
            stopSpeech();
            const nextSession = sessionRef.current;
            const chosenLocale = overrideLocale ?? targetLocale;
            pausedRef.current = false;
            activeLocaleRef.current = chosenLocale;
            setActiveLocale(chosenLocale);
            queueRef.current = items;
            queueIdxRef.current = 0;
            void speakQueueFrom(items, 0, prefs.voiceId, chosenLocale, nextSession);
        },
        [prefs.voiceId, speakQueueFrom, stopSpeech, targetLocale],
    );

    const handlePreviewVoice = useCallback(() => {
        const sample = VOICE_SAMPLE_TEXT[targetLocale] ?? VOICE_SAMPLE_TEXT.id;
        startSpeechQueue([{ el: null, text: sample }], targetLocale);
    }, [startSpeechQueue, targetLocale]);

    const handleReadPage = useCallback(() => {
        const items = collectMainReadableQueue();
        if (items.length > 0) {
            startSpeechQueue(items, pageLocale);
        }
    }, [pageLocale, startSpeechQueue]);

    const handleTogglePauseResume = useCallback(() => {
        if (speechState === 'speaking') {
            pausedRef.current = true;
            setSpeechState('paused');
            if (usingAudioApiRef.current && audioRef.current) {
                audioRef.current.pause();
            } else if (isSpeechSupported()) {
                window.speechSynthesis.pause();
            }
            return;
        }
        if (speechState === 'paused') {
            pausedRef.current = false;
            setSpeechState('speaking');
            if (usingAudioApiRef.current && audioRef.current) {
                audioRef.current.playbackRate = rateRef.current;
                void audioRef.current.play();
            } else if (isSpeechSupported() && window.speechSynthesis.paused) {
                window.speechSynthesis.resume();
            } else if (queueRef.current.length > 0) {
                void speakQueueFrom(
                    queueRef.current,
                    queueIdxRef.current,
                    prefs.voiceId,
                    activeLocaleRef.current,
                    sessionRef.current,
                );
            }
        }
    }, [prefs.voiceId, speakQueueFrom, speechState]);

    const closePanel = useCallback((returnFocus = true) => {
        setOpen(false);
        if (returnFocus) {
            window.requestAnimationFrame(() => triggerRef.current?.focus());
        }
    }, []);

    useEffect(() => {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
        } catch {
            // Ignore storage restrictions
        }

        if (prefs.dyslexiaFont) {
            void import('@fontsource/atkinson-hyperlegible/400.css');
            void import('@fontsource/atkinson-hyperlegible/700.css');
        }

        setDataAttr('data-a11y-font', prefs.dyslexiaFont, 'dyslexia');
        setDataAttr('data-a11y-spacing', prefs.textSpacing, 'wide');
        setDataAttr('data-a11y-align', prefs.alignLeft, 'left');
        setDataAttr('data-a11y-contrast', prefs.colorMode === 'high-contrast', 'high');
        setDataAttr('data-a11y-links', prefs.highlightLinks, 'highlight');
        setDataAttr('data-a11y-cursor', prefs.largeCursor, 'large');
        setDataAttr('data-a11y-motion', prefs.pauseMotion, 'paused');
        setDataAttr('data-a11y-images', prefs.hideImages, 'hidden');

        if (prefs.pauseMotion) {
            freezeActivePageAnimations();
        }
        window.dispatchEvent(new Event('nw-a11y-motion-change'));

        applyTextScale(prefs.textScale);
        rateRef.current = prefs.speechRate;
    }, [prefs]);

    // Preload OS voices list and stop speech automatically when language switches or widget unmounts.
    useEffect(() => {
        if (!isSpeechSupported()) {
            return;
        }
        window.speechSynthesis.getVoices();
        return () => stopSpeech();
    }, [stopSpeech]);

    useEffect(() => {
        stopSpeech();
    }, [i18n.language, stopSpeech]);

    // Click-to-read mode: clicking visible text reads it immediately without breaking buttons/links inside panel.
    useEffect(() => {
        if (!clickToRead) {
            return;
        }
        const onClick = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target || target.closest('[data-nw-a11y-ui="true"]')) {
                return;
            }
            // Skip links and submit buttons so normal navigation does not trigger canceled TTS calls.
            if (target.closest('a[href], button[type="submit"]')) {
                return;
            }
            const readable = target.closest<HTMLElement>(
                'h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, button, label, td, th',
            );
            if (!readable) {
                return;
            }
            const text = extractReadableText(readable);
            if (text.length < 2) {
                return;
            }
            const items = splitIntoChunks(text).map((chunk) => ({ el: readable, text: chunk }));
            startSpeechQueue(items, pageLocale);
        };

        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [clickToRead, pageLocale, startSpeechQueue]);

    // Re-apply text scale, update dock corner, and stop speech whenever Inertia finishes navigating.
    useEffect(() => {
        const unsubscribe = router.on('navigate', (event) => {
            stopSpeech();
            const rawUrl = event.detail.page.url || window.location.pathname;
            try {
                const nextPath = new URL(rawUrl, window.location.origin).pathname;
                setDockRight(isAuthenticatedAppPath(nextPath));
            } catch {
                setDockRight(isAuthenticatedAppPath(window.location.pathname));
            }
            window.requestAnimationFrame(() => {
                applyTextScale(prefs.textScale);
            });
            window.setTimeout(() => applyTextScale(prefs.textScale), 180);
        });

        return () => unsubscribe();
    }, [prefs.textScale, stopSpeech]);

    // Global keyboard shortcut (Alt + A) and Escape close handler.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'a') {
                event.preventDefault();
                setOpen((prev) => {
                    const next = !prev;
                    if (next) {
                        window.requestAnimationFrame(() => closeBtnRef.current?.focus());
                    } else {
                        window.requestAnimationFrame(() => triggerRef.current?.focus());
                    }
                    return next;
                });
                return;
            }
            if (event.key === 'Escape' && open) {
                event.preventDefault();
                closePanel(true);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, closePanel]);

    // Close panel when clicking outside the widget.
    useEffect(() => {
        if (!open) {
            return;
        }
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node | null;
            if (!target) {
                return;
            }
            if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) {
                return;
            }
            closePanel(false);
        };

        document.addEventListener('mousedown', onPointerDown);
        return () => document.removeEventListener('mousedown', onPointerDown);
    }, [open, closePanel]);

    // Track cursor Y via GPU transforms inside rAF so Reading Guide/Mask run at native 60-240Hz with zero React re-renders.
    useEffect(() => {
        if (!prefs.readingGuide && !prefs.readingMask) {
            return;
        }
        const maskBandHalf = 56;
        const applyOverlayY = (clientY: number) => {
            const vh = Math.max(1, window.innerHeight);
            const y = Math.max(0, Math.min(vh, clientY));
            pointerYRef.current = y;
            if (guideRef.current) {
                guideRef.current.style.transform = `translate3d(0, ${Math.max(0, y - 5).toFixed(1)}px, 0)`;
            }
            if (maskTopRef.current) {
                const topScale = Math.max(0, (y - maskBandHalf) / vh);
                maskTopRef.current.style.transform = `scaleY(${topScale.toFixed(5)})`;
            }
            if (maskBottomRef.current) {
                const bottomY = Math.min(vh, y + maskBandHalf);
                maskBottomRef.current.style.transform = `translate3d(0, ${bottomY.toFixed(1)}px, 0)`;
            }
        };

        applyOverlayY(pointerYRef.current);

        let rafId: number | null = null;
        let lastY = pointerYRef.current;

        const update = (clientY: number) => {
            lastY = clientY;
            if (rafId === null) {
                rafId = window.requestAnimationFrame(() => {
                    rafId = null;
                    applyOverlayY(lastY);
                });
            }
        };

        const onMove = (event: MouseEvent) => update(event.clientY);
        const onTouch = (event: TouchEvent) => {
            if (event.touches[0]) {
                update(event.touches[0].clientY);
            }
        };
        const onResize = () => applyOverlayY(pointerYRef.current);

        window.addEventListener('mousemove', onMove, { passive: true });
        window.addEventListener('touchmove', onTouch, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });
        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('touchmove', onTouch);
            window.removeEventListener('resize', onResize);
        };
    }, [prefs.readingGuide, prefs.readingMask]);

    const stepText = (delta: -1 | 1) => {
        setPrefs((prev) => {
            const idx = TEXT_STEPS.indexOf(prev.textScale as (typeof TEXT_STEPS)[number]);
            const nextIdx = Math.max(0, Math.min(TEXT_STEPS.length - 1, (idx === -1 ? 1 : idx) + delta));
            return { ...prev, textScale: TEXT_STEPS[nextIdx] };
        });
    };

    const toggleKey = <
        K extends
            | 'dyslexiaFont'
            | 'textSpacing'
            | 'alignLeft'
            | 'highlightLinks'
            | 'largeCursor'
            | 'readingGuide'
            | 'readingMask'
            | 'pauseMotion'
            | 'hideImages',
    >(
        key: K,
    ) => {
        setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleReset = () => {
        stopSpeech();
        setClickToRead(false);
        setPrefs(DEFAULT_PREFS);
        setAnnouncement(t('a11y.resetDone'));
        window.setTimeout(() => setAnnouncement(''), 3000);
    };

    const handleSkipToContent = () => {
        const mainEl = document.querySelector<HTMLElement>('main');
        if (!mainEl) {
            return;
        }
        if (!mainEl.hasAttribute('tabindex')) {
            mainEl.setAttribute('tabindex', '-1');
        }
        mainEl.focus({ preventScroll: false });
        mainEl.scrollIntoView({ behavior: prefs.pauseMotion ? 'auto' : 'smooth', block: 'start' });
    };

    const colorOptions: { key: ColorMode; labelKey: string }[] = [
        { key: 'default', labelKey: 'a11y.modeDefault' },
        { key: 'high-contrast', labelKey: 'a11y.modeContrast' },
        { key: 'grayscale', labelKey: 'a11y.modeGrayscale' },
        { key: 'warm', labelKey: 'a11y.modeWarm' },
    ];

    return (
        <div data-nw-a11y-ui="true">
            {/* Skip-to-Content Link (visible on first Tab) */}
            <button
                type="button"
                onClick={handleSkipToContent}
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[9999] focus:rounded-full focus:bg-[#1F3D2B] focus:text-[#FAF8F3] focus:border-2 focus:border-[#ACBD5E] focus:px-5 focus:py-2.5 focus:font-label focus:text-[14px] focus:font-semibold focus:shadow-lg"
            >
                {t('a11y.skipToContent')}
            </button>

            {/* Non-blocking visual color layers (avoids filter containing-block bug on position: fixed) */}
            {prefs.colorMode === 'grayscale' && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-0 z-[9990]"
                    style={{ backdropFilter: 'grayscale(100%)', WebkitBackdropFilter: 'grayscale(100%)' }}
                />
            )}
            {prefs.colorMode === 'warm' && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-0 z-[9990]"
                    style={{ backgroundColor: 'rgba(228, 198, 138, 0.22)', mixBlendMode: 'multiply' }}
                />
            )}

            {/* Reading Guide (Horizontal Ruler, GPU transform only) */}
            {prefs.readingGuide && (
                <div
                    ref={guideRef}
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-x-0 top-0 z-[9991] h-[10px] border-y-2 border-[#ACBD5E] bg-[#1F3D2B]/14 will-change-transform"
                />
            )}

            {/* Reading Mask (Focus Spotlight, GPU transform only) */}
            {prefs.readingMask && (
                <>
                    <div
                        ref={maskTopRef}
                        aria-hidden="true"
                        className="pointer-events-none fixed inset-x-0 top-0 z-[9991] h-dvh origin-top bg-[#0B1710]/55 will-change-transform"
                    />
                    <div
                        ref={maskBottomRef}
                        aria-hidden="true"
                        className="pointer-events-none fixed inset-x-0 top-0 z-[9991] h-dvh bg-[#0B1710]/55 border-t border-[#ACBD5E]/80 will-change-transform"
                    />
                </>
            )}

            {/* Accessibility Preferences Dialog */}
            {open && (
                <div
                    ref={panelRef}
                    id="nw-a11y-panel"
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby="nw-a11y-title"
                    className={`nw-a11y-panel fixed bottom-[76px] z-[9995] w-[calc(100vw-32px)] max-w-[368px] max-h-[calc(100dvh-100px)] flex flex-col overflow-hidden rounded-[20px] bg-[#FAF8F3] text-[#1F3D2B] border border-[#1F3D2B]/22 shadow-[0_18px_48px_rgba(19,38,27,0.28)] ${
                        dockRight ? 'right-4 sm:right-5 origin-bottom-right' : 'left-4 sm:left-5 origin-bottom-left'
                    }`}
                >
                    <div className="shrink-0 bg-[#1F3D2B] text-[#FAF8F3] px-5 py-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 id="nw-a11y-title" className="font-display text-[17px] font-semibold leading-tight">
                                    {t('a11y.panelTitle')}
                                </h2>
                                {activeCount > 0 && (
                                    <span className="rounded-full bg-[#ACBD5E] text-[#1F3D2B] font-mono text-[11px] font-bold px-2 py-0.5 leading-none tabular-nums">
                                        {t('a11y.activeCount', { count: activeCount })}
                                    </span>
                                )}
                            </div>
                            <p className="font-body text-[12.5px] text-[#E8DCC4]/90 mt-0.5">
                                {t('a11y.panelSubtitle')}
                            </p>
                        </div>
                        <button
                            ref={closeBtnRef}
                            type="button"
                            aria-label={t('a11y.closeLabel')}
                            onClick={() => closePanel(true)}
                            className="w-10 h-10 rounded-full bg-white/10 text-[#FAF8F3] inline-flex items-center justify-center hover:bg-white/20 transition-colors shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]"
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                                close
                            </span>
                        </button>
                    </div>

                    <div className="nw-a11y-scroll flex-1 min-h-0 overflow-y-auto ps-4 pe-3 py-4 flex flex-col gap-5">
                        {/* Group 1: Text & Reading */}
                        <section className="flex flex-col gap-2.5">
                            <h3 className="font-label text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#4A551F]">
                                {t('a11y.groupText')}
                            </h3>

                            {/* Text Size Stepper */}
                            <div className="rounded-[14px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 p-2.5 flex items-center justify-between gap-2">
                                <span className="font-label text-[13px] font-semibold text-[#1F3D2B] ps-1">
                                    {t('a11y.textSize')}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        aria-label={t('a11y.decreaseText')}
                                        disabled={prefs.textScale <= TEXT_STEPS[0]}
                                        onClick={() => stepText(-1)}
                                        className="w-10 h-10 rounded-full bg-white border border-[#1F3D2B]/20 text-[#1F3D2B] font-mono text-[16px] font-bold inline-flex items-center justify-center hover:bg-[#F3ECDE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    >
                                        −
                                    </button>
                                    <span className="font-mono text-[13px] font-bold text-[#1F3D2B] min-w-[46px] text-center tabular-nums">
                                        {prefs.textScale}%
                                    </span>
                                    <button
                                        type="button"
                                        aria-label={t('a11y.increaseText')}
                                        disabled={prefs.textScale >= TEXT_STEPS[TEXT_STEPS.length - 1]}
                                        onClick={() => stepText(1)}
                                        className="w-10 h-10 rounded-full bg-white border border-[#1F3D2B]/20 text-[#1F3D2B] font-mono text-[16px] font-bold inline-flex items-center justify-center hover:bg-[#F3ECDE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    >
                                        +
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <ToggleTile
                                    pressed={prefs.dyslexiaFont}
                                    onToggle={() => toggleKey('dyslexiaFont')}
                                    icon="font_download"
                                    label={t('a11y.dyslexiaFont')}
                                />
                                <ToggleTile
                                    pressed={prefs.textSpacing}
                                    onToggle={() => toggleKey('textSpacing')}
                                    icon="format_line_spacing"
                                    label={t('a11y.textSpacing')}
                                />
                            </div>
                            <ToggleTile
                                pressed={prefs.alignLeft}
                                onToggle={() => toggleKey('alignLeft')}
                                icon="format_align_left"
                                label={t('a11y.alignLeft')}
                            />
                        </section>

                        {/* Group 2: Color & Contrast */}
                        <section className="flex flex-col gap-2.5">
                            <h3 className="font-label text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#4A551F]">
                                {t('a11y.groupColor')}
                            </h3>
                            <div className="grid grid-cols-2 gap-2">
                                {colorOptions.map((opt) => {
                                    const active = prefs.colorMode === opt.key;
                                    return (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setPrefs((prev) => ({ ...prev, colorMode: opt.key }))}
                                            className={`min-h-[44px] rounded-[12px] border px-3 py-2 font-label text-[12.5px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F] ${
                                                active
                                                    ? 'bg-[#1F3D2B] text-[#FAF8F3] border-[#1F3D2B]'
                                                    : 'bg-white text-[#1F3D2B] border-[#1F3D2B]/18 hover:bg-[#F3ECDE] hover:border-[#1F3D2B]/40'
                                            }`}
                                        >
                                            {t(opt.labelKey)}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Group 3: Focus Aids */}
                        <section className="flex flex-col gap-2.5">
                            <h3 className="font-label text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#4A551F]">
                                {t('a11y.groupTools')}
                            </h3>
                            <div className="grid grid-cols-2 gap-2">
                                <ToggleTile
                                    pressed={prefs.highlightLinks}
                                    onToggle={() => toggleKey('highlightLinks')}
                                    icon="link"
                                    label={t('a11y.highlightLinks')}
                                />
                                <ToggleTile
                                    pressed={prefs.largeCursor}
                                    onToggle={() => toggleKey('largeCursor')}
                                    icon="arrow_selector_tool"
                                    label={t('a11y.largeCursor')}
                                />
                                <ToggleTile
                                    pressed={prefs.readingGuide}
                                    onToggle={() => toggleKey('readingGuide')}
                                    icon="horizontal_rule"
                                    label={t('a11y.readingGuide')}
                                />
                                <ToggleTile
                                    pressed={prefs.readingMask}
                                    onToggle={() => toggleKey('readingMask')}
                                    icon="center_focus_strong"
                                    label={t('a11y.readingMask')}
                                />
                                <ToggleTile
                                    pressed={prefs.pauseMotion}
                                    onToggle={() => toggleKey('pauseMotion')}
                                    icon="motion_photos_paused"
                                    label={t('a11y.pauseMotion')}
                                />
                                <ToggleTile
                                    pressed={prefs.hideImages}
                                    onToggle={() => toggleKey('hideImages')}
                                    icon="hide_image"
                                    label={t('a11y.hideImages')}
                                />
                            </div>
                        </section>

                        {/* Group 4: Voice Mode (Gemini native-accent TTS with Web Speech API fallback) */}
                        <section className="flex flex-col gap-2.5">
                            <h3 className="font-label text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#4A551F]">
                                {t('a11y.voiceGroup')}
                            </h3>

                            <>
                                <ToggleTile
                                    pressed={clickToRead}
                                    onToggle={() => {
                                        setClickToRead((prev) => {
                                            const next = !prev;
                                            if (!next) {
                                                stopSpeech();
                                            }
                                            return next;
                                        });
                                    }}
                                    icon="record_voice_over"
                                    label={t('a11y.voiceToggle')}
                                />

                                <div className="flex flex-col gap-1.5">
                                    <label
                                        htmlFor="nw-voice-lang-select"
                                        className="font-label text-[11.5px] font-semibold text-[#355240] px-0.5"
                                    >
                                        {t('a11y.voiceLangLabel')}
                                    </label>
                                    <div className="relative">
                                        <select
                                            id="nw-voice-lang-select"
                                            value={prefs.voiceLang}
                                            onChange={(e) => {
                                                stopSpeech();
                                                setPrefs((prev) => ({
                                                    ...prev,
                                                    voiceLang: e.target.value as VoiceLangPref,
                                                }));
                                            }}
                                            className="min-h-[40px] w-full rounded-[11px] border border-[#1F3D2B]/22 bg-white ps-3 pe-9 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F]"
                                        >
                                            <option value="auto">
                                                {t('a11y.voiceLangAuto')} ({pageLocale.toUpperCase()})
                                            </option>
                                            {SUPPORTED_LANGUAGES.map((langOpt) => (
                                                <option key={langOpt.code} value={langOpt.code}>
                                                    {langOpt.nativeName} ({langOpt.short})
                                                </option>
                                            ))}
                                        </select>
                                        <span
                                            aria-hidden="true"
                                            className="material-symbols-outlined pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-[#4A551F]"
                                            style={{ fontSize: '18px' }}
                                        >
                                            expand_more
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between gap-2 px-0.5">
                                        <span className="font-label text-[11.5px] font-semibold text-[#355240]">
                                            {t('a11y.voicePicker')}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handlePreviewVoice}
                                            className="inline-flex items-center gap-1 font-label text-[11px] font-semibold text-[#4A551F] hover:text-[#1F3D2B] underline underline-offset-2 transition-colors"
                                        >
                                            <span
                                                className="material-symbols-outlined"
                                                style={{ fontSize: '14px' }}
                                                aria-hidden="true"
                                            >
                                                play_circle
                                            </span>
                                            <span>{t('a11y.voiceSampleBtn')}</span>
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {STUDIO_VOICES.map((voiceOpt) => {
                                            const active = prefs.voiceId === voiceOpt.id;
                                            return (
                                                <button
                                                    key={voiceOpt.id}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => {
                                                        if (speechState !== 'idle') {
                                                            stopSpeech();
                                                        }
                                                        setPrefs((prev) => ({ ...prev, voiceId: voiceOpt.id }));
                                                    }}
                                                    className={`min-h-[40px] rounded-[11px] border px-2.5 py-1.5 flex items-center justify-between gap-1 text-start transition-colors ${
                                                        active
                                                            ? 'bg-[#1F3D2B] text-[#FAF8F3] border-[#1F3D2B]'
                                                            : 'bg-white text-[#1F3D2B] border-[#1F3D2B]/18 hover:bg-[#F3ECDE]'
                                                    }`}
                                                >
                                                    <span className="font-label text-[12px] font-bold truncate">
                                                        {voiceOpt.id}
                                                    </span>
                                                    <span
                                                        className={`font-body text-[11px] shrink-0 ${
                                                            active ? 'text-[#ACBD5E]' : 'text-[#355240]'
                                                        }`}
                                                    >
                                                        {t(voiceOpt.styleKey)}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {speechState === 'idle' ? (
                                        <button
                                            type="button"
                                            onClick={handleReadPage}
                                            className="flex-1 min-h-[44px] rounded-[12px] bg-[#1F3D2B] text-[#FAF8F3] px-3 py-2 font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#162E20] transition-colors"
                                        >
                                            <span
                                                className="material-symbols-outlined text-[#ACBD5E]"
                                                style={{ fontSize: '18px' }}
                                                aria-hidden="true"
                                            >
                                                volume_up
                                            </span>
                                            <span>{t('a11y.voiceReadPage')}</span>
                                        </button>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handleTogglePauseResume}
                                                className="flex-1 min-h-[44px] rounded-[12px] bg-[#1F3D2B] text-[#FAF8F3] px-3 py-2 font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#162E20] transition-colors"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[#ACBD5E]"
                                                    style={{ fontSize: '18px' }}
                                                    aria-hidden="true"
                                                >
                                                    {speechState === 'paused' ? 'play_arrow' : 'pause'}
                                                </span>
                                                <span>
                                                    {speechState === 'paused'
                                                        ? t('a11y.voiceResume')
                                                        : t('a11y.voicePause')}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={stopSpeech}
                                                className="min-h-[44px] rounded-[12px] bg-white border border-[#8C1D18]/45 text-[#8C1D18] px-3.5 py-2 font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#F7E4E2] transition-colors"
                                            >
                                                <span
                                                    className="material-symbols-outlined"
                                                    style={{ fontSize: '18px' }}
                                                    aria-hidden="true"
                                                >
                                                    stop
                                                </span>
                                                <span>{t('a11y.voiceStop')}</span>
                                            </button>
                                        </>
                                    )}
                                </div>

                                <div className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 p-2 flex items-center justify-between gap-2">
                                    <span className="font-label text-[12px] font-semibold text-[#1F3D2B] ps-1">
                                        {t('a11y.voiceRate')}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        {SPEECH_RATES.map((rate) => {
                                            const active = prefs.speechRate === rate;
                                            return (
                                                <button
                                                    key={rate}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => {
                                                        rateRef.current = rate;
                                                        setPrefs((prev) => ({ ...prev, speechRate: rate }));
                                                        if (audioRef.current) {
                                                            audioRef.current.playbackRate = rate;
                                                        }
                                                    }}
                                                    className={`min-h-[34px] px-2.5 rounded-full font-mono text-[11.5px] font-bold tabular-nums transition-colors ${
                                                        active
                                                            ? 'bg-[#1F3D2B] text-[#FAF8F3]'
                                                            : 'bg-white text-[#1F3D2B] border border-[#1F3D2B]/16 hover:bg-[#F3ECDE]'
                                                    }`}
                                                >
                                                    {rate}x
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <p className="font-body text-[11.5px] text-[#355240] px-1">
                                    {speechState === 'speaking'
                                        ? speechEngine === 'browser'
                                            ? fallbackReason === 'quota'
                                                ? t('a11y.voiceEngineFallback')
                                                : t('a11y.voiceEngineDevice')
                                            : t('a11y.voiceSpeaking')
                                        : speechState === 'paused'
                                          ? t('a11y.voicePaused')
                                          : speechEngine === 'browser'
                                            ? fallbackReason === 'quota'
                                                ? t('a11y.voiceEngineFallback')
                                                : t('a11y.voiceEngineDevice')
                                            : t('a11y.voiceReady')}{' '}
                                    ({prefs.voiceId} · {statusLangTag})
                                </p>
                            </>
                        </section>

                        <div className="pt-3 border-t border-[#1F3D2B]/14 flex flex-col gap-2">
                            <button
                                type="button"
                                disabled={activeCount === 0}
                                onClick={handleReset}
                                className="w-full min-h-[44px] rounded-full border border-[#1F3D2B]/28 bg-[#E8DCC4] text-[#1F3D2B] font-label text-[13px] font-semibold hover:bg-[#DFD1B4] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                                {t('a11y.reset')}
                            </button>
                            <p className="text-center font-mono text-[11px] text-[#355240]">{t('a11y.shortcutHint')}</p>
                            <div role="status" aria-live="polite" className="sr-only">
                                {announcement}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Floating Trigger Button (draggable on mobile < 1024px) */}
            <button
                ref={triggerRef}
                type="button"
                data-nw-dragged={isMobileViewport && mobilePos ? 'true' : undefined}
                aria-label={t('a11y.openLabel')}
                aria-expanded={open}
                aria-controls="nw-a11y-panel"
                title={`${t('a11y.openLabel')} (Alt + A)`}
                style={
                    isMobileViewport && mobilePos
                        ? {
                              left: `${mobilePos.x}px`,
                              top: `${mobilePos.y}px`,
                              right: 'auto',
                              bottom: 'auto',
                          }
                        : undefined
                }
                onPointerDown={(event) => {
                    if (!isMobileViewport || (event.pointerType === 'mouse' && event.button !== 0)) {
                        return;
                    }
                    const rect = event.currentTarget.getBoundingClientRect();
                    dragRef.current = {
                        pointerId: event.pointerId,
                        startX: event.clientX,
                        startY: event.clientY,
                        origLeft: rect.left,
                        origTop: rect.top,
                        moved: false,
                    };
                    try {
                        event.currentTarget.setPointerCapture(event.pointerId);
                    } catch {
                        // Ignore capture failures on synthetic or unsupported pointers.
                    }
                }}
                onPointerMove={(event) => {
                    const drag = dragRef.current;
                    if (!drag || drag.pointerId !== event.pointerId) {
                        return;
                    }
                    const dx = event.clientX - drag.startX;
                    const dy = event.clientY - drag.startY;
                    if (!drag.moved && Math.hypot(dx, dy) < 6) {
                        return;
                    }
                    if (!drag.moved) {
                        drag.moved = true;
                        setIsDragging(true);
                    }
                    const next = clampTriggerPos({ x: drag.origLeft + dx, y: drag.origTop + dy });
                    event.currentTarget.style.left = `${next.x}px`;
                    event.currentTarget.style.top = `${next.y}px`;
                    event.currentTarget.style.right = 'auto';
                    event.currentTarget.style.bottom = 'auto';
                }}
                onPointerUp={(event) => {
                    const drag = dragRef.current;
                    if (!drag || drag.pointerId !== event.pointerId) {
                        return;
                    }
                    dragRef.current = null;
                    try {
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                            event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                    } catch {
                        // Ignore capture release errors.
                    }
                    if (!drag.moved) {
                        return;
                    }
                    suppressClickRef.current = true;
                    window.setTimeout(() => {
                        suppressClickRef.current = false;
                    }, 0);
                    const next = clampTriggerPos({
                        x: drag.origLeft + (event.clientX - drag.startX),
                        y: drag.origTop + (event.clientY - drag.startY),
                    });
                    setIsDragging(false);
                    setMobilePos(next);
                    try {
                        window.localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(next));
                    } catch {
                        // Ignore storage quota errors.
                    }
                }}
                onPointerCancel={(event) => {
                    const drag = dragRef.current;
                    if (!drag || drag.pointerId !== event.pointerId) {
                        return;
                    }
                    dragRef.current = null;
                    setIsDragging(false);
                    if (mobilePos) {
                        event.currentTarget.style.left = `${mobilePos.x}px`;
                        event.currentTarget.style.top = `${mobilePos.y}px`;
                        event.currentTarget.style.right = 'auto';
                        event.currentTarget.style.bottom = 'auto';
                    } else {
                        event.currentTarget.style.left = '';
                        event.currentTarget.style.top = '';
                        event.currentTarget.style.right = '';
                        event.currentTarget.style.bottom = '';
                    }
                }}
                onClick={() => {
                    if (suppressClickRef.current) {
                        suppressClickRef.current = false;
                        return;
                    }
                    setOpen((prev) => {
                        const next = !prev;
                        if (next) {
                            window.requestAnimationFrame(() => closeBtnRef.current?.focus());
                        }
                        return next;
                    });
                }}
                className={`nw-a11y-trigger fixed z-[9994] w-12 h-12 rounded-full bg-[#1F3D2B] text-[#FAF8F3] border-2 border-[#E8DCC4] shadow-[0_8px_24px_rgba(19,38,27,0.3)] inline-flex items-center justify-center max-lg:touch-none max-lg:select-none hover:bg-[#162E20] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E] ${
                    isDragging
                        ? 'scale-105 cursor-grabbing transition-none'
                        : 'hover:scale-105 transition-[transform,bottom,background-color,border-color,color] duration-200'
                } ${
                    isMobileViewport && mobilePos
                        ? ''
                        : `bottom-4 sm:bottom-5 ${dockRight ? 'right-4 sm:right-5' : 'left-4 sm:left-5'}`
                }`}
            >
                <AccessibilityIcon />
                {activeCount > 0 && (
                    <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#ACBD5E] text-[#1F3D2B] font-mono text-[11px] font-extrabold leading-none flex items-center justify-center border border-[#1F3D2B]/30 tabular-nums"
                    >
                        {activeCount}
                    </span>
                )}
            </button>
        </div>
    );
}
