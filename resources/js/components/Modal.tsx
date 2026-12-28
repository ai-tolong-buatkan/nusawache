import { useEffect, useId, useRef, type ReactNode } from 'react';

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
    sm: 'w-[min(480px,92vw)]',
    md: 'w-[min(640px,92vw)]',
    lg: 'w-[min(820px,94vw)]',
};

export function Modal({ open, onClose, title, subtitle, icon, size = 'md', footer, children }: ModalProps) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const pressedOutsideRef = useRef(false);
    const titleId = useId();
    const descId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) {
            return;
        }
        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    const handleNativeClose = () => {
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

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            aria-describedby={subtitle ? descId : undefined}
            {...({ closedby: 'any' } as Record<string, string>)}
            onClose={handleNativeClose}
            onPointerDown={(event) => {
                pressedOutsideRef.current = isOutsideDialog(event.clientX, event.clientY);
            }}
            onPointerUp={(event) => {
                if (
                    pressedOutsideRef.current &&
                    !('closedBy' in HTMLDialogElement.prototype) &&
                    isOutsideDialog(event.clientX, event.clientY)
                ) {
                    dialogRef.current?.close();
                }
                pressedOutsideRef.current = false;
            }}
            className={`m-auto ${SIZE_CLASSES[size]} max-h-[90dvh] rounded-[24px] bg-[#FAF8F3] border border-[#1F3D2B]/16 p-0 text-[#1F3D2B] shadow-2xl overflow-hidden`}
        >
            {open && (
                <div className="flex flex-col max-h-[90dvh]">
                    <div className="flex items-start justify-between gap-3 border-b border-[#1F3D2B]/12 px-6 py-4 bg-white/60 shrink-0">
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
                            onClick={() => dialogRef.current?.close()}
                            className="w-9 h-9 rounded-full bg-[#E8DCC4] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#DFD1B4] transition-colors shrink-0"
                        >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                close
                            </span>
                        </button>
                    </div>

                    <div className="p-6 overflow-y-auto nw-a11y-scroll">{children}</div>

                    {footer && (
                        <div className="flex items-center justify-end gap-2.5 border-t border-[#1F3D2B]/12 px-6 py-3.5 bg-white/50 shrink-0">
                            {footer}
                        </div>
                    )}
                </div>
            )}
        </dialog>
    );
}
