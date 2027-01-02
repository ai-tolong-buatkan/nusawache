import { Link } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { usePrefersReducedMotion } from '../hooks/useScrollMotion';

export interface FaqStackItem {
    q: string;
    a: string;
}

interface FaqStackingCardsProps {
    items: readonly FaqStackItem[];
    ctaTitle: string;
    ctaSubtitle?: string;
    ctaLabel: string;
    ctaBusy?: boolean;
    ctaBusyLabel?: string;
    onCtaClick: () => void;
    secondaryCtaLabel?: string;
    secondaryCtaHref?: string;
    defaultOpenIndex?: number | null;
    startNumber?: number;
    afterItemsSlot?: ReactNode;
}

export function FaqStackingCards({
    items,
    ctaTitle,
    ctaSubtitle,
    ctaLabel,
    ctaBusy = false,
    ctaBusyLabel = '...',
    onCtaClick,
    secondaryCtaLabel,
    secondaryCtaHref,
    defaultOpenIndex = null,
    startNumber = 1,
    afterItemsSlot,
}: FaqStackingCardsProps) {
    const reduced = usePrefersReducedMotion();
    const [openIndex, setOpenIndex] = useState<number | null>(defaultOpenIndex);
    const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
    const lastTransformsRef = useRef<string[]>([]);
    const pendingAnchorRef = useRef<{ idx: number; beforeTop: number } | null>(null);

    const hasAfterSlot = Boolean(afterItemsSlot);
    const totalCards = hasAfterSlot ? items.length : items.length + 1;

    const handleToggleCard = (idx: number) => {
        const isClosing = openIndex === idx;
        const slotEl = slotRefs.current[idx];
        if (!isClosing && slotEl) {
            pendingAnchorRef.current = { idx, beforeTop: slotEl.getBoundingClientRect().top };
        } else {
            pendingAnchorRef.current = null;
        }
        setOpenIndex(isClosing ? null : idx);
    };

    // Preserve visual scroll position when an opened card switches from sticky -> relative so it never jumps under the cursor,
    // and gently scroll it into full view if its expanded answer sits near or below the viewport bottom.
    useLayoutEffect(() => {
        const anchor = pendingAnchorRef.current;
        if (!anchor || openIndex !== anchor.idx || typeof window === 'undefined') {
            return;
        }
        pendingAnchorRef.current = null;

        const slotEl = slotRefs.current[anchor.idx];
        if (!slotEl) {
            return;
        }

        const afterTop = slotEl.getBoundingClientRect().top;
        const jumpDelta = afterTop - anchor.beforeTop;
        if (Math.abs(jumpDelta) > 1) {
            window.scrollBy({ top: jumpDelta, behavior: 'instant' as ScrollBehavior });
        }

        const timer = window.setTimeout(() => {
            const rect = slotEl.getBoundingClientRect();
            const safeTop = 92;
            if (rect.top < safeTop) {
                slotEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
            } else if (rect.bottom > window.innerHeight - 20) {
                const shift = Math.min(rect.bottom - window.innerHeight + 28, rect.top - safeTop);
                if (shift > 8) {
                    window.scrollBy({ top: shift, behavior: reduced ? 'auto' : 'smooth' });
                }
            }
        }, 280);

        return () => window.clearTimeout(timer);
    }, [openIndex, reduced]);

    useEffect(() => {
        if (reduced || typeof window === 'undefined') {
            for (const el of cardRefs.current) {
                if (el) {
                    el.style.transform = '';
                }
            }
            return;
        }

        let rafId: number | null = null;

        const updateStackDepth = () => {
            rafId = null;
            const isMobile = window.innerWidth < 640;
            const baseTop = isMobile ? 82 : 96;
            const stepOffset = isMobile ? (items.length > 6 ? 8 : 10) : items.length > 6 ? 12 : 18;

            const slotRects = slotRefs.current.map((slot) => (slot ? slot.getBoundingClientRect() : null));

            for (let i = 0; i < totalCards; i += 1) {
                const cardEl = cardRefs.current[i];
                const slotRect = slotRects[i];
                if (!cardEl || !slotRect) {
                    continue;
                }

                let nextTransform = '';
                if (i !== openIndex) {
                    let depthSum = 0;
                    const pinTop = baseTop + i * stepOffset;

                    for (let j = i + 1; j < totalCards; j += 1) {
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

                    if (depthSum > 0.001) {
                        if (items.length > 6) {
                            const scale = Math.max(0.92, 1 - depthSum * 0.014);
                            const ty = -Math.min(8, depthSum * 1.4);
                            nextTransform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
                        } else {
                            const scale = Math.max(0.89, 1 - depthSum * 0.032);
                            const ty = -Math.min(18, depthSum * 5);
                            nextTransform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
                        }
                    }
                }

                if (lastTransformsRef.current[i] !== nextTransform) {
                    lastTransformsRef.current[i] = nextTransform;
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
    }, [reduced, totalCards, openIndex, items.length]);

    const desktopStep = items.length > 6 ? '12px' : '18px';
    const mobileStep = items.length > 6 ? '8px' : '10px';

    return (
        <div
            className="w-full max-w-[850px] mx-auto flex flex-col gap-[18px] sm:gap-[22px]"
            style={
                {
                    '--kc-faq-step': `clamp(${mobileStep}, 1.4vw, ${desktopStep})`,
                } as React.CSSProperties
            }
        >
            {/* Isolate sticky items in their own containing block when pagination/controls follow,
                so the entire deck releases cleanly before the pagination bar scrolls into view. */}
            <div className="flex flex-col gap-[18px] sm:gap-[22px]">
                {items.map((item, idx) => {
                    const isOpen = openIndex === idx;
                    const numberLabel = String(startNumber + idx).padStart(2, '0');
                    // When a card is expanded, let it scroll naturally in normal flow (non-sticky) so cards below never slice through its answer text.
                    const shouldStick = !reduced && !isOpen;
                    return (
                        <div
                            key={item.q}
                            ref={(el) => {
                                slotRefs.current[idx] = el;
                            }}
                            style={
                                shouldStick
                                    ? {
                                          top: `calc(var(--kc-faq-base, 96px) + ${idx} * var(--kc-faq-step, 18px))`,
                                          zIndex: 10 + idx,
                                      }
                                    : { zIndex: 10 + idx }
                            }
                            className={
                                shouldStick
                                    ? 'kc-faq-stack-slot sticky scroll-mt-[96px]'
                                    : 'kc-faq-stack-slot relative scroll-mt-[96px]'
                            }
                        >
                            <div
                                ref={(el) => {
                                    cardRefs.current[idx] = el;
                                }}
                                className={`kc-faq-stack-card rounded-[16px] bg-[#E8DCC4] border ${
                                    isOpen ? 'border-[#1F3D2B]/32' : 'border-[#1F3D2B]/14'
                                } shadow-[0_-6px_22px_rgba(31,61,43,0.06),0_12px_28px_rgba(31,61,43,0.09)] transition-[border-color,background-color] duration-300 overflow-hidden`}
                            >
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() => handleToggleCard(idx)}
                                    className="w-full p-[18px] sm:p-[32px] flex items-center justify-between gap-3 sm:gap-4 text-start"
                                >
                                    <span className="flex items-start sm:items-center gap-3 sm:gap-5 min-w-0">
                                        <span className="font-mono text-[11.5px] sm:text-[13px] font-bold text-[#4A551F] shrink-0 pt-0.5 sm:pt-0 tabular-nums">
                                            {numberLabel}
                                        </span>
                                        <span className="font-display text-[15px] sm:text-[22px] font-medium leading-[1.35] sm:leading-[1.3] text-[#1F3D2B]">
                                            {item.q}
                                        </span>
                                    </span>
                                    <svg
                                        width="24"
                                        height="24"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        aria-hidden="true"
                                        className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 text-[#1F3D2B] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                            isOpen ? 'rotate-[225deg]' : 'rotate-0'
                                        }`}
                                    >
                                        <path
                                            d="M12 5V19M5 12H19"
                                            stroke="currentColor"
                                            strokeWidth="1.9"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                </button>
                                <div className="credix-faq-content" data-open={isOpen ? 'true' : 'false'}>
                                    <div className="credix-faq-inner">
                                        <p className="ps-[18px] sm:ps-[68px] pe-[18px] sm:pe-[32px] pb-[18px] sm:pb-[32px] font-body text-[13.5px] sm:text-[17px] leading-[1.55] sm:leading-[1.6] text-[#1F3D2B]/84 max-w-[94%] text-start">
                                            {item.a}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}

                {!hasAfterSlot && (
                    /* Final Deck Cap Card (CTA) when no pagination sits between items and CTA */
                    <div
                        ref={(el) => {
                            slotRefs.current[items.length] = el;
                        }}
                        style={
                            reduced
                                ? undefined
                                : {
                                      top: `calc(var(--kc-faq-base, 96px) + ${items.length} * var(--kc-faq-step, 18px))`,
                                      zIndex: 10 + items.length,
                                  }
                        }
                        className={reduced ? 'relative' : 'kc-faq-stack-slot sticky'}
                    >
                        <div
                            ref={(el) => {
                                cardRefs.current[items.length] = el;
                            }}
                            className="kc-faq-stack-card rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] border border-[#E8DCC4]/20 shadow-[0_-6px_22px_rgba(19,38,27,0.14),0_14px_34px_rgba(19,38,27,0.2)] p-[22px] sm:p-[32px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="font-display text-[20px] font-medium leading-[1.3] text-[#FAF8F3]">
                                    {ctaTitle}
                                </p>
                                {ctaSubtitle && (
                                    <p className="font-body text-[14.5px] text-[#E8DCC4]/88 mt-1">{ctaSubtitle}</p>
                                )}
                            </div>
                            <div className="w-full sm:w-auto shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                                {secondaryCtaLabel && secondaryCtaHref && (
                                    <Link
                                        href={secondaryCtaHref}
                                        className="inline-flex items-center justify-center rounded-full border border-[#E8DCC4]/55 px-[22px] py-[12px] min-h-[44px] font-label text-[15px] font-medium leading-[1.2] text-[#FAF8F3] whitespace-nowrap hover:bg-[#FAF8F3]/12 hover:border-[#E8DCC4] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]"
                                    >
                                        {secondaryCtaLabel}
                                    </Link>
                                )}
                                <button
                                    type="button"
                                    disabled={ctaBusy}
                                    onClick={onCtaClick}
                                    className="credix-btn justify-center min-h-[44px] shrink-0"
                                >
                                    {ctaBusy ? ctaBusyLabel : ctaLabel}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {hasAfterSlot && (
                <div className="relative flex flex-col gap-[22px] pt-2">
                    <div>{afterItemsSlot}</div>
                    <div className="rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] border border-[#E8DCC4]/20 shadow-[0_14px_34px_rgba(19,38,27,0.16)] p-[22px] sm:p-[32px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
                        <div className="min-w-0 flex-1">
                            <p className="font-display text-[20px] font-medium leading-[1.3] text-[#FAF8F3]">
                                {ctaTitle}
                            </p>
                            {ctaSubtitle && (
                                <p className="font-body text-[14.5px] text-[#E8DCC4]/88 mt-1">{ctaSubtitle}</p>
                            )}
                        </div>
                        <div className="w-full sm:w-auto shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                            {secondaryCtaLabel && secondaryCtaHref && (
                                <Link
                                    href={secondaryCtaHref}
                                    className="inline-flex items-center justify-center rounded-full border border-[#E8DCC4]/55 px-[22px] py-[12px] min-h-[44px] font-label text-[15px] font-medium leading-[1.2] text-[#FAF8F3] whitespace-nowrap hover:bg-[#FAF8F3]/12 hover:border-[#E8DCC4] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]"
                                >
                                    {secondaryCtaLabel}
                                </Link>
                            )}
                            <button
                                type="button"
                                disabled={ctaBusy}
                                onClick={onCtaClick}
                                className="credix-btn justify-center min-h-[44px] shrink-0"
                            >
                                {ctaBusy ? ctaBusyLabel : ctaLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
