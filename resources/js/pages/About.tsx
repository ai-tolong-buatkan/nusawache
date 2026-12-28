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
                                <h1 className="kc-load-1 flex flex-col gap-3 font-display text-[32px] sm:text-[48px] lg:text-[60px] font-normal leading-[1.12] tracking-[-0.025em] text-[#FAF8F3] break-words">
                                    <span className="font-label text-[13px] font-semibold tracking-[0.07em] uppercase text-[#C2D275]">
                                        Nusawache.web.id · Arsitektur Human-in-the-Loop
                                    </span>
                                    <span>{t('about.heroTitle')}</span>
                                </h1>
                                <p className="kc-load-2 mt-5 font-body text-[16px] sm:text-[18px] leading-[1.6] text-[#E8DCC4]/95 max-w-[610px]">
                                    {t('about.heroSubtitle')}
                                </p>
                            </div>

                            {/* .about-hero Editorial 2-Col Mosaic */}
                            <div className="kc-load-3 mt-12 sm:mt-16 grid grid-cols-1 lg:grid-cols-[1.06fr_0.94fr] gap-6 items-stretch">
                                <div className="flex flex-col gap-6">
                                    <div className="rounded-[25px] overflow-hidden border border-white/20 credix-shadow bg-[#13261B]">
                                        <picture>
                                            <source srcSet="/images/credix/umkm-packing.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/umkm-packing.jpg"
                                                alt="Staf pengemasan memeriksa daftar kirim dan resi pada paket kardus di meja kayu"
                                                width={1280}
                                                height={853}
                                                className="w-full aspect-[16/10] object-cover object-[50%_20%]"
                                            />
                                        </picture>
                                    </div>
                                    <div className="rounded-[25px] overflow-hidden border border-[#1F3D2B]/14 bg-[#E8DCC4]">
                                        <picture>
                                            <source srcSet="/images/credix/team-reconcile.webp" type="image/webp" />
                                            <img
                                                src="/images/credix/team-reconcile.jpg"
                                                alt="Dua pelaku usaha mencocokkan laporan pencairan dan catatan keuangan di meja kerja"
                                                width={1280}
                                                height={854}
                                                loading="lazy"
                                                className="w-full aspect-[16/9] object-cover object-center"
                                            />
                                        </picture>
                                    </div>
                                </div>

                                {/* Tall .white-card-holder Sand Beige Manifesto Card */}
                                <div className="rounded-[25px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-8 sm:p-[40px] lg:pt-[180px] flex flex-col justify-between gap-10 credix-shadow">
                                    <div className="flex flex-col gap-5">
                                        <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F] self-start">
                                            {t('about.bgEyebrow')}
                                        </span>
                                        <h2 className="font-display text-[28px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]">
                                            {t('about.bgTitle')}
                                        </h2>
                                        <p className="font-body text-[16px] leading-[1.65] text-[#1F3D2B]/84">
                                            {t('about.bgP1')}
                                        </p>
                                        <p className="font-body text-[16px] leading-[1.65] text-[#1F3D2B]/84">
                                            {t('about.bgP2')}
                                        </p>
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
                <section className="credix-container py-16 sm:py-24 lg:py-28">
                    <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div className="max-w-[660px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.scopeEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[clamp(28px,3.6vw,46px)] font-medium leading-[1.16] tracking-[-0.02em]">
                                {t('about.scopeTitle')}
                            </h2>
                        </div>
                        <p className="font-body text-[15.5px] leading-[1.6] text-[#3B5343] max-w-[390px]">
                            {t('about.scopeDesc')}
                        </p>
                    </Reveal>

                    <div className="mt-10 sm:mt-14 border-t border-b border-[#1F3D2B]/18 grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr]">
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
                                    <span className="material-symbols-outlined text-[20px] rtl:rotate-180" aria-hidden="true">
                                        arrow_back
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    aria-label={t('about.metricNextAria')}
                                    onClick={() => setActiveSlide((prev) => (prev + 1) % metricsSlides.length)}
                                    className="w-[64px] h-[44px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center hover:bg-[#294E38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                >
                                    <span className="material-symbols-outlined text-[20px] rtl:rotate-180" aria-hidden="true">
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
                </section>

                {/* 3A. Urgensi Utama: Full-Bleed Dark Forest Green Band (Grid Kartu 2x2 Poin 01-04) */}
                <section id="urgensi" className="bg-[#1F3D2B] text-[#FAF8F3] py-16 sm:py-24 scroll-mt-20">
                    <div className="credix-container">
                        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 sm:pb-10 border-b border-white/12">
                            <div className="max-w-[740px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#ACBD5E]">
                                    {t('about.urgencyEyebrow')}
                                </span>
                                <h2 className="mt-3 font-display text-[clamp(28px,3.6vw,46px)] font-medium leading-[1.16] tracking-[-0.02em] text-[#FAF8F3]">
                                    {t('about.urgencyTitle')}
                                </h2>
                            </div>
                            <div className="flex flex-col gap-5 max-w-[420px]">
                                <p className="font-body text-[15px] leading-[1.6] text-[#E8DCC4]">
                                    {t('about.urgencyDesc')}
                                </p>
                                <div className="flex flex-wrap gap-x-8 gap-y-3 pt-4 border-t border-white/12">
                                    <div>
                                        <p className="font-numeric text-[24px] sm:text-[26px] font-bold leading-none text-[#ACBD5E] tabular-nums">
                                            Rp 500 Jt
                                        </p>
                                        <p className="mt-1 font-body text-[12.5px] text-[#E8DCC4]/85">
                                            {t('about.u1Stat1Label')}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="font-numeric text-[24px] sm:text-[26px] font-bold leading-none text-[#FAF8F3] tabular-nums">
                                            0,5%
                                        </p>
                                        <p className="mt-1 font-body text-[12.5px] text-[#E8DCC4]/85">
                                            {t('about.u1Stat2Label')}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </Reveal>

                        <div className="pt-8 sm:pt-10 grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-stretch">
                            {urgencyCards.map((item) => (
                                <Reveal key={item.num} className="h-full">
                                    <article className="h-full rounded-2xl bg-white/[0.05] border border-white/10 p-6 sm:p-7 flex flex-col gap-4 transition-colors duration-200 hover:bg-white/[0.075] hover:border-white/20 text-start">
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="font-numeric text-[28px] sm:text-[32px] font-bold leading-none text-[#ACBD5E] tabular-nums">
                                                {item.num}
                                            </span>
                                            <span className="rounded-full bg-white/[0.07] border border-white/12 px-3 py-1 font-label text-[11px] font-semibold uppercase tracking-[0.05em] text-[#E8DCC4]">
                                                {item.topic}
                                            </span>
                                        </div>

                                        <div className="min-w-0">
                                            <h3 className="font-display text-[20px] sm:text-[22px] font-semibold leading-[1.28] tracking-[-0.015em] text-[#FAF8F3]">
                                                {item.title}
                                            </h3>
                                            <p className="mt-2 font-body text-[14.5px] leading-[1.58] text-[#E8DCC4]/90">
                                                {item.summary}
                                            </p>
                                        </div>

                                        <div className="mt-auto pt-2 flex flex-col gap-3 min-w-0">
                                            <div className="rounded-xl bg-[#F0B475]/[0.09] border border-[#F0B475]/25 px-4 py-3">
                                                <p className="flex items-center gap-2 font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#F6C886]">
                                                    <span
                                                        aria-hidden="true"
                                                        className="w-1.5 h-1.5 rounded-full bg-[#F6C886] shrink-0"
                                                    />
                                                    <span>{t('about.riskHeading')}</span>
                                                </p>
                                                <p className="mt-1.5 font-body text-[14px] leading-[1.55] text-[#FAF8F3]/95">
                                                    {item.risk}
                                                </p>
                                            </div>

                                            <div className="rounded-xl bg-[#ACBD5E]/[0.10] border border-[#ACBD5E]/28 px-4 py-3">
                                                <p className="flex items-center gap-2 font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#C8D978]">
                                                    <span
                                                        aria-hidden="true"
                                                        className="w-1.5 h-1.5 rounded-full bg-[#C8D978] shrink-0"
                                                    />
                                                    <span>{t('about.responseHeading')}</span>
                                                </p>
                                                <p className="mt-1.5 font-body text-[14px] leading-[1.55] text-[#FAF8F3]/95">
                                                    {item.response}
                                                </p>
                                            </div>
                                        </div>
                                    </article>
                                </Reveal>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 3C. Perbandingan Pendekatan: Full-Bleed Warm Sand Band (Langsung di Atas Bidang, Tanpa Card Wrapper) */}
                <section className="bg-[#F3ECE0] py-16 sm:py-24">
                    <div className="credix-container">
                        <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8 border-b border-[#1F3D2B]/18">
                            <div className="max-w-[640px]">
                                <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('about.compareEyebrow')}
                                </span>
                                <h2 className="mt-2.5 font-display text-[clamp(26px,3.2vw,40px)] font-medium leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                                    {t('about.compareTitle')}
                                </h2>
                            </div>
                            <p className="font-body text-[15px] leading-[1.58] text-[#3B5343] max-w-[360px]">
                                Ringkasan batas kemampuan masing-masing cara kerja saat menangani pencairan dan pajak
                                harian.
                            </p>
                        </Reveal>

                        <div className="mt-2 overflow-x-auto">
                            <table className="w-full min-w-[680px] text-start border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/22 font-label text-[12px] font-semibold uppercase tracking-[0.04em] text-[#4A551F]">
                                        <th className="py-4 pe-5 w-[22%]">{t('about.compareColAspect')}</th>
                                        <th className="py-4 px-5 w-[25%]">{t('about.compareColManual')}</th>
                                        <th className="py-4 px-5 w-[25%]">{t('about.compareColChatbot')}</th>
                                        <th className="py-4 ps-5 pe-4 w-[28%] text-[#1F3D2B]">
                                            {t('about.compareColNusawache')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {approachComparison.map((row) => (
                                        <tr
                                            key={row.key}
                                            className="border-b border-[#1F3D2B]/14 last:border-b-0 align-top font-body text-[14.5px] leading-[1.6]"
                                        >
                                            <td className="py-5 pe-5 font-display font-semibold text-[#1F3D2B]">
                                                {row.aspect}
                                            </td>
                                            <td className="py-5 px-5 text-[#3B5343]">{row.manual}</td>
                                            <td className="py-5 px-5 text-[#3B5343]">{row.chatbot}</td>
                                            <td className="py-5 ps-5 pe-4 text-[#1F3D2B] font-medium bg-[#FAF8F3]/75">
                                                {row.nusawache}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                {/* 3D. Sasaran Pengguna & Prinsip Sistem: Open Asymmetric Split + Top-Ruled Editorial Columns */}
                <section className="credix-container py-16 sm:py-24">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.72fr_1fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.audienceEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[clamp(28px,3.2vw,40px)] font-medium leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                                {t('about.audienceTitle')}
                            </h2>
                            <p className="mt-4 font-body text-[15.5px] leading-[1.62] text-[#3B5343]">
                                Hak akses setiap peran dijaga langsung oleh server agar pembagian kerja antara pemilik,
                                keuangan, gudang, dan akuntan tetap rapi.
                            </p>
                        </Reveal>

                        <div className="border-t border-[#1F3D2B]/18 divide-y divide-[#1F3D2B]/14">
                            {targetAudience.map((item) => (
                                <Reveal
                                    key={item.key}
                                    className="py-6 sm:py-7 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-2 sm:gap-8 items-baseline"
                                >
                                    <h3 className="font-display text-[19px] font-semibold text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-[15px] leading-[1.62] text-[#3B5343]">{item.desc}</p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    {/* Prinsip & Batas Sistem: Open 3-Column Top-Ruled Notes (Tanpa Box) */}
                    <div className="mt-16 sm:mt-24 pt-4">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.principlesEyebrow')}
                            </span>
                            <p className="font-body text-[15px] text-[#3B5343]">
                                Tiga batasan yang kami jaga dalam setiap pembaruan aplikasi.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-12">
                            {systemPrinciples.map((item) => (
                                <Reveal
                                    key={item.code}
                                    className="pt-6 border-t-2 border-[#1F3D2B] flex flex-col gap-3 min-w-0"
                                >
                                    <span className="font-mono text-[12px] font-bold text-[#4A551F] tabular-nums">
                                        {item.code}
                                    </span>
                                    <h3 className="font-display text-[20px] font-medium leading-[1.28] text-[#1F3D2B]">
                                        {item.title}
                                    </h3>
                                    <p className="font-body text-[15px] leading-[1.62] text-[#3B5343]">{item.desc}</p>
                                </Reveal>
                            ))}
                        </div>
                    </div>

                    {/* Action Strip */}
                    <Reveal className="mt-16 sm:mt-20 pt-10 border-t border-[#1F3D2B]/18 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                        <p className="font-display text-[clamp(21px,2.2vw,26px)] font-medium leading-[1.32] max-w-[680px] text-[#1F3D2B]">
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
                </section>

                {/* 4. Credix /about Sticky Asymmetric Split ("Peta Jalan Pengembangan") */}
                <section className="credix-container py-16 sm:py-24">
                    <div className="grid grid-cols-1 lg:grid-cols-[0.75fr_1fr] gap-10 lg:gap-16 items-start">
                        <Reveal className="lg:sticky lg:top-[104px]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('about.roadmapEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[32px] sm:text-[44px] font-medium leading-[1.18] tracking-[-0.02em]">
                                {t('about.roadmapTitle')}
                            </h2>
                            <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                                Nusawache dirancang untuk berkembang dari karya kompetisi menjadi perangkat kerja harian
                                bagi penjual UMKM multi-marketplace dan akuntan pendampingnya.
                            </p>
                            <figure className="mt-6">
                                <div className="aspect-[16/10] w-full rounded-[24px] overflow-hidden border border-[#1F3D2B]/12 bg-[#1F3D2B]">
                                    <picture>
                                        <source
                                            srcSet="/images/credix/owner-accountant-handshake.webp"
                                            type="image/webp"
                                        />
                                        <img
                                            src="/images/credix/owner-accountant-handshake.jpg"
                                            alt="Pemilik usaha berjabat tangan dengan akuntan pendamping di ruang kerja"
                                            loading="lazy"
                                            width={1280}
                                            height={855}
                                            className="w-full h-full object-cover object-[50%_30%]"
                                        />
                                    </picture>
                                </div>
                                <figcaption className="mt-2.5 font-body text-[13px] leading-[1.5] text-[#355240]">
                                    Menghubungkan keputusan pemilik usaha dengan audit pencairan dan pajak bersama
                                    akuntan pendamping.
                                </figcaption>
                            </figure>
                        </Reveal>

                        <div className="flex flex-col">
                            {roadmapItems.map((item) => (
                                <Link
                                    key={item.key}
                                    href={item.href}
                                    className="group border-b border-[#1F3D2B]/16 px-5 py-7 rounded-[16px] hover:bg-[#E8DCC4] transition-colors flex items-start justify-between gap-5"
                                >
                                    <div className="flex flex-col gap-1.5">
                                        <span className="font-mono text-[12px] font-semibold text-[#4A551F]">
                                            {item.phase}
                                        </span>
                                        <span className="font-display text-[20px] sm:text-[23px] font-medium leading-[1.3]">
                                            {item.title}
                                        </span>
                                        <span className="font-body text-[15px] leading-[1.55] text-[#1F3D2B]/76">
                                            {item.detail}
                                        </span>
                                    </div>
                                    <span
                                        aria-hidden="true"
                                        className="w-10 h-10 rounded-full border border-[#1F3D2B]/22 inline-flex items-center justify-center shrink-0 text-[#1F3D2B] group-hover:bg-[#1F3D2B] group-hover:text-[#FAF8F3] transition-colors mt-1"
                                    >
                                        <span className="material-symbols-outlined text-[18px]">north_east</span>
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 5. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
