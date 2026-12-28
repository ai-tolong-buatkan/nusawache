import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { usePrefersReducedMotion } from '../hooks/useScrollMotion';

interface RotatingWordProps {
    words: readonly string[];
    /** Optional externally synchronized word index so paired headlines never drift apart. */
    activeIndex?: number;
    intervalMs?: number;
    initialDelayMs?: number;
    className?: string;
}

interface RotationState {
    current: number;
    phase: 'idle' | 'exit' | 'enter';
    tick: number;
}

const EXIT_DURATION_MS = 200;
const ENTER_DURATION_MS = 360;

export function RotatingWord({
    words,
    activeIndex,
    intervalMs = 3000,
    initialDelayMs = 2400,
    className = '',
}: RotatingWordProps) {
    const reduced = usePrefersReducedMotion();
    const isControlled = typeof activeIndex === 'number';
    const wordsKey = words.join('\u0000');
    const safeWords = words.length > 0 ? words : [''];
    const normalizedControlled = isControlled
        ? ((activeIndex % safeWords.length) + safeWords.length) % safeWords.length
        : 0;

    const [state, setState] = useState<RotationState>({
        current: normalizedControlled,
        phase: 'idle',
        tick: 0,
    });
    const [pausedByUser, setPausedByUser] = useState(false);
    const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
    const measureRef = useRef<HTMLSpanElement | null>(null);
    const exitTimerRef = useRef<number | null>(null);
    const enterTimerRef = useRef<number | null>(null);

    const clearSwapTimers = () => {
        if (exitTimerRef.current !== null) {
            window.clearTimeout(exitTimerRef.current);
            exitTimerRef.current = null;
        }
        if (enterTimerRef.current !== null) {
            window.clearTimeout(enterTimerRef.current);
            enterTimerRef.current = null;
        }
    };

    const currentIndex = state.current < safeWords.length ? state.current : 0;
    const activeWord = safeWords[currentIndex];

    const triggerSwapTo = (targetIdx: number) => {
        clearSwapTimers();
        if (reduced) {
            setState((prev) =>
                prev.current === targetIdx && prev.phase === 'idle'
                    ? prev
                    : { current: targetIdx, phase: 'idle', tick: prev.tick },
            );
            return;
        }
        setState((prev) => {
            const curr = prev.current < safeWords.length ? prev.current : 0;
            if (curr === targetIdx && prev.phase !== 'exit') {
                return prev;
            }
            return { ...prev, phase: 'exit' };
        });
        exitTimerRef.current = window.setTimeout(() => {
            exitTimerRef.current = null;
            setState((prev) => ({
                current: targetIdx,
                phase: 'enter',
                tick: prev.tick + 1,
            }));
            enterTimerRef.current = window.setTimeout(() => {
                enterTimerRef.current = null;
                setState((prev) => (prev.phase === 'enter' ? { ...prev, phase: 'idle' } : prev));
            }, ENTER_DURATION_MS);
        }, EXIT_DURATION_MS);
    };

    useEffect(() => {
        clearSwapTimers();
        setState({ current: normalizedControlled, phase: 'idle', tick: 0 });
        setMeasuredWidth(null);
    }, [wordsKey]);

    // Sequenced exit -> swap -> enter ("mode='wait'" feel) when the parent advances activeIndex.
    useEffect(() => {
        if (!isControlled) {
            return;
        }
        if (reduced) {
            clearSwapTimers();
            setState((prev) =>
                prev.current === 0 && prev.phase === 'idle' ? prev : { current: 0, phase: 'idle', tick: prev.tick },
            );
            return;
        }
        if (currentIndex === normalizedControlled) {
            return;
        }
        triggerSwapTo(normalizedControlled);
        return clearSwapTimers;
    }, [isControlled, normalizedControlled, reduced, safeWords.length]);

    // Measure natural unzoomed CSS pixels (offsetWidth/scrollWidth) so html { zoom } never double-shrinks the slot.
    useLayoutEffect(() => {
        const node = measureRef.current;
        if (!node) {
            return;
        }

        const updateWidth = () => {
            const current = measureRef.current;
            if (!current) {
                return;
            }
            const rawWidth = Math.max(current.offsetWidth, current.scrollWidth);
            if (rawWidth > 0) {
                const fontSize = Number.parseFloat(window.getComputedStyle(current).fontSize) || 16;
                const buffer = Math.max(4, Math.ceil(fontSize * 0.04));
                setMeasuredWidth(Math.ceil(rawWidth) + buffer);
            }
        };

        let active = true;
        const rafId = window.requestAnimationFrame(() => {
            if (active) {
                updateWidth();
            }
        });
        window.addEventListener('resize', updateWidth, { passive: true });

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(updateWidth);
            observer.observe(node);
        }
        if (typeof document !== 'undefined' && 'fonts' in document) {
            void document.fonts.ready.then(() => {
                if (active) {
                    updateWidth();
                }
            });
        }
        return () => {
            active = false;
            window.cancelAnimationFrame(rafId);
            window.removeEventListener('resize', updateWidth);
            observer?.disconnect();
        };
    }, [activeWord, wordsKey]);

    const hasStarted = state.tick > 0;

    useEffect(() => {
        if (isControlled || reduced || pausedByUser || safeWords.length <= 1 || typeof window === 'undefined') {
            if (!isControlled && reduced) {
                clearSwapTimers();
                setState((prev) =>
                    prev.current === 0 && prev.phase === 'idle' ? prev : { current: 0, phase: 'idle', tick: prev.tick },
                );
            }
            return;
        }

        let timerId: number | null = null;
        let nextIdx = currentIndex;

        const scheduleNext = (delay: number) => {
            timerId = window.setTimeout(() => {
                if (document.hidden) {
                    scheduleNext(intervalMs);
                    return;
                }
                nextIdx = (nextIdx + 1) % safeWords.length;
                triggerSwapTo(nextIdx);
                scheduleNext(intervalMs);
            }, delay);
        };

        scheduleNext(hasStarted ? intervalMs : initialDelayMs);

        return () => {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
            clearSwapTimers();
        };
    }, [isControlled, reduced, pausedByUser, safeWords.length, intervalMs, initialDelayMs, wordsKey, hasStarted]);

    const wordClassName = reduced
        ? 'nw-rotate-current inline-block overflow-visible pr-[0.12em] pb-[0.06em]'
        : state.phase === 'exit'
          ? 'nw-rotate-current nw-rotate-out inline-block overflow-visible pr-[0.12em] pb-[0.06em]'
          : state.phase === 'enter'
            ? 'nw-rotate-current nw-rotate-in inline-block overflow-visible pr-[0.12em] pb-[0.06em]'
            : 'nw-rotate-current inline-block overflow-visible pr-[0.12em] pb-[0.06em]';

    return (
        <span
            className={`nw-rotate-slot ${className}`}
            aria-live="off"
            style={measuredWidth !== null ? { width: `${measuredWidth}px`, maxWidth: '100%' } : undefined}
            onMouseEnter={() => {
                if (!isControlled) setPausedByUser(true);
            }}
            onMouseLeave={() => {
                if (!isControlled) setPausedByUser(false);
            }}
            onFocus={() => {
                if (!isControlled) setPausedByUser(true);
            }}
            onBlur={() => {
                if (!isControlled) setPausedByUser(false);
            }}
        >
            <span
                ref={measureRef}
                aria-hidden="true"
                className="pointer-events-none invisible absolute start-0 top-0 inline-block whitespace-nowrap pr-[0.12em] pb-[0.06em]"
            >
                {activeWord}
            </span>
            <span key={hasStarted ? `w-${state.tick}` : 'initial'} className={wordClassName}>
                {activeWord}
            </span>
        </span>
    );
}
