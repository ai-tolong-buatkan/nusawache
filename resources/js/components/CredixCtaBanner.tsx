import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useInViewReveal } from '../hooks/useScrollMotion';

interface CredixCtaBannerProps {
    onEnterSandbox?: () => void;
    enteringSandbox?: boolean;
}

export function CredixCtaBanner({ onEnterSandbox, enteringSandbox = false }: CredixCtaBannerProps) {
    const { t } = useTranslation();
    const [localLoading, setLocalLoading] = useState(false);
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    const isBusy = enteringSandbox || localLoading;

    const handleSandbox = () => {
        if (onEnterSandbox) {
            onEnterSandbox();
            return;
        }
        setLocalLoading(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setLocalLoading(false) });
    };

    return (
        <section className="credix-container pt-8 relative z-20 -mb-[200px] lg:-mb-[290px]">
            <div className="rounded-[32px] bg-[#1F3D2B] text-[#FAF8F3] overflow-hidden credix-shadow border border-[#E8DCC4]/15">
                <div className="p-8 sm:p-[60px] grid grid-cols-1 lg:grid-cols-[1fr_0.75fr] gap-8 items-end">
                    <h2 className="font-display text-[32px] sm:text-[48px] font-medium leading-[1.2] tracking-[-0.02em] text-[#FAF8F3]">
                        {t('cta.title')}
                    </h2>
                    <div className="flex flex-col items-start gap-5">
                        <p className="font-body text-[16px] leading-[1.55] tracking-[0.015em] text-[#FAF8F3]/90">
                            {t('cta.desc')}
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                            <button type="button" disabled={isBusy} onClick={handleSandbox} className="credix-btn">
                                {isBusy ? t('common.loading') : t('common.trySandbox')}
                            </button>
                            <Link href="/register" className="credix-btn-purple">
                                {t('common.registerSme')}
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="px-6 sm:px-[60px] h-[200px] sm:h-[290px] overflow-hidden">
                    <div
                        ref={ref}
                        data-visible={visible ? 'true' : 'false'}
                        className="kc-reveal kc-reveal-cta rounded-t-[36px] credix-bezel border-b-0 pb-0"
                    >
                        <div className="rounded-t-[32px] bg-[#FAF8F3] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-start">
                            <div className="rounded-[20px] bg-[#E8DCC4]/75 p-5">
                                <p className="font-label text-[12.5px] text-[#355240]">{t('cta.gateATitle')}</p>
                                <p className="font-mono text-[22px] font-bold text-[#1F3D2B] mt-1">
                                    {t('cta.gateAMain')}
                                </p>
                                <p className="mt-2 font-body text-[12.5px] font-medium text-[#7A1F1A]">
                                    {t('cta.gateANote')}
                                </p>
                            </div>
                            <div className="rounded-[20px] bg-[#E8DCC4]/75 p-5">
                                <p className="font-label text-[12.5px] text-[#355240]">{t('cta.gateBTitle')}</p>
                                <p className="font-mono text-[22px] font-bold text-[#1F3D2B] mt-1">
                                    {t('cta.gateBMain')}
                                </p>
                                <p className="mt-2 font-body text-[12.5px] font-medium text-[#4A551F]">
                                    {t('cta.gateBNote')}
                                </p>
                            </div>
                            <div className="rounded-[20px] bg-[#E8DCC4]/75 p-5">
                                <p className="font-label text-[12.5px] text-[#355240]">{t('cta.gateCTitle')}</p>
                                <p className="font-mono text-[22px] font-bold text-[#1F3D2B] mt-1">
                                    {t('cta.gateCMain')}
                                </p>
                                <p className="mt-2 font-body text-[12.5px] font-medium text-[#15473E]">
                                    {t('cta.gateCNote')}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
