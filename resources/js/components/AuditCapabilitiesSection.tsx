import { useTranslation } from 'react-i18next';

import { useInViewReveal } from '../hooks/useScrollMotion';

interface CapabilityCardMeta {
    code: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F8';
    tagKey: string;
    tagFallback: string;
    titleKey: string;
    descKey: string;
    badgeKey: string;
    badgeFallback: string;
    tagClass: string;
    haloClass: string;
    coreClass: string;
    chipClass: string;
}

const CAPABILITY_CARDS: readonly CapabilityCardMeta[] = [
    {
        code: 'F1',
        tagKey: 'landing.f1Tag',
        tagFallback: 'DATA',
        titleKey: 'landing.f1Title',
        descKey: 'landing.f1Desc',
        badgeKey: 'landing.f1Badge',
        badgeFallback: '4 Marketplace Terhubung',
        tagClass: 'bg-[#EAF3EC] text-[#1A563A] border-[#C6DEC9]',
        haloClass: 'from-[#ACBD5E]/28 via-[#1E5C50]/12 to-[#E8DCC4]/45',
        coreClass: 'from-[#1F3D2B] to-[#2C6146] text-[#FAF8F3]',
        chipClass: 'bg-[#EAF3EC]/85 text-[#1A563A] border-[#CBE0CE]',
    },
    {
        code: 'F2',
        tagKey: 'landing.f2Tag',
        tagFallback: 'AUDIT',
        titleKey: 'landing.f2Title',
        descKey: 'landing.f2Desc',
        badgeKey: 'landing.f2Badge',
        badgeFallback: 'Akurasi 99.9% • Real-time',
        tagClass: 'bg-[#EFF3DE] text-[#3F4D16] border-[#D3DEAE]',
        haloClass: 'from-[#ACBD5E]/34 via-[#E8DCC4]/42 to-[#1F3D2B]/10',
        coreClass: 'from-[#285038] to-[#3B6B46] text-[#FAF8F3]',
        chipClass: 'bg-[#EFF3DE]/85 text-[#3F4D16] border-[#D6E0B5]',
    },
    {
        code: 'F3',
        tagKey: 'landing.f3Tag',
        tagFallback: 'PAJAK',
        titleKey: 'landing.f3Title',
        descKey: 'landing.f3Desc',
        badgeKey: 'landing.f3Badge',
        badgeFallback: 'Sesuai Regulasi PMK 37/2025',
        tagClass: 'bg-[#FBF1DA] text-[#6E4910] border-[#E8D29B]',
        haloClass: 'from-[#D9B15E]/30 via-[#E8DCC4]/50 to-[#ACBD5E]/18',
        coreClass: 'from-[#1E4432] to-[#335C3E] text-[#FAF8F3]',
        chipClass: 'bg-[#FBF1DA]/85 text-[#6E4910] border-[#E8D4A2]',
    },
    {
        code: 'F4',
        tagKey: 'landing.f4Tag',
        tagFallback: 'MARGIN',
        titleKey: 'landing.f4Title',
        descKey: 'landing.f4Desc',
        badgeKey: 'landing.f4Badge',
        badgeFallback: 'Deteksi Margin Tipis',
        tagClass: 'bg-[#F9ECEA] text-[#7D2620] border-[#EAC8C3]',
        haloClass: 'from-[#D47A6A]/22 via-[#E8DCC4]/45 to-[#D9B15E]/18',
        coreClass: 'from-[#254534] to-[#4A5E35] text-[#FAF8F3]',
        chipClass: 'bg-[#F9ECEA]/85 text-[#7D2620] border-[#EBCBC6]',
    },
    {
        code: 'F5',
        tagKey: 'landing.f5Tag',
        tagFallback: 'AI AUDIT',
        titleKey: 'landing.f5Title',
        descKey: 'landing.f5Desc',
        badgeKey: 'landing.f5Badge',
        badgeFallback: 'Didukung AI Forensik',
        tagClass: 'bg-[#E6F2F0] text-[#155249] border-[#C1DDD8]',
        haloClass: 'from-[#1E5C50]/24 via-[#ACBD5E]/28 to-[#E8DCC4]/38',
        coreClass: 'from-[#13261B] to-[#1E5C50] text-[#FAF8F3]',
        chipClass: 'bg-[#E6F2F0]/85 text-[#155249] border-[#C4E0DB]',
    },
    {
        code: 'F8',
        tagKey: 'landing.f8Tag',
        tagFallback: 'KEAMANAN',
        titleKey: 'landing.f8Title',
        descKey: 'landing.f8Desc',
        badgeKey: 'landing.f8Badge',
        badgeFallback: 'Hash SHA-256 Terverifikasi',
        tagClass: 'bg-[#E9EFEA] text-[#173A26] border-[#C6D5CA]',
        haloClass: 'from-[#1F3D2B]/18 via-[#ACBD5E]/22 to-[#D9B15E]/20',
        coreClass: 'from-[#0F2916] to-[#234F37] text-[#FAF8F3]',
        chipClass: 'bg-[#E9EFEA]/85 text-[#173A26] border-[#C8D6CB]',
    },
] as const;

function MarketplaceMiniStack() {
    return (
        <div className="flex items-center -space-x-1.5" aria-hidden="true">
            <span
                title="Shopee"
                className="w-[24px] h-[24px] rounded-full bg-[#EE4D2D] border-2 border-white shadow-sm flex items-center justify-center text-[10px] font-bold text-white"
            >
                S
            </span>
            <span
                title="Tokopedia"
                className="w-[24px] h-[24px] rounded-full bg-[#03AC0E] border-2 border-white shadow-sm flex items-center justify-center text-[10px] font-bold text-white"
            >
                T
            </span>
            <span
                title="TikTok Shop"
                className="w-[24px] h-[24px] rounded-full bg-[#111827] border-2 border-white shadow-sm flex items-center justify-center text-white"
            >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.26 8.26 0 0 0 4.78 1.52V6.89a4.85 4.85 0 0 1-1.02-.2Z" />
                </svg>
            </span>
        </div>
    );
}

function CardCoreIcon({ code }: { code: CapabilityCardMeta['code'] }) {
    switch (code) {
        case 'F1':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M14 2.5H7.2A2.2 2.2 0 0 0 5 4.7v14.6a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2V7.5L14 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                    />
                    <path d="M14 2.5v5h5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path
                        d="M8.5 13h7M8.5 16.5h4.5"
                        stroke="#C8D978"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    />
                </svg>
            );
        case 'F2':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect
                        x="3"
                        y="5"
                        width="13"
                        height="10"
                        rx="2"
                        stroke="currentColor"
                        strokeWidth="1.8"
                    />
                    <circle cx="9.5" cy="10" r="2" stroke="#C8D978" strokeWidth="1.7" />
                    <circle
                        cx="16.5"
                        cy="15.5"
                        r="3.8"
                        fill="#1F3D2B"
                        stroke="#FAF8F3"
                        strokeWidth="1.7"
                    />
                    <path d="M19.4 18.4 21.5 20.5" stroke="#C8D978" strokeWidth="2" strokeLinecap="round" />
                </svg>
            );
        case 'F3':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect
                        x="4.5"
                        y="3"
                        width="15"
                        height="18"
                        rx="2.4"
                        stroke="currentColor"
                        strokeWidth="1.8"
                    />
                    <rect x="7.5" y="6.2" width="9" height="3.6" rx="1" stroke="#E8C772" strokeWidth="1.6" />
                    <path
                        d="M8 13h2m3.8 0H16M8 16.6h2m3.8 0H16"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    />
                </svg>
            );
        case 'F4':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M4 19h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    <path
                        d="m5 8 5.2 5.2 3.5-3.2L19 15.2"
                        stroke="#F4C5BA"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M15.4 15.2H19v-3.6"
                        stroke="#F4C5BA"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            );
        case 'F5':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="6" cy="7" r="2.2" stroke="currentColor" strokeWidth="1.8" />
                    <circle cx="18" cy="7" r="2.2" stroke="#C8D978" strokeWidth="1.8" />
                    <circle cx="12" cy="17.5" r="2.4" stroke="currentColor" strokeWidth="1.8" />
                    <path
                        d="M8.2 7h7.6M7.4 8.9l3.3 6.5m5.9-6.5-3.3 6.5"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                    />
                </svg>
            );
        case 'F8':
            return (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M12 2.8 4.8 5.9v5.4c0 4.6 3 8.8 7.2 10 4.2-1.2 7.2-5.4 7.2-10V5.9L12 2.8Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9 11.8h6M10.4 9.5v4.6m3.2-4.6v4.6"
                        stroke="#C8D978"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                    />
                </svg>
            );
    }
}

function CardRimBadge({ code }: { code: CapabilityCardMeta['code'] }) {
    switch (code) {
        case 'F1':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-white border border-[#C6DEC9] shadow-sm flex items-center justify-center text-[#1A563A]"
                    aria-hidden="true"
                >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                        <path
                            d="M12 4v11m0-11-4 4m4-4 4 4M5 19h14"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </span>
            );
        case 'F2':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-[#E1F0ED] border border-[#1E5C50]/35 shadow-sm flex items-center justify-center text-[#1E5C50]"
                    aria-hidden="true"
                >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                        <path
                            d="m5 12.5 4.2 4.2L19 7"
                            stroke="currentColor"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </span>
            );
        case 'F3':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-[#FBF1DA] border border-[#D4A948]/55 shadow-sm flex items-center justify-center text-[#855718]"
                    aria-hidden="true"
                >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                        <path
                            d="m12 3 2.1 2.1 3-.2.4 3 2.5 1.8-1.4 2.7 1.4 2.7-2.5 1.8-.4 3-3-.2L12 21l-2.1-2.1-3 .2-.4-3L4 14.3l1.4-2.7L4 8.9l2.5-1.8.4-3 3 .2L12 3Z"
                            fill="currentColor"
                            fillOpacity="0.18"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinejoin="round"
                        />
                    </svg>
                </span>
            );
        case 'F4':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-[#F9ECEA] border border-[#9B2C26]/40 shadow-sm flex items-center justify-center text-[#9B2C26]"
                    aria-hidden="true"
                >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                        <path
                            d="M12 4.5 3.5 19.5h17L12 4.5Z"
                            fill="currentColor"
                            fillOpacity="0.14"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinejoin="round"
                        />
                        <path d="M12 10v4m0 2.6h.01" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                    </svg>
                </span>
            );
        case 'F5':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-[#EDF1DC] border border-[#7E9232]/50 shadow-sm flex items-center justify-center text-[#4A551F]"
                    aria-hidden="true"
                >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                        <path d="m12 2.5 1.85 6.15L20 10.5l-6.15 1.85L12 18.5l-1.85-6.15L4 10.5l6.15-1.85L12 2.5Z" />
                    </svg>
                </span>
            );
        case 'F8':
            return (
                <span
                    className="absolute -bottom-0.5 -end-0.5 w-[22px] h-[22px] rounded-full bg-[#FBF1DA] border border-[#855718]/40 shadow-sm flex items-center justify-center text-[#1F3D2B]"
                    aria-hidden="true"
                >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
                        <rect x="6" y="11" width="12" height="9" rx="2" stroke="currentColor" strokeWidth="2.1" />
                        <path d="M8.5 11V8.2a3.5 3.5 0 0 1 7 0V11" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                    </svg>
                </span>
            );
    }
}

function MicroBadgeIcon({ code }: { code: CapabilityCardMeta['code'] }) {
    switch (code) {
        case 'F1':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M13 2 4.5 13h6L9.8 22 19.5 10.5h-6L13 2Z" />
                </svg>
            );
        case 'F2':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
                    <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.9" />
                    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
                </svg>
            );
        case 'F3':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M9 4.5h6M9.5 3h5a1 1 0 0 1 1 1v1.5h-7V4a1 1 0 0 1 1-1Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    />
                    <rect x="5" y="5.5" width="14" height="15.5" rx="2" stroke="currentColor" strokeWidth="1.8" />
                    <path d="m8.8 13.5 2.2 2.2 4.2-4.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            );
        case 'F4':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="m3.5 7 5.5 5.5 4-4L20.5 16"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path d="M16 16h4.5v-4.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            );
        case 'F5':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="m12 2.5 1.85 6.15L20 10.5l-6.15 1.85L12 18.5l-1.85-6.15L4 10.5l6.15-1.85L12 2.5Z" />
                </svg>
            );
        case 'F8':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="5.5" y="10.5" width="13" height="10" rx="2.2" stroke="currentColor" strokeWidth="2" />
                    <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
            );
    }
}

function CapabilityCardItem({ item, delayMs }: { item: CapabilityCardMeta; delayMs: number }) {
    const { t } = useTranslation();
    const { ref, visible } = useInViewReveal<HTMLDivElement>();

    return (
        <div
            ref={ref}
            data-visible={visible ? 'true' : 'false'}
            style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
            className="kc-reveal kc-reveal-up h-full"
        >
            <article className="nw-audit-card group relative h-full flex flex-col rounded-2xl bg-white/92 border border-[#D8E2D8] p-6 sm:p-7 transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#2D6A4F]/65">
                {/* Top row: layered circular icon badge + category pill */}
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div
                            className={`relative w-[64px] h-[64px] shrink-0 rounded-full bg-gradient-to-br ${item.haloClass} p-[6px] ring-1 ring-[#D8E2D8]/80 transition-transform duration-300 ease-out group-hover:scale-[1.04]`}
                        >
                            <div className="w-full h-full rounded-full bg-white/85 p-[4px] shadow-[inset_0_1px_2px_rgba(255,255,255,0.9)]">
                                <div
                                    className={`w-full h-full rounded-full bg-gradient-to-br ${item.coreClass} flex items-center justify-center shadow-[0_6px_14px_rgba(15,41,22,0.18)]`}
                                >
                                    <CardCoreIcon code={item.code} />
                                </div>
                            </div>
                            <CardRimBadge code={item.code} />
                        </div>

                        {item.code === 'F1' && <MarketplaceMiniStack />}
                    </div>

                    <span
                        className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 font-label text-[11px] font-bold tracking-[0.06em] uppercase leading-none ${item.tagClass}`}
                    >
                        {t(item.tagKey, { defaultValue: item.tagFallback })}
                    </span>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                    <h3 className="font-display text-[20px] sm:text-[21px] font-semibold tracking-[-0.015em] leading-[1.3] text-[#0F2916]">
                        {t(item.titleKey)}
                    </h3>
                    <p className="font-body text-[14.5px] sm:text-[15px] leading-[1.6] text-[#1F3D2B]/80">
                        {t(item.descKey)}
                    </p>
                </div>

                <div className="mt-auto pt-5">
                    <div className="h-px w-full bg-gradient-to-r from-[#D8E2D8]/85 via-[#D8E2D8]/45 to-transparent mb-4" />
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-label text-[12px] font-semibold leading-[1.25] ${item.chipClass}`}
                    >
                        <span className="shrink-0">
                            <MicroBadgeIcon code={item.code} />
                        </span>
                        <span>{t(item.badgeKey, { defaultValue: item.badgeFallback })}</span>
                    </span>
                </div>
            </article>
        </div>
    );
}

export function AuditCapabilitiesSection() {
    const { t } = useTranslation();

    return (
        <section
            id="fitur"
            className="nw-audit-surface relative py-[76px] sm:py-[92px] scroll-mt-20 border-y border-[#D8E2D8]/65"
        >
            {/* Subtle dot-grid & soft sage-gold radial aura behind header */}
            <div aria-hidden="true" className="nw-audit-dots pointer-events-none absolute inset-0" />
            <div aria-hidden="true" className="nw-audit-glow pointer-events-none absolute inset-x-0 top-0 h-[360px]" />

            <div className="credix-container relative z-10 flex flex-col gap-[44px] sm:gap-[52px]">
                <div className="flex flex-col items-center text-center gap-[14px]">
                    <span className="inline-flex items-center rounded-full bg-white/90 border border-[#D8E2D8] px-4 py-1.5 shadow-[0_2px_10px_rgba(15,41,22,0.05)] font-label text-[12px] sm:text-[12.5px] font-semibold tracking-[0.065em] uppercase text-[#1F3D2B]">
                        {t('landing.featuresEyebrow', { defaultValue: 'FITUR INTI' })}
                    </span>

                    <h2 className="font-display text-[32px] sm:text-[44px] lg:text-[48px] font-bold tracking-[-0.022em] leading-[1.18] text-[#0F2916] max-w-[780px] overflow-visible pb-[0.06em]">
                        {t('landing.featuresTitle', {
                            defaultValue: 'Audit Pencairan yang Jelas & Terkendali',
                        })}
                    </h2>

                    <p className="font-body text-[15.5px] sm:text-[16.5px] leading-[1.6] tracking-[0.01em] text-[#1F3D2B]/80 max-w-[600px]">
                        {t('landing.featuresDesc', {
                            defaultValue:
                                'Sistem forensik finansial cerdas yang mendeteksi setiap anomali, potongan, dan pajak dalam hitungan detik.',
                        })}
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7 items-stretch">
                    {CAPABILITY_CARDS.map((item, idx) => (
                        <CapabilityCardItem key={item.code} item={item} delayMs={(idx % 3) * 70} />
                    ))}
                </div>
            </div>
        </section>
    );
}
