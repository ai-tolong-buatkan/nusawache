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
    previous: number | null;
    tick: number;
}

const EXIT_CLEANUP_MS = 560;

export function RotatingWord({
    words,
    activeIndex,
    intervalMs = 2800,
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
        previous: null,
        tick: 0,
    });
    const [pausedByUser, setPausedByUser] = useState(false);
    const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
    const measureRef = useRef<HTMLSpanElement | null>(null);
    const cleanupTimerRef = useRef<number | null>(null);

    const currentIndex = state.current < safeWords.length ? state.current : 0;
    const activeWord = safeWords[currentIndex];
    const prevWord = state.previous !== null && state.previous < safeWords.length ? safeWords[state.previous] : null;

    useEffect(() => {
        setState({ current: normalizedControlled, previous: null, tick: 0 });
        setMeasuredWidth(null);
    }, [wordsKey]);

    // Drive swap animation directly when the parent pushes a synchronized index.
    useEffect(() => {
        if (!isControlled) {
            return;
        }
        if (reduced) {
            setState((prev) =>
                prev.current === 0 && prev.previous === null ? prev : { current: 0, previous: null, tick: prev.tick },
            );
            return;
        }
        setState((prev) => {
            const curr = prev.current < safeWords.length ? prev.current : 0;
            if (curr === normalizedControlled) {
                return prev;
            }
            return {
                current: normalizedControlled,
                previous: curr,
                tick: prev.tick + 1,
            };
        });
        if (cleanupTimerRef.current !== null) {
            window.clearTimeout(cleanupTimerRef.current);
        }
        cleanupTimerRef.current = window.setTimeout(() => {
            setState((prev) => (prev.previous === null ? prev : { ...prev, previous: null }));
            cleanupTimerRef.current = null;
        }, EXIT_CLEANUP_MS);

        return () => {
            if (cleanupTimerRef.current !== null) {
                window.clearTimeout(cleanupTimerRef.current);
                cleanupTimerRef.current = null;
            }
        };
    }, [isControlled, normalizedControlled, reduced, safeWords.length]);

    useLayoutEffect(() => {
        const updateWidth = () => {
            const node = measureRef.current;
            if (!node) {
                return;
            }
            const rect = node.getBoundingClientRect();
            if (rect.width > 0) {
                setMeasuredWidth(Math.ceil(rect.width) + 2);
            }
        };

        updateWidth();
        window.addEventListener('resize', updateWidth, { passive: true });
        let active = true;
        if (typeof document !== 'undefined' && 'fonts' in document) {
            void document.fonts.ready.then(() => {
                if (active) {
                    updateWidth();
                }
            });
        }
        return () => {
            active = false;
            window.removeEventListener('resize', updateWidth);
        };
    }, [activeWord, wordsKey]);

    const hasStarted = state.tick > 0;

    useEffect(() => {
        if (isControlled || reduced || pausedByUser || safeWords.length <= 1 || typeof window === 'undefined') {
            if (!isControlled && reduced) {
                setState((prev) =>
                    prev.current === 0 && prev.previous === null
                        ? prev
                        : { current: 0, previous: null, tick: prev.tick },
                );
            }
            return;
        }

        let timerId: number | null = null;
        let cleanupId: number | null = null;

        const scheduleNext = (delay: number) => {
            timerId = window.setTimeout(() => {
                if (document.hidden) {
                    scheduleNext(intervalMs);
                    return;
                }
                setState((prev) => {
                    const curr = prev.current < safeWords.length ? prev.current : 0;
                    return {
                        current: (curr + 1) % safeWords.length,
                        previous: curr,
                        tick: prev.tick + 1,
                    };
                });
                cleanupId = window.setTimeout(() => {
                    setState((prev) => (prev.previous === null ? prev : { ...prev, previous: null }));
                }, EXIT_CLEANUP_MS);
                scheduleNext(intervalMs);
            }, delay);
        };

        scheduleNext(hasStarted ? intervalMs : initialDelayMs);

        return () => {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
            if (cleanupId !== null) {
                window.clearTimeout(cleanupId);
            }
        };
    }, [isControlled, reduced, pausedByUser, safeWords.length, intervalMs, initialDelayMs, wordsKey, hasStarted]);

    const animateSwap = !reduced && hasStarted;

    return (
        <span
            className={`nw-rotate-slot ${className}`}
            aria-live="off"
            style={measuredWidth !== null ? { width: `${measuredWidth}px` } : undefined}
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
                className="pointer-events-none invisible absolute start-0 top-0 whitespace-nowrap"
            >
                {activeWord}
            </span>
            {prevWord !== null && !reduced && (
                <span
                    key={`out-${state.tick}`}
                    aria-hidden="true"
                    className="nw-rotate-prev nw-rotate-out pointer-events-none whitespace-nowrap"
                >
                    {prevWord}
                </span>
            )}
            <span
                key={animateSwap ? `in-${state.tick}` : 'initial'}
                className={
                    animateSwap
                        ? 'nw-rotate-current nw-rotate-in whitespace-nowrap'
                        : 'nw-rotate-current whitespace-nowrap'
                }
            >
                {activeWord}
            </span>
        </span>
    );
}
