import type { SupportedLocale } from './index';
import { FEATURES_CONTENT_ID } from './features/id';

export type PillarTabKey = 'tools' | 'hitl' | 'replan' | 'audit';

export interface FeaturesContent {
    hero: {
        engineLive: string;
        engineFallback: string;
        previewLabel: string;
        summaryEyebrow: string;
        summaryValue: string;
        summaryNote: string;
        gatesStatLabel: string;
        gatesStatSuffix: string;
        pmkStatLabel: string;
        gateRows: readonly [
            { title: string; note: string },
            { title: string; note: string },
            { title: string; note: string },
        ];
    };
    marqueeAria: string;
    modules: {
        heading: string;
        desc: string;
        cta: string;
        mod1Eyebrow: string;
        mod1Title: string;
        mod1Desc: string;
        forensicChecklist: readonly { code: string; text: string }[];
        discrepancyEyebrow: string;
        discrepancyTitle: string;
        discrepancyBadge: string;
        discrepancyCategories: readonly { code: string; title: string; desc: string; note: string }[];
        mod2Eyebrow: string;
        mod2Title: string;
        mod2Desc: string;
        taxMarginChecklist: readonly { code: string; text: string }[];
        marginRuleEyebrow: string;
        marginRuleTitle: string;
        formulaLabel: string;
        formulaBody: string;
        zonePrefix: string;
        marginRules: readonly { zone: string; rule: string; action: string }[];
    };
    walkthrough: {
        eyebrow: string;
        title: string;
        desc: string;
        enterCta: string;
        figureAlt: string;
        figureCaption: string;
        workspaces: readonly {
            step: string;
            route: string;
            icon: string;
            title: string;
            desc: string;
            points: readonly string[];
        }[];
        outputs: readonly { icon: string; code: string; title: string; desc: string; metric: string; sub: string }[];
        shots: readonly { src: string; alt: string; title: string; caption: string }[];
    };
    pillars: {
        eyebrow: string;
        title: string;
        desc: string;
        tablistAria: string;
        footerNote: string;
        footerCta: string;
        tabs: readonly {
            key: PillarTabKey;
            title: string;
            shortDesc: string;
            badge: string;
            heading: string;
            summary: string;
            items: readonly { code: string; label: string; meta: string; status: string }[];
        }[];
    };
    pmk: {
        eyebrow: string;
        title: string;
        desc: string;
        capLabel: string;
        rateBadge: string;
        barSafeTitle: string;
        barWarnTitle: string;
        barAlertTitle: string;
        barSafeLabel: string;
        barAlertLabel: string;
        fromCsv: string;
    };
    rbac: {
        eyebrow: string;
        desc: string;
        colRole: string;
        colIngest: string;
        colAgent: string;
        colAlerts: string;
        colAudit: string;
        rows: readonly {
            role: string;
            ingest: string;
            agent: string;
            gateAB: string;
            gateC: string;
            alerts: string;
            audit: string;
        }[];
    };
    lowerCards: {
        card1Title: string;
        card1Desc: string;
        card1Link: string;
        card2Title: string;
        card2Desc: string;
        card2Link: string;
    };
}

const FEATURES_LOADERS: Record<Exclude<SupportedLocale, 'id'>, () => Promise<FeaturesContent>> = {
    en: () => import('./features/en').then((m) => m.FEATURES_CONTENT_EN),
    zh: () => import('./features/zh').then((m) => m.FEATURES_CONTENT_ZH),
    hi: () => import('./features/hi').then((m) => m.FEATURES_CONTENT_HI),
    es: () => import('./features/es').then((m) => m.FEATURES_CONTENT_ES),
    fr: () => import('./features/fr').then((m) => m.FEATURES_CONTENT_FR),
    ar: () => import('./features/ar').then((m) => m.FEATURES_CONTENT_AR),
    pt: () => import('./features/pt').then((m) => m.FEATURES_CONTENT_PT),
};

const FEATURES_CACHE = new Map<SupportedLocale, FeaturesContent>([['id', FEATURES_CONTENT_ID]]);

export function getCachedFeaturesContent(locale: SupportedLocale): FeaturesContent {
    return FEATURES_CACHE.get(locale) ?? FEATURES_CONTENT_ID;
}

export async function loadFeaturesContent(locale: SupportedLocale): Promise<FeaturesContent> {
    const cached = FEATURES_CACHE.get(locale);
    if (cached) {
        return cached;
    }
    if (locale === 'id') {
        return FEATURES_CONTENT_ID;
    }
    const loaded = await FEATURES_LOADERS[locale]();
    FEATURES_CACHE.set(locale, loaded);
    return loaded;
}

export { FEATURES_CONTENT_ID };
