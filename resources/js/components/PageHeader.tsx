import type { ReactNode } from 'react';

interface PageHeaderProps {
    icon: string;
    title: string;
    accent?: string;
    subtitle?: string;
    badge?: ReactNode;
    actions?: ReactNode;
}

export function PageHeader({ icon, title, accent, subtitle, badge, actions }: PageHeaderProps) {
    return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-[14px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        {icon}
                    </span>
                </div>
                <div className="min-w-0">
                    <h1 className="font-display text-[26px] sm:text-[32px] font-bold text-[#1F3D2B] leading-tight">
                        {title}
                        {accent && (
                            <>
                                {' '}
                                <span className="text-[#4A551F]">{accent}</span>
                            </>
                        )}
                    </h1>
                    {subtitle && (
                        <p className="font-body text-[13.5px] text-[#355240] mt-0.5 truncate sm:whitespace-normal">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>

            {(badge || actions) && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {badge}
                    {actions}
                </div>
            )}
        </div>
    );
}
