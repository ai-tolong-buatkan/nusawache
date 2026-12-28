import type { ReactNode } from 'react';

import type { SaasPlanTier } from '../layouts/AppShell';

export type BadgeTone = 'ok' | 'warn' | 'danger' | 'accent' | 'neutral' | 'dark';

interface StatusBadgeProps {
    tone?: BadgeTone;
    icon?: string;
    children: ReactNode;
    className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
    ok: 'bg-[#E1F0ED] text-[#15473E] border-[#1E5C50]/25',
    warn: 'bg-[#F7EEDB] text-[#613E0E] border-[#855718]/25',
    danger: 'bg-[#F7E4E2] text-[#7A1F1A] border-[#9B2C26]/25',
    accent: 'bg-[#EDF1DC] text-[#4A551F] border-[#4A551F]/25',
    neutral: 'bg-[#FAF8F3] text-[#355240] border-[#1F3D2B]/14',
    dark: 'bg-[#1F3D2B] text-[#FAF8F3] border-[#1F3D2B]',
};

export function StatusBadge({ tone = 'neutral', icon, children, className = '' }: StatusBadgeProps) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-label text-[11.5px] font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
        >
            {icon && (
                <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                    {icon}
                </span>
            )}
            <span>{children}</span>
        </span>
    );
}

export type PlanTierDisplay = SaasPlanTier | 'internal';

const PLAN_TIER_META: Record<PlanTierDisplay, { label: string; icon: string; tone: BadgeTone }> = {
    free: { label: 'Free', icon: 'layers', tone: 'neutral' },
    plus: { label: 'Plus', icon: 'bolt', tone: 'accent' },
    pro: { label: 'Pro', icon: 'workspace_premium', tone: 'dark' },
    internal: { label: 'Internal', icon: 'admin_panel_settings', tone: 'warn' },
};

export function PlanTierBadge({ tier }: { tier: PlanTierDisplay }) {
    const meta = PLAN_TIER_META[tier];
    return (
        <StatusBadge tone={meta.tone} icon={meta.icon}>
            {meta.label}
        </StatusBadge>
    );
}
