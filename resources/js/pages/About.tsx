import { Link, router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CountUpNumber } from '../components/CountUpNumber';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';

interface AboutProps {
    signedIn: boolean;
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

export default function About({ signedIn, stats }: AboutProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);
    const [expandedMetrics, setExpandedMetrics] = useState<Record<number, boolean>>({});
    const [expandedUrgency, setExpandedUrgency] = useState<Record<string, boolean>>({});

    const toggleMetricItem = (idx: number) => {
        setExpandedMetrics((prev) => ({ ...prev, [idx]: !prev[idx] }));
    };

    const toggleUrgencyCard = (num: string) => {
        setExpandedUrgency((prev) => ({ ...prev, [num]: !prev[num] }));
    };

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const approachComparison = [
        {
            key: 'cmp1',
            aspect: t('about.cmp1Aspect'),
            manual: t('about.cmp1Manual'),
            chatbot: t('about.cmp1Chatbot'),
            nusawache: t('about.cmp1Nusawache'),
        },
        {
            key: 'cmp2',
            aspect: t('about.cmp2Aspect'),
            manual: t('about.cmp2Manual'),
            chatbot: t('about.cmp2Chatbot'),
            nusawache: t('about.cmp2Nusawache'),
        },
        {
            key: 'cmp3',
            aspect: t('about.cmp3Aspect'),
            manual: t('about.cmp3Manual'),
            chatbot: t('about.cmp3Chatbot'),
            nusawache: t('about.cmp3Nusawache'),
        },
        {
            key: 'cmp4',
            aspect: t('about.cmp4Aspect'),
            manual: t('about.cmp4Manual'),
            chatbot: t('about.cmp4Chatbot'),
            nusawache: t('about.cmp4Nusawache'),
        },
        {
            key: 'cmp5',
            aspect: t('about.cmp5Aspect'),
            manual: t('about.cmp5Manual'),
            chatbot: t('about.cmp5Chatbot'),
            nusawache: t('about.cmp5Nusawache'),
        },
    ] as const;

    const targetAudience = [
        { key: 'aud1', title: t('about.aud1Title'), desc: t('about.aud1Desc') },
        { key: 'aud2', title: t('about.aud2Title'), desc: t('about.aud2Desc') },
        { key: 'aud3', title: t('about.aud3Title'), desc: t('about.aud3Desc') },
        { key: 'aud4', title: t('about.aud4Title'), desc: t('about.aud4Desc') },
    ] as const;

    const systemPrinciples = [
        { code: '01', title: t('about.pri1Title'), desc: t('about.pri1Desc') },
        { code: '02', title: t('about.pri2Title'), desc: t('about.pri2Desc') },
        { code: '03', title: t('about.pri3Title'), desc: t('about.pri3Desc') },
    ] as const;

    const roadmapItems = [
        {
            key: 'road1',
            phase: t('about.road1Phase'),
            title: t('about.road1Title'),
            detail: t('about.road1Detail'),
            href: '/features',
        },
        {
            key: 'road2',
            phase: t('about.road2Phase'),
            title: t('about.road2Title'),
            detail: t('about.road2Detail'),
            href: '/blog',
        },
        {
            key: 'road3',
            phase: t('about.road3Phase'),
            title: t('about.road3Title'),
            detail: t('about.road3Detail'),
            href: '/register',
        },
    ] as const;

    const metricsSlides = [
        {
            value: stats.ordersAudited,
            suffix: '',
            label: t('about.metric1Label'),
            desc: t('about.metric1Desc'),
        },
        {
            value: 6,
            suffix: '',
            label: t('about.metric2Label'),
            desc: t('about.metric2Desc'),
        },
        {
            value: stats.gatesEnforced,
            suffix: '',
            label: t('about.metric3Label'),
            desc: t('about.metric3Desc'),
        },
        {
            value: stats.coreFeatures + stats.addonFeatures,
            suffix: '',
            label: t('about.metric4Label'),
            desc: t('about.metric4Desc'),
        },
        {
            value: 10,
            suffix: '',
            label: t('about.metric5Label'),
            desc: t('about.metric5Desc'),
        },
        {
            value: 0,
            suffix: '%',
            label: t('about.metric6Label'),
            desc: t('about.metric6Desc'),
        },
    ];

    const activeMetric = metricsSlides[activeSlide];

    const urgencyCards = [
        {
            num: '01',
            topic: t('about.u1Code'),
            title: t('about.u1Title'),
            summary: t('about.u1Summary'),
            risk: t('about.u1Risk'),
            response: t('about.u1Response'),
        },
        {
            num: '02',
            topic: t('about.u2Topic'),
            title: t('about.u2Title'),
            summary: t('about.u2Summary'),
            risk: t('about.u2Risk'),
            response: t('about.u2Response'),
        },
        {
            num: '03',
            topic: t('about.u3Topic'),
            title: t('about.u3Title'),
            summary: t('about.u3Summary'),
            risk: t('about.u3Risk'),
            response: t('about.u3Response'),
        },
        {
            num: '04',
            topic: t('about.u4Topic'),
            title: t('about.u4Title'),
            summary: t('about.u4Summary'),
            risk: t('about.u4Risk'),
            response: t('about.u4Response'),
        },
    ] as const;

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="hero-overlay" activeRoute="about" signedIn={signedIn} />

            <main>
                {/* 1. Credix /about Full-Bleed Photo Hero + Asymmetric Editorial Mosaic */}
                <section className="relative overflow-hidden">
                    <div className="relative">
                        <picture>
                            <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                            <img
                                src="/images/credix/hero-canopy.jpg"
                                alt=""
                                aria-hidden="true"
                                width={1600}
                                height={900}
                                fetchPriority="high"
                                className="absolute inset-0 w-full h-[760px] object-cover object-center"
                            />
                        </picture>
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 h-[760px] bg-gradient-to-b from-[#13261B]/86 via-[#1F3D2B]/76 to-[#13261B]/68"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-[440px] h-[320px] credix-hero-fade"
                        />

                        <div className="credix-container relative z-10 pt-[132px] sm:pt-[154px] pb-10">
                            <div className="max-w-[820px]">
                                <h1 className="kc-load-1 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[60px] font-bold leading-[1.15] md:leading-tight lg:leading-[1.12] tracking-tight text-[#FAF8F3] break-words">
                                    {t('about.heroTitle')}
                                </h1>
                                <p className="kc-load-2 mt-4 md:mt-5 font-body text-[14.5px] sm:text-base md:text-[18px] leading-relaxed md:leading-[1.6] text-[#E8DCC4]/95 max-w-[610px]">
                                    {t('about.heroSubtitle')}
                                </p>
                            </div>

                            {/* .about-hero Editorial 2-Col Mosaic */}
                            <div className="kc-load-3 mt-8 sm:mt-10 md:mt-12 grid grid-cols-1 lg:grid-cols-[1.02fr_0.98fr] gap-4 sm:gap-6 items-stretch">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-4 sm:gap-5 lg:min-h-[440px]">
                                    <div className="relative rounded-[22px] overflow-hidden border border-white/20 credix-shadow bg-[#13261B] aspect-[16/10] lg:aspect-auto">
                                        <picture className="block h-full w-full lg:absolute lg:inset-0">
                                            <source srcSet="/images/credix/umkm-packing.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/umkm-packing.jpg"
                                                alt={t('about.altPackingList')}
                                                width={1280}
                                                height={853}
                                                className="h-full w-full object-cover object-[50%_22%]"
                                            />
                                        </picture>
                                    </div>
                                    <div className="relative rounded-[22px] overflow-hidden border border-[#1F3D2B]/14 bg-[#E8DCC4] aspect-[16/10] lg:aspect-auto">
                                        <picture className="block h-full w-full lg:absolute lg:inset-0">
                                            <source srcSet="/images/credix/team-reconcile.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/team-reconcile.jpg"
                                                alt={t('about.altMatchingReport')}
                                                width={1280}
                                                height={854}
                                                loading="lazy"
                                                className="h-full w-full object-cover object-center"
                                            />
                                        </picture>
                                    </div>
                                </div>

                                {/* Sand Beige Manifesto Card balanced tightly to match both photos */}
                                <div className="rounded-[22px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-5 sm:p-7 md:p-9 lg:p-10 flex flex-col justify-between gap-5 md:gap-7 credix-shadow">
                                    <div className="flex flex-col gap-3 md:gap-5">
                                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F] self-start">
                                            {t('about.bgEyebrow')}
                                        </span>
                                        <h2 className="font-display text-2xl sm:text-3xl md:text-[34px] font-medium leading-tight md:leading-[1.2] tracking-tight md:tracking-[-0.02em]">
                                            {t('about.bgTitle')}
                                        </h2>
                                        <div className="space-y-3 md:space-y-5">
                                            <p className="font-body text-[13.5px] sm:text-sm md:text-base leading-relaxed md:leading-[1.65] text-[#1F3D2B]/84">
                                                {t('about.bgP1')}
                                            </p>
                                            <p className="font-body text-[13.5px] sm:text-sm md:text-base leading-relaxed md:leading-[1.65] text-[#1F3D2B]/84">
                                                {t('about.bgP2')}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="pt-6 border-t border-[#1F3D2B]/16 flex flex-wrap items-center justify-between gap-4">
                                        <div>
                                            <p className="font-mono text-[12px] font-bold text-[#4A551F]">
                                                NUSAWACHE · PMK 37/2025
                                            </p>
                                            <p className="font-body text-[13.5px] text-[#1F3D2B]/78">
                                                Shopee · TikTok Shop · Tokopedia
                                            </p>
                                        </div>
                                        <Link href="/features" className="credix-btn-solid">
                                            {t('about.seeAllFeatures')}
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. Cakupan Sistem: Open Editorial Metric Ledger (Tanpa Card Berjejer) */}
                <section className="bg-white/70 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-24 lg:py-28">
                    <div className="credix-container">
                        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6">
                            <div className="max-w-[660px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.scopeEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[46px] font-medium leading-tight lg:leading-[1.16] tracking-tight lg:tracking-[-0.02em]">
                                    {t('about.scopeTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[14px] md:text-[15.5px] leading-relaxed md:leading-[1.6] text-[#3B5343] max-w-[390px]">
                                {t('about.scopeDesc')}
                            </p>
                        </Reveal>

                        {/* Mobile-only accordion for Cakupan Sistem metrics */}
                        <div
                            className="md:hidden mt-6 flex flex-col gap-3"
                            role="list"
                            aria-label={t('about.metricGroupAria')}
                        >
                            {metricsSlides.map((slide, idx) => {
                                const isOpen = Boolean(expandedMetrics[idx]);
                                return (
                                    <div
                                        key={slide.label}
                                        role="listitem"
                                        className="rounded-2xl border border-[#1F3D2B]/12 bg-white/85 shadow-sm overflow-hidden min-w-0"
                                    >
                                        <button
                                            type="button"
                                            aria-expanded={isOpen}
                                            onClick={() => toggleMetricItem(idx)}
                                            className="w-full p-4 flex items-center justify-between gap-3 text-start"
                                        >
                                            <span className="min-w-0 flex-1 font-display text-[15px] font-medium leading-snug text-[#1F3D2B]">
                                                <strong className="font-mono font-bold tabular-nums me-1.5">
                                                    {slide.value}
                                                    {slide.suffix}
                                                </strong>
                                                {slide.label}
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className={`material-symbols-outlined text-[20px] text-[#4A551F] shrink-0 transition-transform duration-200 ${
                                                    isOpen ? 'rotate-180' : ''
                                                }`}
                                            >
                                                expand_more
                                            </span>
                                        </button>
                                        {isOpen && (
                                            <div className="px-4 pb-4 pt-3 border-t border-[#1F3D2B]/10">
                                                <p className="font-body text-[13.5px] leading-relaxed text-[#3B5343]">
                                                    {slide.desc}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div className="mt-10 sm:mt-14 border-t border-b border-[#1F3D2B]/18 hidden md:grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr]">
                        {/* Left Focal Figure */}
                        <div className="py-10 sm:py-12 lg:pe-12 lg:border-e border-[#1F3D2B]/18 flex flex-col justify-between gap-8 min-w-0">
                            <div>
                                <p className="font-mono text-[12px] font-semibold text-[#4A551F] tabular-nums">
                                    0{activeSlide + 1} / 0{metricsSlides.length}
                                </p>
                                <p className="mt-4 font-mono text-[clamp(64px,9vw,112px)] font-bold leading-none tracking-[-0.045em] text-[#1F3D2B] tabular-nums">
                                    <CountUpNumber
                                        key={activeMetric.label}
                                        value={activeMetric.value}
                                        suffix={activeMetric.suffix}
                                        durationMs={700}
                                    />
                                </p>
                                <h3 className="mt-5 font-display text-[clamp(22px,2.2vw,28px)] font-medium leading-[1.24] text-[#1F3D2B]">
                                    {activeMetric.label}
                                </h3>
                                <p className="mt-3 font-body text-[15.5px] leading-[1.62] text-[#3B5343] max-w-[44ch]">
                                    {activeMetric.desc}
                                </p>
                            </div>

                            <div className="flex items-center gap-3 pt-4">
                                <button
                                    type="button"
                                    aria-label={t('about.metricPrevAria')}
                                    onClick={() =>
                                        setActiveSlide(
                                            (prev) => (prev - 1 + metricsSlides.length) % metricsSlides.length,
                                        )
                                    }
                                    className="w-[64px] h-[44px] rounded-full border border-[#1F3D2B]/28 inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#1F3D2B] hover:text-[#FAF8F3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                >
                                    <span
                                        className="material-symbols-outlined text-[20px] rtl:rotate-180"
                                        aria-hidden="true"
                                    >
                                        arrow_back
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    aria-label={t('about.metricNextAria')}
                                    onClick={() => setActiveSlide((prev) => (prev + 1) % metricsSlides.length)}
                                    className="w-[64px] h-[44px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center hover:bg-[#294E38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                >
                                    <span
                                        className="material-symbols-outlined text-[20px] rtl:rotate-180"
                                        aria-hidden="true"
                                    >
                                        arrow_forward
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Right Open Hairline-Ruled Metric Index */}
                        <div
                            className="border-t lg:border-t-0 border-[#1F3D2B]/18 divide-y divide-[#1F3D2B]/14 min-w-0"
                            role="group"
                            aria-label={t('about.metricGroupAria')}
                        >
                            {metricsSlides.map((slide, idx) => {
                                const selected = idx === activeSlide;
                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => setActiveSlide(idx)}
                                        className={`w-full min-h-[60px] py-4 sm:py-5 lg:ps-10 pe-2 flex items-center justify-between gap-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1F3D2B] ${
                                            selected ? 'bg-[#E8DCC4]/55' : 'hover:bg-[#E8DCC4]/30'
                                        }`}
                                    >
                                        <span className="flex items-baseline gap-4 min-w-0">
                                            <span className="font-mono text-[12px] font-semibold text-[#4A551F] tabular-nums shrink-0">
                                                0{idx + 1}
                                            </span>
                                            <span
                                                className={`font-display text-[17px] sm:text-[19px] leading-[1.3] truncate ${
                                                    selected
                                                        ? 'font-semibold text-[#1F3D2B]'
                                                        : 'font-normal text-[#3B5343]'
                                                }`}
                                            >
                                                {slide.label}
                                                <span className="sr-only"> — {slide.desc}</span>
                                            </span>
                                        </span>
                                        <span
                                            className={`font-mono text-[20px] sm:text-[22px] font-bold tabular-nums shrink-0 ${
                                                selected ? 'text-[#1F3D2B]' : 'text-[#4A551F]'
                                            }`}
                                        >
                                            {slide.value}
                                            {slide.suffix}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    </div>
                </section>

                {/* 3A. Urgensi Utama: Full-Bleed Dark Forest Green Band (Grid Kartu 2x2 Poin 01-04) */}
                <section
                    id="urgensi"
                    className="bg-[#1F3D2B] border-t border-[#1F3D2B]/10 md:border-t-0 text-[#FAF8F3] py-10 md:py-24 scroll-mt-20"
                >
                    <div className="credix-container">
                        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 md:gap-6 pb-6 md:pb-10 border-b border-white/12">
                            <div className="max-w-[740px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#ACBD5E]">
                                    {t('about.urgencyEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[46px] font-medium leading-tight lg:leading-[1.16] tracking-tight lg:tracking-[-0.02em] text-[#FAF8F3]">
                                    {t('about.urgencyTitle')}
                                </h2>
                            </div>
                            <div className="flex flex-col gap-4 md:gap-5 max-w-[420px]">
                                <p className="font-body text-[14px] md:text-[15px] leading-relaxed md:leading-[1.6] text-[#E8DCC4]">
                                    {t('about.urgencyDesc')}
                                </p>
                                <div className="grid grid-cols-2 divide-x divide-white/15 rtl:divide-x-reverse items-start border-y border-white/10 py-3.5 my-2 md:my-0 md:border-y-0 md:border-t md:border-white/12 md:pt-4 md:pb-0 md:flex md:flex-wrap md:gap-x-8 md:gap-y-3 md:divide-x-0">
                                    <div className="pe-3 sm:pe-4 min-w-0 md:p-0">
                                        <p className="font-numeric text-xl sm:text-2xl md:text-[26px] font-bold leading-tight md:leading-none text-[#ACBD5E] tabular-nums">
                                            Rp 500 Jt
                                        </p>
                                        <p className="mt-1 font-body text-[11px] sm:text-xs md:text-[12.5px] leading-snug md:leading-normal text-[#E8DCC4]/85">
                                            {t('about.u1Stat1Label')}
                                        </p>
                                    </div>
                                    <div className="ps-3 sm:ps-4 min-w-0 md:p-0">
                                        <p className="font-numeric text-xl sm:text-2xl md:text-[26px] font-bold leading-tight md:leading-none text-[#FAF8F3] tabular-nums">
                                            0,5%
                                        </p>
                                        <p className="mt-1 font-body text-[11px] sm:text-xs md:text-[12.5px] leading-snug md:leading-normal text-[#E8DCC4]/85">
                                            {t('about.u1Stat2Label')}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </Reveal>

                        <div className="pt-6 md:pt-10 grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5 lg:gap-6 items-stretch">
                            {urgencyCards.map((item) => {
                                const isOpen = Boolean(expandedUrgency[item.num]);
                                return (
                                    <Reveal key={item.num} className="h-full">
                                        <article className="h-full rounded-2xl md:rounded-[14px] bg-[#193324] border border-[#E8DCC4]/16 overflow-hidden md:overflow-visible md:p-6 lg:p-7 flex flex-col md:gap-5 text-start">
                                            {/* Mobile accordion header */}
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                onClick={() => toggleUrgencyCard(item.num)}
                                                className="md:hidden w-full p-4 flex items-start justify-between gap-3 text-start"
                                            >
                                                <span className="min-w-0 flex-1 flex flex-col gap-2">
                                                    <span className="flex items-center gap-2 min-w-0">
                                                        <span className="inline-flex items-center rounded-full bg-[#C2D275]/18 border border-[#C2D275]/35 px-2 py-0.5 font-numeric text-[11px] font-bold leading-none text-[#C2D275] tabular-nums shrink-0">
                                                            {item.num}
                                                        </span>
                                                        <span className="font-label text-[11.5px] font-medium text-[#E8DCC4]/88 truncate">
                                                            {item.topic}
                                                        </span>
                                                    </span>
                                                    <span className="font-display text-[17px] font-semibold leading-snug tracking-[-0.015em] text-[#FAF8F3]">
                                                        {item.title}
                                                    </span>
                                                </span>
                                                <span
                                                    aria-hidden="true"
                                                    className={`material-symbols-outlined text-[20px] text-[#C2D275] shrink-0 mt-0.5 transition-transform duration-200 ${
                                                        isOpen ? 'rotate-180' : ''
                                                    }`}
                                                >
                                                    expand_more
                                                </span>
                                            </button>

                                            {/* Mobile accordion expanded content */}
                                            {isOpen && (
                                                <div className="md:hidden px-4 pb-4 pt-3 border-t border-[#E8DCC4]/14 flex flex-col gap-3 min-w-0">
                                                    <p className="font-body text-[13.5px] leading-relaxed text-[#E8DCC4]">
                                                        {item.summary}
                                                    </p>
                                                    <div className="border-t border-[#E8DCC4]/14 pt-3">
                                                        <p className="font-label text-[12px] font-semibold text-[#E8DCC4]">
                                                            {t('about.riskHeading')}
                                                        </p>
                                                        <p className="mt-1 font-body text-[13.5px] leading-relaxed text-[#FAF8F3]/92">
                                                            {item.risk}
                                                        </p>
                                                    </div>
                                                    <div className="border-t border-[#E8DCC4]/14 pt-3">
                                                        <p className="font-label text-[12px] font-semibold text-[#C2D275]">
                                                            {t('about.responseHeading')}
                                                        </p>
                                                        <p className="mt-1 font-body text-[13.5px] leading-relaxed text-[#FAF8F3]/92">
                                                            {item.response}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Desktop always-open layout */}
                                            <div className="hidden md:flex flex-col gap-5 h-full">
                                                <div className="flex items-baseline justify-between gap-3 pb-3.5 border-b border-[#E8DCC4]/12">
                                                    <span className="font-numeric text-[28px] sm:text-[32px] font-bold leading-none text-[#C2D275] tabular-nums">
                                                        {item.num}
                                                    </span>
                                                    <span className="font-label text-[12.5px] font-medium text-[#E8DCC4]/88">
                                                        {item.topic}
                                                    </span>
                                                </div>

                                                <div className="min-w-0">
                                                    <h3 className="font-display text-[20px] sm:text-[22px] font-semibold leading-[1.28] tracking-[-0.015em] text-[#FAF8F3]">
                                                        {item.title}
                                                    </h3>
                                                    <p className="mt-2 font-body text-[14.5px] leading-[1.6] text-[#E8DCC4]">
                                                        {item.summary}
                                                    </p>
                                                </div>

                                                <div className="mt-auto pt-1 flex flex-col gap-4 min-w-0">
                                                    <div className="border-t border-[#E8DCC4]/14 pt-3.5">
                                                        <p className="font-label text-[12.5px] font-semibold text-[#E8DCC4]">
                                                            {t('about.riskHeading')}
                                                        </p>
                                                        <p className="mt-1 font-body text-[14px] leading-[1.58] text-[#FAF8F3]/92">
                                                            {item.risk}
                                                        </p>
                                                    </div>

                                                    <div className="border-t border-[#E8DCC4]/14 pt-3.5">
                                                        <p className="font-label text-[12.5px] font-semibold text-[#C2D275]">
                                                            {t('about.responseHeading')}
                                                        </p>
                                                        <p className="mt-1 font-body text-[14px] leading-[1.58] text-[#FAF8F3]/92">
                                                            {item.response}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    </Reveal>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* 3C. Perbandingan Pendekatan: Full-Bleed Warm Sand Band (Langsung di Atas Bidang, Tanpa Card Wrapper) */}
                <section className="bg-[#F3ECE0] border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-24">
                    <div className="credix-container">
                        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-5 pb-6 md:pb-8 border-b border-[#1F3D2B]/18">
                            <div className="max-w-[640px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.compareEyebrow')}
                                </span>
                                <h2 className="mt-2.5 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[40px] font-medium leading-tight lg:leading-[1.18] tracking-tight lg:tracking-[-0.02em] text-[#1F3D2B]">
                                    {t('about.compareTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[14px] md:text-[15px] leading-relaxed md:leading-[1.58] text-[#3B5343] max-w-[360px]">
                                {t('about.compareDesc')}
                            </p>
                        </Reveal>

                        <div
                            aria-hidden="true"
                            className="md:hidden mt-4 flex items-center justify-center gap-2 text-[#4A551F]"
                        >
                            <span className="h-px flex-1 bg-[#1F3D2B]/12" />
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/75 border border-[#1F3D2B]/12 px-2.5 py-1">
                                <span className="material-symbols-outlined text-[15px]">chevron_left</span>
                                <span className="material-symbols-outlined text-[16px]">compare_arrows</span>
                                <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                            </span>
                            <span className="h-px flex-1 bg-[#1F3D2B]/12" />
                        </div>

                        <div className="mt-3 md:mt-2 w-full overflow-hidden rounded-2xl border border-[#1F3D2B]/12 bg-[#FAF8F3] shadow-sm md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:shadow-none">
                            <div className="w-full overflow-x-auto">
                                <table className="w-full table-fixed md:table-auto min-w-[660px] md:min-w-[680px] text-start border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/22 font-label text-[11px] md:text-[12px] font-semibold uppercase tracking-[0.04em] text-[#4A551F]">
                                            <th className="sticky start-0 z-10 bg-[#ECE5D7] w-[140px] min-w-[130px] max-w-[155px] px-3 py-3.5 whitespace-normal leading-snug break-words border-e border-[#1F3D2B]/12 shadow-[4px_0_8px_-4px_rgba(31,61,43,0.12)] rtl:shadow-[-4px_0_8px_-4px_rgba(31,61,43,0.12)] md:static md:z-auto md:bg-transparent md:w-[22%] md:min-w-0 md:max-w-none md:py-4 md:ps-0 md:pe-5 md:whitespace-nowrap md:border-e-0 md:shadow-none">
                                                {t('about.compareColAspect')}
                                            </th>
                                            <th className="bg-[#F3ECE0] w-[170px] min-w-[170px] px-3.5 py-3.5 text-[#5C635D] whitespace-normal leading-snug md:bg-transparent md:w-[25%] md:min-w-0 md:py-4 md:px-5 md:text-[#4A551F] md:whitespace-nowrap">
                                                {t('about.compareColManual')}
                                            </th>
                                            <th className="bg-[#F3ECE0] w-[170px] min-w-[170px] px-3.5 py-3.5 text-[#5C635D] whitespace-normal leading-snug md:bg-transparent md:w-[25%] md:min-w-0 md:py-4 md:px-5 md:text-[#4A551F] md:whitespace-nowrap">
                                                {t('about.compareColChatbot')}
                                            </th>
                                            <th className="bg-[#1F3D2B] w-[180px] min-w-[170px] px-3.5 py-3.5 text-[#FAF8F3] whitespace-normal leading-snug md:bg-transparent md:w-[28%] md:min-w-0 md:py-4 md:ps-5 md:pe-4 md:text-[#1F3D2B] md:whitespace-nowrap">
                                                <span
                                                    aria-hidden="true"
                                                    className="inline-block w-1.5 h-1.5 rounded-full bg-[#ACBD5E] me-1.5 align-middle md:hidden"
                                                />
                                                {t('about.compareColNusawache')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {approachComparison.map((row) => (
                                            <tr
                                                key={row.key}
                                                className="group border-b border-[#1F3D2B]/14 last:border-b-0 align-top font-body text-[13px] md:text-[14.5px] leading-relaxed md:leading-[1.6] odd:bg-[#FAF8F3] even:bg-[#F3EFE6] md:odd:bg-transparent md:even:bg-transparent"
                                            >
                                                <td className="sticky start-0 z-10 w-[140px] min-w-[130px] max-w-[155px] px-3 py-3.5 whitespace-normal leading-snug break-words font-display font-semibold text-[#1F3D2B] group-odd:bg-[#FAF8F3] group-even:bg-[#F3EFE6] border-e border-[#1F3D2B]/12 shadow-[4px_0_8px_-4px_rgba(31,61,43,0.12)] rtl:shadow-[-4px_0_8px_-4px_rgba(31,61,43,0.12)] md:static md:z-auto md:w-auto md:min-w-0 md:max-w-none md:group-odd:bg-transparent md:group-even:bg-transparent md:py-5 md:ps-0 md:pe-5 md:border-e-0 md:shadow-none">
                                                    {row.aspect}
                                                </td>
                                                <td className="min-w-[170px] px-3.5 py-3.5 text-[#5C635D] md:min-w-0 md:py-5 md:px-5 md:text-[#3B5343]">
                                                    {row.manual}
                                                </td>
                                                <td className="min-w-[170px] px-3.5 py-3.5 text-[#5C635D] md:min-w-0 md:py-5 md:px-5 md:text-[#3B5343]">
                                                    {row.chatbot}
                                                </td>
                                                <td className="min-w-[170px] px-3.5 py-3.5 text-[#13261B] font-medium bg-[#1F3D2B]/[0.05] md:min-w-0 md:py-5 md:ps-5 md:pe-4 md:text-[#1F3D2B] md:bg-[#FAF8F3]/75">
                                                    {row.nusawache}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3D. Sasaran Pengguna: Open Asymmetric Split */}
                <section className="bg-white/70 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:pt-24 md:pb-0">
                    <div className="credix-container">
                        <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1fr] gap-6 md:gap-10 lg:gap-16 items-start">
                            <Reveal className="lg:sticky lg:top-[104px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.audienceEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[40px] font-medium leading-tight lg:leading-[1.18] tracking-tight lg:tracking-[-0.02em] text-[#1F3D2B]">
                                    {t('about.audienceTitle')}
                                </h2>
                                <p className="mt-3 md:mt-4 font-body text-[14px] md:text-[15.5px] leading-relaxed md:leading-[1.62] text-[#3B5343]">
                                    {t('about.audienceDesc')}
                                </p>
                            </Reveal>

                            <div className="space-y-3 md:space-y-0 md:border-t md:border-[#1F3D2B]/18 md:divide-y md:divide-[#1F3D2B]/14">
                                {targetAudience.map((item) => (
                                    <Reveal
                                        key={item.key}
                                        className="rounded-2xl border border-[#1F3D2B]/10 bg-white/80 p-4 shadow-sm flex flex-col gap-2.5 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:py-7 md:grid md:grid-cols-[220px_1fr] md:gap-8 md:items-baseline"
                                    >
                                        <h3 className="inline-flex w-fit items-center rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-3 py-1 font-display text-[13px] font-semibold md:rounded-none md:bg-transparent md:p-0 md:text-[19px] md:text-[#1F3D2B]">
                                            {item.title}
                                        </h3>
                                        <p className="font-body text-[14px] md:text-[15px] leading-relaxed md:leading-[1.62] text-[#3B5343]">
                                            {item.desc}
                                        </p>
                                    </Reveal>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* Prinsip & Batas Sistem: Open 3-Column Top-Ruled Notes */}
                <section className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-24">
                    <div className="credix-container">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 md:gap-4 mb-6 md:mb-10">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.principlesEyebrow')}
                            </span>
                            <p className="font-body text-[14px] md:text-[15px] leading-relaxed text-[#3B5343]">
                                {t('about.principlesDesc')}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-10 lg:gap-12">
                            {systemPrinciples.map((item) => (
                                <Reveal
                                    key={item.code}
                                    className="rounded-2xl border border-[#1F3D2B]/10 border-t-2 border-t-[#1F3D2B] bg-white/80 p-4 shadow-sm flex flex-col gap-2.5 min-w-0 md:rounded-none md:border-0 md:border-t-2 md:border-[#1F3D2B] md:bg-transparent md:px-0 md:pb-0 md:pt-6 md:shadow-none md:gap-3"
                                >
                                    <span className="inline-flex w-fit items-center rounded-full bg-[#1F3D2B]/8 px-2.5 py-0.5 md:rounded-none md:bg-transparent md:p-0 font-mono text-[11px] md:text-[12px] font-bold text-[#4A551F] tabular-nums">
                                        {item.code}
                                    </span>
                                    <h3 className="font-display text-[17px] md:text-[20px] font-medium leading-snug md:leading-[1.28] text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-[14px] md:text-[15px] leading-relaxed md:leading-[1.62] text-[#3B5343]">
                                        {item.desc}
                                    </p>
                                </Reveal>
                            ))}
                        </div>

                        {/* Action Strip */}
                        <Reveal className="mt-10 md:mt-20 pt-8 md:pt-10 border-t border-[#1F3D2B]/18 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 md:gap-6">
                            <p className="font-display text-xl sm:text-2xl md:text-[26px] font-medium leading-snug md:leading-[1.32] max-w-[680px] text-[#1F3D2B]">
                                {t('about.statement')}
                            </p>
                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                                <button
                                    type="button"
                                    disabled={entering}
                                    onClick={enterSandbox}
                                    className="credix-btn min-h-[44px]"
                                >
                                    {entering ? t('common.loading') : t('about.trySandbox450')}
                                </button>
                                <Link href="/contact" className="credix-btn-solid min-h-[44px]">
                                    {t('common.contactUs')}
                                </Link>
                            </div>
                        </Reveal>
                    </div>
                </section>

                {/* 4. Credix /about Sticky Asymmetric Split ("Peta Jalan Pengembangan") */}
                <section className="bg-white/70 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 py-10 md:py-24">
                    <div className="credix-container">
                        <div className="grid grid-cols-1 lg:grid-cols-[0.75fr_1fr] gap-8 md:gap-10 lg:gap-16 items-start">
                            <Reveal className="lg:sticky lg:top-[104px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.roadmapEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-2xl sm:text-3xl md:text-4xl lg:text-[44px] font-medium leading-tight lg:leading-[1.18] tracking-tight lg:tracking-[-0.02em]">
                                    {t('about.roadmapTitle')}
                                </h2>
                                <p className="mt-3 md:mt-4 font-body text-[14px] md:text-[16px] leading-relaxed md:leading-[1.6] text-[#1F3D2B]/78">
                                    {t('about.roadmapDesc')}
                                </p>
                                <figure className="mt-5 md:mt-6">
                                    <div className="aspect-[16/10] w-full rounded-[24px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                        <picture>
                                            <source
                                                srcSet="/images/credix/owner-accountant-handshake.webp"
                                                type="image/webp"
                                            />
                                            <img
                                                src="/images/credix/owner-accountant-handshake.jpg"
                                                alt={t('about.altHandshake')}
                                                loading="lazy"
                                                width={1280}
                                                height={855}
                                                className="w-full h-full object-cover object-[50%_30%]"
                                            />
                                        </picture>
                                    </div>
                                    <figcaption className="mt-2.5 font-body text-[13px] leading-[1.5] text-[#355240]">
                                        {t('about.roadmapCaption')}
                                    </figcaption>
                                </figure>
                            </Reveal>

                            <div className="flex flex-col space-y-3 md:space-y-0">
                                {roadmapItems.map((item, idx) => {
                                    const hasNext = idx < roadmapItems.length - 1;
                                    return (
                                        <div key={item.key} className="relative flex items-start gap-3.5 md:block">
                                            {hasNext && (
                                                <span
                                                    aria-hidden="true"
                                                    className="md:hidden pointer-events-none absolute start-[11px] top-[27px] -bottom-[39px] w-[1.5px] -translate-x-1/2 rtl:translate-x-1/2 bg-[#1F3D2B]/20"
                                                />
                                            )}
                                            <span
                                                aria-hidden="true"
                                                className="md:hidden relative z-10 mt-4 h-[22px] w-[22px] shrink-0 rounded-full bg-[#1F3D2B] text-[#ACBD5E] ring-4 ring-[#FCFBFA] flex items-center justify-center font-mono text-[10px] font-bold tabular-nums"
                                            >
                                                {idx + 1}
                                            </span>
                                            <Link
                                                href={item.href}
                                                className="flex-1 min-w-0 group rounded-2xl border border-[#1F3D2B]/10 bg-white/85 p-4 shadow-sm hover:bg-[#E8DCC4] transition-colors flex items-start justify-between gap-3 md:rounded-[16px] md:border-0 md:border-b md:border-[#1F3D2B]/16 md:bg-transparent md:px-5 md:py-7 md:shadow-none md:gap-5"
                                            >
                                                <div className="flex flex-col gap-1.5 min-w-0">
                                                    <span className="inline-flex w-fit items-center rounded-full border border-[#1F3D2B]/15 bg-[#1F3D2B]/6 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#4A551F] whitespace-nowrap md:rounded-none md:border-0 md:bg-transparent md:p-0 md:text-[12px]">
                                                        {item.phase}
                                                    </span>
                                                    <span className="font-display text-[17px] sm:text-[20px] md:text-[23px] font-medium leading-snug md:leading-[1.3]">
                                                        {item.title}
                                                    </span>
                                                    <span className="font-body text-[13.5px] sm:text-[14.5px] md:text-[15px] leading-relaxed md:leading-[1.55] text-[#1F3D2B]/76">
                                                        {item.detail}
                                                    </span>
                                                </div>
                                                <span
                                                    aria-hidden="true"
                                                    className="w-9 h-9 md:w-10 md:h-10 rounded-full border border-[#1F3D2B]/22 inline-flex items-center justify-center shrink-0 text-[#1F3D2B] group-hover:bg-[#1F3D2B] group-hover:text-[#FAF8F3] transition-colors mt-0.5 md:mt-1"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">
                                                        north_east
                                                    </span>
                                                </span>
                                            </Link>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 5. Overlapping Dark CTA Banner */}
                <div className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 max-md:[&>section]:pt-8! max-md:[&>section]:pb-0! max-md:[&>section]:px-4! max-md:[&>section>div>div:first-child]:p-5! max-md:[&>section>div>div:first-child]:gap-3! max-md:[&>section>div>div:first-child>div]:gap-3! max-md:[&>section>div>div:last-child]:px-5! max-sm:[&_h2]:text-2xl! sm:max-md:[&_h2]:text-3xl! max-md:[&_h2]:font-bold! max-md:[&_h2]:leading-tight! max-md:[&_h2]:tracking-tight! max-md:[&>section>div>div:first-child_p]:text-[13px]! max-md:[&>section>div>div:first-child_p]:leading-relaxed! max-md:[&_.credix-btn]:h-auto! max-md:[&_.credix-btn]:py-2.5! max-md:[&_.credix-btn]:px-4! max-md:[&_.credix-btn]:text-sm! max-md:[&_.credix-btn-purple]:h-auto! max-md:[&_.credix-btn-purple]:py-2.5! max-md:[&_.credix-btn-purple]:px-4! max-md:[&_.credix-btn-purple]:text-sm!">
                    <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
                </div>
            </main>

            <div className="bg-[#E8DCC4] pb-24 md:pb-12 max-md:[&_footer]:pt-[232px]! sm:max-md:[&_footer]:pt-[238px]! max-md:[&_footer]:pb-6! max-md:[&_footer>div]:gap-5! max-md:[&_footer>div]:px-5! max-md:[&_footer>div>div:first-child]:gap-3! max-sm:[&_footer_h2]:text-xl! sm:max-md:[&_footer_h2]:text-2xl! max-md:[&_footer_h2]:leading-snug! max-md:[&_footer_p]:text-[13px]! max-md:[&_footer_input]:h-11! max-md:[&_footer_input]:text-sm! max-md:[&_footer_form_button]:h-auto! max-md:[&_footer_form_button]:py-2.5! max-md:[&_footer_form_button]:px-4! max-md:[&_footer_form_button]:text-sm!">
                <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
            </div>
        </div>
    );
}
