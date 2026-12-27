import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { id, type TranslationSchema } from './locales/id';

export type SupportedLocale = 'id' | 'en' | 'zh' | 'hi' | 'es' | 'fr' | 'ar' | 'pt';

export interface LanguageOption {
    code: SupportedLocale;
    short: string;
    nativeName: string;
    englishName: string;
    dir: 'ltr' | 'rtl';
    primary?: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
    { code: 'id', short: 'ID', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', primary: true },
    { code: 'en', short: 'EN', nativeName: 'English', englishName: 'English', dir: 'ltr', primary: true },
    { code: 'zh', short: 'ZH', nativeName: '中文', englishName: 'Chinese (Simplified)', dir: 'ltr' },
    { code: 'hi', short: 'HI', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr' },
    { code: 'es', short: 'ES', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr' },
    { code: 'fr', short: 'FR', nativeName: 'Français', englishName: 'French', dir: 'ltr' },
    { code: 'ar', short: 'AR', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
    { code: 'pt', short: 'PT', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr' },
] as const;

export const STORAGE_KEY = 'nusawache_lang';

const LOCALE_LOADERS: Record<Exclude<SupportedLocale, 'id'>, () => Promise<{ default: TranslationSchema }>> = {
    en: () => import('./locales/en').then((m) => ({ default: m.en })),
    zh: () => import('./locales/zh').then((m) => ({ default: m.zh })),
    hi: () => import('./locales/hi').then((m) => ({ default: m.hi })),
    es: () => import('./locales/es').then((m) => ({ default: m.es })),
    fr: () => import('./locales/fr').then((m) => ({ default: m.fr })),
    ar: () => import('./locales/ar').then((m) => ({ default: m.ar })),
    pt: () => import('./locales/pt').then((m) => ({ default: m.pt })),
};

export function normalizeLocale(raw?: string | null): SupportedLocale {
    if (!raw) return 'id';
    const base = raw.trim().toLowerCase().split(/[-_]/)[0];
    const match = SUPPORTED_LANGUAGES.find((lang) => lang.code === base);
    return match ? match.code : 'id';
}

export function getLanguageMeta(code?: string | null): LanguageOption {
    const normalized = normalizeLocale(code);
    return SUPPORTED_LANGUAGES.find((lang) => lang.code === normalized) ?? SUPPORTED_LANGUAGES[0];
}

export function applyDocumentLanguage(code: SupportedLocale): void {
    if (typeof document === 'undefined') return;
    const meta = getLanguageMeta(code);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
}

const isBrowser = typeof window !== 'undefined';

function readExplicitUserLocale(): SupportedLocale | null {
    if (!isBrowser) return null;

    try {
        const queryLang = new URLSearchParams(window.location.search).get('lang');
        if (queryLang) {
            return normalizeLocale(queryLang);
        }
    } catch {
        // Ignore URL parsing errors.
    }

    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) {
            return normalizeLocale(stored);
        }
    } catch {
        // Ignore storage errors (private mode / blocked storage).
    }

    // Never fall back to navigator.language so search crawlers (e.g. Googlebot en-US)
    // always index pure Bahasa Indonesia matching server-rendered <head> metadata and SSR HTML.
    return null;
}

// Initial SSR and synchronous hydration render always start in Bahasa Indonesia ('id').
export const INITIAL_LOCALE: SupportedLocale = 'id';

void i18n.use(initReactI18next).init({
    resources: {
        id: { translation: id },
    },
    lng: 'id',
    fallbackLng: 'id',
    returnEmptyString: true,
    supportedLngs: SUPPORTED_LANGUAGES.map((l) => l.code),
    nonExplicitSupportedLngs: true,
    interpolation: {
        escapeValue: false,
    },
    react: {
        useSuspense: false,
    },
});

export async function switchLanguage(next: SupportedLocale): Promise<void> {
    const target = normalizeLocale(next);
    if (target !== 'id' && !i18n.hasResourceBundle(target, 'translation')) {
        const loaded = await LOCALE_LOADERS[target]();
        i18n.addResourceBundle(target, 'translation', loaded.default, true, true);
    }
    await i18n.changeLanguage(target);
    applyDocumentLanguage(target);
    if (isBrowser) {
        try {
            window.localStorage.setItem(STORAGE_KEY, target);
        } catch {
            // Ignore storage errors.
        }
    }
}

if (isBrowser) {
    i18n.on('languageChanged', (lng) => {
        applyDocumentLanguage(normalizeLocale(lng));
    });

    const savedUserLocale = readExplicitUserLocale();
    if (savedUserLocale && savedUserLocale !== 'id') {
        queueMicrotask(() => {
            void switchLanguage(savedUserLocale);
        });
    } else {
        applyDocumentLanguage('id');
    }
}

export default i18n;
