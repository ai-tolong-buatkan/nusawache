import { Link, router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { NusawacheLogo } from './NusawacheLogo';
import { LanguageSwitcher } from './LanguageSwitcher';

interface CredixFooterProps {
    withOverlapOffset?: boolean;
    onEnterSandbox?: () => void;
}

export function CredixFooter({ withOverlapOffset = false, onEnterSandbox }: CredixFooterProps) {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmed = email.trim();
        router.get(trimmed ? `/register?email=${encodeURIComponent(trimmed)}` : '/register');
    };

    const triggerSandbox = () => {
        if (onEnterSandbox) {
            onEnterSandbox();
            return;
        }
        router.post('/sandbox/enter', { role: 'owner' });
    };

    return (
        <footer
            className={`bg-[#E8DCC4] text-[#1F3D2B] pb-7 sm:pb-[64px] ${
                withOverlapOffset ? 'pt-[240px] lg:pt-[250px]' : 'pt-[72px]'
            }`}
        >
            <div className="credix-container grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-10 lg:gap-12 items-start">
                <div className="w-full max-w-[400px] flex flex-col gap-3.5">
                    <NusawacheLogo variant="adaptive" />
                    <h2 className="mt-1 font-display text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                        {t('footer.heading')}
                    </h2>
                    <form onSubmit={handleSubmit} className="relative w-full max-w-[350px] flex items-center">
                        <label htmlFor="credix-footer-email" className="sr-only">
                            {t('common.emailPlaceholder')}
                        </label>
                        <input
                            id="credix-footer-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t('common.emailPlaceholder')}
                            className="credix-footer-input w-full pe-[116px]"
                        />
                        <button
                            type="submit"
                            className="absolute end-[4px] h-[43px] px-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[14px] font-medium hover:scale-105 transition-transform"
                        >
                            {t('footer.registerBtn')}
                        </button>
                    </form>
                    <div className="mt-1 flex items-center gap-[22px] flex-wrap">
                        <Link
                            href="/features"
                            aria-label={t('footer.featuresFull')}
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors inline-flex items-center"
                        >
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <rect x="3" y="3" width="8" height="8" rx="1.5" />
                                <rect x="13" y="3" width="8" height="5" rx="1.5" />
                                <rect x="13" y="10" width="8" height="11" rx="1.5" />
                                <rect x="3" y="13" width="8" height="8" rx="1.5" />
                            </svg>
                            <span className="sr-only">{t('footer.featuresFull')}</span>
                        </Link>
                        <Link
                            href="/blog"
                            aria-label={t('nav.blog')}
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors inline-flex items-center"
                        >
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
                                <path d="M7 9h10M7 13h10M7 17h6" />
                            </svg>
                            <span className="sr-only">{t('nav.blog')}</span>
                        </Link>
                        <Link
                            href="/contact"
                            aria-label={t('common.contactUs')}
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors inline-flex items-center"
                        >
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <rect x="3" y="5" width="18" height="14" rx="2" />
                                <path d="m3 7 9 6 9-6" />
                            </svg>
                            <span className="sr-only">{t('common.contactUs')}</span>
                        </Link>
                        <LanguageSwitcher variant="footer" />
                    </div>
                    <p className="mt-1 font-body text-[12.5px] leading-[1.55] text-[#1F3D2B]/78">
                        {t('common.disclaimerTax')}
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-x-6 sm:gap-x-10 md:gap-x-12 gap-y-6 md:gap-y-8 lg:contents">
                    <div className="flex flex-col gap-y-2 md:gap-[10px]">
                        <h3 className="font-display font-bold text-[11px] sm:text-xs uppercase tracking-wide leading-snug mb-1 text-[#1F3D2B] md:text-[20px] md:normal-case md:tracking-normal md:font-medium md:leading-[1.2] md:text-[#1F3D2B]">
                            {t('footer.pagesTitle')}
                        </h3>
                        <Link
                            href="/"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.home')}
                        </Link>
                        <Link
                            href="/features"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.featuresFull')}
                        </Link>
                        <Link
                            href="/pricing"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.pricing')}
                        </Link>
                        <Link
                            href="/about"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.aboutUs')}
                        </Link>
                        <Link
                            href="/blog"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.blog')}
                        </Link>
                    </div>

                    <div className="flex flex-col gap-y-2 md:gap-[10px]">
                        <h3 className="font-display font-bold text-[11px] sm:text-xs uppercase tracking-wide leading-snug mb-1 text-[#1F3D2B] md:text-[20px] md:normal-case md:tracking-normal md:font-medium md:leading-[1.2] md:text-[#1F3D2B]">
                            {t('footer.accessTitle')}
                        </h3>
                        <Link
                            href="/contact"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.contactFaq')}
                        </Link>
                        <Link
                            href="/login"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('common.login')}
                        </Link>
                        <Link
                            href="/register"
                            className="font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('common.registerSme')}
                        </Link>
                        <button
                            type="button"
                            onClick={triggerSandbox}
                            className="text-start font-body text-xs sm:text-[13px] font-normal leading-snug md:text-[15px] md:leading-normal text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.judgeSandbox')}
                        </button>
                    </div>
                </div>
            </div>

            <div className="credix-container mt-7 sm:mt-12 pt-5 sm:pt-6 border-t border-[#1F3D2B]/16 text-center font-body text-[13px] text-[#1F3D2B]/78">
                <p>© {new Date().getFullYear()} Nusawache</p>
            </div>
        </footer>
    );
}
