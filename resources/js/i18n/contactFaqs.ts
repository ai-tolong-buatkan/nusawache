import type { FaqStackItem } from '../components/FaqStackingCards';
import type { SupportedLocale } from './index';
import { CONTACT_FAQS_ID } from './faqs/id';

const FAQ_LOADERS: Record<Exclude<SupportedLocale, 'id'>, () => Promise<readonly FaqStackItem[]>> = {
    en: () => import('./faqs/en').then((m) => m.CONTACT_FAQS_EN),
    ar: () => import('./faqs/ar').then((m) => m.CONTACT_FAQS_AR),
    es: () => import('./faqs/es').then((m) => m.CONTACT_FAQS_ES),
    fr: () => import('./faqs/fr').then((m) => m.CONTACT_FAQS_FR),
    pt: () => import('./faqs/pt').then((m) => m.CONTACT_FAQS_PT),
    zh: () => import('./faqs/zh').then((m) => m.CONTACT_FAQS_ZH),
    hi: () => import('./faqs/hi').then((m) => m.CONTACT_FAQS_HI),
};

const FAQ_CACHE = new Map<SupportedLocale, readonly FaqStackItem[]>([['id', CONTACT_FAQS_ID]]);

export function getCachedContactFaqs(locale: SupportedLocale): readonly FaqStackItem[] {
    return FAQ_CACHE.get(locale) ?? CONTACT_FAQS_ID;
}

export async function loadContactFaqs(locale: SupportedLocale): Promise<readonly FaqStackItem[]> {
    const cached = FAQ_CACHE.get(locale);
    if (cached) {
        return cached;
    }
    if (locale === 'id') {
        return CONTACT_FAQS_ID;
    }
    const loaded = await FAQ_LOADERS[locale]();
    FAQ_CACHE.set(locale, loaded);
    return loaded;
}

export { CONTACT_FAQS_ID };
