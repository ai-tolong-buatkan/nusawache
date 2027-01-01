import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { usePrefersReducedMotion } from '../hooks/useScrollMotion';

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    icon?: string;
    size?: 'sm' | 'md' | 'lg';
    footer?: ReactNode;
    children: ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
    sm: 'sm:w-[min(480px,92vw)]',
    md: 'sm:w-[min(640px,92vw)]',
    lg: 'sm:w-[min(820px,94vw)]',
};

export function Modal({ open, onClose, title, subtitle, icon, size = 'md', footer, children }: ModalProps) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const pressedOutsideRef = useRef(false);
    const closingRef = useRef(false);
    const closeTimerRef = useRef<number | null>(null);
    const sheetTouchRef = useRef<{ startY: number; startX: number; startTime: number; dragging: boolean } | null>(null);
    const [closing, setClosing] = useState(false);
    const [dragY, setDragY] = useState(0);
    const reducedMotion = usePrefersReducedMotion();
    const titleId = useId();
    const descId = useId();

    const clearCloseTimer = () => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    };

    const requestClose = () => {
        const dialog = dialogRef.current;
        if (!dialog || closingRef.current) {
            return;
        }
        if (reducedMotion) {
            setDragY(0);
            dialog.close();
            return;
        }
        closingRef.current = true;
        setClosing(true);
        setDragY(0);
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            closingRef.current = false;
            setClosing(false);
            dialogRef.current?.close();
        }, 190);
    };

    useEffect(() => {
        const dialog = dialogRef.current;
        clearCloseTimer();
        closingRef.current = false;
        setClosing(false);
        setDragY(0);
        if (!dialog) {
            return;
        }
        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
        return () => clearCloseTimer();
    }, [open]);

    const handleNativeClose = () => {
        clearCloseTimer();
        closingRef.current = false;
        setClosing(false);
        setDragY(0);
        if (open) {
            onClose();
        }
    };

    const isOutsideDialog = (clientX: number, clientY: number): boolean => {
        const rect = dialogRef.current?.getBoundingClientRect();
        if (!rect) {
            return false;
        }
        return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
    };

    const handleSheetTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
        if (typeof window === 'undefined' || window.innerWidth >= 640) {
            return;
        }
        const touch = event.touches[0];
        if (!touch) {
            return;
        }
        sheetTouchRef.current = {
            startY: touch.clientY,
            startX: touch.clientX,
            startTime: performance.now(),
            dragging: false,
        };
    };

    const handleSheetTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
        const state = sheetTouchRef.current;
        const touch = event.touches[0];
        if (!state || !touch) {
            return;
        }
        const dy = touch.clientY - state.startY;
        const dx = touch.clientX - state.startX;
        if (!state.dragging && Math.abs(dx) > Math.abs(dy)) {
            sheetTouchRef.current = null;
            return;
        }
        const clampedDown = Math.max(0, dy);
        if (clampedDown > 6) {
            state.dragging = true;
            setDragY(clampedDown);
        }
    };

    const handleSheetTouchEnd = () => {
        const state = sheetTouchRef.current;
        sheetTouchRef.current = null;
        if (!state) {
            return;
        }
        const elapsed = Math.max(1, performance.now() - state.startTime);
        const velocity = dragY / elapsed;
        if (dragY > 72 || (velocity > 0.55 && dragY > 28)) {
            requestClose();
        } else {
            setDragY(0);
        }
    };

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            aria-describedby={subtitle ? descId : undefined}
            data-closing={closing ? 'true' : undefined}
            data-dragging={dragY > 0 ? 'true' : undefined}
            style={dragY > 0 ? { transform: `translate3d(0, ${dragY}px, 0)`, transition: 'none' } : undefined}
            onCancel={(event) => {
                if (!reducedMotion) {
                    event.preventDefault();
                    requestClose();
                }
            }}
            onClose={handleNativeClose}
            onPointerDown={(event) => {
                pressedOutsideRef.current = isOutsideDialog(event.clientX, event.clientY);
            }}
            onPointerUp={(event) => {
                if (pressedOutsideRef.current && isOutsideDialog(event.clientX, event.clientY)) {
                    requestClose();
                }
                pressedOutsideRef.current = false;
            }}
            className={`nw-modal-dialog sm:m-auto ${SIZE_CLASSES[size]} sm:max-h-[90dvh] sm:rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/16 p-0 text-[#1F3D2B] shadow-2xl overflow-hidden`}
        >
            {(open || closing) && (
                <div className="flex flex-col max-h-[88dvh] sm:max-h-[90dvh]">
                    <div
                        onTouchStart={handleSheetTouchStart}
                        onTouchMove={handleSheetTouchMove}
                        onTouchEnd={handleSheetTouchEnd}
                        onTouchCancel={() => {
                            sheetTouchRef.current = null;
                            setDragY(0);
                        }}
                        className="shrink-0"
                    >
                        <div
                            aria-hidden="true"
                            className="sm:hidden pt-2.5 pb-0.5 flex justify-center bg-white/60 touch-none"
                        >
                            <span className="w-10 h-1.5 rounded-full bg-[#1F3D2B]/22" />
                        </div>
                        <div className="flex items-start justify-between gap-3 border-b border-[#1F3D2B]/12 px-5 sm:px-6 py-3.5 sm:py-4 bg-white/60">
                            <div className="flex items-start gap-3 min-w-0">
                                {icon && (
                                    <div className="w-9 h-9 rounded-[10px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0 mt-0.5">
                                        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                                            {icon}
                                        </span>
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <h1
                                        id={titleId}
                                        className="font-title text-[17px] font-semibold text-[#1F3D2B] leading-snug"
                                    >
                                        {title}
                                    </h1>
                                    {subtitle && (
                                        <p id={descId} className="font-body text-[12.5px] text-[#355240] mt-0.5">
                                            {subtitle}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <button
                                type="button"
                                aria-label={`Tutup ${title}`}
                                onClick={requestClose}
                                className="w-9 h-9 rounded-full bg-[#E8DCC4] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#DFD1B4] transition-colors shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                    close
                                </span>
                            </button>
                        </div>
                    </div>

                    <div
                        className={`p-5 sm:p-6 ${
                            footer ? '' : 'pb-[calc(20px+env(safe-area-inset-bottom,0px))] sm:pb-6'
                        } overflow-y-auto nw-a11y-scroll`}
                    >
                        {children}
                    </div>

                    {footer && (
                        <div className="flex items-center justify-end gap-2.5 border-t border-[#1F3D2B]/12 px-5 sm:px-6 pt-3.5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] sm:py-3.5 bg-white/50 shrink-0">
                            {footer}
                        </div>
                    )}
                </div>
            )}
        </dialog>
    );
}
