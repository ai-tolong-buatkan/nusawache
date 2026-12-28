import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

interface StatCardProps {
    icon: string;
    label: string;
    value: ReactNode;
    badge?: ReactNode;
    hint?: string;
    href?: string;
    onClick?: () => void;
    tone?: 'default' | 'sand' | 'hero';
    className?: string;
}

const CARD_TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
    default: 'bg-white border border-[#1F3D2B]/12 text-[#1F3D2B]',
    sand: 'bg-[#E8DCC4]/65 border border-[#1F3D2B]/12 text-[#1F3D2B]',
    hero: 'bg-gradient-to-br from-[#13261B] via-[#1F3D2B] to-[#2B533B] border border-[#E8DCC4]/15 text-[#FAF8F3] credix-shadow',
};

export function StatCard({
    icon,
    label,
    value,
    badge,
    hint,
    href,
    onClick,
    tone = 'default',
    className = '',
}: StatCardProps) {
    const isHero = tone === 'hero';
    const interactive = Boolean(href || onClick);

    const content = (
        <>
            <div className="flex items-center justify-between gap-2">
                <div
                    className={
                        isHero
                            ? 'w-9 h-9 rounded-[11px] bg-white/12 text-[#ACBD5E] inline-flex items-center justify-center shrink-0'
                            : 'w-9 h-9 rounded-[11px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0'
                    }
                >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {icon}
                    </span>
                </div>
                {badge}
            </div>

            <div>
                <p
                    className={
                        isHero
                            ? 'font-label text-[11px] uppercase tracking-[0.05em] text-[#ACBD5E]'
                            : 'font-label text-[11px] uppercase tracking-[0.04em] text-[#355240]'
                    }
                >
                    {label}
                </p>
                <p
                    className={
                        isHero
                            ? 'font-mono text-[24px] sm:text-[26px] font-bold text-[#FAF8F3] tabular-nums mt-0.5'
                            : 'font-mono text-[21px] sm:text-[22px] font-bold text-[#1F3D2B] tabular-nums mt-0.5'
                    }
                >
                    {value}
                </p>
            </div>

            {hint && (
                <div className="flex items-center justify-between gap-2">
                    <span
                        className={
                            isHero
                                ? 'font-body text-[12.5px] text-[#E8DCC4]/90 truncate'
                                : 'font-body text-[12.5px] text-[#355240] truncate'
                        }
                    >
                        {hint}
                    </span>
                    {interactive && (
                        <span
                            className={`material-symbols-outlined text-[16px] shrink-0 ${
                                isHero ? 'text-[#ACBD5E]' : 'text-[#4A551F]'
                            }`}
                            aria-hidden="true"
                        >
                            arrow_forward
                        </span>
                    )}
                </div>
            )}
        </>
    );

    const baseClass = `rounded-[20px] p-4 sm:p-5 flex flex-col justify-between gap-2.5 text-left transition-colors ${CARD_TONE_CLASSES[tone]} ${
        interactive ? 'hover:border-[#4A551F]/45' : ''
    } ${className}`;

    if (href) {
        return (
            <Link href={href} className={baseClass}>
                {content}
            </Link>
        );
    }

    if (onClick) {
        return (
            <button type="button" onClick={onClick} className={baseClass}>
                {content}
            </button>
        );
    }

    return <div className={baseClass}>{content}</div>;
}
