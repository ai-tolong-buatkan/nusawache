import { Link, router } from '@inertiajs/react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountUpNumber } from '../components/CountUpNumber';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';
import { normalizeLocale } from '../i18n';
import {
    getCachedFeaturesContent,
    loadFeaturesContent,
    type FeaturesContent,
    type PillarTabKey,
} from '../i18n/featuresContent';

interface FeaturesProps {
    signedIn: boolean;
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    stats: {
        ordersAudited: number;
        storesConnected: number;
        gatesEnforced: number;
        coreFeatures: number;
        addonFeatures: number;
    };
}

interface RevealProps {
    variant?: 'up' | 'left' | 'right';
    delayMs?: number;
    className?: string;
    children: ReactNode;
}

function Reveal({ variant = 'up', delayMs = 0, className = '', children }: RevealProps) {
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    const variantClass =
        variant === 'left' ? 'kc-reveal-left' : variant === 'right' ? 'kc-reveal-right' : 'kc-reveal-up';

    return (
        <div
            ref={ref}
            data-visible={visible ? 'true' : 'false'}
            style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
            className={`kc-reveal ${variantClass} ${className}`}
        >
            {children}
        </div>
    );
}

const MARQUEE_ITEMS = [
    { icon: 'storefront', name: 'Shopee Seller' },
    { icon: 'shopping_bag', name: 'TikTok Shop' },
    { icon: 'local_mall', name: 'Tokopedia' },
    { icon: 'local_shipping', name: 'Biteship' },
    { icon: 'compare_arrows', name: 'RajaOngkir' },
    { icon: 'map', name: 'BinderByte' },
    { icon: 'account_balance', name: 'PMK 37/2025' },
    { icon: 'description', name: 'Coretax DJP' },
    { icon: 'payments', name: 'Midtrans Snap' },
    { icon: 'mail', name: 'Resend' },
    { icon: 'send', name: 'Telegram Bot' },
    { icon: 'verified_user', name: 'Google OAuth' },
    { icon: 'neurology', name: 'Google Gemini' },
    { icon: 'travel_explore', name: 'SerpApi' },
    { icon: 'document_scanner', name: 'Tesseract OCR' },
    { icon: 'lock', name: 'SHA-256 Audit' },
    { icon: 'memory', name: 'Laravel Rust' },
] as const;

const MARGIN_RULE_TONES = ['text-[#7A1F1A]', 'text-[#613E0E]', 'text-[#15473E]'] as const;
const GATE_ROW_IDS = ['GATE A', 'GATE B', 'GATE C'] as const;
const GATE_ROW_COLORS = ['text-[#7A1F1A]', 'text-[#4A551F]', 'text-[#15473E]'] as const;

export default function Features({ signedIn, aiEngineMode, stats }: FeaturesProps) {
    const { t, i18n } = useTranslation();
    const activeLocale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
    const [content, setContent] = useState<FeaturesContent>(() => getCachedFeaturesContent(activeLocale));
    const [entering, setEntering] = useState(false);
    const [activePillar, setActivePillar] = useState<PillarTabKey>('tools');

    useEffect(() => {
        let cancelled = false;
        const cached = getCachedFeaturesContent(activeLocale);
        if (activeLocale === 'id' || cached !== getCachedFeaturesContent('id')) {
            setContent(cached);
        }
        void loadFeaturesContent(activeLocale).then((loaded) => {
            if (!cancelled) {
                setContent(loaded);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [activeLocale]);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="features" signedIn={signedIn} />

            <main>
                {/* 1. Hero + Honest Structural 3D Preview */}
                <section className="relative overflow-hidden bg-[#E8DCC4] pt-[124px] sm:pt-[142px] pb-0">
                    <div className="credix-container">
                        <div className="max-w-[780px]">
                            <h1 className="kc-load-1 font-display text-[38px] sm:text-[52px] lg:text-[60px] font-medium leading-[1.12] tracking-[-0.025em] text-[#1F3D2B]">
                                {t('features.heroTitle')}
                            </h1>
                            <p className="kc-load-2 mt-5 font-body text-[16px] sm:text-[18px] leading-[1.55] text-[#1F3D2B]/82 max-w-[620px]">
                                {t('features.heroSubtitle')}
                            </p>
                            <div className="kc-load-3 mt-8 flex flex-wrap items-center gap-4">
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={enterSandbox}
                                    className="credix-btn-solid"
                                >
                                    {entering ? t('common.loading') : t('about.trySandbox450')}
                                </button>
                                <a
                                    href="#ruang-kerja"
                                    className="font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                                >
                                    {t('features.workspaceTitle')}
                                </a>
                            </div>
                        </div>

                        <div
                            className="relative mt-14 sm:mt-16 pb-20 sm:pb-28 isolate"
                            style={{ perspective: '3000px', perspectiveOrigin: '50% 100%' }}
                        >
                            <div
                                aria-hidden="true"
                                className="hidden lg:block absolute inset-x-10 top-6 bottom-12 rounded-[36px] bg-[#1F3D2B]/14 z-0"
                                style={{
                                    transform:
                                        'translate3d(24px, 30px, 0) rotateX(18deg) rotateY(14deg) rotateZ(-14deg)',
                                }}
                            />
                            <div className="relative z-10 mx-auto max-w-[1040px] lg:[transform:rotateX(16deg)_rotateY(12deg)_rotateZ(-10deg)]">
                                <div className="rounded-[34px] credix-bezel">
                                    <div className="rounded-[28px] bg-[#FAF8F3] credix-shadow overflow-hidden border border-[#1F3D2B]/12">
                                        <div className="px-6 py-4 bg-[#1F3D2B] text-[#FAF8F3] flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <span className="font-display text-[14px] font-extrabold uppercase tracking-[0.04em]">
                                                    Nusawache Command
                                                </span>
                                                <span className="font-body text-[12px] text-[#ACBD5E]">
                                                    {aiEngineMode === 'gemini_live'
                                                        ? content.hero.engineLive
                                                        : content.hero.engineFallback}
                                                </span>
                                            </div>
                                            <span className="font-body text-[12px] text-[#E8DCC4]">
                                                {content.hero.previewLabel}
                                            </span>
                                        </div>

                                        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-5">
                                            <div
                                                className="nw-drop-slot md:col-span-5 rounded-[22px] bg-[#1F3D2B] text-[#FAF8F3] p-5 flex flex-col justify-between gap-4"
                                                style={{ '--nw-slot-delay': '120ms' } as CSSProperties}
                                            >
                                                <div>
                                                    <p className="font-mono text-[11px] text-[#ACBD5E] uppercase">
                                                        {content.hero.summaryEyebrow}
                                                    </p>
                                                    <p className="mt-1 font-mono text-[24px] sm:text-[28px] font-bold">
                                                        {content.hero.summaryValue}
                                                    </p>
                                                    <p className="mt-1 font-body text-[13px] text-[#E8DCC4]/88">
                                                        {content.hero.summaryNote}
                                                    </p>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2.5">
                                                    <div className="rounded-[14px] bg-white/10 p-3">
                                                        <p className="font-label text-[11px] text-[#E8DCC4]">
                                                            {content.hero.gatesStatLabel}
                                                        </p>
                                                        <p className="font-mono text-[18px] font-bold mt-0.5">
                                                            <CountUpNumber
                                                                value={stats.gatesEnforced}
                                                                suffix={content.hero.gatesStatSuffix}
                                                                durationMs={900}
                                                            />
                                                        </p>
                                                    </div>
                                                    <div className="rounded-[14px] bg-white/10 p-3">
                                                        <p className="font-label text-[11px] text-[#E8DCC4]">
                                                            {content.hero.pmkStatLabel}
                                                        </p>
                                                        <p className="font-mono text-[18px] font-bold text-[#ACBD5E] mt-0.5">
                                                            Rp 500 Jt
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="md:col-span-7 flex flex-col gap-3">
                                                {content.hero.gateRows.map((row, idx) => (
                                                    <div
                                                        key={GATE_ROW_IDS[idx]}
                                                        style={
                                                            {
                                                                '--nw-slot-delay': `${210 + idx * 90}ms`,
                                                            } as CSSProperties
                                                        }
                                                        className="nw-drop-slot rounded-[16px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span className="font-mono text-[11px] font-bold text-[#4A551F] shrink-0">
                                                                {GATE_ROW_IDS[idx]}
                                                            </span>
                                                            <span className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                                                {row.title}
                                                            </span>
                                                        </div>
                                                        <span
                                                            className={`font-body text-[12px] font-medium shrink-0 ${GATE_ROW_COLORS[idx]}`}
                                                        >
                                                            {row.note}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] credix-hero-fade"
                    />
                </section>

                {/* 2. Ecosystem Marquee Strip */}
                <section aria-label={content.marqueeAria} className="py-10 sm:py-12">
                    <div className="credix-container">
                        <div className="relative overflow-hidden py-2">
                            <div
                                aria-hidden="true"
                                className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-[100px] credix-fade-left z-10"
                            />
                            <div
                                aria-hidden="true"
                                className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-[100px] credix-fade-right z-10"
                            />
                            <div className="credix-marquee-track">
                                {MARQUEE_ITEMS.map((item) => (
                                    <div
                                        key={`a-${item.name}`}
                                        className="flex items-center gap-1.5 sm:gap-2.5 px-4 sm:px-8 text-[#1F3D2B]/70 font-display text-[14px] sm:text-[17px] font-semibold tracking-[-0.01em] whitespace-nowrap"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[18px] sm:text-[22px] text-[#4A551F]"
                                            aria-hidden="true"
                                        >
                                            {item.icon}
                                        </span>
                                        <span>{item.name}</span>
                                    </div>
                                ))}
                                <div
                                    className="credix-marquee-dup flex items-center"
                                    aria-hidden="true"
                                    data-nosnippet=""
                                >
                                    {MARQUEE_ITEMS.map((item) => (
                                        <div
                                            key={`b-${item.name}`}
                                            className="flex items-center gap-1.5 sm:gap-2.5 px-4 sm:px-8 text-[#1F3D2B]/70 font-display text-[14px] sm:text-[17px] font-semibold tracking-[-0.01em] whitespace-nowrap"
                                        >
                                            <span
                                                className="material-symbols-outlined text-[18px] sm:text-[22px] text-[#4A551F]"
                                                aria-hidden="true"
                                            >
                                                {item.icon}
                                            </span>
                                            <span>{item.name}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="credix-line mt-8" />
                    </div>
                </section>

                {/* 3. Two Alternating Feature Modules (Pure Factual Capabilities, Zero Fake Orders/SKUs) */}
                <section className="credix-container py-16 sm:py-24">
                    <Reveal className="flex flex-col gap-6">
                        <h2 className="font-display text-[32px] sm:text-[46px] font-medium leading-[1.18] tracking-[-0.02em] max-w-[740px]">
                            {content.modules.heading}
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-[1.2fr_auto] gap-6 items-end pb-8 border-b border-[#1F3D2B]/16">
                            <p className="font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78 max-w-[640px]">
                                {content.modules.desc}
                            </p>
                            <Link href="/contact" className="credix-btn justify-self-start md:justify-self-end">
                                {content.modules.cta}
                            </Link>
                        </div>
                    </Reveal>

                    {/* Module Card 1 */}
                    <Reveal className="mt-10 rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
                        <div className="flex flex-col gap-6">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {content.modules.mod1Eyebrow}
                                </span>
                                <h3 className="mt-3 font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    {content.modules.mod1Title}
                                </h3>
                                <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    {content.modules.mod1Desc}
                                </p>
                            </div>
                            <ul className="flex flex-col gap-4">
                                {content.modules.forensicChecklist.map((item) => (
                                    <li key={item.code} className="flex items-start gap-3.5">
                                        <span
                                            aria-hidden="true"
                                            className="w-[28px] h-[28px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                        >
                                            <span className="material-symbols-outlined text-[16px]">check</span>
                                        </span>
                                        <span className="font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/88">
                                            <strong className="font-mono text-[13px] mr-1.5 text-[#4A551F]">
                                                {item.code}
                                            </strong>
                                            {item.text}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-5 sm:p-6 credix-shadow">
                            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#1F3D2B]/12">
                                <div>
                                    <p className="font-label text-[12px] text-[#355240]">
                                        {content.modules.discrepancyEyebrow}
                                    </p>
                                    <p className="font-display text-[18px] font-semibold mt-0.5">
                                        {content.modules.discrepancyTitle}
                                    </p>
                                </div>
                                <span className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                    {content.modules.discrepancyBadge}
                                </span>
                            </div>

                            <div className="mt-4 flex flex-col gap-3">
                                {content.modules.discrepancyCategories.map((item) => (
                                    <div
                                        key={item.code}
                                        className="rounded-[16px] bg-[#E8DCC4]/55 p-4 flex flex-col gap-1.5"
                                    >
                                        <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                            {item.code}
                                        </span>
                                        <p className="font-display text-[16px] font-semibold text-[#1F3D2B]">
                                            {item.title}
                                        </p>
                                        <p className="font-body text-[13.5px] text-[#355240]">{item.desc}</p>
                                        <p className="font-body text-[12px] font-medium text-[#4A551F] pt-1">
                                            {item.note}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Reveal>

                    {/* Module Card 2: Real Classification Thresholds & Formula (Zero Fake SKU Data) */}
                    <Reveal className="mt-8 rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
                        <div className="order-2 lg:order-1 rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-5 sm:p-6 credix-shadow">
                            <div className="pb-4 border-b border-[#1F3D2B]/12">
                                <p className="font-label text-[12px] text-[#355240]">
                                    {content.modules.marginRuleEyebrow}
                                </p>
                                <p className="font-display text-[18px] font-semibold mt-0.5">
                                    {content.modules.marginRuleTitle}
                                </p>
                            </div>

                            <div className="mt-4 rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] px-4 py-3.5 font-mono text-[12.5px] leading-relaxed">
                                <span className="text-[#ACBD5E]">{content.modules.formulaLabel}</span>
                                {content.modules.formulaBody}
                            </div>

                            <div className="mt-4 flex flex-col gap-3">
                                {content.modules.marginRules.map((item, idx) => (
                                    <div
                                        key={item.zone}
                                        className="rounded-[16px] bg-[#E8DCC4]/55 p-4 flex flex-col gap-1"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`font-display text-[15.5px] font-bold ${MARGIN_RULE_TONES[idx] ?? 'text-[#1F3D2B]'}`}
                                            >
                                                {content.modules.zonePrefix} {item.zone}
                                            </span>
                                            <span className="font-mono text-[12px] font-semibold text-[#1F3D2B]">
                                                {item.rule}
                                            </span>
                                        </div>
                                        <p className="font-body text-[13.5px] text-[#355240]">{item.action}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="order-1 lg:order-2 flex flex-col gap-6">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {content.modules.mod2Eyebrow}
                                </span>
                                <h3 className="mt-3 font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    {content.modules.mod2Title}
                                </h3>
                                <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    {content.modules.mod2Desc}
                                </p>
                            </div>
                            <ul className="flex flex-col gap-4">
                                {content.modules.taxMarginChecklist.map((item) => (
                                    <li key={item.code} className="flex items-start gap-3.5">
                                        <span
                                            aria-hidden="true"
                                            className="w-[28px] h-[28px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                        >
                                            <span className="material-symbols-outlined text-[16px]">check</span>
                                        </span>
                                        <span className="font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/88">
                                            <strong className="font-mono text-[13px] mr-1.5 text-[#4A551F]">
                                                {item.code}
                                            </strong>
                                            {item.text}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </Reveal>
                </section>

                {/* 4. Full Application Walkthrough (6 Workspace Pages) + 3 Output Cards */}
                <section id="ruang-kerja" className="credix-container py-14 sm:py-22 scroll-mt-[90px]">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1.28fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px] flex flex-col gap-5">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {content.walkthrough.eyebrow}
                            </span>
                            <h2 className="font-display text-[30px] sm:text-[42px] font-medium leading-[1.18] tracking-[-0.02em]">
                                {content.walkthrough.title}
                            </h2>
                            <p className="font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                                {content.walkthrough.desc}
                            </p>
                            <div className="pt-2">
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={enterSandbox}
                                    className="credix-btn-solid"
                                >
                                    {entering ? t('common.loading') : content.walkthrough.enterCta}
                                </button>
                            </div>
                            <figure className="mt-3 max-w-[360px]">
                                <div className="aspect-[4/5] w-full rounded-[24px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                    <picture>
                                        <source srcSet="/images/credix/packing-station-full.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/packing-station-full.jpg"
                                            alt={content.walkthrough.figureAlt}
                                            loading="lazy"
                                            width={1080}
                                            height={1620}
                                            className="w-full h-full object-cover object-[50%_20%]"
                                        />
                                    </picture>
                                </div>
                                <figcaption className="mt-2.5 font-body text-[13px] leading-[1.5] text-[#355240]">
                                    {content.walkthrough.figureCaption}
                                </figcaption>
                            </figure>
                        </Reveal>

                        <div className="border-t border-[#1F3D2B]/16">
                            {content.walkthrough.workspaces.map((mod) => (
                                <Reveal
                                    key={mod.route}
                                    className="py-7 border-b border-[#1F3D2B]/16 flex flex-col gap-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono text-[12px] font-bold text-[#4A551F] tabular-nums">
                                                {mod.step}
                                            </span>
                                            <span
                                                className="material-symbols-outlined text-[20px] text-[#1F3D2B]"
                                                aria-hidden="true"
                                            >
                                                {mod.icon}
                                            </span>
                                            <h3 className="font-display text-[20px] sm:text-[22px] font-medium leading-[1.25] text-[#1F3D2B]">
                                                {mod.title}
                                            </h3>
                                        </div>
                                        {signedIn ? (
                                            <Link
                                                href={mod.route}
                                                className="font-mono text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] transition-colors shrink-0"
                                            >
                                                {mod.route}
                                            </Link>
                                        ) : (
                                            <span className="font-mono text-[12.5px] font-medium text-[#355240] shrink-0">
                                                {mod.route}
                                            </span>
                                        )}
                                    </div>
                                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80 pl-0 sm:pl-[52px]">
                                        {mod.desc}
                                    </p>
                                    <p className="font-label text-[13px] font-semibold text-[#4A551F] pl-0 sm:pl-[52px]">
                                        {mod.points.join(' · ')}
                                    </p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
                        {content.walkthrough.outputs.map((card, idx) => (
                            <Reveal
                                key={card.code}
                                delayMs={idx * 70}
                                className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 flex flex-col justify-between gap-6"
                            >
                                <div>
                                    <div className="w-11 h-11 rounded-[12px] bg-[#1F3D2B] text-[#E8DCC4] inline-flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                            {card.icon}
                                        </span>
                                    </div>
                                    <p className="mt-5 font-mono text-[11px] font-semibold tracking-[0.04em] text-[#4A551F]">
                                        {card.code}
                                    </p>
                                    <h3 className="mt-1.5 font-display text-[22px] font-medium leading-[1.25]">
                                        {card.title}
                                    </h3>
                                    <p className="mt-2.5 font-body text-[15px] leading-[1.6] text-[#1F3D2B]/80">
                                        {card.desc}
                                    </p>
                                </div>
                                <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-3.5">
                                    <p className="font-mono text-[20px] font-bold">{card.metric}</p>
                                    <p className="font-body text-[12.5px] text-[#355240] mt-0.5">{card.sub}</p>
                                </div>
                            </Reveal>
                        ))}
                    </div>

                    <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {content.walkthrough.shots.map((shot, idx) => (
                            <Reveal key={shot.src} delayMs={idx * 55}>
                                <figure className="flex flex-col gap-2.5">
                                    <div className="aspect-[16/10] w-full rounded-[20px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                        <picture>
                                            <source srcSet={shot.src.replace(/\.jpg$/, '.webp')} type="image/webp" />
                                            <img
                                                src={shot.src}
                                                alt={shot.alt}
                                                loading="lazy"
                                                width={1280}
                                                height={853}
                                                className="w-full h-full object-cover object-center"
                                            />
                                        </picture>
                                    </div>
                                    <figcaption className="flex flex-col gap-0.5 px-0.5">
                                        <span className="font-display text-[17px] font-medium leading-[1.3] text-[#1F3D2B]">
                                            {shot.title}
                                        </span>
                                        <span className="font-body text-[13.5px] leading-[1.5] text-[#355240]">
                                            {shot.caption}
                                        </span>
                                    </figcaption>
                                </figure>
                            </Reveal>
                        ))}
                    </div>
                </section>

                {/* 5. Vertical Interactive Tabs (4 Pillars) */}
                <section id="gerbang-fitur" className="credix-container py-16 sm:py-24 scroll-mt-[90px]">
                    <Reveal className="max-w-[760px]">
                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                            {content.pillars.eyebrow}
                        </span>
                        <h2 className="mt-3 font-display text-[32px] sm:text-[46px] font-medium leading-[1.18] tracking-[-0.02em]">
                            {content.pillars.title}
                        </h2>
                        <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                            {content.pillars.desc}
                        </p>
                    </Reveal>

                    <div className="mt-10 grid grid-cols-1 lg:grid-cols-[0.42fr_0.58fr] gap-6 lg:gap-8 items-stretch">
                        <div role="tablist" aria-label={content.pillars.tablistAria} className="flex flex-col gap-3.5">
                            {content.pillars.tabs.map((tab) => {
                                const isActive = tab.key === activePillar;
                                return (
                                    <button
                                        key={tab.key}
                                        id={`pillar-tab-${tab.key}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        aria-controls={`pillar-panel-${tab.key}`}
                                        onClick={() => setActivePillar(tab.key)}
                                        className={
                                            isActive
                                                ? 'relative overflow-hidden text-left rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] py-6 px-6 transition-[background-color,color,padding,box-shadow] duration-300 credix-shadow'
                                                : 'relative overflow-hidden text-left rounded-[16px] bg-[#E8DCC4] text-[#1F3D2B] py-5 px-6 hover:bg-[#DFD0B2] transition-colors duration-300'
                                        }
                                    >
                                        <span className="block font-display text-[19px] sm:text-[21px] font-medium leading-[1.25]">
                                            {tab.title}
                                        </span>
                                        <span
                                            className={
                                                isActive
                                                    ? 'block mt-2.5 font-body text-[14.5px] leading-[1.55] text-[#E8DCC4]/92'
                                                    : 'block mt-1.5 font-body text-[14px] leading-[1.5] text-[#1F3D2B]/74'
                                            }
                                        >
                                            {tab.shortDesc}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {content.pillars.tabs.map((pillar) => {
                            const isActive = pillar.key === activePillar;
                            return (
                                <div
                                    key={pillar.key}
                                    id={`pillar-panel-${pillar.key}`}
                                    role="tabpanel"
                                    aria-labelledby={`pillar-tab-${pillar.key}`}
                                    hidden={!isActive}
                                    className="kc-tab-enter rounded-[32px] sm:rounded-[36px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-6 sm:p-10 flex flex-col justify-between gap-7"
                                >
                                    <div>
                                        <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                            {pillar.badge}
                                        </span>
                                        <h3 className="mt-3 font-display text-[26px] sm:text-[32px] font-medium leading-[1.2] tracking-[-0.02em]">
                                            {pillar.heading}
                                        </h3>
                                        <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                            {pillar.summary}
                                        </p>

                                        <div className="mt-6 flex flex-col gap-3">
                                            {pillar.items.map((item) => (
                                                <div
                                                    key={item.code}
                                                    className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2.5 flex-wrap">
                                                            <span className="font-mono text-[11px] font-bold text-[#4A551F]">
                                                                {item.code}
                                                            </span>
                                                            <span className="font-mono text-[13.5px] font-semibold text-[#1F3D2B] break-all">
                                                                {item.label}
                                                            </span>
                                                        </div>
                                                        <p className="mt-1 font-body text-[13.5px] text-[#355240]">
                                                            {item.meta}
                                                        </p>
                                                    </div>
                                                    <span className="self-start sm:self-center font-body text-[12.5px] font-semibold text-[#4A551F] shrink-0">
                                                        {item.status}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#1F3D2B]/14">
                                        <p className="font-body text-[13.5px] text-[#1F3D2B]/78">
                                            {content.pillars.footerNote}
                                        </p>
                                        <button
                                            type="button"
                                            disabled={entering}
                                            onClick={enterSandbox}
                                            className="credix-btn-solid"
                                        >
                                            {entering ? t('common.loading') : content.pillars.footerCta}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* 6. Official PMK 37/2025 Regulation Threshold Card (Zero Fake Revenue Data) */}
                <section className="credix-container pb-16 sm:pb-24">
                    <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-[50px] grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-10 items-center">
                        <div>
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {content.pmk.eyebrow}
                            </span>
                            <h2 className="mt-3 font-display text-[28px] sm:text-[36px] font-medium leading-[1.2] tracking-[-0.02em]">
                                {content.pmk.title}
                            </h2>
                            <p className="mt-3 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                {content.pmk.desc}
                            </p>
                        </div>

                        <div className="rounded-[22px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-6">
                            <div className="flex items-end justify-between gap-4">
                                <div>
                                    <p className="font-label text-[12px] text-[#355240]">{content.pmk.capLabel}</p>
                                    <p className="mt-1 font-mono text-[26px] font-bold tabular-nums">Rp 500.000.000</p>
                                </div>
                                <span className="font-mono text-[14px] font-bold text-[#4A551F]">
                                    {content.pmk.rateBadge}
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-[85fr_10fr_5fr] h-3 rounded-full overflow-hidden border border-[#1F3D2B]/12">
                                <div className="bg-[#ACBD5E]" title={content.pmk.barSafeTitle} />
                                <div className="bg-[#D9A74A]" title={content.pmk.barWarnTitle} />
                                <div className="bg-[#B84A44]" title={content.pmk.barAlertTitle} />
                            </div>
                            <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#355240]">
                                <span>{content.pmk.barSafeLabel}</span>
                                <span>{content.pmk.barAlertLabel}</span>
                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">Shopee</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">TikTok Shop</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                                <div className="rounded-[12px] bg-[#E8DCC4]/60 p-3">
                                    <p className="font-label text-[11px] font-semibold text-[#1F3D2B]">Tokopedia</p>
                                    <p className="font-body text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </Reveal>

                    {/* 4-Role Server-Enforced RBAC Matrix */}
                    <Reveal className="mt-10 rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-6 sm:p-9">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1F3D2B]/14">
                            <div>
                                <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                    {content.rbac.eyebrow}
                                </span>
                                <h2 className="mt-2 font-display text-[26px] sm:text-[32px] font-medium leading-[1.2] tracking-[-0.02em]">
                                    {t('features.rbacTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[14.5px] leading-[1.55] text-[#1F3D2B]/78 max-w-[420px]">
                                {content.rbac.desc}
                            </p>
                        </div>

                        <div className="mt-6 overflow-x-auto">
                            <table className="w-full min-w-[760px] text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/16">
                                        <th className="py-3 pr-4 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {content.rbac.colRole}
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {content.rbac.colIngest}
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {content.rbac.colAgent}
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {t('features.rbacColGateAB')}
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {t('features.rbacColGateC')}
                                        </th>
                                        <th className="py-3 px-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {content.rbac.colAlerts}
                                        </th>
                                        <th className="py-3 pl-3 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240]">
                                            {content.rbac.colAudit}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {content.rbac.rows.map((row) => (
                                        <tr
                                            key={row.role}
                                            className="border-b border-[#1F3D2B]/10 last:border-b-0 align-top"
                                        >
                                            <td className="py-4 pr-4 font-display text-[15px] font-semibold text-[#1F3D2B] whitespace-nowrap">
                                                {row.role}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.ingest}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.agent}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.gateAB === '__FINANCE_GATE_AB__'
                                                    ? t('features.rbacFinanceGateAB')
                                                    : row.gateAB}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.gateC}
                                            </td>
                                            <td className="py-4 px-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.alerts}
                                            </td>
                                            <td className="py-4 pl-3 font-body text-[13.5px] text-[#1F3D2B]/84">
                                                {row.audit}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Reveal>

                    {/* 2-Column Lower Cards */}
                    <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-7">
                        <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-10 flex flex-col justify-between gap-6">
                            <div>
                                <div className="w-12 h-12 rounded-[14px] bg-[#1F3D2B] text-[#E8DCC4] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                                        picture_as_pdf
                                    </span>
                                </div>
                                <h3 className="mt-5 font-display text-[24px] sm:text-[28px] font-medium leading-[1.2]">
                                    {content.lowerCards.card1Title}
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                    {content.lowerCards.card1Desc}
                                </p>
                            </div>
                            <Link
                                href="/blog"
                                className="inline-flex items-center gap-1.5 font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                            >
                                {content.lowerCards.card1Link}
                            </Link>
                        </Reveal>

                        <Reveal
                            delayMs={80}
                            className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-7 sm:p-10 flex flex-col justify-between gap-6"
                        >
                            <div>
                                <div className="w-12 h-12 rounded-[14px] bg-[#ACBD5E] text-[#1F3D2B] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                                        dataset
                                    </span>
                                </div>
                                <h3 className="mt-5 font-display text-[24px] sm:text-[28px] font-medium leading-[1.2]">
                                    {content.lowerCards.card2Title}
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                    {content.lowerCards.card2Desc}
                                </p>
                            </div>
                            <Link
                                href="/about"
                                className="inline-flex items-center gap-1.5 font-label text-[15px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] transition-colors"
                            >
                                {content.lowerCards.card2Link}
                            </Link>
                        </Reveal>
                    </div>
                </section>

                {/* 7. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
