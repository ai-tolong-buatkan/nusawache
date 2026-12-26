import { normalizeLocale, type SupportedLocale } from '../i18n';

const SPEECH_LANG_TAGS: Record<SupportedLocale, string> = {
    id: 'id-ID',
    en: 'en-US',
    zh: 'zh-CN',
    hi: 'hi-IN',
    es: 'es-ES',
    fr: 'fr-FR',
    ar: 'ar-SA',
    pt: 'pt-BR',
};

export const VOICE_SAMPLE_TEXT: Record<SupportedLocale, string> = {
    id: 'Kawal dana, jaga Nusantara.',
    en: 'Guard funds, protect Nusantara.',
    zh: '守护资金，护航努桑塔拉。',
    hi: 'धन की रक्षा, नुसंतारा का संरक्षण।',
    es: 'Protege los fondos, cuida Nusantara.',
    fr: 'Protégez les fonds, préservez Nusantara.',
    ar: 'حماية الأموال، صون نوسانتارا.',
    pt: 'Proteja os fundos, cuide de Nusantara.',
};

export function getSpeechLangTag(locale: SupportedLocale): string {
    return SPEECH_LANG_TAGS[locale] ?? SPEECH_LANG_TAGS.id;
}

export interface SpeechQueueItem {
    el: HTMLElement | null;
    text: string;
}

export function isSpeechSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function getActiveSpeechLang(): string {
    if (typeof document === 'undefined') {
        return SPEECH_LANG_TAGS.id;
    }
    const locale = normalizeLocale(document.documentElement.lang);
    return SPEECH_LANG_TAGS[locale];
}

export type StudioVoiceId = 'Kore' | 'Aoede' | 'Charon' | 'Puck';

export interface StudioVoiceProfile {
    id: StudioVoiceId;
    styleKey: string;
    gender: 'F' | 'M';
    fallbackPitch: number;
    fallbackRateMult: number;
}

export const STUDIO_VOICES: readonly StudioVoiceProfile[] = [
    { id: 'Kore', styleKey: 'a11y.voiceStyleKore', gender: 'F', fallbackPitch: 1.05, fallbackRateMult: 1.0 },
    { id: 'Aoede', styleKey: 'a11y.voiceStyleAoede', gender: 'F', fallbackPitch: 0.92, fallbackRateMult: 0.94 },
    { id: 'Charon', styleKey: 'a11y.voiceStyleCharon', gender: 'M', fallbackPitch: 0.84, fallbackRateMult: 0.92 },
    { id: 'Puck', styleKey: 'a11y.voiceStylePuck', gender: 'M', fallbackPitch: 1.08, fallbackRateMult: 1.04 },
] as const;

export function getVoiceProfile(voiceId: StudioVoiceId): StudioVoiceProfile {
    return STUDIO_VOICES.find((v) => v.id === voiceId) ?? STUDIO_VOICES[0];
}

export function getActiveLocaleCode(): SupportedLocale {
    if (typeof document === 'undefined') {
        return 'id';
    }
    return normalizeLocale(document.documentElement.lang);
}

const sessionBlobCache = new Map<string, Blob>();

export async function fetchTtsAudioBlob(
    text: string,
    lang: SupportedLocale,
    voice: StudioVoiceId,
    signal?: AbortSignal,
): Promise<Blob | null> {
    const key = `${lang}|${voice}|${text.trim()}`;
    const cached = sessionBlobCache.get(key);
    if (cached) {
        return cached;
    }

    try {
        const res = await fetch('/api/tts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'audio/wav, application/json',
            },
            body: JSON.stringify({ text: text.trim().slice(0, 600), lang, voice }),
            signal,
        });
        if (!res.ok) {
            return null;
        }
        const blob = await res.blob();
        if (blob.size <= 44) {
            return null;
        }
        if (sessionBlobCache.size > 60) {
            const firstKey = sessionBlobCache.keys().next().value;
            if (firstKey) {
                sessionBlobCache.delete(firstKey);
            }
        }
        sessionBlobCache.set(key, blob);
        return blob;
    } catch {
        return null;
    }
}

const FEMALE_NAME_HINT =
    /zira|aria|jenny|sonia|female|samantha|victoria|karen|moira|tessa|amelie|helena|sabina|paulina|lucia|mei|huihui|yaoyao|kalpana|heera|hoda|salma|mariam|maria|camila|gad[iy]s|damayanti|putri|indira/i;
const MALE_NAME_HINT =
    /david|mark|guy|george|ryan|male|daniel|alex|fred|thomas|jacques|pablo|diego|raul|kangkang|yunxi|ravi|hemant|naayf|shakir|felipe|ricardo|ardhi|budi|andi/i;

function matchesGender(voice: SpeechSynthesisVoice, gender: 'F' | 'M'): boolean {
    const name = voice.name;
    return gender === 'F' ? FEMALE_NAME_HINT.test(name) : MALE_NAME_HINT.test(name);
}

export function pickVoiceForLang(langTag: string, preferredGender?: 'F' | 'M'): SpeechSynthesisVoice | null {
    if (!isSpeechSupported()) {
        return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
        return null;
    }
    const normalized = langTag.toLowerCase().replace('_', '-');
    const base = normalized.split('-')[0];
    const aliases = base === 'id' ? ['id', 'in'] : [base];

    const langExact = voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === normalized);
    const langMatch = voices.filter((v) => {
        const vl = v.lang.toLowerCase().replace('_', '-');
        return aliases.some((a) => vl === a || vl.startsWith(`${a}-`));
    });

    if (preferredGender) {
        const exactGender = langExact.find((v) => matchesGender(v, preferredGender));
        if (exactGender) {
            return exactGender;
        }
        const broadGender = langMatch.find((v) => matchesGender(v, preferredGender));
        if (broadGender) {
            return broadGender;
        }
    }

    if (langExact[0]) {
        return langExact[0];
    }
    if (langMatch[0]) {
        return langMatch[0];
    }
    if (preferredGender) {
        const anyGender = voices.find((v) => matchesGender(v, preferredGender));
        if (anyGender) {
            return anyGender;
        }
    }
    return null;
}

/** Extract clean readable text from an element while stripping Material icon ligatures & aria-hidden subtrees. */
export function extractReadableText(el: HTMLElement): string {
    const clone = el.cloneNode(true) as HTMLElement;
    clone
        .querySelectorAll('.material-symbols-outlined, [aria-hidden="true"], svg, script, style, noscript, .sr-only')
        .forEach((node) => node.remove());

    return (clone.textContent ?? '').replace(/\s+/g, ' ').replace(/[·•|]/g, ', ').trim();
}

/** Split text into <= 220 char sentence chunks to avoid Chromium's ~15s single-utterance cutoff bug. */
export function splitIntoChunks(raw: string, maxLen = 220): string[] {
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
        return [];
    }
    if (cleaned.length <= maxLen) {
        return [cleaned];
    }

    const sentences = cleaned.split(/(?<=[.!?。！？।؟])\s+/);
    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
        if (!sentence.trim()) {
            continue;
        }
        if ((current + ' ' + sentence).trim().length <= maxLen) {
            current = (current + ' ' + sentence).trim();
        } else {
            if (current) {
                chunks.push(current);
            }
            if (sentence.length <= maxLen) {
                current = sentence.trim();
            } else {
                const words = sentence.split(/\s+/);
                let part = '';
                for (const word of words) {
                    if ((part + ' ' + word).trim().length <= maxLen) {
                        part = (part + ' ' + word).trim();
                    } else {
                        if (part) {
                            chunks.push(part);
                        }
                        part = word;
                    }
                }
                current = part;
            }
        }
    }

    if (current) {
        chunks.push(current);
    }
    return chunks;
}

export function collectMainReadableQueue(): SpeechQueueItem[] {
    const root = document.querySelector<HTMLElement>('#app main') ?? document.querySelector<HTMLElement>('#app');
    if (!root) {
        return [];
    }

    const candidates = root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, p, li, blockquote, figcaption');
    const items: SpeechQueueItem[] = [];
    const seenTexts = new Set<string>();

    for (const el of candidates) {
        if (el.closest('[data-nw-a11y-ui="true"]') || el.closest('[aria-hidden="true"]')) {
            continue;
        }
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
            continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
            continue;
        }

        // Skip list items whose direct content is already duplicated inside a child <p>/<h3> we will visit.
        if (el.tagName === 'LI' && el.querySelector('p, h2, h3, h4')) {
            continue;
        }

        const text = extractReadableText(el);
        if (text.length < 2) {
            continue;
        }
        const key = text.toLowerCase();
        if (seenTexts.has(key)) {
            continue;
        }
        seenTexts.add(key);

        for (const chunk of splitIntoChunks(text)) {
            items.push({ el, text: chunk });
        }
    }

    return items;
}

let activeHighlightEl: HTMLElement | null = null;

export function setSpeechHighlight(el: HTMLElement | null, scrollIntoView = false): void {
    const safeEl = el && !el.closest('[data-nw-a11y-ui="true"]') ? el : null;
    if (activeHighlightEl && activeHighlightEl !== safeEl) {
        activeHighlightEl.removeAttribute('data-nw-speaking');
    }
    activeHighlightEl = safeEl;
    if (safeEl) {
        safeEl.setAttribute('data-nw-speaking', 'true');
        if (scrollIntoView) {
            const paused =
                document.documentElement.getAttribute('data-a11y-motion') === 'paused' ||
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            safeEl.scrollIntoView({ behavior: paused ? 'auto' : 'smooth', block: 'center' });
        }
    }
}

export function clearSpeechHighlight(): void {
    setSpeechHighlight(null, false);
}
