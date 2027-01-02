import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountUpNumber } from '../components/CountUpNumber';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal, usePrefersReducedMotion } from '../hooks/useScrollMotion';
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
    const reduced = usePrefersReducedMotion();
    const [activePillar, setActivePillar] = useState<PillarTabKey>('tools');
    const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
    const wsSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const wsCardRefs = useRef<(HTMLDivElement | null)[]>([]);
    const wsLastTransformsRef = useRef<string[]>([]);

    const workspaceCount = content.walkthrough.workspaces.length;

    // Mobile-only (< 768px) sticky stacking depth animation; desktop stays flat and static.
    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }
        const clearTransforms = () => {
            for (const el of wsCardRefs.current) {
                if (el) {
                    el.style.transform = '';
                }
            }
            wsLastTransformsRef.current = [];
        };
        if (reduced) {
            clearTransforms();
            return;
        }

        let rafId: number | null = null;
        const updateStackDepth = () => {
            rafId = null;
            if (window.innerWidth >= 768) {
                clearTransforms();
                return;
            }
            const baseTop = 82;
            const stepOffset = 10;
            const slotRects = wsSlotRefs.current.map((slot) => (slot ? slot.getBoundingClientRect() : null));

            for (let i = 0; i < workspaceCount; i += 1) {
                const cardEl = wsCardRefs.current[i];
                const slotRect = slotRects[i];
                if (!cardEl || !slotRect) {
                    continue;
                }
                let depthSum = 0;
                const pinTop = baseTop + i * stepOffset;
                for (let j = i + 1; j < workspaceCount; j += 1) {
                    const nextRect = slotRects[j];
                    if (!nextRect) {
                        continue;
                    }
                    const nextPinTop = baseTop + j * stepOffset;
                    const travel = Math.max(120, slotRect.height + 20);
                    const raw = (nextPinTop + travel - nextRect.top) / travel;
                    const clamped = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
                    if (clamped > 0 && slotRect.top <= pinTop + 2) {
                        depthSum += clamped;
                    }
                }
                const nextTransform =
                    depthSum > 0.001
                        ? `translate3d(0, ${(-Math.min(16, depthSum * 4)).toFixed(2)}px, 0) scale(${Math.max(0.9, 1 - depthSum * 0.028).toFixed(4)})`
                        : '';
                if (wsLastTransformsRef.current[i] !== nextTransform) {
                    wsLastTransformsRef.current[i] = nextTransform;
                    cardEl.style.transform = nextTransform;
                }
            }
        };
        const schedule = () => {
            if (rafId === null) {
                rafId = window.requestAnimationFrame(updateStackDepth);
            }
        };
        updateStackDepth();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        };
    }, [reduced, workspaceCount]);

    const toggleChecklistItem = (code: string) => {
        setExpandedItems((prev) => ({ ...prev, [code]: !prev[code] }));
    };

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
                            <h1 className="kc-load-1 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[60px] font-bold leading-[1.15] md:leading-tight lg:leading-[1.12] tracking-tight text-[#1F3D2B]">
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
                            className="relative mt-6 md:mt-16 pb-8 md:pb-28 isolate"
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
                                        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-[#1F3D2B] text-[#FAF8F3] flex flex-wrap items-center justify-between gap-2 md:gap-3">
                                            <div className="flex flex-wrap items-center justify-between gap-1.5 md:justify-start md:gap-3 w-full md:w-auto min-w-0">
                                                <span className="font-display text-[13px] sm:text-[14px] font-extrabold uppercase tracking-[0.04em] whitespace-nowrap">
                                                    Nusawache Command
                                                </span>
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ACBD5E]/15 border border-[#ACBD5E]/35 px-2.5 py-0.5 font-body text-[11px] font-medium text-[#ACBD5E] whitespace-nowrap md:rounded-none md:border-0 md:bg-transparent md:p-0 md:text-[12px] md:font-normal">
                                                    <span
                                                        aria-hidden="true"
                                                        className="w-1.5 h-1.5 rounded-full bg-[#ACBD5E] shrink-0 md:hidden"
                                                    />
                                                    {aiEngineMode === 'gemini_live'
                                                        ? content.hero.engineLive
                                                        : content.hero.engineFallback}
                                                </span>
                                            </div>
                                            <span className="font-body text-[12px] text-[#E8DCC4]">
                                                {content.hero.previewLabel}
                                            </span>
                                        </div>

                                        <div className="p-4 sm:p-6 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5">
                                            <div
                                                className="nw-drop-slot md:col-span-5 min-w-0 w-full overflow-hidden rounded-[22px] bg-[#1F3D2B] text-[#FAF8F3] p-4 md:p-5 flex flex-col justify-between gap-4 shadow-md md:shadow-none"
                                                style={{ '--nw-slot-delay': '120ms' } as CSSProperties}
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-mono text-[11px] text-[#ACBD5E] uppercase">
                                                        {content.hero.summaryEyebrow}
                                                    </p>
                                                    <p className="mt-1 font-mono text-xl sm:text-2xl md:text-[28px] font-bold leading-tight break-words tabular-nums">
                                                        {content.hero.summaryValue}
                                                    </p>
                                                    <p className="mt-1 font-body text-[13px] leading-relaxed text-[#E8DCC4]/88">
                                                        {content.hero.summaryNote}
                                                    </p>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2.5 w-full">
                                                    <div className="min-w-0 w-full overflow-hidden rounded-2xl md:rounded-[14px] bg-white/10 border border-white/15 md:border-transparent p-3.5 md:p-3 shadow-sm md:shadow-none">
                                                        <p className="font-label text-[11px] sm:text-xs text-[#E8DCC4] truncate">
                                                            {content.hero.gatesStatLabel}
                                                        </p>
                                                        <p className="font-mono text-lg sm:text-xl leading-tight font-bold tabular-nums mt-0.5 whitespace-nowrap truncate">
                                                            <CountUpNumber
                                                                value={stats.gatesEnforced}
                                                                suffix={content.hero.gatesStatSuffix}
                                                                durationMs={900}
                                                            />
                                                        </p>
                                                    </div>
                                                    <div className="min-w-0 w-full overflow-hidden rounded-2xl md:rounded-[14px] bg-[#ACBD5E]/16 md:bg-white/10 border border-[#ACBD5E]/45 md:border-transparent p-3.5 md:p-3 shadow-sm md:shadow-none">
                                                        <p className="font-label text-[11px] sm:text-xs text-[#E8DCC4] truncate">
                                                            {content.hero.pmkStatLabel}
                                                        </p>
                                                        <p className="font-mono text-lg sm:text-xl leading-tight font-bold tabular-nums text-[#ACBD5E] mt-0.5 whitespace-nowrap truncate">
                                                            Rp 500 Jt
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="md:col-span-7 min-w-0 flex flex-col gap-2.5 md:gap-3">
                                                {content.hero.gateRows.map((row, idx) => (
                                                    <div
                                                        key={GATE_ROW_IDS[idx]}
                                                        style={
                                                            {
                                                                '--nw-slot-delay': `${210 + idx * 90}ms`,
                                                            } as CSSProperties
                                                        }
                                                        className="nw-drop-slot min-w-0 overflow-hidden rounded-2xl md:rounded-[16px] bg-white/85 md:bg-[#E8DCC4]/65 border border-[#1F3D2B]/10 shadow-sm md:shadow-none px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 md:gap-3"
                                                    >
                                                        <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
                                                            <span className="inline-flex items-center rounded-full bg-[#E8DCC4] px-2.5 py-0.5 md:rounded-none md:bg-transparent md:p-0 font-mono text-[11px] font-bold text-[#4A551F] shrink-0">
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
                <section aria-label={content.marqueeAria} className="py-2.5 sm:py-3.5 md:py-12">
                    <div className="credix-container">
                        <div className="relative overflow-hidden py-1 sm:py-1.5 md:py-2">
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
                                        className="flex items-center gap-1.5 sm:gap-2 md:gap-2.5 px-2.5 sm:px-4 md:px-8 text-[#1F3D2B]/70 font-display text-[11px] sm:text-xs md:text-[17px] font-medium md:font-semibold tracking-[-0.01em] whitespace-nowrap"
                                    >
                                        <span
                                            className="material-symbols-outlined h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-auto md:w-auto text-[14px] sm:text-[16px] md:text-[22px] leading-none inline-flex items-center justify-center shrink-0 text-[#4A551F]"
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
                                            className="flex items-center gap-1.5 sm:gap-2 md:gap-2.5 px-2.5 sm:px-4 md:px-8 text-[#1F3D2B]/70 font-display text-[11px] sm:text-xs md:text-[17px] font-medium md:font-semibold tracking-[-0.01em] whitespace-nowrap"
                                        >
                                            <span
                                                className="material-symbols-outlined h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-auto md:w-auto text-[14px] sm:text-[16px] md:text-[22px] leading-none inline-flex items-center justify-center shrink-0 text-[#4A551F]"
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
                        <div className="credix-line mt-3 sm:mt-4 md:mt-8" />
                    </div>
                </section>

                {/* 3. Two Alternating Feature Modules (Pure Factual Capabilities, Zero Fake Orders/SKUs) */}
                <section className="bg-white/60 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-20 md:pb-0 lg:pt-24">
                    <div className="credix-container">
                    <Reveal className="flex flex-col gap-4 md:gap-6">
                        <h2 className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-[46px] font-medium leading-tight lg:leading-[1.18] tracking-tight lg:tracking-[-0.02em] max-w-[740px]">
                            {content.modules.heading}
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-[1.2fr_auto] gap-5 md:gap-6 items-end pb-6 md:pb-8 border-b border-[#1F3D2B]/16">
                            <p className="font-body text-[15px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/78 max-w-[640px]">
                                {content.modules.desc}
                            </p>
                            <Link href="/contact" className="credix-btn justify-self-start md:justify-self-end">
                                {content.modules.cta}
                            </Link>
                        </div>
                    </Reveal>

                    {/* Module Card 1 */}
                    <Reveal className="mt-6 md:mt-10 rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-4 sm:p-6 md:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-10 lg:gap-12 items-center">
                        <div className="flex flex-col space-y-3 md:space-y-4">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {content.modules.mod1Eyebrow}
                                </span>
                                <h3 className="mt-3 font-display text-2xl sm:text-3xl md:text-[34px] font-medium leading-tight md:leading-[1.2] tracking-tight md:tracking-[-0.02em]">
                                    {content.modules.mod1Title}
                                </h3>
                                <p className="mt-3 font-body text-[15px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/80">
                                    {content.modules.mod1Desc}
                                </p>
                            </div>
                            <ul className="flex flex-col space-y-3 md:space-y-4">
                                {content.modules.forensicChecklist.map((item) => {
                                    const isOpen = Boolean(expandedItems[item.code]);
                                    return (
                                        <li
                                            key={item.code}
                                            className="rounded-2xl border border-black/10 bg-white/80 p-3.5 shadow-sm md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none"
                                        >
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                onClick={() => toggleChecklistItem(item.code)}
                                                className="w-full flex items-start gap-3 text-start md:hidden"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className="w-7 h-7 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">check</span>
                                                </span>
                                                <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                                                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#1F3D2B] text-[#ACBD5E] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                                                        {item.code}
                                                    </span>
                                                    <span
                                                        className={`font-body text-[14.5px] leading-relaxed text-[#1F3D2B]/88 ${
                                                            isOpen ? '' : 'line-clamp-2'
                                                        }`}
                                                    >
                                                        {item.text}
                                                    </span>
                                                </span>
                                                <span
                                                    aria-hidden="true"
                                                    className={`material-symbols-outlined text-[20px] text-[#4A551F] shrink-0 mt-0.5 transition-transform duration-200 ${
                                                        isOpen ? 'rotate-180' : ''
                                                    }`}
                                                >
                                                    expand_more
                                                </span>
                                            </button>

                                            <div className="hidden md:flex items-start gap-3.5">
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
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>

                        <div className="min-w-0 w-full overflow-hidden rounded-2xl md:rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-4 md:p-6 shadow-sm md:shadow-none credix-shadow">
                            <div className="pb-4 border-b border-[#1F3D2B]/12">
                                <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                                    <p className="font-label text-[12px] text-[#355240] min-w-0">
                                        {content.modules.discrepancyEyebrow}
                                    </p>
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#1F3D2B]/15 bg-[#1F3D2B]/5 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#1F3D2B] whitespace-nowrap shrink-0 tabular-nums leading-none">
                                        {content.modules.discrepancyBadge.includes(' > ') ? (
                                            <>
                                                <span>{content.modules.discrepancyBadge.split(' > ')[0]}</span>
                                                <span className="font-bold text-[#4A551F]">
                                                    &gt;{' '}
                                                    {content.modules.discrepancyBadge
                                                        .split(' > ')
                                                        .slice(1)
                                                        .join(' > ')}
                                                </span>
                                            </>
                                        ) : (
                                            content.modules.discrepancyBadge
                                        )}
                                    </span>
                                </div>
                                <p className="w-full font-display text-[18px] font-semibold leading-snug text-[#1F3D2B]">
                                    {content.modules.discrepancyTitle}
                                </p>
                            </div>

                            <div className="mt-4 flex flex-col space-y-3 md:space-y-4">
                                {content.modules.discrepancyCategories.map((item) => (
                                    <div
                                        key={item.code}
                                        className="rounded-2xl md:rounded-[16px] bg-white/85 md:bg-[#E8DCC4]/55 border border-black/10 md:border-0 shadow-sm md:shadow-none p-3.5 md:p-5 flex flex-col gap-1.5"
                                    >
                                        <span className="inline-flex w-fit items-center rounded-full bg-[#1F3D2B]/10 px-2.5 py-0.5 md:rounded-none md:bg-transparent md:p-0 font-mono text-[11px] font-bold text-[#4A551F]">
                                            {item.code}
                                        </span>
                                        <p className="font-display text-[16px] font-semibold text-[#1F3D2B]">
                                            {item.title}
                                        </p>
                                        <p className="font-body text-[13.5px] leading-relaxed text-[#355240]">
                                            {item.desc}
                                        </p>
                                        <p className="font-body text-[12px] font-medium text-[#4A551F] pt-1">
                                            {item.note}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Reveal>

                    </div>
                </section>

                {/* Module Card 2: Real Classification Thresholds & Formula (Zero Fake SKU Data) */}
                <section className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-8 md:pb-20 lg:pb-24">
                    <div className="credix-container">
                        <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-3.5 sm:p-6 md:p-[50px] grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-10 lg:gap-12 items-center">
                        <div className="order-2 lg:order-1 min-w-0 w-full overflow-hidden rounded-2xl md:rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-3.5 sm:p-4 md:p-6 shadow-sm md:shadow-none credix-shadow">
                            <div className="pb-4 border-b border-[#1F3D2B]/12">
                                <p className="font-label text-[12px] text-[#355240]">
                                    {content.modules.marginRuleEyebrow}
                                </p>
                                <p className="font-display text-[18px] font-semibold mt-0.5">
                                    {content.modules.marginRuleTitle}
                                </p>
                            </div>

                            <div className="mt-4 rounded-2xl md:rounded-[14px] bg-[#1F3D2B] text-[#FAF8F3] px-4 py-3.5 font-mono text-[12px] sm:text-[12.5px] leading-relaxed break-words">
                                <span className="text-[#ACBD5E]">{content.modules.formulaLabel}</span>
                                {content.modules.formulaBody}
                            </div>

                            <div className="mt-4 flex flex-col space-y-3 md:space-y-4">
                                {content.modules.marginRules.map((item, idx) => (
                                    <div
                                        key={item.zone}
                                        className="min-w-0 rounded-2xl md:rounded-[16px] bg-white/85 md:bg-[#E8DCC4]/55 border border-black/10 md:border-0 shadow-sm md:shadow-none px-3.5 sm:px-5 py-3.5 md:p-5 flex flex-col gap-1"
                                    >
                                        <div className="flex items-center justify-between gap-2 flex-nowrap">
                                            <span
                                                className={`min-w-0 whitespace-nowrap font-display text-sm sm:text-base md:text-[15.5px] font-semibold md:font-bold ${MARGIN_RULE_TONES[idx] ?? 'text-[#1F3D2B]'}`}
                                            >
                                                {content.modules.zonePrefix} {item.zone}
                                            </span>
                                            <span className="shrink-0 whitespace-nowrap inline-flex items-center rounded-full bg-[#E8DCC4]/75 px-2 sm:px-2.5 py-0.5 leading-none md:rounded-none md:bg-transparent md:p-0 md:leading-normal font-mono text-[10px] sm:text-xs md:text-[12px] font-semibold text-[#1F3D2B]">
                                                {item.rule}
                                            </span>
                                        </div>
                                        <p className="font-body text-[13.5px] leading-relaxed text-[#355240]">
                                            {item.action}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="order-1 lg:order-2 flex flex-col space-y-3 md:space-y-4">
                            <div>
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {content.modules.mod2Eyebrow}
                                </span>
                                <h3 className="mt-3 font-display text-2xl sm:text-3xl md:text-[34px] font-medium leading-tight md:leading-[1.2] tracking-tight md:tracking-[-0.02em]">
                                    {content.modules.mod2Title}
                                </h3>
                                <p className="mt-3 font-body text-[15px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/80">
                                    {content.modules.mod2Desc}
                                </p>
                            </div>
                            <ul className="flex flex-col space-y-3 md:space-y-4">
                                {content.modules.taxMarginChecklist.map((item) => {
                                    const isOpen = Boolean(expandedItems[item.code]);
                                    return (
                                        <li
                                            key={item.code}
                                            className="rounded-2xl border border-black/10 bg-white/80 p-3.5 shadow-sm md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none"
                                        >
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                onClick={() => toggleChecklistItem(item.code)}
                                                className="w-full flex items-start gap-3 text-start md:hidden"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className="w-7 h-7 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">check</span>
                                                </span>
                                                <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                                                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#1F3D2B] text-[#ACBD5E] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                                                        {item.code}
                                                    </span>
                                                    <span
                                                        className={`font-body text-[14.5px] leading-relaxed text-[#1F3D2B]/88 ${
                                                            isOpen ? '' : 'line-clamp-2'
                                                        }`}
                                                    >
                                                        {item.text}
                                                    </span>
                                                </span>
                                                <span
                                                    aria-hidden="true"
                                                    className={`material-symbols-outlined text-[20px] text-[#4A551F] shrink-0 mt-0.5 transition-transform duration-200 ${
                                                        isOpen ? 'rotate-180' : ''
                                                    }`}
                                                >
                                                    expand_more
                                                </span>
                                            </button>

                                            <div className="hidden md:flex items-start gap-3.5">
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
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </Reveal>
                    </div>
                </section>

                {/* 4. Full Application Walkthrough (6 Workspace Pages) + 3 Output Cards */}
                <section
                    id="ruang-kerja"
                    className="bg-white/60 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-20 md:pb-0 lg:pt-22 scroll-mt-[90px]"
                >
                    <div className="credix-container">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1.28fr] gap-8 md:gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px] flex flex-col gap-4 md:gap-5">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {content.walkthrough.eyebrow}
                            </span>
                            <h2 className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-[42px] font-medium leading-tight lg:leading-[1.18] tracking-[-0.02em]">
                                {content.walkthrough.title}
                            </h2>
                            <p className="font-body text-[15px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/78">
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

                        <div className="relative border-t border-[#1F3D2B]/16 pt-4 md:pt-0 space-y-4 md:space-y-0">
                            {content.walkthrough.workspaces.map((mod, idx) => (
                                <div
                                    key={mod.route}
                                    ref={(el) => {
                                        wsSlotRefs.current[idx] = el;
                                    }}
                                    style={
                                        {
                                            '--nw-ws-top': `${82 + idx * 10}px`,
                                            '--nw-ws-z': 10 + idx,
                                        } as CSSProperties
                                    }
                                    className={`${
                                        reduced ? 'relative' : 'max-md:sticky max-md:top-[var(--nw-ws-top)] max-md:z-[var(--nw-ws-z)]'
                                    } scroll-mt-[90px] md:static md:border-b md:border-[#1F3D2B]/16 md:py-7`}
                                >
                                    <div
                                        ref={(el) => {
                                            wsCardRefs.current[idx] = el;
                                        }}
                                        className="rounded-2xl bg-white border border-[#1F3D2B]/14 p-4 shadow-[0_-6px_22px_rgba(31,61,43,0.06),0_12px_28px_rgba(31,61,43,0.09)] max-md:origin-top max-md:[backface-visibility:hidden] max-md:will-change-transform flex flex-col space-y-2.5 md:rounded-none md:bg-transparent md:border-0 md:p-0 md:shadow-none md:space-y-4"
                                    >
                                        <span className="hidden md:inline-flex w-fit items-center font-mono text-[12px] font-bold text-[#4A551F] tabular-nums shrink-0">
                                            {mod.step}
                                        </span>
                                        <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
                                            <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
                                                <span className="md:hidden h-7 w-7 shrink-0 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center font-mono text-[11px] font-bold tabular-nums">
                                                    {mod.step}
                                                </span>
                                                <span
                                                    className="material-symbols-outlined text-[20px] shrink-0 text-[#1F3D2B]"
                                                    aria-hidden="true"
                                                >
                                                    {mod.icon}
                                                </span>
                                                <h3 className="font-display text-[17.5px] sm:text-[22px] font-medium leading-tight md:leading-[1.25] text-[#1F3D2B]">
                                                    {mod.title}
                                                </h3>
                                            </div>
                                            {signedIn ? (
                                                <Link
                                                    href={mod.route}
                                                    className="font-mono text-[12px] md:text-[12.5px] font-semibold underline underline-offset-4 transition-colors shrink-0 text-[#4A551F] hover:text-[#1F3D2B]"
                                                >
                                                    {mod.route}
                                                </Link>
                                            ) : (
                                                <span className="font-mono text-[12px] md:text-[12.5px] font-medium shrink-0 text-[#355240]">
                                                    {mod.route}
                                                </span>
                                            )}
                                        </div>
                                        <p className="font-body text-[14px] md:text-[15.5px] leading-relaxed md:leading-[1.6] pl-0 sm:pl-[52px] text-[#1F3D2B]/80">
                                            {mod.desc}
                                        </p>
                                        <p className="font-label text-[12px] md:text-[13px] leading-relaxed font-semibold pl-0 sm:pl-[52px] text-[#4A551F]">
                                            {mod.points.join(' · ')}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mt-10 md:mt-14 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                        {content.walkthrough.outputs.map((card, idx) => (
                            <Reveal
                                key={card.code}
                                delayMs={idx * 70}
                                className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-4 md:p-6 lg:p-7 flex flex-col justify-between gap-5 md:gap-6"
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

                    </div>
                </section>

                <section className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-10 md:pb-20 lg:pb-22">
                    <div className="credix-container">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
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
                    </div>
                </section>

                {/* 5. Vertical Interactive Tabs (4 Pillars) */}
                <section
                    id="gerbang-fitur"
                    className="bg-white/60 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-20 lg:py-24 scroll-mt-[90px]"
                >
                    <div className="credix-container">
                    <Reveal className="max-w-[760px]">
                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                            {content.pillars.eyebrow}
                        </span>
                        <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[46px] font-medium leading-tight lg:leading-[1.18] tracking-[-0.02em]">
                            {content.pillars.title}
                        </h2>
                        <p className="mt-3 md:mt-4 font-body text-[13px] md:text-base leading-relaxed md:leading-[1.6] text-[#1F3D2B]/78">
                            {content.pillars.desc}
                        </p>
                    </Reveal>

                    <div className="mt-8 md:mt-10 grid grid-cols-1 lg:grid-cols-[0.42fr_0.58fr] gap-0 lg:gap-8 items-stretch">
                        <div
                            role="tablist"
                            aria-label={content.pillars.tablistAria}
                            className="flex flex-col space-y-3 md:space-y-0 md:gap-3.5"
                        >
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
                                                ? 'relative overflow-hidden text-start md:text-left rounded-2xl md:rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] p-4 shadow-sm md:py-6 md:px-6 transition-[background-color,color,padding,box-shadow] duration-300 credix-shadow'
                                                : 'relative overflow-hidden text-start md:text-left rounded-2xl md:rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] p-4 shadow-sm md:shadow-none md:bg-[#E8DCC4] md:text-[#1F3D2B] md:py-5 md:px-6 md:hover:bg-[#DFD0B2] transition-colors duration-300'
                                        }
                                    >
                                        <span className="block font-display text-[17.5px] sm:text-[19px] md:text-[21px] font-medium leading-snug md:leading-[1.25]">
                                            {tab.title}
                                        </span>
                                        <span
                                            className={
                                                isActive
                                                    ? 'block mt-1.5 md:mt-2.5 font-body text-[13.5px] md:text-[14.5px] leading-relaxed md:leading-[1.55] text-[#E8DCC4]/92'
                                                    : 'block mt-1.5 font-body text-[13.5px] md:text-[14px] leading-relaxed md:leading-[1.5] text-[#E8DCC4]/92 md:text-[#1F3D2B]/74'
                                            }
                                        >
                                            {tab.shortDesc}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="min-w-0 mt-6 pt-5 border-t border-[#1F3D2B]/12 lg:mt-0 lg:pt-0 lg:border-t-0">
                            {/* Mobile-only fixed "Eksekusi Terprogram" (tools) block */}
                            {content.pillars.tabs
                                .filter((pillar) => pillar.key === 'tools')
                                .map((pillar) => (
                                    <div
                                        key={`mobile-${pillar.key}`}
                                        className="md:hidden min-w-0 overflow-hidden rounded-2xl bg-white/90 border border-[#1F3D2B]/12 p-4 shadow-sm flex flex-col justify-between gap-5"
                                    >
                                        <div>
                                            <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                                {pillar.badge}
                                            </span>
                                            <h3 className="mt-3 font-display text-2xl sm:text-3xl font-medium leading-tight tracking-[-0.02em]">
                                                {pillar.heading}
                                            </h3>
                                            <p className="mt-3 font-body text-[15px] leading-relaxed text-[#1F3D2B]/80">
                                                {pillar.summary}
                                            </p>

                                            <div className="mt-6 flex flex-col space-y-3">
                                                {pillar.items.map((item) => (
                                                    <div
                                                        key={item.code}
                                                        className="rounded-[18px] bg-[#f6f4ee] border border-[#1F3D2B]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                                ))}

                            {/* Desktop interactive tab panels */}
                            {content.pillars.tabs.map((pillar) => {
                                const isActive = pillar.key === activePillar;
                                return (
                                    <div
                                        key={pillar.key}
                                        id={`pillar-panel-${pillar.key}`}
                                        role="tabpanel"
                                        aria-labelledby={`pillar-tab-${pillar.key}`}
                                        hidden={!isActive}
                                        className={`${isActive ? 'hidden md:flex' : 'hidden'} kc-tab-enter min-w-0 h-full overflow-hidden rounded-2xl sm:rounded-[32px] md:rounded-[36px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-4 sm:p-6 md:p-10 flex-col justify-between gap-6 md:gap-7`}
                                    >
                                        <div>
                                            <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                                {pillar.badge}
                                            </span>
                                            <h3 className="mt-3 font-display text-2xl sm:text-3xl md:text-[32px] font-medium leading-tight md:leading-[1.2] tracking-[-0.02em]">
                                                {pillar.heading}
                                            </h3>
                                            <p className="mt-3 font-body text-[15px] md:text-[15.5px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/80">
                                                {pillar.summary}
                                            </p>

                                            <div className="mt-6 flex flex-col space-y-3 md:space-y-4">
                                                {pillar.items.map((item) => (
                                                    <div
                                                        key={item.code}
                                                        className="rounded-[18px] bg-[#f6f4ee] md:bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 md:px-5 md:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                    </div>
                    </div>
                </section>

                {/* 6. Official PMK 37/2025 Regulation Threshold Card (Zero Fake Revenue Data) */}
                <section className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-0">
                    <div className="credix-container">
                    <Reveal className="w-full overflow-hidden min-w-0 rounded-2xl md:rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-4 sm:p-7 md:p-[50px] shadow-sm md:shadow-none grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 md:gap-10 items-center">
                        <div className="min-w-0">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {content.pmk.eyebrow}
                            </span>
                            <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-[36px] font-medium leading-tight md:leading-[1.2] tracking-tight md:tracking-[-0.02em]">
                                {content.pmk.title}
                            </h2>
                            <p className="mt-3 font-body text-[15px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/80">
                                {content.pmk.desc}
                            </p>
                        </div>

                        <div className="w-full overflow-hidden min-w-0 rounded-2xl md:rounded-[22px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-4 sm:p-6 shadow-sm md:shadow-none">
                            <div className="flex flex-wrap items-end justify-between gap-2 sm:gap-4">
                                <div className="min-w-0">
                                    <p className="font-label text-[12px] text-[#355240]">{content.pmk.capLabel}</p>
                                    <p className="mt-1 font-mono text-xl sm:text-2xl md:text-[26px] font-bold tabular-nums break-words">
                                        Rp 500.000.000
                                    </p>
                                </div>
                                <span className="font-mono text-[13px] sm:text-[14px] font-bold text-[#4A551F] shrink-0">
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

                            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
                                <div className="min-w-0 rounded-xl md:rounded-[12px] bg-[#E8DCC4]/60 border border-[#1F3D2B]/10 md:border-0 p-3.5 md:p-3 shadow-sm md:shadow-none">
                                    <p className="font-label text-[11.5px] md:text-[11px] font-semibold text-[#1F3D2B]">
                                        Shopee
                                    </p>
                                    <p className="font-body text-[12px] md:text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                                <div className="min-w-0 rounded-xl md:rounded-[12px] bg-[#E8DCC4]/60 border border-[#1F3D2B]/10 md:border-0 p-3.5 md:p-3 shadow-sm md:shadow-none">
                                    <p className="font-label text-[11.5px] md:text-[11px] font-semibold text-[#1F3D2B]">
                                        TikTok Shop
                                    </p>
                                    <p className="font-body text-[12px] md:text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                                <div className="min-w-0 rounded-xl md:rounded-[12px] bg-[#E8DCC4]/60 border border-[#1F3D2B]/10 md:border-0 p-3.5 md:p-3 shadow-sm md:shadow-none">
                                    <p className="font-label text-[11.5px] md:text-[11px] font-semibold text-[#1F3D2B]">
                                        Tokopedia
                                    </p>
                                    <p className="font-body text-[12px] md:text-[11.5px] text-[#355240] mt-0.5">
                                        {content.pmk.fromCsv}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </Reveal>

                    {/* 4-Role Server-Enforced RBAC Matrix */}
                    <Reveal className="mt-8 md:mt-10 w-full overflow-hidden min-w-0 rounded-2xl md:rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-4 sm:p-6 md:p-9 shadow-sm md:shadow-none">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 md:pb-6 border-b border-[#1F3D2B]/14">
                            <div>
                                <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                    {content.rbac.eyebrow}
                                </span>
                                <h2 className="mt-2 font-display text-2xl sm:text-3xl md:text-[32px] font-medium leading-tight md:leading-[1.2] tracking-tight md:tracking-[-0.02em]">
                                    {t('features.rbacTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[14.5px] leading-relaxed md:leading-[1.55] text-[#1F3D2B]/78 max-w-[420px]">
                                {content.rbac.desc}
                            </p>
                        </div>

                        <div
                            aria-hidden="true"
                            className="md:hidden mt-4 flex items-center justify-center gap-2 text-[#4A551F]"
                        >
                            <span className="h-px flex-1 bg-[#1F3D2B]/12" />
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 px-2.5 py-1">
                                <span className="material-symbols-outlined text-[15px]">chevron_left</span>
                                <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
                                <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                            </span>
                            <span className="h-px flex-1 bg-[#1F3D2B]/12" />
                        </div>

                        <div className="mt-3 md:mt-6 w-full overflow-hidden rounded-2xl border border-[#1F3D2B]/12 bg-[#FAF8F3] shadow-sm md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:shadow-none">
                            <div className="w-full overflow-x-auto pb-2 md:pb-0">
                                <table className="w-full min-w-[880px] md:min-w-[760px] text-start md:text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/16">
                                            <th className="sticky start-0 z-10 bg-[#ECE5D7] w-[135px] min-w-[125px] max-w-[150px] px-3 py-3.5 whitespace-normal leading-snug break-words border-e border-[#1F3D2B]/12 shadow-[4px_0_8px_-4px_rgba(31,61,43,0.12)] rtl:shadow-[-4px_0_8px_-4px_rgba(31,61,43,0.12)] font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] md:static md:z-auto md:bg-transparent md:w-auto md:min-w-0 md:max-w-none md:py-3 md:ps-0 md:pe-4 md:whitespace-nowrap md:border-e-0 md:shadow-none">
                                                {content.rbac.colRole}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[130px] md:min-w-0 md:bg-transparent md:py-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {content.rbac.colIngest}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[130px] md:min-w-0 md:bg-transparent md:py-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {content.rbac.colAgent}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[135px] md:min-w-0 md:bg-transparent md:py-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {t('features.rbacColGateAB')}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[125px] md:min-w-0 md:bg-transparent md:py-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {t('features.rbacColGateC')}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[125px] md:min-w-0 md:bg-transparent md:py-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {content.rbac.colAlerts}
                                            </th>
                                            <th className="bg-[#F3ECE0] px-3 py-3.5 min-w-[135px] md:min-w-0 md:bg-transparent md:py-3 md:pl-3 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#355240] whitespace-nowrap">
                                                {content.rbac.colAudit}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {content.rbac.rows.map((row) => (
                                            <tr
                                                key={row.role}
                                                className="group border-b border-[#1F3D2B]/10 last:border-b-0 align-top odd:bg-[#FAF8F3] even:bg-[#F3EFE6] md:odd:bg-transparent md:even:bg-transparent"
                                            >
                                                <td className="sticky start-0 z-10 w-[135px] min-w-[125px] max-w-[150px] px-3 py-3.5 whitespace-normal leading-snug break-words font-display text-[13.5px] md:text-[15px] font-semibold text-[#1F3D2B] group-odd:bg-[#FAF8F3] group-even:bg-[#F3EFE6] border-e border-[#1F3D2B]/12 shadow-[4px_0_8px_-4px_rgba(31,61,43,0.12)] rtl:shadow-[-4px_0_8px_-4px_rgba(31,61,43,0.12)] md:static md:z-auto md:w-auto md:min-w-0 md:max-w-none md:group-odd:bg-transparent md:group-even:bg-transparent md:py-4 md:ps-0 md:pe-4 md:whitespace-nowrap md:border-e-0 md:shadow-none">
                                                    {row.role}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.ingest}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.agent}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.gateAB === '__FINANCE_GATE_AB__'
                                                        ? t('features.rbacFinanceGateAB')
                                                        : row.gateAB}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.gateC}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.alerts}
                                                </td>
                                                <td className="px-3 py-3.5 md:py-4 md:pl-3 font-body text-[13px] md:text-[13.5px] leading-relaxed md:leading-normal text-[#1F3D2B]/84">
                                                    {row.audit}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </Reveal>

                    </div>
                </section>

                {/* 2-Column Lower Cards */}
                <section className="bg-white/60 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-7 md:pb-20 lg:pb-24">
                    <div className="credix-container">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-7">
                        <Reveal className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-5 sm:p-7 md:p-10 flex flex-col justify-between gap-6">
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
                            className="rounded-[24px] bg-[#E8DCC4] border border-[#1F3D2B]/12 p-5 sm:p-7 md:p-10 flex flex-col justify-between gap-6"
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
                    </div>
                </section>

                {/* 7. Overlapping Dark CTA Banner */}
                <div className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 max-md:[&>section]:pt-8! max-md:[&>section]:pb-0! max-md:[&>section]:px-4! max-md:[&>section>div>div:first-child]:p-4! sm:max-md:[&>section>div>div:first-child]:p-5! max-md:[&>section>div>div:first-child]:gap-2.5! max-md:[&>section>div>div:first-child>div]:gap-2.5! max-md:[&>section>div>div:last-child]:px-4! sm:max-md:[&>section>div>div:last-child]:px-5! max-sm:[&_h2]:text-2xl! sm:max-md:[&_h2]:text-3xl! max-md:[&_h2]:font-bold! max-md:[&_h2]:leading-tight! max-md:[&_h2]:tracking-tight! max-md:[&>section>div>div:first-child_p]:text-[13px]! max-md:[&>section>div>div:first-child_p]:leading-relaxed! max-md:[&_.credix-btn]:h-auto! max-md:[&_.credix-btn]:py-2! max-md:[&_.credix-btn]:px-3.5! max-sm:[&_.credix-btn]:text-xs! sm:max-md:[&_.credix-btn]:text-sm! max-md:[&_.credix-btn-purple]:h-auto! max-md:[&_.credix-btn-purple]:py-2! max-md:[&_.credix-btn-purple]:px-3.5! max-sm:[&_.credix-btn-purple]:text-xs! sm:max-md:[&_.credix-btn-purple]:text-sm!">
                    <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
                </div>
            </main>

            <div className="bg-[#E8DCC4] pb-24 md:pb-12 max-md:[&_footer]:pt-[232px]! sm:max-md:[&_footer]:pt-[238px]! max-md:[&_footer]:pb-4! max-md:[&_footer>div]:gap-4! max-md:[&_footer>div]:px-4! sm:max-md:[&_footer>div]:px-5! max-md:[&_footer>div>div:first-child]:gap-2.5! max-sm:[&_footer_h2]:text-lg! sm:max-md:[&_footer_h2]:text-xl! max-md:[&_footer_h2]:leading-snug! max-sm:[&_footer_p]:text-xs! sm:max-md:[&_footer_p]:text-[13px]! max-md:[&_footer_p]:leading-relaxed! max-md:[&_footer_input]:h-10! max-sm:[&_footer_input]:text-xs! sm:max-md:[&_footer_input]:text-sm! max-md:[&_footer_form_button]:h-auto! max-md:[&_footer_form_button]:py-2! max-md:[&_footer_form_button]:px-3.5! max-sm:[&_footer_form_button]:text-xs! sm:max-md:[&_footer_form_button]:text-sm!">
                <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
            </div>
        </div>
    );
}
