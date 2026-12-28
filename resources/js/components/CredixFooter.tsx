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
            className={`bg-[#E8DCC4] text-[#1F3D2B] pb-[64px] ${
                withOverlapOffset ? 'pt-[240px] lg:pt-[330px]' : 'pt-[72px]'
            }`}
        >
            <div className="credix-container flex flex-col lg:flex-row justify-between gap-12">
                <div className="w-full max-w-[350px] flex flex-col gap-3.5">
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
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors"
                        >
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                auto_awesome_mosaic
                            </span>
                        </Link>
                        <Link
                            href="/blog"
                            aria-label={t('nav.blog')}
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors"
                        >
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                article
                            </span>
                        </Link>
                        <Link
                            href="/contact"
                            aria-label={t('common.contactUs')}
                            className="text-[#1F3D2B] hover:text-[#4A551F] transition-colors"
                        >
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                mail
                            </span>
                        </Link>
                        <LanguageSwitcher variant="footer" />
                    </div>
                    <p className="mt-1 font-body text-[12.5px] leading-[1.55] text-[#1F3D2B]/78">
                        {t('common.disclaimerTax')}
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-x-[64px] gap-y-[32px]">
                    <div className="flex flex-col gap-[10px]">
                        <h3 className="font-display text-[20px] font-medium leading-[1.2] mb-1 text-[#1F3D2B]">
                            {t('footer.pagesTitle')}
                        </h3>
                        <Link
                            href="/"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.home')}
                        </Link>
                        <Link
                            href="/features"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.featuresFull')}
                        </Link>
                        <Link
                            href="/pricing"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.pricing')}
                        </Link>
                        <Link
                            href="/about"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.aboutUs')}
                        </Link>
                        <Link
                            href="/blog"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('nav.blog')}
                        </Link>
                    </div>

                    <div className="flex flex-col gap-[10px]">
                        <h3 className="font-display text-[20px] font-medium leading-[1.2] mb-1 text-[#1F3D2B]">
                            {t('footer.accessTitle')}
                        </h3>
                        <Link
                            href="/contact"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.contactFaq')}
                        </Link>
                        <Link
                            href="/login"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('common.login')}
                        </Link>
                        <Link
                            href="/register"
                            className="font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('common.registerSme')}
                        </Link>
                        <button
                            type="button"
                            onClick={triggerSandbox}
                            className="text-start font-body text-[15px] text-[#1F3D2B]/80 hover:text-[#1F3D2B] transition-colors"
                        >
                            {t('footer.judgeSandbox')}
                        </button>
                    </div>
                </div>
            </div>
        </footer>
    );
}
