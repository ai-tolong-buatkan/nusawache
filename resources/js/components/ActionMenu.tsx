import {
    useEffect,
    useId,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

export interface ActionMenuItem {
    key: string;
    label: string;
    icon?: string;
    tone?: 'default' | 'warn' | 'danger';
    disabled?: boolean;
    separatorBefore?: boolean;
    onSelect: () => void;
}

interface ActionMenuProps {
    label: string;
    items: ActionMenuItem[];
}

function itemToneClass(tone: ActionMenuItem['tone'] = 'default'): string {
    if (tone === 'danger') {
        return 'text-[#7A1F1A] hover:bg-[#F7E4E2] focus-visible:bg-[#F7E4E2]';
    }
    if (tone === 'warn') {
        return 'text-[#613E0E] hover:bg-[#F7EEDB] focus-visible:bg-[#F7EEDB]';
    }
    return 'text-[#1F3D2B] hover:bg-[#E8DCC4]/65 focus-visible:bg-[#E8DCC4]/65';
}

function itemIconToneClass(tone: ActionMenuItem['tone'] = 'default'): string {
    if (tone === 'danger') {
        return 'text-[#9B2C26]';
    }
    if (tone === 'warn') {
        return 'text-[#855718]';
    }
    return 'text-[#4A551F]';
}

export function ActionMenu({ label, items }: ActionMenuProps) {
    const rawId = useId();
    const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
    const triggerId = `nw-menu-btn-${cleanId}`;
    const menuId = `nw-menu-pop-${cleanId}`;
    const anchorName = `--nw-anchor-${cleanId}`;

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const popoverRef = useRef<HTMLDivElement | null>(null);
    const groupRef = useRef<HTMLDivElement | null>(null);
    const pointerOpenRef = useRef(false);
    const enterOnOpenRef = useRef(false);

    const [open, setOpen] = useState(false);
    const [hasNativeFocusGroup, setHasNativeFocusGroup] = useState(false);

    useEffect(() => {
        if (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype) {
            setHasNativeFocusGroup(true);
        }
    }, []);

    const getEnabledButtons = (): HTMLButtonElement[] => {
        const group = groupRef.current;
        if (!group) {
            return [];
        }
        return Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    };

    const positionFallbackIfNeeded = () => {
        const trigger = triggerRef.current;
        const popover = popoverRef.current;
        if (!trigger || !popover || typeof CSS === 'undefined') {
            return;
        }
        if (CSS.supports('position-area', 'block-end')) {
            return;
        }

        const triggerRect = trigger.getBoundingClientRect();
        const menuWidth = popover.offsetWidth || 208;
        const menuHeight = popover.offsetHeight || 180;
        const viewportW = window.innerWidth;
        const viewportH = window.innerHeight;

        let top = triggerRect.bottom + 6;
        if (top + menuHeight > viewportH - 12 && triggerRect.top - 6 - menuHeight >= 12) {
            top = triggerRect.top - 6 - menuHeight;
        }

        let left = triggerRect.right - menuWidth;
        left = Math.max(12, Math.min(left, viewportW - menuWidth - 12));

        popover.style.position = 'fixed';
        popover.style.inset = 'auto';
        popover.style.margin = '0';
        popover.style.top = `${Math.round(top)}px`;
        popover.style.left = `${Math.round(left)}px`;
    };

    useEffect(() => {
        const popover = popoverRef.current;
        if (!popover) {
            return;
        }

        const handleToggle = (event: Event) => {
            const newState = (event as ToggleEvent).newState;
            const isNowOpen = newState === 'open';
            setOpen(isNowOpen);

            if (isNowOpen) {
                positionFallbackIfNeeded();
                const shouldEnter = enterOnOpenRef.current || !pointerOpenRef.current;
                enterOnOpenRef.current = false;
                pointerOpenRef.current = false;

                if (shouldEnter) {
                    const enabled = getEnabledButtons();
                    enabled[0]?.focus({ preventScroll: true });
                }
            } else {
                enterOnOpenRef.current = false;
                pointerOpenRef.current = false;
            }
        };

        popover.addEventListener('toggle', handleToggle);
        return () => popover.removeEventListener('toggle', handleToggle);
    }, []);

    useEffect(() => {
        if (!open || typeof CSS === 'undefined' || CSS.supports('position-area', 'block-end')) {
            return;
        }

        const closeOnViewportShift = () => {
            popoverRef.current?.hidePopover?.();
        };

        window.addEventListener('scroll', closeOnViewportShift, { passive: true, capture: true });
        window.addEventListener('resize', closeOnViewportShift, { passive: true });
        return () => {
            window.removeEventListener('scroll', closeOnViewportShift, true);
            window.removeEventListener('resize', closeOnViewportShift);
        };
    }, [open]);

    const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            enterOnOpenRef.current = true;
            if (!open) {
                popoverRef.current?.showPopover?.();
            } else {
                const enabled = getEnabledButtons();
                enabled[0]?.focus({ preventScroll: true });
            }
        } else if (event.key === 'Enter' || event.key === ' ') {
            enterOnOpenRef.current = true;
        }
    };

    const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Tab') {
            popoverRef.current?.hidePopover?.();
            return;
        }

        const enabled = getEnabledButtons();
        if (enabled.length === 0) {
            return;
        }

        const activeEl = document.activeElement as HTMLButtonElement | null;
        const currentIndex = activeEl ? enabled.indexOf(activeEl) : -1;

        if (event.key === 'Home') {
            event.preventDefault();
            enabled[0]?.focus({ preventScroll: true });
            return;
        }

        if (event.key === 'End') {
            event.preventDefault();
            enabled[enabled.length - 1]?.focus({ preventScroll: true });
            return;
        }

        if (!hasNativeFocusGroup && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            const nextIndex =
                currentIndex < 0
                    ? delta > 0
                        ? 0
                        : enabled.length - 1
                    : (currentIndex + delta + enabled.length) % enabled.length;
            enabled[nextIndex]?.focus({ preventScroll: true });
        }
    };

    const triggerStyle = { anchorName } as CSSProperties;
    const popoverStyle = { positionAnchor: anchorName } as CSSProperties;

    return (
        <div className="inline-flex items-center justify-end">
            <button
                ref={triggerRef}
                id={triggerId}
                type="button"
                aria-label={label}
                aria-haspopup="menu"
                aria-expanded={open}
                popoverTarget={menuId}
                style={triggerStyle}
                onPointerDown={() => {
                    pointerOpenRef.current = true;
                }}
                onKeyDown={handleTriggerKeyDown}
                className={
                    open
                        ? 'w-9 h-9 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center transition-colors'
                        : 'w-9 h-9 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] text-[#1F3D2B] hover:bg-[#E8DCC4] inline-flex items-center justify-center transition-colors'
                }
            >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    more_vert
                </span>
            </button>

            <div
                ref={popoverRef}
                id={menuId}
                popover="auto"
                style={popoverStyle}
                className="nw-action-menu min-w-[204px] rounded-[16px] bg-white border border-[#1F3D2B]/16 p-1.5 text-[#1F3D2B] shadow-xl"
            >
                <div
                    ref={groupRef}
                    {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
                    role={hasNativeFocusGroup ? undefined : 'menu'}
                    aria-labelledby={triggerId}
                    onKeyDown={handleMenuKeyDown}
                    className="flex flex-col gap-0.5"
                >
                    {items.map((item) => (
                        <div key={item.key} className="contents">
                            {item.separatorBefore && <hr aria-hidden="true" className="my-1 border-[#1F3D2B]/10" />}
                            <button
                                type="button"
                                role={hasNativeFocusGroup ? undefined : 'menuitem'}
                                disabled={item.disabled}
                                onPointerMove={(event) => {
                                    if (!item.disabled) {
                                        event.currentTarget.focus({ preventScroll: true });
                                    }
                                }}
                                onClick={() => {
                                    popoverRef.current?.hidePopover?.();
                                    item.onSelect();
                                }}
                                className={`w-full rounded-[11px] px-3 py-2 text-left font-label text-[12.5px] font-semibold flex items-center gap-2.5 transition-colors disabled:opacity-40 disabled:pointer-events-none ${itemToneClass(item.tone)}`}
                            >
                                {item.icon && (
                                    <span
                                        className={`material-symbols-outlined text-[17px] shrink-0 ${itemIconToneClass(item.tone)}`}
                                        aria-hidden="true"
                                    >
                                        {item.icon}
                                    </span>
                                )}
                                <span>{item.label}</span>
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
