import { useTranslation } from 'react-i18next';

interface NusawacheLogoProps {
    variant?: 'on-dark' | 'adaptive';
}

export function NusawacheLogo({ variant = 'adaptive' }: NusawacheLogoProps) {
    const { t } = useTranslation();
    const tagline = t('splash.tagline');

    if (variant === 'on-dark') {
        return (
            <div className="flex items-center gap-2.5 shrink-0">
                <img
                    src="/images/brand/nusawache-icon-256.png"
                    alt=""
                    width={36}
                    height={36}
                    aria-hidden="true"
                    data-nw-brand="true"
                    className="w-9 h-9 rounded-[10px] object-contain shrink-0 ring-1 ring-[#ACBD5E]/40"
                />
                <div className="flex flex-col justify-center gap-[3px] min-w-0">
                    <span
                        dir="ltr"
                        className="font-display text-[18px] font-extrabold tracking-[0.04em] uppercase text-brand-alabaster leading-none"
                    >
                        Nusa<span className="text-[#ACBD5E]">wache</span>
                    </span>
                    <span className="font-body text-[9.5px] sm:text-[10px] font-medium tracking-[0.04em] text-[#E8DCC4]/90 leading-none whitespace-nowrap">
                        {tagline}
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2.5 shrink-0">
            <img
                src="/images/brand/nusawache-icon-256.png"
                alt=""
                width={36}
                height={36}
                aria-hidden="true"
                data-nw-brand="true"
                className="w-9 h-9 rounded-[10px] object-contain shrink-0"
            />
            <div className="flex flex-col justify-center gap-[3px] min-w-0">
                <span
                    dir="ltr"
                    className="font-display text-[18px] font-extrabold tracking-[0.04em] uppercase text-[#1F3D2B] leading-none"
                >
                    Nusa<span className="text-[#4A551F]">wache</span>
                </span>
                <span className="font-body text-[9.5px] sm:text-[10px] font-medium tracking-[0.04em] text-[#355240] leading-none whitespace-nowrap">
                    {tagline}
                </span>
            </div>
        </div>
    );
}
