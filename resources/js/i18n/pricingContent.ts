import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { normalizeLocale, type SupportedLocale } from './index';
import { PRICING_CONTENT_ID } from './pricing/id';

export type MatrixCellValue = boolean | string;

export interface PricingMatrixGroup {
    group: string;
    rows: readonly {
        feature: string;
        detail: string;
        free: MatrixCellValue;
        plus: MatrixCellValue;
        pro: MatrixCellValue;
    }[];
}

export interface LocalizedPlanCopy {
    maxStoresLabel: string;
    tagline: string;
    features: readonly string[];
}

export interface PricingContent {
    section: {
        cycleAria: string;
        monthly: string;
        yearly: string;
        midtransLive: string;
        midtransSandbox: string;
        midtransUnconfigured: string;
        closeNotice: string;
        checkoutError: string;
        selectedBadge: string;
        activeBadge: string;
        forever: string;
        perYear: string;
        perMonth: string;
        monthlyEquiv: string;
        registerFree: string;
        registerPlan: string;
        currentPlanBtn: string;
        manageSuperAdmin: string;
        connectingMidtrans: string;
        switchToFree: string;
        activatePlan: string;
        viewWorkspacePlans: string;
        managedByOwner: string;
        paymentMethodsLabel: string;
        paymentCardLabel: string;
        plans: Record<'free' | 'plus' | 'pro', LocalizedPlanCopy>;
    };
    page: {
        eyebrow: string;
        title: string;
        subtitle: string;
        assurances: readonly [
            { title: string; desc: string },
            { title: string; desc: string },
            { title: string; desc: string },
        ];
        matrixEyebrow: string;
        matrixTitle: string;
        matrixDesc: string;
        matrixCaption: string;
        matrixFeatureCol: string;
        matrixPerMonth: string;
        included: string;
        notIncluded: string;
        groups: readonly PricingMatrixGroup[];
        faqEyebrow: string;
        faqTitle: string;
        faqDesc: string;
        faqs: readonly { q: string; a: string }[];
        ctaTitle: string;
        ctaSubtitle: string;
        ctaLabel: string;
        ctaBusyLabel: string;
        secondaryCtaLabel: string;
    };
}

const PRICING_LOADERS: Record<Exclude<SupportedLocale, 'id'>, () => Promise<PricingContent>> = {
    en: () => import('./pricing/en').then((m) => m.PRICING_CONTENT_EN),
    zh: () => import('./pricing/zh').then((m) => m.PRICING_CONTENT_ZH),
    hi: () => import('./pricing/hi').then((m) => m.PRICING_CONTENT_HI),
    es: () => import('./pricing/es').then((m) => m.PRICING_CONTENT_ES),
    fr: () => import('./pricing/fr').then((m) => m.PRICING_CONTENT_FR),
    ar: () => import('./pricing/ar').then((m) => m.PRICING_CONTENT_AR),
    pt: () => import('./pricing/pt').then((m) => m.PRICING_CONTENT_PT),
};

const PRICING_CACHE = new Map<SupportedLocale, PricingContent>([['id', PRICING_CONTENT_ID]]);

export function usePricingContent(): PricingContent {
    const { i18n } = useTranslation();
    const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
    const [content, setContent] = useState<PricingContent>(() => PRICING_CACHE.get(locale) ?? PRICING_CONTENT_ID);

    useEffect(() => {
        const cached = PRICING_CACHE.get(locale);
        if (cached) {
            setContent(cached);
            return;
        }
        if (locale === 'id') {
            return;
        }
        let cancelled = false;
        void PRICING_LOADERS[locale]().then((loaded) => {
            PRICING_CACHE.set(locale, loaded);
            if (!cancelled) {
                setContent(loaded);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [locale]);

    return content;
}

export { PRICING_CONTENT_ID };
