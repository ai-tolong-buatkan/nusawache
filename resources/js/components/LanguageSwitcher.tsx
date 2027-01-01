import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SUPPORTED_LANGUAGES, getLanguageMeta, switchLanguage, type SupportedLocale } from '../i18n';

interface LanguageSwitcherProps {
    variant?: 'nav-solid' | 'nav-overlay' | 'app' | 'footer' | 'mobile';
    onSelect?: () => void;
}

export function LanguageSwitcher({ variant = 'nav-solid', onSelect }: LanguageSwitcherProps) {
    const { i18n, t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [loadingCode, setLoadingCode] = useState<SupportedLocale | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const menuId = useId();

    const current = getLanguageMeta(i18n.resolvedLanguage || i18n.language);

    useEffect(() => {
        if (!open) return;

        const handlePointer = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handlePointer);
        window.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handlePointer);
            window.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    const handlePick = async (code: SupportedLocale) => {
        setLoadingCode(code);
        try {
            await switchLanguage(code);
            setOpen(false);
            onSelect?.();
        } finally {
            setLoadingCode(null);
        }
    };

    if (variant === 'mobile') {
        return (
            <div className="w-full pt-3 border-t border-[#1F3D2B]/14 flex flex-col gap-2.5">
                <span className="font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F] text-center">
                    {t('common.chooseLanguage')}
                </span>
                <div className="grid grid-cols-2 gap-2 w-full">
                    {SUPPORTED_LANGUAGES.map((lang) => {
                        const active = lang.code === current.code;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                disabled={loadingCode !== null}
                                aria-pressed={active}
                                onClick={() => void handlePick(lang.code)}
                                className={
                                    active
                                        ? 'min-h-[40px] px-3 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[12.5px] font-semibold flex items-center justify-between gap-2'
                                        : 'min-h-[40px] px-3 rounded-full bg-[#E8DCC4]/65 border border-[#1F3D2B]/15 text-[#1F3D2B] font-label text-[12.5px] font-medium flex items-center justify-between gap-2 hover:bg-[#E8DCC4]'
                                }
                            >
                                <span className="truncate">{lang.nativeName}</span>
                                <span className="font-mono text-[10.5px] opacity-80 shrink-0">{lang.short}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    }

    const triggerClass =
        variant === 'nav-overlay'
            ? 'h-[38px] px-3 rounded-full bg-white/12 border border-white/25 text-[#FAF8F3] hover:bg-white/20 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]'
            : variant === 'app'
              ? 'h-[32px] sm:h-[36px] px-2 sm:px-3 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/16 text-[#1F3D2B] hover:bg-[#E8DCC4] font-label text-[11px] sm:text-[12px] font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
              : variant === 'footer'
                ? 'h-[38px] px-3.5 rounded-full bg-[#FAF8F3]/75 border border-[#1F3D2B]/20 text-[#1F3D2B] hover:bg-[#FAF8F3] font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                : 'h-[38px] px-3 rounded-full bg-[#E8DCC4]/65 border border-[#1F3D2B]/18 text-[#1F3D2B] hover:bg-[#E8DCC4] font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]';

    const panelPositionClass =
        variant === 'footer'
            ? 'absolute bottom-full mb-2 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:start-0'
            : variant === 'app'
              ? 'fixed top-[68px] left-1/2 -translate-x-1/2 sm:absolute sm:top-full sm:mt-2 sm:left-auto sm:translate-x-0 sm:end-0'
              : 'absolute top-full mt-2 end-0';

    return (
        <div ref={containerRef} className="relative inline-block">
            <button
                type="button"
                aria-label={`${current.short} - ${t('common.chooseLanguage')} (${current.nativeName})`}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((prev) => !prev)}
                className={triggerClass}
            >
                <span
                    className="material-symbols-outlined text-[14px]! sm:text-[16px]!"
                    aria-hidden="true"
                >
                    language
                </span>
                <span className="font-mono tracking-[0.02em]">{current.short}</span>
                <span
                    className={`material-symbols-outlined text-[14px]! sm:text-[16px]! transition-transform duration-200 ${
                        open ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                >
                    expand_more
                </span>
            </button>

            {open && (
                <div
                    id={menuId}
                    role="menu"
                    aria-label={t('common.chooseLanguage')}
                    className={`${panelPositionClass} w-[232px] max-w-[calc(100vw-32px)] rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/18 p-1.5 shadow-[0_14px_34px_rgba(19,38,27,0.18)] z-50 flex flex-col gap-0.5`}
                >
                    {SUPPORTED_LANGUAGES.map((lang) => {
                        const active = lang.code === current.code;
                        const busy = loadingCode === lang.code;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                disabled={loadingCode !== null}
                                onClick={() => void handlePick(lang.code)}
                                className={
                                    active
                                        ? 'w-full px-3 py-2 rounded-[12px] bg-[#1F3D2B] text-[#FAF8F3] flex items-center justify-between gap-2 text-start transition-colors'
                                        : 'w-full px-3 py-2 rounded-[12px] text-[#1F3D2B] hover:bg-[#E8DCC4]/75 flex items-center justify-between gap-2 text-start transition-colors'
                                }
                            >
                                <span className="flex flex-col min-w-0">
                                    <span className="font-label text-[13px] font-semibold leading-[1.2] truncate">
                                        {lang.nativeName}
                                    </span>
                                    <span
                                        className={`font-body text-[11px] leading-[1.2] mt-0.5 ${
                                            active ? 'text-[#E8DCC4]' : 'text-[#3B5343]'
                                        }`}
                                    >
                                        {lang.englishName}
                                        {lang.primary ? ` · ${t('common.primaryLang')}` : ''}
                                    </span>
                                </span>
                                <span className="flex items-center gap-1 shrink-0">
                                    {busy ? (
                                        <span className="font-mono text-[10px]">...</span>
                                    ) : active ? (
                                        <span
                                            className="material-symbols-outlined text-[16px] text-[#ACBD5E]"
                                            style={{ fontSize: '16px' }}
                                            aria-hidden="true"
                                        >
                                            check
                                        </span>
                                    ) : (
                                        <span className="font-mono text-[11px] text-[#4A551F]">{lang.short}</span>
                                    )}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
