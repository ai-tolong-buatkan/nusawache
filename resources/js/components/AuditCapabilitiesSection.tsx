import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useInViewReveal } from '../hooks/useScrollMotion';

type ModuleCode = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F8';

interface CapabilityCardMeta {
    code: ModuleCode;
    titleKey: string;
    descKey: string;
    badgeKey: string;
    badgeFallback: string;
}

const CAPABILITY_CARDS: readonly CapabilityCardMeta[] = [
    {
        code: 'F1',
        titleKey: 'landing.f1Title',
        descKey: 'landing.f1Desc',
        badgeKey: 'landing.f1Badge',
        badgeFallback: '3 marketplace + e-Bupot',
    },
    {
        code: 'F2',
        titleKey: 'landing.f2Title',
        descKey: 'landing.f2Desc',
        badgeKey: 'landing.f2Badge',
        badgeFallback: 'Ambang selisih > Rp 500',
    },
    {
        code: 'F3',
        titleKey: 'landing.f3Title',
        descKey: 'landing.f3Desc',
        badgeKey: 'landing.f3Badge',
        badgeFallback: 'Batas omzet Rp 500 juta',
    },
    {
        code: 'F4',
        titleKey: 'landing.f4Title',
        descKey: 'landing.f4Desc',
        badgeKey: 'landing.f4Badge',
        badgeFallback: 'Margin bersih < 0%',
    },
    {
        code: 'F5',
        titleKey: 'landing.f5Title',
        descKey: 'landing.f5Desc',
        badgeKey: 'landing.f5Badge',
        badgeFallback: '6 alat hitung Rust',
    },
    {
        code: 'F8',
        titleKey: 'landing.f8Title',
        descKey: 'landing.f8Desc',
        badgeKey: 'landing.f8Badge',
        badgeFallback: 'Hash SHA-256 permanen',
    },
] as const;

interface PlatformBadge {
    id: string;
    label: string;
    bg: string;
    icon: ReactNode;
}

// Solid 30x30 brand/format/courier marks arranged in an overlapping avatar fan-out stack.
const PLATFORM_BADGES: readonly PlatformBadge[] = [
    {
        id: 'shopee',
        label: 'Shopee',
        bg: 'bg-[#EE4D2D]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" className="block" aria-hidden="true">
                <path
                    fill="#FFFFFF"
                    d="M15.9414 17.9633c.229-1.879-.981-3.077-4.1758-4.0969-1.548-.528-2.277-1.22-2.26-2.1719.065-1.056 1.048-1.825 2.352-1.85a5.2898 5.2898 0 0 1 2.8838.89c.116.072.197.06.263-.039.09-.145.315-.494.39-.62.051-.081.061-.187-.068-.281-.185-.1369-.704-.4149-.983-.5319a6.4697 6.4697 0 0 0-2.5118-.514c-1.909.008-3.4129 1.215-3.5389 2.826-.082 1.1629.494 2.1078 1.73 2.8278.262.152 1.6799.716 2.2438.892 1.774.552 2.695 1.5419 2.478 2.6969-.197 1.047-1.299 1.7239-2.818 1.7439-1.2039-.046-2.2878-.537-3.1278-1.19l-.141-.11c-.104-.08-.218-.075-.287.03-.05.077-.376.547-.458.67-.077.108-.035.168.045.234.35.293.817.613 1.134.775a6.7097 6.7097 0 0 0 2.8289.727 4.9048 4.9048 0 0 0 2.0759-.354c1.095-.465 1.8029-1.394 1.9449-2.554zM11.9986 1.4009c-2.068 0-3.7539 1.95-3.8329 4.3899h7.6657c-.08-2.44-1.765-4.3899-3.8328-4.3899zm7.8516 22.5981-.08.001-15.7843-.002c-1.074-.04-1.863-.91-1.971-1.991l-.01-.195L1.298 6.2858a.459.459 0 0 1 .45-.494h4.9748C6.8448 2.568 9.1607 0 11.9996 0c2.8388 0 5.1537 2.5689 5.2757 5.7898h4.9678a.459.459 0 0 1 .458.483l-.773 15.5883-.007.131c-.094 1.094-.979 1.9769-2.0709 2.0059z"
                />
            </svg>
        ),
    },
    {
        id: 'tokopedia',
        label: 'Tokopedia',
        bg: 'bg-[#42B549]',
        icon: (
            <svg width="18" height="18" viewBox="276 212 472 544" className="block" aria-hidden="true">
                <path
                    fill="#FFFFFF"
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M620.4 326.4c-5.6-56.4-51.8-100.3-108-100.3-56.1 0-102.3 43.5-108.7 99.6l29.1 2.3c5.2-40.5 38.6-71.8 79.4-71.8 40.8 0 74.6 31.8 78.9 72.8l29.3-2.6zm94.3-6.5c-32 0-63.9-1.7-95.8 1.1l-29.1 2.6c-25.9 2.3-54.3 8.9-77.6 20.9-24.8-12.9-50.2-19.8-77.9-22l-29.1-2.3c-32-2.6-63.8-.4-95.8-.4h-17.5v418.3h294.4c80.4 0 146.1-67.7 146.1-150.5V319.9h-17.7zM331.4 496.1c0-48.6 38.3-88.1 85.5-88.1s85.5 39.4 85.5 88.1c0 48.6-38.3 88.1-85.5 88.1-47.3 0-85.5-39.5-85.5-88.1zM512 632.9c-12.7-13.9-25.4-27.7-38.1-41.5 8-14.2 23.1-21.3 38.1-21.2 15 0 30.1 7 38.1 21.2-12.7 13.8-25.4 27.6-38.1 41.5zm95.1-48.7c-47.2 0-85.5-39.4-85.5-88.1 0-48.6 38.3-88.1 85.5-88.1s85.5 39.4 85.5 88.1c0 48.6-38.3 88.1-85.5 88.1zM427.6 441.4c30.5 0 55.2 25.5 55.2 56.8 0 31.4-24.7 56.9-55.2 56.9-30.5 0-55.2-25.5-55.2-56.9 0-10.5 2.8-20.3 7.6-28.7 3.9 10 13.5 17.1 24.7 17.1 14.7 0 26.6-12.2 26.6-27.4 0-6.8-2.4-13-6.4-17.8h2.7zm168.8 0c30.5 0 55.2 25.5 55.2 56.8 0 31.4-24.7 56.9-55.2 56.9-30.5 0-55.2-25.5-55.2-56.9 0-10.5 2.7-20.3 7.5-28.7 4 10 13.5 17.1 24.7 17.1 14.7 0 26.6-12.2 26.6-27.4 0-6.8-2.4-13-6.4-17.8h2.8z"
                />
            </svg>
        ),
    },
    {
        id: 'tiktok',
        label: 'TikTok Shop',
        bg: 'bg-[#111827]',
        icon: (
            <svg width="15" height="15" viewBox="0 0 24 24" className="block" aria-hidden="true">
                <path
                    fill="#FFFFFF"
                    d="M12.525.02c1.31-.02 2.61-.01 3.91-.02c.08 1.53.63 3.09 1.75 4.17c1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97c-.57-.26-1.1-.59-1.62-.93c-.01 2.92.01 5.84-.02 8.75c-.08 1.4-.54 2.79-1.35 3.94c-1.31 1.92-3.58 3.17-5.91 3.21c-1.43.08-2.86-.31-4.08-1.03c-2.02-1.19-3.44-3.37-3.65-5.71c-.02-.5-.03-1-.01-1.49c.18-1.9 1.12-3.72 2.58-4.96c1.66-1.44 3.98-2.13 6.15-1.72c.02 1.48-.04 2.96-.04 4.44c-.99-.32-2.15-.23-3.02.37c-.63.41-1.11 1.04-1.36 1.75c-.21.51-.15 1.07-.14 1.61c.24 1.64 1.82 3.02 3.5 2.87c1.12-.01 2.19-.66 2.77-1.61c.19-.33.4-.67.41-1.06c.1-1.79.06-3.57.07-5.36c.01-4.03-.01-8.05.02-12.07"
                />
            </svg>
        ),
    },
    {
        id: 'ebupot',
        label: 'e-Bupot PPh 22',
        bg: 'bg-[#1F3D2B]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <path
                    d="M5 4.2A2.2 2.2 0 0 1 7.2 2h7l5.8 5.8V19.8A2.2 2.2 0 0 1 17.8 22H7.2A2.2 2.2 0 0 1 5 19.8V4.2Z"
                    fill="#FFFFFF"
                />
                <path d="M14 2v5.2a.8.8 0 0 0 .8.8H20" fill="#D5DEC8" />
                <path d="M8.5 11.5h7M8.5 14.8h4.2" stroke="#1F3D2B" strokeWidth="1.9" strokeLinecap="round" />
                <circle cx="15.8" cy="16.3" r="3" fill="#ACBD5E" />
                <path
                    d="m14.6 16.3.9.9 1.6-1.8"
                    stroke="#13261B"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        ),
    },
    {
        id: 'xlsx',
        label: 'Excel XLSX',
        bg: 'bg-[#1D6F42]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <path
                    d="M5.5 3.5h8.7L19 8.3v12.2a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20.5v-15.5A1.5 1.5 0 0 1 5.5 3.5Z"
                    fill="#FFFFFF"
                />
                <path d="M14 3.5v4a.8.8 0 0 0 .8.8H19" fill="#B6E2C8" />
                <path d="m8.2 11.4 6.2 6.8m0-6.8-6.2 6.8" stroke="#1D6F42" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
        ),
    },
    {
        id: 'csv',
        label: 'File CSV',
        bg: 'bg-[#334155]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" fill="#FFFFFF" />
                <path d="M3.5 9.2h17" stroke="#334155" strokeWidth="1.8" />
                <path d="M9.5 9.2v10.3M14.5 9.2v10.3M3.5 14.2h17" stroke="#94A3B8" strokeWidth="1.4" />
                <rect x="3.5" y="4.5" width="17" height="4.7" rx="2" fill="#CBD5E1" />
            </svg>
        ),
    },
    {
        id: 'biteship',
        label: 'Biteship',
        bg: 'bg-[#0B65F3]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <path
                    d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2L12 3Z"
                    stroke="#FFFFFF"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                />
                <path
                    d="M4.8 7.5 12 11.6l7.2-4.1M12 11.6V21"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                />
                <path d="M8.3 5.2 15.6 9.4" stroke="#BFDBFE" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
        ),
    },
    {
        id: 'rajaongkir',
        label: 'RajaOngkir',
        bg: 'bg-[#D97706]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <path
                    d="M12 3.2a5.5 5.5 0 0 0-5.5 5.5c0 4 5.5 10 5.5 10s5.5-6 5.5-10A5.5 5.5 0 0 0 12 3.2Z"
                    fill="#FFFFFF"
                />
                <circle cx="12" cy="8.7" r="2.2" fill="#D97706" />
                <path d="M6.5 20.5h11" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
            </svg>
        ),
    },
    {
        id: 'binderbyte',
        label: 'BinderByte',
        bg: 'bg-[#0F766E]',
        icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="block" aria-hidden="true">
                <path
                    d="M5 7.5V6a1.5 1.5 0 0 1 1.5-1.5H8m8 0h1.5A1.5 1.5 0 0 1 19 6v1.5M5 16.5V18a1.5 1.5 0 0 0 1.5 1.5H8m8 0h1.5A1.5 1.5 0 0 0 19 18v-1.5"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                />
                <path
                    d="M8.5 8.5v7M11.3 8.5v7M14.2 8.5v4m2.3-4v4"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                />
                <circle cx="16.2" cy="15.8" r="2.2" fill="#99F6E4" />
            </svg>
        ),
    },
] as const;

function MarketplaceBrandRow({ visible }: { visible: boolean }) {
    return (
        <div
            data-fan={visible ? 'open' : 'stack'}
            className="nw-avatar-fan"
            role="img"
            aria-label="Shopee, Tokopedia, TikTok Shop, e-Bupot PPh 22, Excel XLSX, File CSV, Biteship, RajaOngkir, dan BinderByte"
        >
            {PLATFORM_BADGES.map((brand, idx) => (
                <span
                    key={brand.id}
                    title={brand.label}
                    style={{ '--fan-i': idx } as CSSProperties}
                    className={`nw-fan-item flex h-[22px] w-[22px] sm:h-[30px] sm:w-[30px] items-center justify-center rounded-[6px] sm:rounded-[8px] ring-[1.5px] sm:ring-2 ring-white ${brand.bg}`}
                >
                    {brand.icon}
                    <span className="nw-fan-tip" aria-hidden="true">
                        {brand.label}
                    </span>
                </span>
            ))}
        </div>
    );
}

function CardCoreIcon({ code }: { code: ModuleCode }) {
    switch (code) {
        case 'F1':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M14 2.5H7.2A2.2 2.2 0 0 0 5 4.7v14.6a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2V7.5L14 2.5Z"
                        stroke="#FAF8F3"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                    />
                    <path d="M14 2.5v5h5" stroke="#FAF8F3" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M8.5 13h7M8.5 16.5h4.5" stroke="#C2D275" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
            );
        case 'F2':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="3" y="5" width="13" height="10" rx="2" stroke="#FAF8F3" strokeWidth="1.8" />
                    <circle cx="9.5" cy="10" r="2" stroke="#C2D275" strokeWidth="1.7" />
                    <circle cx="16.5" cy="15.5" r="3.6" fill="#1F3D2B" stroke="#FAF8F3" strokeWidth="1.7" />
                    <path d="M19.3 18.3 21.4 20.4" stroke="#C2D275" strokeWidth="2" strokeLinecap="round" />
                </svg>
            );
        case 'F3':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="4.5" y="3" width="15" height="18" rx="2.2" stroke="#FAF8F3" strokeWidth="1.8" />
                    <rect x="7.5" y="6.2" width="9" height="3.5" rx="0.9" stroke="#C2D275" strokeWidth="1.6" />
                    <path
                        d="M8 13h2m3.8 0H16M8 16.6h2m3.8 0H16"
                        stroke="#FAF8F3"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                    />
                </svg>
            );
        case 'F4':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M4 19h16" stroke="#FAF8F3" strokeWidth="1.8" strokeLinecap="round" />
                    <path
                        d="m5 8 5.2 5.2 3.5-3.2L19 15.2"
                        stroke="#C2D275"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M15.4 15.2H19v-3.6"
                        stroke="#C2D275"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            );
        case 'F5':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="6" cy="7" r="2.2" stroke="#FAF8F3" strokeWidth="1.8" />
                    <circle cx="18" cy="7" r="2.2" stroke="#C2D275" strokeWidth="1.8" />
                    <circle cx="12" cy="17.5" r="2.3" stroke="#FAF8F3" strokeWidth="1.8" />
                    <path
                        d="M8.2 7h7.6M7.4 8.9l3.3 6.5m5.9-6.5-3.3 6.5"
                        stroke="#FAF8F3"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                    />
                </svg>
            );
        case 'F8':
            return (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M12 2.8 4.8 5.9v5.4c0 4.6 3 8.8 7.2 10 4.2-1.2 7.2-5.4 7.2-10V5.9L12 2.8Z"
                        stroke="#FAF8F3"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9 11.8h6M10.4 9.5v4.6m3.2-4.6v4.6"
                        stroke="#C2D275"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                    />
                </svg>
            );
    }
}

function MicroBadgeIcon({ code }: { code: ModuleCode }) {
    switch (code) {
        case 'F1':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="M12 4v11m0-11-4 4m4-4 4 4M5 19h14"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            );
        case 'F2':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
                    <path
                        d="m8.5 12.5 2.4 2.4 4.6-4.8"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            );
        case 'F3':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="5" y="4" width="14" height="16" rx="2" stroke="currentColor" strokeWidth="1.9" />
                    <path d="M9 9h6M9 13h6M9 17h4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                </svg>
            );
        case 'F4':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                        d="m3.5 7 5.5 5.5 4-4L20.5 16"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M16 16h4.5v-4.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            );
        case 'F5':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M5 7h14M5 12h10M5 17h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
            );
        case 'F8':
            return (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="5.5" y="10.5" width="13" height="10" rx="2.2" stroke="currentColor" strokeWidth="1.9" />
                    <path
                        d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                    />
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
            <article className="h-full flex flex-col rounded-[14px] sm:rounded-[16px] bg-white border border-[#1F3D2B]/16 p-3.5 sm:p-7 transition-colors duration-200 hover:border-[#1F3D2B]/38">
                {/* Top row: solid forest icon circle (+ real marketplace icons on F1) */}
                <div
                    className={`flex min-w-0 ${
                        item.code === 'F1'
                            ? 'flex-col items-center gap-2 sm:flex-row sm:items-center sm:gap-3'
                            : 'items-center justify-center sm:justify-start gap-3'
                    }`}
                >
                    <div className="w-9 h-9 sm:w-[48px] sm:h-[48px] shrink-0 rounded-full bg-[#1F3D2B] border border-[#13261B] flex items-center justify-center [&>svg]:w-[18px] [&>svg]:h-[18px] sm:[&>svg]:w-[22px] sm:[&>svg]:h-[22px]">
                        <CardCoreIcon code={item.code} />
                    </div>

                    {item.code === 'F1' && <MarketplaceBrandRow visible={visible} />}
                </div>

                <div className="mt-3 sm:mt-5 flex flex-col gap-1.5 sm:gap-2.5">
                    <h3 className="font-display text-[14.5px] sm:text-[21px] font-semibold tracking-[-0.015em] leading-[1.28] sm:leading-[1.3] text-[#1F3D2B]">
                        {t(item.titleKey)}
                    </h3>
                    <p className="font-body text-[12px] sm:text-[15px] leading-[1.45] sm:leading-[1.6] text-[#355240]">
                        {t(item.descKey)}
                    </p>
                </div>

                <div className="mt-auto pt-3 sm:pt-5 flex flex-col">
                    <div className="border-t border-[#1F3D2B]/12 mb-2.5 sm:mb-4" />
                    <span className="self-stretch sm:self-center min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-[7px] sm:rounded-[8px] bg-[#FAF8F3] border border-[#1F3D2B]/14 px-2 sm:px-3 py-1 sm:py-1.5 font-label text-[10.5px] sm:text-[12px] font-semibold text-[#1F3D2B] leading-[1.25] text-center">
                        <span className="shrink-0 text-[#4A551F] [&>svg]:w-[11px] [&>svg]:h-[11px] sm:[&>svg]:w-[13px] sm:[&>svg]:h-[13px]">
                            <MicroBadgeIcon code={item.code} />
                        </span>
                        <span className="min-w-0">{t(item.badgeKey, { defaultValue: item.badgeFallback })}</span>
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
            className="bg-[#FAF8F3] pt-8 pb-[56px] sm:py-[92px] scroll-mt-20 border-b border-[#1F3D2B]/12"
        >
            <div className="credix-container flex flex-col gap-7 sm:gap-[48px]">
                <div className="flex flex-col items-center text-center gap-2 sm:gap-[10px]">
                    <span className="font-label text-[12px] sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                        {t('landing.featuresEyebrow', { defaultValue: 'Fitur Inti' })}
                    </span>

                    <h2 className="font-display text-[26px] sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.02em] leading-[1.2] text-[#1F3D2B] max-w-[780px]">
                        {t('landing.featuresTitle', {
                            defaultValue: 'Audit Pencairan yang Jelas & Terkendali',
                        })}
                    </h2>

                    <p className="font-body text-[14px] sm:text-[16px] leading-[1.55] tracking-[0.01em] sm:tracking-[0.02em] text-[#1F3D2B]/80 max-w-[600px]">
                        {t('landing.featuresDesc', {
                            defaultValue:
                                'Enam modul utama di backend Rust menghitung ulang setiap selisih, pajak, dan margin sebelum Anda menyetujui.',
                        })}
                    </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 lg:gap-6 items-stretch">
                    {CAPABILITY_CARDS.map((item, idx) => (
                        <CapabilityCardItem key={item.code} item={item} delayMs={(idx % 3) * 60} />
                    ))}
                </div>
            </div>
        </section>
    );
}
