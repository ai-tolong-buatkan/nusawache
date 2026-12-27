import { useEffect, useRef, useState } from 'react';

import { usePrefersReducedMotion } from '../hooks/useScrollMotion';

interface SpringSliderProps {
    id: string;
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    displayValue: string;
    onChange: (value: number) => void;
    stiffness?: number;
    damping?: number;
}

export function useSpringValue(
    target: number,
    { stiffness = 360, damping = 26, mass = 1, disabled = false } = {},
): number {
    const [display, setDisplay] = useState(target);
    const posRef = useRef(target);
    const velRef = useRef(0);
    const targetRef = useRef(target);
    const rafRef = useRef<number | null>(null);
    const lastRef = useRef<number>(0);

    targetRef.current = target;

    useEffect(() => {
        if (disabled) {
            posRef.current = target;
            velRef.current = 0;
            setDisplay(target);
            return;
        }

        if (rafRef.current !== null) {
            return;
        }

        lastRef.current = performance.now();

        const tick = (now: number) => {
            let remaining = Math.min(0.05, Math.max(0.001, (now - lastRef.current) / 1000));
            lastRef.current = now;
            const maxSubStep = 1 / 240;

            while (remaining > 0) {
                const h = Math.min(remaining, maxSubStep);
                const displacement = posRef.current - targetRef.current;
                const springForce = -stiffness * displacement;
                const dampingForce = -damping * velRef.current;
                const accel = (springForce + dampingForce) / mass;
                velRef.current += accel * h;
                posRef.current += velRef.current * h;
                remaining -= h;
            }

            const displacement = posRef.current - targetRef.current;
            const eps = Math.max(0.01, Math.abs(targetRef.current) * 0.0005);
            if (Math.abs(displacement) < eps && Math.abs(velRef.current) < eps * 2) {
                posRef.current = targetRef.current;
                velRef.current = 0;
                setDisplay(targetRef.current);
                rafRef.current = null;
                return;
            }

            setDisplay(posRef.current);
            rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
    }, [target, stiffness, damping, mass, disabled]);

    useEffect(() => {
        return () => {
            if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, []);

    return display;
}

export function SpringSlider({
    id,
    label,
    value,
    min,
    max,
    step = 1,
    displayValue,
    onChange,
    stiffness = 380,
    damping = 24,
}: SpringSliderProps) {
    const reduced = usePrefersReducedMotion();
    const span = Math.max(0.0001, max - min);
    const targetPct = Math.max(0, Math.min(1, (value - min) / span));

    const fillRef = useRef<HTMLDivElement | null>(null);
    const thumbCarrierRef = useRef<HTMLDivElement | null>(null);
    const thumbRef = useRef<HTMLDivElement | null>(null);
    const badgeRef = useRef<HTMLSpanElement | null>(null);

    const posRef = useRef(targetPct);
    const velRef = useRef(0);
    const scaleRef = useRef(1);
    const scaleVelRef = useRef(0);
    const targetRef = useRef(targetPct);
    const scaleTargetRef = useRef(1);
    const rafRef = useRef<number | null>(null);
    const lastRef = useRef(0);
    const prevValueRef = useRef(value);

    const [active, setActive] = useState(false);

    targetRef.current = targetPct;

    const applyVisuals = (pos: number, vel: number, thumbScale: number) => {
        const clampedPos = Math.max(0, Math.min(1, pos));
        const pct = clampedPos * 100;
        if (fillRef.current) {
            fillRef.current.style.transform = `scaleX(${clampedPos.toFixed(5)})`;
        }
        if (thumbCarrierRef.current) {
            thumbCarrierRef.current.style.transform = `translate3d(${pct.toFixed(4)}%, 0, 0)`;
        }
        if (thumbRef.current) {
            const stretch = Math.min(0.22, Math.abs(vel) * 0.045);
            const sx = (thumbScale * (1 + stretch)).toFixed(4);
            const sy = (thumbScale * (1 - stretch * 0.6)).toFixed(4);
            thumbRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${sx}, ${sy})`;
        }
    };

    const startSpringLoop = () => {
        if (reduced) {
            posRef.current = targetRef.current;
            velRef.current = 0;
            scaleRef.current = 1;
            scaleVelRef.current = 0;
            applyVisuals(posRef.current, 0, 1);
            return;
        }
        if (rafRef.current !== null) {
            return;
        }
        lastRef.current = performance.now();

        const tick = (now: number) => {
            let remaining = Math.min(0.05, Math.max(0.001, (now - lastRef.current) / 1000));
            lastRef.current = now;
            const maxSubStep = 1 / 240;

            while (remaining > 0) {
                const h = Math.min(remaining, maxSubStep);
                const disp = posRef.current - targetRef.current;
                const accel = -stiffness * disp - damping * velRef.current;
                velRef.current += accel * h;
                posRef.current += velRef.current * h;

                const sDisp = scaleRef.current - scaleTargetRef.current;
                const sAccel = -460 * sDisp - 26 * scaleVelRef.current;
                scaleVelRef.current += sAccel * h;
                scaleRef.current += scaleVelRef.current * h;
                remaining -= h;
            }

            const disp = posRef.current - targetRef.current;
            const sDisp = scaleRef.current - scaleTargetRef.current;
            const posSettled = Math.abs(disp) < 0.0004 && Math.abs(velRef.current) < 0.0008;
            const scaleSettled = Math.abs(sDisp) < 0.002 && Math.abs(scaleVelRef.current) < 0.005;

            if (posSettled && scaleSettled) {
                posRef.current = targetRef.current;
                velRef.current = 0;
                scaleRef.current = scaleTargetRef.current;
                scaleVelRef.current = 0;
                applyVisuals(posRef.current, 0, scaleRef.current);
                rafRef.current = null;
                return;
            }

            applyVisuals(posRef.current, velRef.current, scaleRef.current);
            rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
    };

    useEffect(() => {
        startSpringLoop();
        if (!reduced && prevValueRef.current !== value && badgeRef.current) {
            badgeRef.current.animate(
                [{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }],
                { duration: 220, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
            );
        }
        prevValueRef.current = value;
    }, [targetPct, reduced, value]);

    useEffect(() => {
        scaleTargetRef.current = active ? 1.24 : 1;
        startSpringLoop();
    }, [active, reduced]);

    useEffect(() => {
        return () => {
            if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, []);

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                <label htmlFor={id} className="text-[#1F3D2B]">
                    {label}
                </label>
                <span ref={badgeRef} className="inline-block font-semibold tabular-nums text-[#1F3D2B] origin-right">
                    {displayValue}
                </span>
            </div>

            <div
                className="relative h-7 flex items-center select-none group overflow-x-clip px-3 -mx-3"
                onPointerEnter={() => {
                    if (!active) {
                        scaleTargetRef.current = 1.12;
                        startSpringLoop();
                    }
                }}
                onPointerLeave={() => {
                    if (!active) {
                        scaleTargetRef.current = 1;
                        startSpringLoop();
                    }
                }}
            >
                {/* Visual Track */}
                <div
                    aria-hidden="true"
                    className="relative w-full h-[7px] rounded-full bg-[#E8DCC4]/90 border border-[#1F3D2B]/14 overflow-hidden"
                >
                    <div
                        ref={fillRef}
                        style={{ transform: `scaleX(${targetPct})`, transformOrigin: 'left center' }}
                        className="h-full w-full rounded-full bg-[#4A551F] will-change-transform"
                    />
                </div>

                {/* Spring Thumb Carrier (100% GPU translate3d, zero left/layout thrash) */}
                <div
                    ref={thumbCarrierRef}
                    aria-hidden="true"
                    style={{ transform: `translate3d(${targetPct * 100}%, 0, 0)` }}
                    className="pointer-events-none absolute inset-0 will-change-transform"
                >
                    <div
                        ref={thumbRef}
                        style={{ transform: 'translate3d(-50%, -50%, 0) scale(1)' }}
                        className={`absolute left-0 top-1/2 w-[17px] h-[17px] rounded-full bg-[#4A551F] border-2 border-[#FAF8F3] will-change-transform ${
                            active
                                ? 'shadow-[0_0_0_6px_rgba(172,189,94,0.36),0_3px_10px_rgba(31,61,43,0.28)]'
                                : 'shadow-[0_2px_6px_rgba(31,61,43,0.22)]'
                        }`}
                    />
                </div>

                {/* Accessible Native Range Input Overlay */}
                <input
                    id={id}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                    onPointerDown={() => setActive(true)}
                    onPointerUp={() => setActive(false)}
                    onPointerCancel={() => setActive(false)}
                    onFocus={() => setActive(true)}
                    onBlur={() => setActive(false)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-grab active:cursor-grabbing m-0"
                />
            </div>
        </div>
    );
}
