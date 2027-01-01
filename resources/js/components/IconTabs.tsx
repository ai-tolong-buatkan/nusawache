import { useId, useRef, type KeyboardEvent } from 'react';

import { usePrefersReducedMotion } from '../hooks/useScrollMotion';
import { PlanTierBadge, type PlanTierDisplay } from './StatusBadge';

export interface IconTabItem<T extends string> {
    key: T;
    label: string;
    icon: string;
    count?: number;
    tone?: 'ok' | 'warn' | 'danger' | 'accent';
    locked?: boolean;
    tierBadge?: PlanTierDisplay;
}

interface IconTabsProps<T extends string> {
    ariaLabel: string;
    tabs: IconTabItem<T>[];
    activeKey: T;
    onChange: (key: T) => void;
    idPrefix?: string;
}

function countToneClass(tone?: IconTabItem<string>['tone']): string {
    if (tone === 'danger') {
        return 'bg-[#F7E4E2] text-[#7A1F1A]';
    }
    if (tone === 'warn') {
        return 'bg-[#F7EEDB] text-[#613E0E]';
    }
    if (tone === 'ok') {
        return 'bg-[#E1F0ED] text-[#15473E]';
    }
    return 'bg-[#EDF1DC] text-[#4A551F]';
}

export function IconTabs<T extends string>({ ariaLabel, tabs, activeKey, onChange, idPrefix }: IconTabsProps<T>) {
    const generatedId = useId();
    const prefix = idPrefix ?? generatedId;
    const reducedMotion = usePrefersReducedMotion();
    const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});

    const selectAndFocus = (key: T) => {
        onChange(key);
        const button = tabRefs.current[key];
        if (button) {
            button.focus();
            button.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'nearest',
                inline: 'center',
            });
        }
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
        if (tabs.length === 0) {
            return;
        }
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            selectAndFocus(tabs[(index + 1) % tabs.length].key);
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            selectAndFocus(tabs[(index - 1 + tabs.length) % tabs.length].key);
        } else if (event.key === 'Home') {
            event.preventDefault();
            selectAndFocus(tabs[0].key);
        } else if (event.key === 'End') {
            event.preventDefault();
            selectAndFocus(tabs[tabs.length - 1].key);
        }
    };

    return (
        <div
            role="tablist"
            aria-label={ariaLabel}
            className="flex items-center gap-1.5 overflow-x-auto snap-x snap-proximity nw-snap-strip border-b border-[#1F3D2B]/12"
        >
            {tabs.map((tab, idx) => {
                const isActive = tab.key === activeKey;
                return (
                    <button
                        key={tab.key}
                        ref={(el) => {
                            tabRefs.current[tab.key] = el;
                        }}
                        id={`${prefix}-tab-${tab.key}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => {
                            onChange(tab.key);
                            tabRefs.current[tab.key]?.scrollIntoView({
                                behavior: reducedMotion ? 'auto' : 'smooth',
                                block: 'nearest',
                                inline: 'center',
                            });
                        }}
                        onKeyDown={(event) => handleKeyDown(event, idx)}
                        className={
                            isActive
                                ? 'snap-start relative shrink-0 pb-3 px-3.5 pt-2 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 whitespace-nowrap border-b-[3px] border-[#4A551F] -mb-px transition-colors'
                                : 'snap-start relative shrink-0 pb-3 px-3.5 pt-2 font-label text-[13.5px] font-medium text-[#355240] hover:text-[#1F3D2B] inline-flex items-center gap-2 whitespace-nowrap border-b-[3px] border-transparent -mb-px transition-colors'
                        }
                    >
                        <span
                            className={`material-symbols-outlined text-[18px] shrink-0 ${
                                isActive ? 'text-[#4A551F]' : 'text-[#355240]'
                            }`}
                            aria-hidden="true"
                        >
                            {tab.icon}
                        </span>
                        <span>{tab.label}</span>
                        {typeof tab.count === 'number' && (
                            <span
                                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums ${
                                    isActive ? countToneClass(tab.tone) : 'bg-[#E8DCC4]/75 text-[#355240]'
                                }`}
                            >
                                {tab.count}
                            </span>
                        )}
                        {tab.locked && tab.tierBadge && <PlanTierBadge tier={tab.tierBadge} />}
                        {tab.locked && !tab.tierBadge && (
                            <span
                                className="material-symbols-outlined text-[15px] text-[#855718]"
                                aria-label="Fitur terkunci"
                            >
                                lock
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
