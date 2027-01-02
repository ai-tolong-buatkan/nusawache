import { router } from '@inertiajs/react';
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { AuditCapabilitiesSection } from '../components/AuditCapabilitiesSection';
import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { HeroSandboxPreview } from '../components/HeroSandboxPreview';
import { RotatingWord } from '../components/RotatingWord';
import type { MidtransClientProp, SaasPlanProp } from '../lib/midtransSnap';

const SaasPricingSection = lazy(() =>
    import('../components/SaasPricingSection').then((m) => ({ default: m.SaasPricingSection })),
);
const FaqStackingCards = lazy(() =>
    import('../components/FaqStackingCards').then((m) => ({ default: m.FaqStackingCards })),
);
import {
    easeOutCubic,
    rangeProgress,
    smootherstep,
    useInViewReveal,
    usePrefersReducedMotion,
    useScrollScrub,
} from '../hooks/useScrollMotion';

interface LandingProps {
    signedIn: boolean;
    currentPlan?: string | null;
    canPurchase?: boolean;
    aiEngineMode: 'gemini_live' | 'deterministic_fallback';
    stats: {
        ordersAudited: number;
        storesConnected: number;
        gatesEnforced: number;
        coreFeatures: number;
        addonFeatures: number;
    };
    plans?: SaasPlanProp[];
    midtrans?: MidtransClientProp;
}

interface RevealProps {
    variant?: 'up' | 'left' | 'right' | 'cta';
    delayMs?: number;
    className?: string;
    children: ReactNode;
}

function Reveal({ variant = 'up', delayMs = 0, className = '', children }: RevealProps) {
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    const variantClass =
        variant === 'left'
            ? 'kc-reveal-left'
            : variant === 'right'
              ? 'kc-reveal-right'
              : variant === 'cta'
                ? 'kc-reveal-cta'
                : 'kc-reveal-up';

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

type WorkflowTabKey = 'ingest' | 'agent' | 'hitl' | 'execute';
type GateTabKey = 'GATE_A' | 'GATE_B' | 'GATE_C';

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

const WORKFLOW_KEYS: readonly WorkflowTabKey[] = ['ingest', 'agent', 'hitl', 'execute'];

export default function Landing({
    signedIn,
    currentPlan = null,
    canPurchase = false,
    aiEngineMode,
    stats,
    plans = [],
    midtrans,
}: LandingProps) {
    const { t, i18n } = useTranslation();
    const isZhLocale = (i18n.language || '').toLowerCase().startsWith('zh');
    const heroRotatingWords = [t('hero.line1Word1'), t('hero.line1Word2'), t('hero.line1Word3'), t('hero.line1Word4')];
    const heroLockWords = [t('hero.line3Word1'), t('hero.line3Word2'), t('hero.line3Word3'), t('hero.line3Word4')];
    const rawLine3Prefix = t('hero.line3Prefix', { defaultValue: '' });
    const rawLine3Suffix = t('hero.line3Suffix', { defaultValue: '' });
    const line3Prefix = rawLine3Prefix === 'hero.line3Prefix' ? '' : rawLine3Prefix.trim();
    const line3Suffix = rawLine3Suffix === 'hero.line3Suffix' ? '' : rawLine3Suffix.trim();
    const reducedMotion = usePrefersReducedMotion();

    // Shared clock: top word rotates first, bottom paired word follows exactly 1 second later.
    const [heroWordTopIdx, setHeroWordTopIdx] = useState(0);
    const [heroWordBottomIdx, setHeroWordBottomIdx] = useState(0);
    const [heroWordsPaused, setHeroWordsPaused] = useState(false);

    useEffect(() => {
        if (reducedMotion || heroWordsPaused || typeof window === 'undefined') {
            if (reducedMotion) {
                setHeroWordTopIdx(0);
                setHeroWordBottomIdx(0);
            }
            return;
        }

        let cycleTimer: number | null = null;
        let followTimer: number | null = null;
        let nextIndex = heroWordTopIdx;

        const scheduleCycle = (delayMs: number) => {
            cycleTimer = window.setTimeout(() => {
                if (document.hidden) {
                    scheduleCycle(3000);
                    return;
                }
                nextIndex = (nextIndex + 1) % 4;
                const target = nextIndex;
                setHeroWordTopIdx(target);
                followTimer = window.setTimeout(() => {
                    setHeroWordBottomIdx(target);
                }, 700);
                scheduleCycle(3000);
            }, delayMs);
        };

        // Finish any pending pair immediately after un-hover so top and bottom never stay out of sync.
        if (heroWordBottomIdx !== heroWordTopIdx) {
            const catchupTarget = heroWordTopIdx;
            followTimer = window.setTimeout(() => {
                setHeroWordBottomIdx(catchupTarget);
            }, 350);
        }

        scheduleCycle(heroWordTopIdx === 0 && heroWordBottomIdx === 0 ? 2400 : 3000);

        return () => {
            if (cycleTimer !== null) {
                window.clearTimeout(cycleTimer);
            }
            if (followTimer !== null) {
                window.clearTimeout(followTimer);
            }
        };
    }, [reducedMotion, heroWordsPaused]);

    const carouselSlides: Array<{
        code: string;
        archetype: 'photo' | 'sand' | 'forest';
        icon: string;
        title: string;
        desc: string;
        metric: string;
        image: string;
        webp: string;
        imageAlt: string;
        objectPosition?: string;
    }> = [
        {
            code: 'T1',
            archetype: 'photo',
            image: '/images/credix/courier-van-cod.jpg',
            webp: '/images/credix/courier-van-cod.webp',
            imageAlt: 'Kurir pengiriman paket COD UMKM untuk pemetaan wilayah retur di Nusawache',
            objectPosition: 'object-[52%_30%]',
            icon: 'map',
            title: t('landing.t1Title'),
            desc: t('landing.t1Desc'),
            metric: t('landing.t1Metric'),
        },
        {
            code: 'T2',
            archetype: 'sand',
            image: '/images/credix/calc-desk.jpg',
            webp: '/images/credix/calc-desk.webp',
            imageAlt: 'Simulasi margin harga produk dan potongan biaya marketplace di Nusawache',
            objectPosition: 'object-center',
            icon: 'tune',
            title: t('landing.t2Title'),
            desc: t('landing.t2Desc'),
            metric: t('landing.t2Metric'),
        },
        {
            code: 'T3',
            archetype: 'forest',
            image: '/images/credix/sealing-parcel-box.jpg',
            webp: '/images/credix/sealing-parcel-box.webp',
            imageAlt: 'Penyegelan paket dan arsip foto timbangan ber-hash SHA-256 di Nusawache',
            objectPosition: 'object-center',
            icon: 'photo_camera',
            title: t('landing.t3Title'),
            desc: t('landing.t3Desc'),
            metric: t('landing.t3Metric'),
        },
        {
            code: 'T4',
            archetype: 'photo',
            image: '/images/credix/team-reconcile.jpg',
            webp: '/images/credix/team-reconcile.webp',
            imageAlt: 'Tim keuangan UMKM merekonsiliasi batas waktu klaim dan kuota pajak PMK 37/2025',
            objectPosition: 'object-[60%_50%]',
            icon: 'notifications_active',
            title: t('landing.t4Title'),
            desc: t('landing.t4Desc'),
            metric: t('landing.t4Metric'),
        },
        {
            code: 'T5',
            archetype: 'sand',
            image: '/images/credix/seller-tablet-shelf.jpg',
            webp: '/images/credix/seller-tablet-shelf.webp',
            imageAlt: 'Penjual UMKM menguji simulasi Sandbox 450 pesanan multi-marketplace di Nusawache',
            objectPosition: 'object-[78%_30%]',
            icon: 'science',
            title: t('landing.t5Title'),
            desc: t('landing.t5Desc'),
            metric: t('landing.t5Metric'),
        },
        {
            code: 'T6',
            archetype: 'forest',
            image: '/images/credix/warehouse-aisle.jpg',
            webp: '/images/credix/warehouse-aisle.webp',
            imageAlt: 'Gudang operasional e-commerce untuk pemantauan kenaikan tarif layanan marketplace',
            objectPosition: 'object-center',
            icon: 'compare_arrows',
            title: t('landing.t6Title'),
            desc: t('landing.t6Desc'),
            metric: t('landing.t6Metric'),
        },
    ];

    const hitlGates: Record<
        GateTabKey,
        { code: string; label: string; impact: string; authority: string; summary: string; output: string }
    > = {
        GATE_A: {
            code: t('landing.gateACode'),
            label: t('landing.gateALabel'),
            impact: t('landing.gateAImpact'),
            authority: t('landing.gateAAuth'),
            summary: t('landing.gateASummary'),
            output: t('landing.gateAOutput'),
        },
        GATE_B: {
            code: t('landing.gateBCode'),
            label: t('landing.gateBLabel'),
            impact: t('landing.gateBImpact'),
            authority: t('landing.gateBAuth'),
            summary: t('landing.gateBSummary'),
            output: t('landing.gateBOutput'),
        },
        GATE_C: {
            code: t('landing.gateCCode'),
            label: t('landing.gateCLabel'),
            impact: t('landing.gateCImpact'),
            authority: t('landing.gateCAuth'),
            summary: t('landing.gateCSummary'),
            output: t('landing.gateCOutput'),
        },
    };

    const workflowTabs: Record<
        WorkflowTabKey,
        { label: string; title: string; desc: string; tools: string[]; icon: string }
    > = {
        ingest: {
            label: t('landing.wfIngest'),
            title: t('landing.wfIngestTitle'),
            desc: t('landing.wfIngestDesc'),
            tools: [t('landing.wfIngestStep1'), t('landing.wfIngestStep2'), t('landing.wfIngestStep3')],
            icon: 'upload_file',
        },
        agent: {
            label: t('landing.wfAgent'),
            title: t('landing.wfAgentTitle'),
            desc: t('landing.wfAgentDesc'),
            tools: [t('landing.wfAgentStep1'), t('landing.wfAgentStep2'), t('landing.wfAgentStep3')],
            icon: 'hub',
        },
        hitl: {
            label: t('landing.wfHitl'),
            title: t('landing.wfHitlTitle'),
            desc: t('landing.wfHitlDesc'),
            tools: [t('landing.wfHitlStep1'), t('landing.wfHitlStep2'), t('landing.wfHitlStep3')],
            icon: 'verified_user',
        },
        execute: {
            label: t('landing.wfExecute'),
            title: t('landing.wfExecuteTitle'),
            desc: t('landing.wfExecuteDesc'),
            tools: [t('landing.wfExecuteStep1'), t('landing.wfExecuteStep2'), t('landing.wfExecuteStep3')],
            icon: 'task_alt',
        },
    };

    const rbacCards = [
        {
            role: 'owner',
            icon: 'shield_person',
            title: t('landing.roleOwner'),
            scope: t('landing.roleOwnerScope'),
            desc: t('landing.roleOwnerDesc'),
        },
        {
            role: 'finance_admin',
            icon: 'account_balance_wallet',
            title: t('landing.roleFinance'),
            scope: t('landing.roleFinanceScope'),
            desc: t('landing.roleFinanceDesc'),
        },
        {
            role: 'warehouse_admin',
            icon: 'inventory_2',
            title: t('landing.roleWarehouse'),
            scope: t('landing.roleWarehouseScope'),
            desc: t('landing.roleWarehouseDesc'),
        },
        {
            role: 'accountant',
            icon: 'menu_book',
            title: t('landing.roleAccountant'),
            scope: t('landing.roleAccountantScope'),
            desc: t('landing.roleAccountantDesc'),
        },
    ] as const;

    const faqItems = [
        { q: t('landing.faq1Q'), a: t('landing.faq1A') },
        { q: t('landing.faq2Q'), a: t('landing.faq2A') },
        { q: t('landing.faq3Q'), a: t('landing.faq3A') },
        { q: t('landing.faq4Q'), a: t('landing.faq4A') },
        { q: t('landing.faq5Q'), a: t('landing.faq5A') },
    ] as const;
    const [heroEmail, setHeroEmail] = useState('');
    const heroPreviewLoading = false;
    const [activeSlide, setActiveSlide] = useState(0);
    const [maxCarouselOffset, setMaxCarouselOffset] = useState(0);
    const [isDesktopCarousel, setIsDesktopCarousel] = useState<boolean>(() =>
        typeof window === 'undefined' ? true : window.matchMedia('(min-width: 1024px)').matches,
    );
    const carouselRunwayRef = useRef<HTMLDivElement | null>(null);
    const carouselStickyRef = useRef<HTMLDivElement | null>(null);
    const carouselViewportRef = useRef<HTMLDivElement | null>(null);
    const carouselTrackRef = useRef<HTMLDivElement | null>(null);
    const carouselCardRefs = useRef<(HTMLElement | null)[]>([]);
    const carouselScrollRafRef = useRef<number | null>(null);
    const carouselProgrammaticTimerRef = useRef<number | null>(null);
    const isRtl =
        (i18n.language || '').toLowerCase().startsWith('ar') ||
        (typeof document !== 'undefined' && document.documentElement.dir === 'rtl');
    const mobileScrollDriven = !isDesktopCarousel && !reducedMotion;
    const maxSlideIndex = Math.max(1, carouselSlides.length - 1);

    const clearCarouselLock = () => {
        if (carouselProgrammaticTimerRef.current !== null) {
            window.clearTimeout(carouselProgrammaticTimerRef.current);
            carouselProgrammaticTimerRef.current = null;
        }
    };

    const syncCarouselFromWindowScroll = () => {
        const runwayEl = carouselRunwayRef.current;
        const stickyEl = carouselStickyRef.current;
        const viewportEl = carouselViewportRef.current;
        const trackEl = carouselTrackRef.current;
        if (!runwayEl || !stickyEl || !viewportEl || !trackEl) {
            return;
        }
        const stickyTop = 70;
        const rect = runwayEl.getBoundingClientRect();
        const scrollable = Math.max(1, runwayEl.offsetHeight - stickyEl.offsetHeight);
        const progress = Math.max(0, Math.min(1, (stickyTop - rect.top) / scrollable));
        const maxShift = Math.max(0, trackEl.scrollWidth - viewportEl.clientWidth);
        const tx = isRtl ? progress * maxShift : -progress * maxShift;
        trackEl.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`;
        if (carouselProgrammaticTimerRef.current === null) {
            const nextIdx = Math.round(progress * maxSlideIndex);
            setActiveSlide((prev) => (prev === nextIdx ? prev : nextIdx));
        }
    };

    const syncCarouselActiveSlide = () => {
        const viewportEl = carouselViewportRef.current;
        if (!viewportEl) {
            return;
        }
        const viewportRect = viewportEl.getBoundingClientRect();
        const viewportCenter = viewportRect.left + viewportRect.width / 2;
        let closestIdx = 0;
        let closestDist = Number.POSITIVE_INFINITY;
        carouselCardRefs.current.forEach((cardEl, idx) => {
            if (!cardEl) {
                return;
            }
            const cardRect = cardEl.getBoundingClientRect();
            const dist = Math.abs(cardRect.left + cardRect.width / 2 - viewportCenter);
            if (dist < closestDist) {
                closestDist = dist;
                closestIdx = idx;
            }
        });
        setActiveSlide((prev) => (prev === closestIdx ? prev : closestIdx));
    };

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) {
            return;
        }
        const mq = window.matchMedia('(min-width: 1024px)');
        const viewportEl = carouselViewportRef.current;
        const sync = (matches: boolean) => {
            setIsDesktopCarousel(matches);
            if (matches) {
                clearCarouselLock();
                if (carouselViewportRef.current) {
                    carouselViewportRef.current.scrollLeft = 0;
                }
            }
        };
        const onScrollEnd = () => {
            if (carouselProgrammaticTimerRef.current === null) {
                return;
            }
            clearCarouselLock();
            syncCarouselActiveSlide();
        };
        sync(mq.matches);
        const onChange = (event: MediaQueryListEvent) => sync(event.matches);
        mq.addEventListener('change', onChange);
        viewportEl?.addEventListener('scrollend', onScrollEnd);
        return () => {
            mq.removeEventListener('change', onChange);
            viewportEl?.removeEventListener('scrollend', onScrollEnd);
            clearCarouselLock();
            if (carouselScrollRafRef.current !== null) {
                window.cancelAnimationFrame(carouselScrollRafRef.current);
                carouselScrollRafRef.current = null;
            }
        };
    }, []);

    // Mobile (< 1024px, non-reduced-motion): vertical scroll smoothly scrubs horizontal card track.
    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }
        const trackEl = carouselTrackRef.current;
        if (!mobileScrollDriven) {
            if (!isDesktopCarousel && trackEl) {
                trackEl.style.transform = '';
            }
            return;
        }

        let rafId: number | null = null;
        const run = () => {
            rafId = null;
            syncCarouselFromWindowScroll();
        };
        const schedule = () => {
            if (rafId === null) {
                rafId = window.requestAnimationFrame(run);
            }
        };
        const onWindowScrollEnd = () => {
            if (carouselProgrammaticTimerRef.current === null) {
                return;
            }
            clearCarouselLock();
            syncCarouselFromWindowScroll();
        };
        const onManualTakeover = () => {
            clearCarouselLock();
        };

        run();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        window.addEventListener('scrollend', onWindowScrollEnd);
        window.addEventListener('touchstart', onManualTakeover, { passive: true });
        window.addEventListener('wheel', onManualTakeover, { passive: true });
        window.addEventListener('pointerdown', onManualTakeover, { passive: true });
        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            window.removeEventListener('scrollend', onWindowScrollEnd);
            window.removeEventListener('touchstart', onManualTakeover);
            window.removeEventListener('wheel', onManualTakeover);
            window.removeEventListener('pointerdown', onManualTakeover);
            clearCarouselLock();
        };
    }, [mobileScrollDriven, isDesktopCarousel, isRtl, maxSlideIndex]);

    useLayoutEffect(() => {
        const viewportEl = carouselViewportRef.current;
        const trackEl = carouselTrackRef.current;
        if (!viewportEl || !trackEl || typeof window === 'undefined') {
            return;
        }

        const updateBounds = () => {
            const nextMax = Math.max(0, Math.round(trackEl.scrollWidth - viewportEl.clientWidth));
            setMaxCarouselOffset((prev) => (prev === nextMax ? prev : nextMax));
        };

        updateBounds();
        window.addEventListener('resize', updateBounds, { passive: true });

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(updateBounds);
            observer.observe(viewportEl);
            observer.observe(trackEl);
        }

        return () => {
            window.removeEventListener('resize', updateBounds);
            observer?.disconnect();
        };
    }, [carouselSlides.length, i18n.language]);

    const carouselOffset = Math.min(maxCarouselOffset, Math.round((activeSlide / maxSlideIndex) * maxCarouselOffset));
    const carouselTranslateX = isRtl ? carouselOffset : -carouselOffset;
    const GATE_KEYS: readonly GateTabKey[] = ['GATE_A', 'GATE_B', 'GATE_C'];
    const [activeGateTab, setActiveGateTab] = useState<GateTabKey>('GATE_A');
    const [pillRect, setPillRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
    const [panelHeight, setPanelHeight] = useState<number | null>(null);
    const [gateLayoutAnimating, setGateLayoutAnimating] = useState(false);

    const gateCardRef = useRef<HTMLDivElement | null>(null);
    const gateTablistInnerRef = useRef<HTMLDivElement | null>(null);
    const gatePanelInnerRef = useRef<HTMLDivElement | null>(null);
    const gateLabelRef = useRef<HTMLSpanElement | null>(null);
    const gateAuthorityRef = useRef<HTMLSpanElement | null>(null);
    const gateImpactRef = useRef<HTMLParagraphElement | null>(null);
    const gateSummaryRef = useRef<HTMLParagraphElement | null>(null);
    const gateFooterRef = useRef<HTMLDivElement | null>(null);
    const gatePrevSnapshotRef = useRef<{
        prevKey: GateTabKey;
        rects: Partial<Record<'label' | 'authority' | 'impact' | 'summary' | 'footer', { left: number; top: number }>>;
    } | null>(null);
    const gateActiveAnimsRef = useRef<Animation[]>([]);
    const gateLayoutTimerRef = useRef<number | null>(null);

    const captureRelativeRect = (el: HTMLElement | null, base: DOMRect) => {
        if (!el) return undefined;
        const rect = el.getBoundingClientRect();
        return { left: rect.left - base.left, top: rect.top - base.top };
    };

    const selectGateTab = (nextKey: GateTabKey) => {
        if (nextKey === activeGateTab) {
            return;
        }
        const cardEl = gateCardRef.current;
        if (!reducedMotion && cardEl) {
            const base = cardEl.getBoundingClientRect();
            gatePrevSnapshotRef.current = {
                prevKey: activeGateTab,
                rects: {
                    label: captureRelativeRect(gateLabelRef.current, base),
                    authority: captureRelativeRect(gateAuthorityRef.current, base),
                    impact: captureRelativeRect(gateImpactRef.current, base),
                    summary: captureRelativeRect(gateSummaryRef.current, base),
                    footer: captureRelativeRect(gateFooterRef.current, base),
                },
            };
            setGateLayoutAnimating(true);
            if (gateLayoutTimerRef.current !== null) {
                window.clearTimeout(gateLayoutTimerRef.current);
            }
            gateLayoutTimerRef.current = window.setTimeout(() => {
                setGateLayoutAnimating(false);
                gateLayoutTimerRef.current = null;
            }, 420);
        } else {
            gatePrevSnapshotRef.current = null;
            setGateLayoutAnimating(false);
        }
        setActiveGateTab(nextKey);
    };

    useEffect(() => {
        return () => {
            if (gateLayoutTimerRef.current !== null) {
                window.clearTimeout(gateLayoutTimerRef.current);
            }
            for (const anim of gateActiveAnimsRef.current) {
                anim.cancel();
            }
            gateActiveAnimsRef.current = [];
        };
    }, []);

    // Defer below-the-fold layout reads out of initial mount to avoid forced reflow before hero paint.
    useEffect(() => {
        const measurePill = () => {
            const btn = gateTabRefs.current[activeGateTab];
            if (!btn) return;
            setPillRect((prev) => {
                const next = {
                    x: btn.offsetLeft,
                    y: btn.offsetTop,
                    width: btn.offsetWidth,
                    height: btn.offsetHeight,
                };
                if (
                    prev &&
                    prev.x === next.x &&
                    prev.y === next.y &&
                    prev.width === next.width &&
                    prev.height === next.height
                ) {
                    return prev;
                }
                return next;
            });
        };

        const rafId = window.requestAnimationFrame(measurePill);
        const tablistEl = gateTablistInnerRef.current;
        if (!tablistEl || typeof ResizeObserver === 'undefined') {
            return () => window.cancelAnimationFrame(rafId);
        }
        const observer = new ResizeObserver(measurePill);
        observer.observe(tablistEl);
        return () => {
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
        };
    }, [activeGateTab]);

    useEffect(() => {
        const innerEl = gatePanelInnerRef.current;
        if (!innerEl) return;
        const measureHeight = () => {
            const nextHeight = Math.ceil(innerEl.getBoundingClientRect().height);
            setPanelHeight((prev) => (prev === nextHeight ? prev : nextHeight));
        };
        const rafId = window.requestAnimationFrame(measureHeight);
        if (typeof ResizeObserver === 'undefined') {
            return () => window.cancelAnimationFrame(rafId);
        }
        const observer = new ResizeObserver(measureHeight);
        observer.observe(innerEl);
        return () => {
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
        };
    }, [activeGateTab]);

    useLayoutEffect(() => {
        const snapshot = gatePrevSnapshotRef.current;
        const cardEl = gateCardRef.current;
        if (!snapshot || !cardEl || reducedMotion) {
            return;
        }
        gatePrevSnapshotRef.current = null;

        for (const anim of gateActiveAnimsRef.current) {
            anim.cancel();
        }
        const nextAnims: Animation[] = [];
        const base = cardEl.getBoundingClientRect();
        const prevGate = hitlGates[snapshot.prevKey];
        const nextGate = hitlGates[activeGateTab];
        const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
        const duration = 380;

        const playFlip = (
            el: HTMLElement | null,
            prevRect: { left: number; top: number } | undefined,
            changed: boolean,
            dyOffset = 6,
            fadeFrom = 0.2,
            delay = 0,
        ) => {
            if (!el || typeof el.animate !== 'function') return;
            const nextRect = captureRelativeRect(el, base);
            const dx = prevRect && nextRect ? prevRect.left - nextRect.left : 0;
            const dy = prevRect && nextRect ? prevRect.top - nextRect.top : 0;

            if (!changed && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
                return;
            }
            const fromX = changed ? dx * 0.45 : dx;
            const fromY = changed ? dy + dyOffset : dy;
            const keyframes: Keyframe[] = changed
                ? [
                      { opacity: fadeFrom, transform: `translate3d(${fromX.toFixed(2)}px, ${fromY.toFixed(2)}px, 0)` },
                      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
                  ]
                : [
                      { transform: `translate3d(${fromX.toFixed(2)}px, ${fromY.toFixed(2)}px, 0)` },
                      { transform: 'translate3d(0, 0, 0)' },
                  ];
            nextAnims.push(
                el.animate(keyframes, {
                    duration,
                    delay,
                    easing,
                    fill: 'backwards',
                }),
            );
        };

        playFlip(gateLabelRef.current, snapshot.rects.label, prevGate.label !== nextGate.label, 4, 0.28, 0);
        playFlip(
            gateAuthorityRef.current,
            snapshot.rects.authority,
            prevGate.authority !== nextGate.authority,
            0,
            0.35,
            0,
        );
        playFlip(gateImpactRef.current, snapshot.rects.impact, prevGate.impact !== nextGate.impact, 8, 0.16, 20);
        playFlip(gateSummaryRef.current, snapshot.rects.summary, prevGate.summary !== nextGate.summary, 6, 0.22, 40);
        // Divider + output row slides purely with FLIP vertical offset in sync with card height morph
        playFlip(gateFooterRef.current, snapshot.rects.footer, false, 0, 1, 0);
        if (gateFooterRef.current && prevGate.output !== nextGate.output) {
            const outputText = gateFooterRef.current.firstElementChild as HTMLElement | null;
            if (outputText && typeof outputText.animate === 'function') {
                nextAnims.push(
                    outputText.animate(
                        [
                            { opacity: 0.25, transform: 'translate3d(0, 4px, 0)' },
                            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
                        ],
                        { duration: 320, delay: 45, easing, fill: 'backwards' },
                    ),
                );
            }
        }

        gateActiveAnimsRef.current = nextAnims;
    }, [activeGateTab, reducedMotion]);

    const activeGateIndex = GATE_KEYS.indexOf(activeGateTab);
    const [activeWorkflow, setActiveWorkflow] = useState<WorkflowTabKey>('ingest');
    const activeWorkflowIndex = WORKFLOW_KEYS.indexOf(activeWorkflow);
    const { ref: workflowStageRef, visible: workflowVisible } = useInViewReveal<HTMLDivElement>({
        threshold: 0.2,
    });
    const workflowTabRefs = useRef<Partial<Record<WorkflowTabKey, HTMLButtonElement | null>>>({});
    const workflowSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
    const stepWorkflow = (delta: number) => {
        const nextIdx = Math.max(0, Math.min(WORKFLOW_KEYS.length - 1, activeWorkflowIndex + delta));
        if (nextIdx === activeWorkflowIndex) return;
        const nextKey = WORKFLOW_KEYS[nextIdx];
        setActiveWorkflow(nextKey);
        if (typeof window !== 'undefined' && window.innerWidth < 640) {
            workflowTabRefs.current[nextKey]?.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'nearest',
                inline: 'center',
            });
        }
    };
    const [enteringRole, setEnteringRole] = useState<string | null>(null);

    const heroStageRef = useRef<HTMLDivElement | null>(null);
    const heroDashRef = useRef<HTMLDivElement | null>(null);
    const heroNarrativeRef = useRef<HTMLDivElement | null>(null);
    const heroGlowRef = useRef<HTMLDivElement | null>(null);
    const gateBandRef = useRef<HTMLElement | null>(null);
    const gateHeadingRef = useRef<HTMLHeadingElement | null>(null);
    const gateConsoleRef = useRef<HTMLDivElement | null>(null);
    const gateTabRefs = useRef<Partial<Record<GateTabKey, HTMLButtonElement | null>>>({});

    useScrollScrub(
        heroStageRef,
        (progress) => {
            // Smooth S-curve glide starting immediately as the sticky stage pins at 92px
            const dashRaw = rangeProgress(progress, 0.0, 0.84);
            const dashEase = smootherstep(dashRaw);

            // Subtle mid-flight elevation tilt for organic 3D weight
            const tiltArc = Math.sin(dashEase * Math.PI);

            // Narrative enters gently after the left edge begins receding back
            const textRaw = rangeProgress(progress, 0.22, 0.88);
            const textEase = easeOutCubic(textRaw);

            // Ambient violet glow swells softly behind the dashboard
            const glowEase = smootherstep(rangeProgress(progress, 0.08, 0.82));

            // origin-right + negative rotateY keeps the right edge anchored cleanly inside the viewport
            // while angling the left edge gracefully back toward the narrative text (original Credix direction).
            const txPct = dashEase * 9.5;
            const tyPx = tiltArc * -6;
            const rotY = dashEase * -20;
            const rotX = tiltArc * 2.5;
            const scale = 1 - dashEase * 0.18;

            if (heroDashRef.current) {
                heroDashRef.current.style.transform = `translate3d(${txPct.toFixed(4)}%, ${tyPx.toFixed(3)}px, 0) rotateX(${rotX.toFixed(4)}deg) rotateY(${rotY.toFixed(4)}deg) scale(${scale.toFixed(4)})`;
            }

            if (heroNarrativeRef.current) {
                const ntx = (1 - textEase) * -42;
                const nty = (1 - textEase) * 14;
                const nScale = 0.96 + textEase * 0.04;
                heroNarrativeRef.current.style.opacity = textEase.toFixed(4);
                heroNarrativeRef.current.style.transform = `translate3d(${ntx.toFixed(3)}px, calc(-50% + ${nty.toFixed(3)}px), 0) scale(${nScale.toFixed(4)})`;
                heroNarrativeRef.current.style.pointerEvents = textEase > 0.35 ? 'auto' : 'none';
            }

            if (heroGlowRef.current) {
                const gScale = 0.86 + glowEase * 0.18;
                const gTx = (1 - glowEase) * -26;
                heroGlowRef.current.style.opacity = (glowEase * 0.3).toFixed(4);
                heroGlowRef.current.style.transform = `translate3d(${gTx.toFixed(2)}px, -50%, 0) scale(${gScale.toFixed(4)})`;
            }
        },
        {
            mode: 'sticky-range',
            stickyTopOffset: (vh) => Math.max(92, vh * 0.5 - 215),
            springOmega: 6.2,
            onReset: () => {
                if (heroDashRef.current) heroDashRef.current.style.transform = '';
                if (heroNarrativeRef.current) {
                    heroNarrativeRef.current.style.opacity = '';
                    heroNarrativeRef.current.style.transform = '';
                    heroNarrativeRef.current.style.pointerEvents = '';
                }
                if (heroGlowRef.current) {
                    heroGlowRef.current.style.opacity = '';
                    heroGlowRef.current.style.transform = '';
                }
            },
        },
    );

    useScrollScrub(
        gateBandRef,
        (progress) => {
            // Exact Credix IX2 (.section.apple-watch-section) choreography:
            // Heading glides UP (+140px -> 0) while card glides DOWN (-100px -> 0) over 0% -> 55% of enter-to-center.
            const p = smootherstep(rangeProgress(progress, 0.0, 0.55));
            const headingY = (1 - p) * 140;
            const consoleY = (1 - p) * -100;
            if (gateHeadingRef.current) {
                gateHeadingRef.current.style.transform = `translate3d(0, ${headingY.toFixed(3)}px, 0)`;
            }
            if (gateConsoleRef.current) {
                gateConsoleRef.current.style.transform = `translate3d(0, ${consoleY.toFixed(3)}px, 0)`;
            }
        },
        {
            mode: 'enter-to-center',
            springOmega: 4.8,
            onReset: () => {
                if (gateHeadingRef.current) gateHeadingRef.current.style.transform = '';
                if (gateConsoleRef.current) gateConsoleRef.current.style.transform = '';
            },
        },
    );

    const enterSandbox = (role: string) => {
        setEnteringRole(role);
        router.post('/sandbox/enter', { role }, { onFinish: () => setEnteringRole(null) });
    };

    const goToRegister = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmed = heroEmail.trim();
        router.get(trimmed ? `/register?email=${encodeURIComponent(trimmed)}` : '/register');
    };

    const gateData = hitlGates[activeGateTab];
    const workflowData = workflowTabs[activeWorkflow];

    const scrollCarouselToIndex = (index: number) => {
        if (mobileScrollDriven) {
            const runwayEl = carouselRunwayRef.current;
            const stickyEl = carouselStickyRef.current;
            if (!runwayEl || !stickyEl || typeof window === 'undefined') {
                return;
            }
            const stickyTop = 70;
            const scrollable = Math.max(1, runwayEl.offsetHeight - stickyEl.offsetHeight);
            const targetTop =
                runwayEl.getBoundingClientRect().top +
                window.scrollY -
                stickyTop +
                (index / maxSlideIndex) * scrollable;
            clearCarouselLock();
            if (Math.abs(targetTop - window.scrollY) <= 2) {
                syncCarouselFromWindowScroll();
                return;
            }
            carouselProgrammaticTimerRef.current = window.setTimeout(() => {
                carouselProgrammaticTimerRef.current = null;
                syncCarouselFromWindowScroll();
            }, 900);
            window.scrollTo({ top: targetTop, behavior: 'smooth' });
            return;
        }
        const viewportEl = carouselViewportRef.current;
        const cardEl = carouselCardRefs.current[index];
        if (!viewportEl || !cardEl) {
            return;
        }
        const viewportRect = viewportEl.getBoundingClientRect();
        const cardRect = cardEl.getBoundingClientRect();
        const deltaX = cardRect.left + cardRect.width / 2 - (viewportRect.left + viewportRect.width / 2);
        const maxScroll = Math.max(0, viewportEl.scrollWidth - viewportEl.clientWidth);
        const nextLeft = isRtl
            ? Math.max(-maxScroll, Math.min(0, viewportEl.scrollLeft + deltaX))
            : Math.min(maxScroll, Math.max(0, viewportEl.scrollLeft + deltaX));
        clearCarouselLock();
        if (Math.abs(nextLeft - viewportEl.scrollLeft) <= 2) {
            return;
        }
        if (!reducedMotion && typeof window !== 'undefined') {
            carouselProgrammaticTimerRef.current = window.setTimeout(() => {
                carouselProgrammaticTimerRef.current = null;
                syncCarouselActiveSlide();
            }, 900);
        }
        viewportEl.scrollTo({ left: nextLeft, behavior: reducedMotion ? 'auto' : 'smooth' });
    };

    const handleCarouselScroll = () => {
        if (
            isDesktopCarousel ||
            mobileScrollDriven ||
            carouselProgrammaticTimerRef.current !== null ||
            typeof window === 'undefined' ||
            carouselScrollRafRef.current !== null
        ) {
            return;
        }
        carouselScrollRafRef.current = window.requestAnimationFrame(() => {
            carouselScrollRafRef.current = null;
            if (carouselProgrammaticTimerRef.current !== null) {
                return;
            }
            syncCarouselActiveSlide();
        });
    };

    const selectSlide = (nextIdx: number) => {
        if (carouselScrollRafRef.current !== null) {
            window.cancelAnimationFrame(carouselScrollRafRef.current);
            carouselScrollRafRef.current = null;
        }
        setActiveSlide(nextIdx);
        if (!isDesktopCarousel) {
            scrollCarouselToIndex(nextIdx);
        }
    };

    const prevSlide = () => selectSlide((activeSlide - 1 + carouselSlides.length) % carouselSlides.length);
    const nextSlide = () => selectSlide((activeSlide + 1) % carouselSlides.length);

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body overflow-x-clip">
            <CredixNavbar mode="hero-overlay" activeRoute="home" signedIn={signedIn} />

            <main>
                {/* 1. Full-Bleed Photo Hero + Glass Pill Form + Sticky 3D Scrub Dashboard */}
                <section className="relative bg-[#152B1E] pt-[120px] sm:pt-[134px] pb-16 sm:pb-24 lg:pb-[210px] overflow-x-clip">
                    {/* Background Landscape Photo with Dark Readability Scrim */}
                    <picture>
                        <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                        <img
                            src="/images/credix/hero-canopy.jpg"
                            alt=""
                            aria-hidden="true"
                            width={1600}
                            height={960}
                            fetchPriority="high"
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75"
                        />
                    </picture>
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                'linear-gradient(180deg, rgba(19, 38, 27, 0.72) 0%, rgba(31, 61, 43, 0.54) 46%, rgba(19, 38, 27, 0.58) 76%, rgba(21, 43, 30, 0.26) 92%, rgba(21, 43, 30, 0.08) 100%)',
                        }}
                    />

                    <div className="credix-container relative z-10 flex flex-col items-center text-center">
                        <h1
                            className="mt-5 font-display text-[38px] sm:text-[54px] lg:text-[69px] font-bold tracking-[-0.03em] leading-[1.16] text-[#FAF8F3] max-w-[920px]"
                            onMouseEnter={() => setHeroWordsPaused(true)}
                            onMouseLeave={() => setHeroWordsPaused(false)}
                        >
                            <span className="kc-mask-line">
                                <span className="kc-mask-rise kc-mask-rise-1">
                                    {t('hero.line1Prefix')}
                                    {isZhLocale ? '' : ' '}
                                    <RotatingWord
                                        words={heroRotatingWords}
                                        activeIndex={heroWordTopIdx}
                                        className="text-[#C2D275]"
                                    />
                                </span>
                            </span>{' '}
                            <span className="kc-mask-line">
                                <span className="kc-mask-rise kc-mask-rise-2">{t('hero.line2')}</span>
                            </span>{' '}
                            <span className="kc-mask-line">
                                <span className="kc-mask-rise kc-mask-rise-3">
                                    {line3Prefix}
                                    {line3Prefix && !isZhLocale ? ' ' : ''}
                                    <RotatingWord
                                        words={heroLockWords}
                                        activeIndex={heroWordBottomIdx}
                                        className="text-[#C2D275]"
                                    />
                                    {line3Suffix && !isZhLocale ? ' ' : ''}
                                    {line3Suffix}
                                </span>
                            </span>
                        </h1>

                        <p className="kc-load-2 mt-5 font-body text-[16px] leading-[1.55] tracking-[0.02em] text-[#FAF8F3]/95 max-w-[610px]">
                            {t('hero.subtitle')}
                        </p>

                        {/* Exact Credix 500x52px Glass Pill Form */}
                        <form
                            onSubmit={goToRegister}
                            className="kc-load-3 mt-8 w-full max-w-[500px] relative flex items-center"
                        >
                            <label htmlFor="hero-email" className="sr-only">
                                {t('common.emailPlaceholder')}
                            </label>
                            <input
                                id="hero-email"
                                type="email"
                                value={heroEmail}
                                onChange={(e) => setHeroEmail(e.target.value)}
                                placeholder={t('common.emailPlaceholder')}
                                className="credix-input-glass w-full max-sm:ps-4! max-sm:pe-[128px]! max-sm:text-[14px]! sm:pe-[164px]!"
                            />
                            <button
                                type="submit"
                                className="credix-btn absolute end-[4px] max-sm:h-[42px]! max-sm:px-4! max-sm:text-[13px]! sm:h-[44px]! sm:px-6! sm:text-[14px]!"
                            >
                                {t('common.registerSme')}
                            </button>
                        </form>

                        <div className="kc-load-3 mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px] text-[#E8DCC4]">
                            <button
                                type="button"
                                disabled={enteringRole !== null}
                                onClick={() => enterSandbox('owner')}
                                className="font-semibold text-[#FAF8F3] underline underline-offset-4 decoration-[#ACBD5E] hover:text-[#ACBD5E] transition-colors"
                            >
                                {enteringRole === 'owner' ? t('hero.preparingOrders') : t('hero.tryWithoutSignup')}
                            </button>
                        </div>

                        {/* Sticky 3D Scrub Stage (extended scroll distance for silky, unhurried glide) */}
                        <div
                            ref={heroStageRef}
                            className="relative mt-[53px] w-full max-w-[1220px] mx-auto lg:h-[1680px]"
                        >
                            <div className="lg:sticky lg:top-[max(92px,calc(50vh-215px))] w-full flex flex-col-reverse lg:block">
                                {/* Left Secondary Hero Narrative */}
                                <div
                                    ref={heroNarrativeRef}
                                    className="nw-hero-narrative mt-5 lg:mt-0 lg:w-[33%] lg:max-w-[400px] lg:absolute lg:left-0 lg:top-1/2 z-20 text-center lg:text-left rounded-[20px] sm:rounded-[24px] bg-[#13261B]/92 lg:bg-transparent border border-[#E8DCC4]/20 lg:border-0 p-4 sm:p-6 lg:p-0 lg:will-change-[transform,opacity]"
                                >
                                    <h2 className="font-display text-[21px] sm:text-[34px] lg:text-[42px] font-semibold tracking-[-0.02em] leading-[1.22] sm:leading-[1.2] text-[#FAF8F3]">
                                        {t('hero.sideTitle')}
                                    </h2>
                                    <div className="h-px bg-[#E8DCC4]/30 my-3 sm:my-4" />
                                    <p className="font-body text-[13.5px] sm:text-[15.5px] lg:text-[16px] leading-[1.5] sm:leading-[1.55] text-[#E8DCC4]/95">
                                        {t('hero.sideDesc')}
                                    </p>
                                    <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3 sm:gap-4">
                                        <button
                                            type="button"
                                            disabled={enteringRole !== null}
                                            onClick={() => enterSandbox('owner')}
                                            className="credix-btn max-sm:h-[40px]! max-sm:px-5! max-sm:text-[13px]!"
                                        >
                                            {enteringRole === 'owner' ? t('common.loading') : t('hero.openAgentCmd')}
                                        </button>
                                        <a
                                            href="#gerbang"
                                            className="font-label text-[13px] sm:text-[14px] font-semibold text-[#ACBD5E] underline underline-offset-4 hover:text-[#FAF8F3] transition-colors"
                                        >
                                            {t('hero.seeThreeGates')}
                                        </a>
                                    </div>
                                </div>

                                <div
                                    aria-hidden="true"
                                    ref={heroGlowRef}
                                    className="pointer-events-none hidden lg:block absolute right-[6%] top-1/2 -translate-y-1/2 w-[520px] h-[380px] rounded-full bg-[#ACBD5E] blur-[110px] opacity-0 z-0 will-change-[transform,opacity]"
                                />

                                <div className="kc-load-4 w-full relative z-10 lg:[perspective:2000px] lg:[perspective-origin:50%_50%]">
                                    <div
                                        ref={heroDashRef}
                                        className="mx-auto w-full max-w-[1140px] rounded-[36px] credix-bezel text-left origin-right lg:will-change-transform lg:[backface-visibility:hidden]"
                                    >
                                        <HeroSandboxPreview
                                            signedIn={signedIn}
                                            aiEngineMode={aiEngineMode}
                                            ordersAudited={stats.ordersAudited}
                                            storesConnected={stats.storesConnected}
                                            gatesEnforced={stats.gatesEnforced}
                                            loading={heroPreviewLoading}
                                            reducedMotion={reducedMotion}
                                            onEnterSandbox={() => enterSandbox('owner')}
                                            entering={enteringRole === 'owner'}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 -bottom-px h-[260px] sm:h-[380px] credix-hero-fade"
                    />
                </section>

                {/* 2. Continuous Ecosystem Logo Marquee (Credix Style) */}
                <section aria-label="Ekosistem yang Didukung" className="pt-8 pb-5 sm:py-12">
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
                        <div className="credix-line mt-5 sm:mt-8" />
                    </div>
                </section>

                {/* 3. Features 3x2 Interactive Financial SaaS Cards */}
                <AuditCapabilitiesSection />

                {/* 4. Why Us — 4 Alternating Editorial Photo + Text Rows */}
                <section id="keunggulan" className="py-[68px] scroll-mt-20">
                    <div className="credix-container flex flex-col gap-[48px]">
                        <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                            <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('landing.whyEyebrow')}
                            </span>
                            <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B] max-w-[780px]">
                                {t('landing.whyTitle')}
                            </h2>
                            <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                                {t('landing.whyDesc')}
                            </p>
                        </div>

                        <div className="flex flex-col gap-7 sm:gap-[48px] lg:gap-[64px]">
                            {/* Row 1 */}
                            <div className="grid grid-cols-2 gap-3.5 sm:gap-8 lg:gap-x-[120px] items-center">
                                <Reveal
                                    variant="up"
                                    className="min-w-0 flex flex-col gap-2 sm:gap-[16px] max-w-[470px]"
                                >
                                    <h3 className="font-display text-[15px] sm:text-[30px] lg:text-[42px] font-semibold leading-[1.24] sm:leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                                        {t('landing.why1Title')}
                                    </h3>
                                    <p className="font-body text-[11.5px] sm:text-[15px] lg:text-[16px] leading-[1.45] sm:leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80">
                                        {t('landing.why1Desc')}
                                    </p>
                                </Reveal>

                                <Reveal
                                    variant="right"
                                    className="relative aspect-[547/554] w-full max-w-[547px] lg:ml-auto rounded-[16px] sm:rounded-[28px] lg:rounded-[32px] overflow-hidden credix-shadow bg-[#1F3D2B]"
                                >
                                    <picture>
                                        <source srcSet="/images/credix/umkm-packing.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/umkm-packing.jpg"
                                            alt={t('landing.altPackingProof')}
                                            loading="lazy"
                                            width={1280}
                                            height={853}
                                            className="w-full h-full object-cover object-[50%_20%]"
                                        />
                                    </picture>
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                            background:
                                                'linear-gradient(0deg, rgba(31, 61, 43, 0.94) 0%, rgba(31, 61, 43, 0) 46%)',
                                        }}
                                    />
                                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-[32px] lg:p-[42px]">
                                        <h4 className="font-display text-[12px] sm:text-[24px] lg:text-[32px] font-medium leading-[1.2] text-[#FAF8F3]">
                                            {t('landing.why1Caption')}
                                        </h4>
                                    </div>
                                </Reveal>
                            </div>

                            {/* Row 2 */}
                            <div className="grid grid-cols-2 gap-3.5 sm:gap-8 lg:gap-x-[120px] items-center">
                                <Reveal
                                    variant="left"
                                    className="relative aspect-[547/554] w-full max-w-[547px] rounded-[16px] sm:rounded-[28px] lg:rounded-[32px] overflow-hidden credix-shadow bg-[#1F3D2B]"
                                >
                                    <picture>
                                        <source srcSet="/images/credix/umkm-ledger.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/umkm-ledger.jpg"
                                            alt={t('landing.altTaxWorksheet')}
                                            loading="lazy"
                                            width={1280}
                                            height={854}
                                            className="w-full h-full object-cover object-[42%_45%]"
                                        />
                                    </picture>
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                            background:
                                                'linear-gradient(0deg, rgba(31, 61, 43, 0.94) 0%, rgba(31, 61, 43, 0) 46%)',
                                        }}
                                    />
                                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-[32px] lg:p-[42px]">
                                        <h4 className="font-display text-[12px] sm:text-[24px] lg:text-[32px] font-medium leading-[1.2] text-[#FAF8F3]">
                                            {t('landing.why2Caption')}
                                        </h4>
                                    </div>
                                </Reveal>

                                <Reveal
                                    variant="up"
                                    className="min-w-0 flex flex-col gap-2 sm:gap-[16px] max-w-[470px] lg:ml-auto"
                                >
                                    <h3 className="font-display text-[15px] sm:text-[30px] lg:text-[42px] font-semibold leading-[1.24] sm:leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                                        {t('landing.why2Title')}
                                    </h3>
                                    <p className="font-body text-[11.5px] sm:text-[15px] lg:text-[16px] leading-[1.45] sm:leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80">
                                        {t('landing.why2Desc')}
                                    </p>
                                </Reveal>
                            </div>

                            {/* Row 3 */}
                            <div className="grid grid-cols-2 gap-3.5 sm:gap-8 lg:gap-x-[120px] items-center">
                                <Reveal
                                    variant="up"
                                    className="min-w-0 flex flex-col gap-2 sm:gap-[16px] max-w-[470px]"
                                >
                                    <h3 className="font-display text-[15px] sm:text-[30px] lg:text-[42px] font-semibold leading-[1.24] sm:leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                                        {t('landing.why3Title')}
                                    </h3>
                                    <p className="font-body text-[11.5px] sm:text-[15px] lg:text-[16px] leading-[1.45] sm:leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80">
                                        {t('landing.why3Desc')}
                                    </p>
                                </Reveal>

                                <Reveal
                                    variant="right"
                                    className="relative aspect-[547/554] w-full max-w-[547px] lg:ml-auto rounded-[16px] sm:rounded-[28px] lg:rounded-[32px] overflow-hidden credix-shadow bg-[#1F3D2B]"
                                >
                                    <picture>
                                        <source srcSet="/images/credix/courier-van-cod.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/courier-van-cod.jpg"
                                            alt={t('landing.altCodCheck')}
                                            loading="lazy"
                                            width={1280}
                                            height={853}
                                            className="w-full h-full object-cover object-[50%_22%]"
                                        />
                                    </picture>
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                            background:
                                                'linear-gradient(0deg, rgba(31, 61, 43, 0.94) 0%, rgba(31, 61, 43, 0) 46%)',
                                        }}
                                    />
                                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-[32px] lg:p-[42px]">
                                        <h4 className="font-display text-[12px] sm:text-[24px] lg:text-[32px] font-medium leading-[1.2] text-[#FAF8F3]">
                                            {t('landing.why3Caption')}
                                        </h4>
                                    </div>
                                </Reveal>
                            </div>

                            {/* Row 4 */}
                            <div className="grid grid-cols-2 gap-3.5 sm:gap-8 lg:gap-x-[120px] items-center">
                                <Reveal
                                    variant="left"
                                    className="relative aspect-[547/554] w-full max-w-[547px] rounded-[16px] sm:rounded-[28px] lg:rounded-[32px] overflow-hidden credix-shadow bg-[#1F3D2B]"
                                >
                                    <picture>
                                        <source srcSet="/images/credix/online-payment-laptop.webp" type="image/webp" />
                                        <img
                                            src="/images/credix/online-payment-laptop.jpg"
                                            alt={t('landing.altMarginAudit')}
                                            loading="lazy"
                                            width={1280}
                                            height={853}
                                            className="w-full h-full object-cover object-center"
                                        />
                                    </picture>
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0"
                                        style={{
                                            background:
                                                'linear-gradient(0deg, rgba(31, 61, 43, 0.94) 0%, rgba(31, 61, 43, 0) 46%)',
                                        }}
                                    />
                                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-[32px] lg:p-[42px]">
                                        <h4 className="font-display text-[12px] sm:text-[24px] lg:text-[32px] font-medium leading-[1.2] text-[#FAF8F3]">
                                            {t('landing.why4Caption')}
                                        </h4>
                                    </div>
                                </Reveal>

                                <Reveal
                                    variant="up"
                                    className="min-w-0 flex flex-col gap-2 sm:gap-[16px] max-w-[470px] lg:ml-auto"
                                >
                                    <h3 className="font-display text-[15px] sm:text-[30px] lg:text-[42px] font-semibold leading-[1.24] sm:leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                                        {t('landing.why4Title')}
                                    </h3>
                                    <p className="font-body text-[11.5px] sm:text-[15px] lg:text-[16px] leading-[1.45] sm:leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80">
                                        {t('landing.why4Desc')}
                                    </p>
                                </Reveal>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 5. Explore — Vertical-Scroll Horizontal Track on Mobile, Sliding Carousel on Desktop */}
                <section id="fitur-tambahan" className="py-10 lg:pt-[68px] lg:pb-[88px] scroll-mt-[70px]">
                    <div ref={carouselRunwayRef} className={mobileScrollDriven ? 'relative h-[230vh]' : 'relative'}>
                        <div
                            ref={carouselStickyRef}
                            className={
                                mobileScrollDriven
                                    ? 'sticky top-[70px] min-h-[calc(100dvh-70px)] flex flex-col justify-center overflow-x-clip py-4'
                                    : 'overflow-x-clip'
                            }
                        >
                            <div className="credix-container">
                                <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                                    <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                        {t('landing.exploreEyebrow')}
                                    </span>
                                    <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B] max-w-[760px]">
                                        {t('landing.exploreTitle')}
                                    </h2>
                                    <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                                        {t('landing.exploreDesc')}
                                    </p>
                                </div>

                                <div
                                    ref={carouselViewportRef}
                                    onScroll={
                                        isDesktopCarousel || mobileScrollDriven ? undefined : handleCarouselScroll
                                    }
                                    onTouchStart={
                                        isDesktopCarousel || mobileScrollDriven ? undefined : clearCarouselLock
                                    }
                                    onPointerDown={
                                        isDesktopCarousel || mobileScrollDriven ? undefined : clearCarouselLock
                                    }
                                    onWheel={isDesktopCarousel || mobileScrollDriven ? undefined : clearCarouselLock}
                                    className={`mt-5 sm:mt-8 lg:mt-[48px] -mx-4 sm:-mx-6 lg:mx-0 lg:px-0 py-3 sm:py-5 lg:py-[44px] ${
                                        mobileScrollDriven
                                            ? 'overflow-hidden'
                                            : 'px-4 sm:px-6 overflow-x-auto lg:overflow-visible snap-x snap-mandatory lg:snap-none nw-snap-strip touch-pan-x lg:touch-auto'
                                    }`}
                                >
                                    <div
                                        ref={carouselTrackRef}
                                        className={`flex w-max gap-4 sm:gap-5 lg:gap-[30px] lg:will-change-transform lg:transition-transform lg:duration-[720ms] lg:ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                            mobileScrollDriven ? 'px-4 sm:px-6 lg:px-0 will-change-transform' : ''
                                        }`}
                                        style={
                                            isDesktopCarousel
                                                ? { transform: `translate3d(${carouselTranslateX}px, 0, 0)` }
                                                : undefined
                                        }
                                    >
                                        {carouselSlides.map((slide, index) => {
                                            const isActive = index === activeSlide;
                                            const isFirst = index === 0;
                                            const isLast = index === carouselSlides.length - 1;
                                            const isSand = slide.archetype === 'sand';

                                            const bgClass = isSand
                                                ? 'bg-[#E8DCC4] text-[#1F3D2B]'
                                                : 'bg-[#1F3D2B] text-[#FAF8F3]';

                                            const subClass = isSand ? 'text-[#1F3D2B]/90' : 'text-[#FAF8F3]/95';

                                            const accentClass = isSand ? 'text-[#3F4A17]' : 'text-[#C2D275]';
                                            const originClass = isFirst
                                                ? 'origin-left rtl:origin-right'
                                                : isLast
                                                  ? 'origin-right rtl:origin-left'
                                                  : 'origin-center';
                                            // Offset margin matches the +36px width growth of scale-[1.12] on a 300px card so every visual gap stays 30px.
                                            const activeSpaceClass = isFirst
                                                ? 'lg:me-[36px]'
                                                : isLast
                                                  ? 'lg:ms-[36px]'
                                                  : 'lg:mx-[18px]';

                                            return (
                                                <article
                                                    key={slide.code}
                                                    ref={(el) => {
                                                        carouselCardRefs.current[index] = el;
                                                    }}
                                                    onClick={() => selectSlide(index)}
                                                    className={`relative w-[min(300px,82vw)] sm:w-[300px] snap-center lg:snap-align-none shrink-0 min-h-[340px] sm:min-h-[420px] lg:min-h-[470px] rounded-[24px] sm:rounded-[32px] p-5 sm:p-[32px] flex flex-col justify-between overflow-hidden [backface-visibility:hidden] transition-[transform,margin,opacity] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${originClass} ${bgClass} ${
                                                        isActive
                                                            ? `lg:scale-[1.12] lg:-translate-y-4 ${activeSpaceClass} z-10 credix-shadow opacity-100`
                                                            : 'opacity-100 lg:opacity-92 lg:hover:opacity-100'
                                                    }`}
                                                >
                                                    <picture className="pointer-events-none absolute inset-0 block w-full h-full">
                                                        <source srcSet={slide.webp} type="image/webp" />
                                                        <img
                                                            src={slide.image}
                                                            alt={slide.imageAlt}
                                                            loading="eager"
                                                            decoding="async"
                                                            width={1280}
                                                            height={853}
                                                            className={`pointer-events-none block w-full h-full object-cover text-transparent ${
                                                                slide.objectPosition ?? 'object-center'
                                                            }`}
                                                        />
                                                    </picture>
                                                    <div
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute inset-0"
                                                        style={{
                                                            background: isSand
                                                                ? 'linear-gradient(180deg, rgba(232, 220, 196, 0.92) 0%, rgba(232, 220, 196, 0.56) 46%, rgba(232, 220, 196, 0.94) 100%)'
                                                                : 'linear-gradient(180deg, rgba(19, 38, 27, 0.88) 0%, rgba(19, 38, 27, 0.46) 46%, rgba(19, 38, 27, 0.90) 100%)',
                                                        }}
                                                    />

                                                    <div className="relative z-10 flex flex-col gap-2 sm:gap-3">
                                                        <div className="flex items-center justify-between">
                                                            <span
                                                                className={`material-symbols-outlined text-[28px] sm:text-[32px] ${accentClass}`}
                                                                aria-hidden="true"
                                                            >
                                                                {slide.icon}
                                                            </span>
                                                            <span
                                                                className={`font-mono text-[12px] font-bold ${accentClass}`}
                                                            >
                                                                {slide.code}
                                                            </span>
                                                        </div>
                                                        <h3 className="mt-1 sm:mt-2 font-display text-[20px] sm:text-[25px] font-medium leading-[1.2]">
                                                            {slide.title}
                                                        </h3>
                                                    </div>

                                                    <div className="relative z-10 pt-5 sm:pt-8">
                                                        <p
                                                            className={`font-body text-[13.5px] sm:text-[15.5px] leading-[1.5] sm:leading-[1.55] ${subClass}`}
                                                        >
                                                            {slide.desc}
                                                        </p>
                                                        <p
                                                            className={`mt-3 sm:mt-4 font-mono text-[12px] font-semibold ${accentClass}`}
                                                        >
                                                            {slide.metric}
                                                        </p>
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="mt-3 sm:mt-4 flex items-center justify-between">
                                    <button
                                        type="button"
                                        aria-label="Slide fitur sebelumnya"
                                        onClick={prevSlide}
                                        className="w-[76px] h-[46px] rounded-full bg-[#E8DCC4] border border-[#1F3D2B]/25 inline-flex items-center justify-center text-[#1F3D2B] hover:scale-105 transition-transform"
                                    >
                                        <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
                                            <path
                                                d="M25 6H2M2 6L7 1M2 6L7 11"
                                                stroke="currentColor"
                                                strokeWidth="1.6"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                        </svg>
                                    </button>

                                    <div className="flex flex-col items-center gap-2">
                                        <div
                                            className="flex lg:hidden items-center gap-1.5"
                                            role="group"
                                            aria-label="Pilih slide fitur"
                                        >
                                            {carouselSlides.map((slide, idx) => {
                                                const active = idx === activeSlide;
                                                return (
                                                    <button
                                                        key={slide.code}
                                                        type="button"
                                                        aria-label={`Slide ${idx + 1}: ${slide.title}`}
                                                        aria-current={active ? 'true' : undefined}
                                                        onClick={() => selectSlide(idx)}
                                                        className={
                                                            active
                                                                ? 'h-2 w-6 rounded-full bg-[#1F3D2B] transition-[width,background-color] duration-250'
                                                                : 'h-2 w-2 rounded-full bg-[#1F3D2B]/28 hover:bg-[#1F3D2B]/50 transition-[width,background-color] duration-250'
                                                        }
                                                    />
                                                );
                                            })}
                                        </div>
                                        <span className="font-mono text-[13px] text-[#1F3D2B]/75 tabular-nums whitespace-nowrap">
                                            {activeSlide + 1} / {carouselSlides.length}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        aria-label="Slide fitur berikutnya"
                                        onClick={nextSlide}
                                        className="w-[76px] h-[46px] rounded-full bg-[#E8DCC4] border border-[#1F3D2B]/25 inline-flex items-center justify-center text-[#1F3D2B] hover:scale-105 transition-transform"
                                    >
                                        <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
                                            <path
                                                d="M1 6H24M24 6L19 1M24 6L19 11"
                                                stroke="currentColor"
                                                strokeWidth="1.6"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 6. Full-Bleed Dark Forest Green Band (Exact Credix IX2 Opposing Scrub: +140px / -100px over 0% -> 55%) */}
                <section
                    id="gerbang"
                    ref={gateBandRef}
                    className="relative bg-[#1F3D2B] text-[#FAF8F3] py-[84px] sm:py-[108px] overflow-hidden scroll-mt-16"
                >
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full bg-[#ACBD5E]/24 blur-[64px]"
                    />

                    <div className="credix-container relative z-10 flex flex-col items-center text-center">
                        <h2
                            ref={gateHeadingRef}
                            className="relative z-0 font-display text-[44px] sm:text-[70px] lg:text-[96px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#FAF8F3] max-w-[760px] lg:will-change-transform"
                        >
                            {t('landing.gatesHeading')}
                        </h2>

                        <div
                            ref={gateConsoleRef}
                            className="relative z-10 mt-6 sm:mt-8 w-full max-w-[380px] lg:will-change-transform"
                        >
                            {/* Soft Forest Green blur veil behind console (mirrors Credix .hand-overlay) */}
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute -inset-x-6 -inset-y-5 rounded-[44px] bg-[#1F3D2B]/90 blur-[28px]"
                            />

                            <div
                                ref={gateCardRef}
                                className="relative z-10 w-full rounded-[36px] bg-[#13261B] border border-[#E8DCC4]/22 p-6 shadow-2xl text-left"
                            >
                                <div
                                    className="relative p-1 rounded-full bg-white/8 mb-5"
                                    role="tablist"
                                    aria-label="Pilih Gerbang HITL"
                                    onKeyDown={(event) => {
                                        if (event.key === 'ArrowRight') {
                                            event.preventDefault();
                                            const nextKey = GATE_KEYS[(activeGateIndex + 1) % GATE_KEYS.length];
                                            selectGateTab(nextKey);
                                            gateTabRefs.current[nextKey]?.focus();
                                        } else if (event.key === 'ArrowLeft') {
                                            event.preventDefault();
                                            const nextKey =
                                                GATE_KEYS[(activeGateIndex - 1 + GATE_KEYS.length) % GATE_KEYS.length];
                                            selectGateTab(nextKey);
                                            gateTabRefs.current[nextKey]?.focus();
                                        }
                                    }}
                                >
                                    <div ref={gateTablistInnerRef} className="relative grid grid-cols-3">
                                        {/* Shared-element layout pill measured directly from active tab rect */}
                                        {pillRect && (
                                            <div
                                                aria-hidden="true"
                                                data-animating={
                                                    gateLayoutAnimating && !reducedMotion ? 'true' : 'false'
                                                }
                                                className="kc-gate-layout-pill pointer-events-none absolute top-0 left-0 rounded-full bg-[#ACBD5E] shadow-[0_4px_14px_rgba(172,189,94,0.34)] z-0"
                                                style={{
                                                    width: `${pillRect.width}px`,
                                                    height: `${pillRect.height}px`,
                                                    transform: `translate3d(${pillRect.x}px, ${pillRect.y}px, 0)`,
                                                }}
                                            />
                                        )}

                                        {GATE_KEYS.map((key) => {
                                            const active = activeGateTab === key;
                                            return (
                                                <button
                                                    key={key}
                                                    id={`kc-gate-tab-${key}`}
                                                    ref={(el) => {
                                                        gateTabRefs.current[key] = el;
                                                    }}
                                                    type="button"
                                                    role="tab"
                                                    aria-selected={active}
                                                    aria-controls={`kc-gate-panel-${key}`}
                                                    onClick={() => selectGateTab(key)}
                                                    className={
                                                        active
                                                            ? `relative z-10 py-1.5 rounded-full text-[#1F3D2B] font-label text-[12px] font-bold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E] ${pillRect ? '' : 'bg-[#ACBD5E]'}`
                                                            : 'relative z-10 py-1.5 rounded-full font-label text-[12px] text-[#E8DCC4]/85 hover:text-[#FAF8F3] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]'
                                                    }
                                                >
                                                    {hitlGates[key].code}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div
                                    id={`kc-gate-panel-${activeGateTab}`}
                                    role="tabpanel"
                                    aria-labelledby={`kc-gate-tab-${activeGateTab}`}
                                    data-animating={gateLayoutAnimating && !reducedMotion ? 'true' : 'false'}
                                    className="kc-gate-layout-viewport overflow-hidden"
                                    style={panelHeight !== null ? { height: `${panelHeight}px` } : undefined}
                                >
                                    <div ref={gatePanelInnerRef} className="flex flex-col gap-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                ref={gateLabelRef}
                                                className="font-label text-[12px] font-semibold text-[#ACBD5E]"
                                            >
                                                {gateData.label}
                                            </span>
                                            <span
                                                ref={gateAuthorityRef}
                                                className="font-body text-[12px] font-medium text-[#E8DCC4]/90 text-right"
                                            >
                                                {gateData.authority}
                                            </span>
                                        </div>
                                        <p
                                            ref={gateImpactRef}
                                            className="font-mono text-[30px] font-bold text-[#FAF8F3] tabular-nums leading-none"
                                        >
                                            {gateData.impact}
                                        </p>
                                        <p
                                            ref={gateSummaryRef}
                                            className="font-body text-[14px] leading-[1.55] text-[#E8DCC4]/90"
                                        >
                                            {gateData.summary}
                                        </p>
                                        <div
                                            ref={gateFooterRef}
                                            className="pt-3 border-t border-[#E8DCC4]/15 font-body text-[12.5px] text-[#ACBD5E]"
                                        >
                                            <span>
                                                {t('landing.gateOutputPrefix')} {gateData.output}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {GATE_KEYS.filter((key) => key !== activeGateTab).map((key) => {
                                    const inactiveGate = hitlGates[key];
                                    return (
                                        <div
                                            key={key}
                                            id={`kc-gate-panel-${key}`}
                                            role="tabpanel"
                                            aria-labelledby={`kc-gate-tab-${key}`}
                                            hidden
                                        >
                                            <span>{inactiveGate.label}</span>
                                            <span>{inactiveGate.authority}</span>
                                            <p>{inactiveGate.impact}</p>
                                            <p>{inactiveGate.summary}</p>
                                            <p>
                                                {t('landing.gateOutputPrefix')} {inactiveGate.output}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <h3 className="mt-9 font-display text-[24px] sm:text-[32px] font-medium leading-[1.2] text-white max-w-[540px]">
                            {t('landing.gatesSubheading')}
                        </h3>

                        <button
                            type="button"
                            disabled={enteringRole !== null}
                            onClick={() => enterSandbox('owner')}
                            className="credix-btn mt-[35px]"
                        >
                            {enteringRole === 'owner' ? t('common.loading') : t('landing.gatesCta')}
                        </button>
                    </div>
                </section>

                {/* 7. Interactive 4-Tab Underline Showcase (Exact 1066x336 Panel + Text Below) */}
                <section id="cara-kerja" className="py-[76px] sm:py-[96px] scroll-mt-20">
                    <div className="credix-container flex flex-col gap-[40px]">
                        <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                            <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('landing.wfEyebrow')}
                            </span>
                            <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B] max-w-[760px]">
                                {t('landing.wfTitle')}
                            </h2>
                            <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                                {t('landing.wfDesc')}
                            </p>
                        </div>

                        <div ref={workflowStageRef} className="flex flex-col items-center">
                            <div
                                className="relative w-full max-w-[620px] mb-[18px] flex sm:grid sm:grid-cols-4 overflow-x-auto sm:overflow-visible snap-x snap-proximity nw-snap-strip"
                                role="tablist"
                                aria-label="Tahap alur kerja Nusawache"
                                onKeyDown={(event) => {
                                    if (event.key === 'ArrowRight') {
                                        event.preventDefault();
                                        const nextKey = WORKFLOW_KEYS[(activeWorkflowIndex + 1) % WORKFLOW_KEYS.length];
                                        setActiveWorkflow(nextKey);
                                        workflowTabRefs.current[nextKey]?.focus();
                                    } else if (event.key === 'ArrowLeft') {
                                        event.preventDefault();
                                        const nextKey =
                                            WORKFLOW_KEYS[
                                                (activeWorkflowIndex - 1 + WORKFLOW_KEYS.length) % WORKFLOW_KEYS.length
                                            ];
                                        setActiveWorkflow(nextKey);
                                        workflowTabRefs.current[nextKey]?.focus();
                                    }
                                }}
                            >
                                {/* Sliding underline bar on desktop 4-column tab row (RTL-aware) */}
                                <span
                                    aria-hidden="true"
                                    style={{
                                        transform: `translate3d(${(isRtl ? -activeWorkflowIndex : activeWorkflowIndex) * 100}%, 0, 0)`,
                                    }}
                                    className="pointer-events-none hidden sm:block absolute start-0 bottom-0 h-[3px] w-1/4 bg-[#1F3D2B] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                />

                                {WORKFLOW_KEYS.map((key, idx) => {
                                    const active = activeWorkflow === key;
                                    return (
                                        <button
                                            key={key}
                                            id={`kc-wf-tab-${key}`}
                                            ref={(el) => {
                                                workflowTabRefs.current[key] = el;
                                            }}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            aria-controls={`kc-wf-panel-${key}`}
                                            onClick={(event) => {
                                                setActiveWorkflow(key);
                                                if (typeof window !== 'undefined' && window.innerWidth < 640) {
                                                    event.currentTarget.scrollIntoView({
                                                        behavior: reducedMotion ? 'auto' : 'smooth',
                                                        block: 'nearest',
                                                        inline: 'center',
                                                    });
                                                }
                                            }}
                                            style={{ transitionDelay: `${idx * 45}ms` }}
                                            className={
                                                active
                                                    ? 'snap-start shrink-0 whitespace-nowrap h-[42px] px-4 border-b-[3px] sm:border-b border-[#1F3D2B] sm:border-[#1F3D2B]/20 font-body text-[17px] font-medium text-[#1F3D2B] transition-colors'
                                                    : 'snap-start shrink-0 whitespace-nowrap h-[42px] px-4 border-b border-[#1F3D2B]/20 font-body text-[17px] font-medium text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors'
                                            }
                                        >
                                            {workflowTabs[key].label}
                                        </button>
                                    );
                                })}
                            </div>

                            <div
                                key={activeWorkflow}
                                id={`kc-wf-panel-${activeWorkflow}`}
                                role="tabpanel"
                                aria-labelledby={`kc-wf-tab-${activeWorkflow}`}
                                data-active={workflowVisible ? 'true' : 'false'}
                                onTouchStart={(event) => {
                                    const t = event.touches[0];
                                    workflowSwipeStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
                                }}
                                onTouchEnd={(event) => {
                                    const start = workflowSwipeStartRef.current;
                                    workflowSwipeStartRef.current = null;
                                    const t = event.changedTouches[0];
                                    if (!start || !t) return;
                                    const dx = t.clientX - start.x;
                                    const dy = t.clientY - start.y;
                                    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                                        stepWorkflow((dx < 0 ? 1 : -1) * (isRtl ? -1 : 1));
                                    }
                                }}
                                className="kc-wf-stage touch-pan-y w-full max-w-[1066px] flex flex-col items-center gap-[16px]"
                            >
                                <div className="relative w-full min-h-[300px] sm:min-h-[336px] rounded-[16px] bg-[#E8DCC4] border border-[#1F3D2B]/12 px-6 py-9 sm:px-10 sm:py-10 flex flex-col items-center justify-center text-center overflow-hidden">
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 1066 336"
                                        className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
                                        preserveAspectRatio="xMidYMid slice"
                                    >
                                        <circle
                                            cx="533"
                                            cy="168"
                                            r="72"
                                            fill="none"
                                            stroke="#1F3D2B"
                                            strokeWidth="1.2"
                                            className="kc-wf-ring"
                                            style={{ animationDelay: '60ms' }}
                                        />
                                        <circle
                                            cx="533"
                                            cy="168"
                                            r="138"
                                            fill="none"
                                            stroke="#6D7C30"
                                            strokeWidth="1.2"
                                            className="kc-wf-ring"
                                            style={{ animationDelay: '150ms' }}
                                        />
                                        <circle
                                            cx="533"
                                            cy="168"
                                            r="214"
                                            fill="none"
                                            stroke="#1F3D2B"
                                            strokeWidth="1"
                                            className="kc-wf-ring"
                                            style={{ animationDelay: '240ms' }}
                                        />
                                        <circle
                                            cx="533"
                                            cy="168"
                                            r="298"
                                            fill="none"
                                            stroke="#1F3D2B"
                                            strokeWidth="1"
                                            className="kc-wf-ring"
                                            style={{ animationDelay: '330ms' }}
                                        />
                                    </svg>

                                    <div className="relative z-10 w-full max-w-[680px] flex flex-col items-center gap-4">
                                        <div className="kc-wf-icon w-[72px] h-[72px] rounded-full bg-[#1F3D2B] text-[#ACBD5E] flex items-center justify-center shadow-[0_10px_26px_rgba(31,61,43,0.2)] ring-[6px] ring-[#FAF8F3]/60">
                                            <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                                                {workflowData.icon}
                                            </span>
                                        </div>

                                        <div
                                            className="kc-wf-chip flex flex-col items-center gap-1.5"
                                            style={{ animationDelay: '110ms' }}
                                        >
                                            <span className="font-mono text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#4A551F]">
                                                {String(activeWorkflowIndex + 1).padStart(2, '0')} / 04 ·{' '}
                                                {workflowData.label}
                                            </span>
                                            <h3 className="font-display text-[22px] sm:text-[26px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#1F3D2B]">
                                                {workflowData.title}
                                            </h3>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
                                            {workflowData.tools.map((tool, idx) => (
                                                <span
                                                    key={`${activeWorkflow}-${idx}`}
                                                    style={{ animationDelay: `${180 + idx * 85}ms` }}
                                                    className="kc-wf-chip inline-flex items-center gap-2 rounded-full bg-[#FAF8F3]/95 border border-[#1F3D2B]/15 px-3.5 py-1.5 shadow-[0_2px_8px_rgba(31,61,43,0.06)] font-label text-[12.5px] font-semibold text-[#1F3D2B]"
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className="w-[18px] h-[18px] rounded-full bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center font-mono text-[10px] font-bold shrink-0"
                                                    >
                                                        {idx + 1}
                                                    </span>
                                                    <span>{tool}</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <p className="kc-wf-desc font-body text-[16px] leading-[1.6] tracking-[0.01em] text-center text-[#1F3D2B]/85 max-w-[600px]">
                                    {workflowData.desc}
                                </p>
                            </div>

                            {WORKFLOW_KEYS.filter((key) => key !== activeWorkflow).map((key) => {
                                const inactiveWf = workflowTabs[key];
                                return (
                                    <div
                                        key={key}
                                        id={`kc-wf-panel-${key}`}
                                        role="tabpanel"
                                        aria-labelledby={`kc-wf-tab-${key}`}
                                        hidden
                                    >
                                        <p>{inactiveWf.tools.join(' · ')}</p>
                                        <p>{inactiveWf.desc}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* 8. Staggered 3-Col RBAC Grid (2x2 on mobile, Credix Testimonials Geometry on desktop) */}
                <section id="peran" className="py-12 md:py-[68px] scroll-mt-20">
                    <div className="credix-container">
                        <h2 className="text-center font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B]">
                            {t('landing.rolesTitle')}
                        </h2>

                        <div className="mt-8 md:mt-[56px] grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-[16px]">
                            <div className="col-span-2 md:col-span-1 px-1 pb-2 md:p-6 flex flex-col justify-between items-center md:items-start text-center md:text-left">
                                <p className="font-body text-[13.5px] md:text-[16px] leading-[1.5] md:leading-[1.55] tracking-[0.01em] md:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[420px] md:max-w-[280px]">
                                    {t('landing.rolesIntro')}
                                </p>
                                <div className="hidden md:block pt-6">
                                    <div className="credix-line mb-3" />
                                    <p className="font-mono text-[12px] text-[#1F3D2B]/75">
                                        Maintenance 503 · RBAC HTTP 403 · Idempotency HTTP 409
                                    </p>
                                </div>
                            </div>

                            {rbacCards.map((card, idx) => (
                                <Reveal
                                    key={card.role}
                                    variant="up"
                                    delayMs={(idx % 2) * 65}
                                    className="min-h-0 md:min-h-[380px] lg:min-h-[450px] rounded-[14px] md:rounded-[16px] bg-[#E8DCC4] border border-[#D8CBB0] p-3.5 md:p-[32px] flex flex-col text-center md:text-left"
                                >
                                    <div className="flex flex-col items-center md:items-start gap-1.5 md:gap-3">
                                        <div className="w-9 h-9 md:w-[46px] md:h-[46px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] flex items-center justify-center shrink-0">
                                            <span
                                                className="material-symbols-outlined text-[18px]! md:text-[22px]!"
                                                aria-hidden="true"
                                            >
                                                {card.icon}
                                            </span>
                                        </div>
                                        <h3 className="font-display text-[14.5px] md:text-[24px] font-semibold leading-[1.22] md:leading-[1.2] text-[#1F3D2B]">
                                            {card.title}
                                        </h3>
                                        <span className="min-h-[29px] md:min-h-0 font-mono text-[10.5px] md:text-[12px] font-semibold leading-[1.35] text-[#4A551F] flex items-center md:items-start">
                                            {card.scope}
                                        </span>
                                    </div>

                                    <div className="flex-1 pt-2.5 md:pt-6 flex flex-col items-center md:items-stretch gap-3 md:gap-5">
                                        <p className="font-body text-[11.5px] md:text-[16px] leading-[1.45] md:leading-[1.55] tracking-[0.005em] md:tracking-[0.015em] text-[#1F3D2B]/82 text-pretty">
                                            {card.desc}
                                        </p>
                                        <button
                                            type="button"
                                            disabled={enteringRole !== null}
                                            aria-label={t('landing.enterAs', { role: card.title })}
                                            onClick={() => enterSandbox(card.role)}
                                            className="credix-btn-solid mt-auto w-full max-md:h-[38px]! max-md:px-3! max-md:text-[12.5px]! max-md:whitespace-nowrap!"
                                        >
                                            {enteringRole === card.role ? (
                                                t('landing.loadingSandbox')
                                            ) : (
                                                <>
                                                    <span className="md:hidden">{t('common.login')}</span>
                                                    <span className="hidden md:inline">
                                                        {t('landing.enterAs', { role: card.title })}
                                                    </span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </Reveal>
                            ))}
                            <div className="hidden md:flex p-6 flex-col justify-end">
                                <div className="credix-line mb-4" />
                                <p className="font-body text-[13px] leading-[1.5] text-[#1F3D2B]/78">
                                    {t('landing.rolesFoot')}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 8.5. Public SaaS Pricing & Midtrans Snap Section */}
                {plans.length > 0 && (
                    <section id="harga" className="pt-[60px] pb-10 sm:py-[72px] scroll-mt-20">
                        <div className="credix-container flex flex-col gap-[36px]">
                            <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                                <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                    {t('landing.pricingEyebrow')}
                                </span>
                                <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B]">
                                    {t('landing.pricingTitle')}
                                </h2>
                                <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[580px]">
                                    {t('landing.pricingDesc')}
                                </p>
                            </div>

                            <Suspense fallback={<div aria-hidden="true" className="min-h-[620px]" />}>
                                <SaasPricingSection
                                    plans={plans}
                                    signedIn={signedIn}
                                    currentPlan={currentPlan}
                                    canPurchase={canPurchase}
                                    midtrans={midtrans}
                                    variant="public"
                                />
                            </Suspense>
                        </div>
                    </section>
                )}

                {/* 9. FAQ Stacking Cards */}
                <section id="faq" className="pt-10 pb-[60px] sm:py-[76px] scroll-mt-20">
                    <div className="credix-container flex flex-col gap-[40px]">
                        <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                            <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('contact.faqEyebrow')}
                            </span>
                            <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B]">
                                {t('landing.faqTitle')}
                            </h2>
                            <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                                {t('landing.faqDesc')}
                            </p>
                        </div>

                        <Suspense fallback={<div aria-hidden="true" className="min-h-[420px]" />}>
                            <FaqStackingCards
                                items={faqItems}
                                ctaTitle={t('landing.faqCtaTitle')}
                                ctaLabel={t('landing.faqCtaLabel')}
                                ctaBusy={enteringRole !== null}
                                ctaBusyLabel={t('common.loading')}
                                onCtaClick={() => enterSandbox('owner')}
                                secondaryCtaLabel={t('landing.faqMoreLabel')}
                                secondaryCtaHref="/contact#faq"
                                defaultOpenIndex={null}
                            />
                        </Suspense>
                    </div>
                </section>

                {/* 10. Overlapping Dark CTA Banner */}
                <CredixCtaBanner
                    onEnterSandbox={() => enterSandbox('owner')}
                    enteringSandbox={enteringRole === 'owner'}
                />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={() => enterSandbox('owner')} />
        </div>
    );
}
