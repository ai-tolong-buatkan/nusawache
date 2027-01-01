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

    const gates = [
        {
            key: 'a',
            title: t('cta.gateATitle'),
            main: t('cta.gateAMain'),
            note: t('cta.gateANote'),
            noteColor: 'text-[#7A1F1A]',
        },
        {
            key: 'b',
            title: t('cta.gateBTitle'),
            main: t('cta.gateBMain'),
            note: t('cta.gateBNote'),
            noteColor: 'text-[#4A551F]',
        },
        {
            key: 'c',
            title: t('cta.gateCTitle'),
            main: t('cta.gateCMain'),
            note: t('cta.gateCNote'),
            noteColor: 'text-[#15473E]',
        },
    ] as const;

    return (
        <section className="credix-container pt-8 relative z-20 -mb-[200px] lg:-mb-[210px]">
            <div className="rounded-[32px] bg-[#1F3D2B] text-[#FAF8F3] overflow-hidden credix-shadow border border-[#E8DCC4]/15">
                <div className="p-6 sm:p-[60px] grid grid-cols-1 lg:grid-cols-[1fr_0.75fr] gap-6 sm:gap-8 items-end">
                    <h2 className="font-display text-[30px] sm:text-[48px] font-medium leading-[1.2] tracking-[-0.02em] text-[#FAF8F3]">
                        {t('cta.title')}
                    </h2>
                    <div className="flex flex-col items-start gap-5">
                        <p className="font-body text-[15.5px] sm:text-[16px] leading-[1.55] tracking-[0.015em] text-[#FAF8F3]/90">
                            {t('cta.desc')}
                        </p>
                        <div className="flex w-full sm:w-auto flex-nowrap items-center gap-2.5 sm:gap-3">
                            <button
                                type="button"
                                disabled={isBusy}
                                onClick={handleSandbox}
                                className="credix-btn flex-1 sm:flex-none whitespace-nowrap px-3.5! sm:px-[30px]! text-[13.5px]! sm:text-[15px]!"
                            >
                                {isBusy ? t('common.loading') : t('common.trySandbox')}
                            </button>
                            <Link
                                href="/register"
                                className="credix-btn-purple flex-1 sm:flex-none whitespace-nowrap px-3.5! sm:px-[28px]! text-[13.5px]! sm:text-[15px]!"
                            >
                                {t('common.registerSme')}
                            </Link>
                        </div>
                    </div>
                </div>

                <div className="px-4 pb-4 sm:px-[60px] sm:pb-6 lg:pb-0 h-[200px] lg:h-[210px] overflow-hidden">
                    <div
                        ref={ref}
                        data-visible={visible ? 'true' : 'false'}
                        className="kc-reveal kc-reveal-cta h-full rounded-[24px] lg:rounded-t-[36px] lg:rounded-b-none credix-bezel lg:border-b-0! lg:pb-0!"
                    >
                        <div className="relative h-full rounded-[18px] lg:rounded-t-[30px] lg:rounded-b-none bg-[#FAF8F3] p-0 sm:p-5 lg:p-6 sm:flex sm:items-center overflow-hidden">
                            {/* Mobile: continuous horizontal scroll showcase with clean edge fades */}
                            <div className="relative sm:hidden h-full flex items-center overflow-hidden">
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 start-0 w-5 bg-gradient-to-r rtl:bg-gradient-to-l from-[#FAF8F3] to-transparent z-10"
                                />
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 end-0 w-5 bg-gradient-to-l rtl:bg-gradient-to-r from-[#FAF8F3] to-transparent z-10"
                                />
                                <div
                                    className="credix-marquee-track items-stretch"
                                    style={{ animationDuration: '20s' }}
                                >
                                    <div className="flex items-stretch gap-3 pe-3 shrink-0">
                                        {gates.map((gate) => (
                                            <div
                                                key={`m1-${gate.key}`}
                                                className="w-[228px] shrink-0 rounded-[16px] bg-[#E8DCC4]/80 border border-[#1F3D2B]/10 p-3.5 text-start"
                                            >
                                                <p className="font-label text-[12px] text-[#355240] leading-snug">
                                                    {gate.title}
                                                </p>
                                                <p className="font-mono text-[19px] font-bold text-[#1F3D2B] mt-1">
                                                    {gate.main}
                                                </p>
                                                <p
                                                    className={`mt-1 font-body text-[11.5px] font-medium ${gate.noteColor}`}
                                                >
                                                    {gate.note}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                    <div
                                        className="credix-marquee-dup flex items-stretch gap-3 pe-3 shrink-0"
                                        aria-hidden="true"
                                        data-nosnippet=""
                                    >
                                        {gates.map((gate) => (
                                            <div
                                                key={`m2-${gate.key}`}
                                                className="w-[228px] shrink-0 rounded-[16px] bg-[#E8DCC4]/80 border border-[#1F3D2B]/10 p-3.5 text-start"
                                            >
                                                <p className="font-label text-[12px] text-[#355240] leading-snug">
                                                    {gate.title}
                                                </p>
                                                <p className="font-mono text-[19px] font-bold text-[#1F3D2B] mt-1">
                                                    {gate.main}
                                                </p>
                                                <p
                                                    className={`mt-1 font-body text-[11.5px] font-medium ${gate.noteColor}`}
                                                >
                                                    {gate.note}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Desktop: static 3-column grid */}
                            <div className="hidden sm:grid sm:grid-cols-3 w-full items-stretch gap-4 text-start">
                                {gates.map((gate) => (
                                    <div
                                        key={`d-${gate.key}`}
                                        className="rounded-[20px] bg-[#E8DCC4]/80 border border-[#1F3D2B]/10 p-5 lg:p-6 flex flex-col justify-between"
                                    >
                                        <div>
                                            <p className="font-label text-[12.5px] text-[#355240]">{gate.title}</p>
                                            <p className="font-mono text-[22px] lg:text-[24px] font-bold text-[#1F3D2B] mt-1">
                                                {gate.main}
                                            </p>
                                        </div>
                                        <p className={`mt-2 font-body text-[12.5px] font-medium ${gate.noteColor}`}>
                                            {gate.note}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
