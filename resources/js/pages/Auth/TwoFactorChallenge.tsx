import { router, useForm } from '@inertiajs/react';
import { KeyIcon } from '@phosphor-icons/react/dist/csr/Key';
import { ShieldCheckIcon } from '@phosphor-icons/react/dist/csr/ShieldCheck';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import { FormError } from '../../components/FormError';

interface TwoFactorChallengeProps {
    emailHint: string;
    expiresInSeconds: number;
}

export default function TwoFactorChallenge({ emailHint, expiresInSeconds }: TwoFactorChallengeProps) {
    const { t } = useTranslation();
    const [mode, setMode] = useState<'totp' | 'recovery'>('totp');
    const form = useForm({ code: '', mode: 'totp' });

    const toggleMode = () => {
        const next = mode === 'totp' ? 'recovery' : 'totp';
        setMode(next);
        form.setData({ code: '', mode: next });
        form.clearErrors();
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.post('/two-factor-challenge', {
            preserveScroll: true,
        });
    };

    const handleCancel = () => {
        router.post('/two-factor-challenge/cancel');
    };

    const minsLeft = Math.max(1, Math.ceil(expiresInSeconds / 60));

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="login" />

            <main className="flex-1 pt-[118px] pb-16 px-5">
                <div className="mx-auto max-w-[460px] flex flex-col items-center gap-6">
                    <div className="flex flex-col items-center gap-2 text-center">
                        <span
                            aria-hidden="true"
                            className="inline-flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#EDF1DC] border border-[#4A551F]/24 text-[#1F3D2B]"
                        >
                            {mode === 'totp' ? (
                                <ShieldCheckIcon weight="duotone" size={30} />
                            ) : (
                                <KeyIcon weight="duotone" size={30} />
                            )}
                        </span>
                        <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] text-[#1F3D2B]">
                            {mode === 'totp' ? t('authPages.twoFaTitle') : t('authPages.twoFaRecoveryTitle')}
                        </h1>
                        <p className="text-[14.5px] leading-[1.6] text-[#355240]">
                            {t('authPages.twoFaSubtitle', { email: emailHint, mins: minsLeft })}
                        </p>
                    </div>

                    <form
                        onSubmit={handleSubmit}
                        className="w-full rounded-[24px] bg-[#1F3D2B] border border-[#13261B] p-6 sm:p-7 flex flex-col gap-4 text-[#FAF8F3] credix-shadow"
                    >
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="twofa-code" className="font-label text-[13px] font-semibold text-[#E8DCC4]">
                                {mode === 'totp' ? t('authPages.twoFaTotpLabel') : t('authPages.twoFaRecoveryLabel')}
                            </label>
                            <input
                                id="twofa-code"
                                type="text"
                                inputMode={mode === 'totp' ? 'numeric' : 'text'}
                                autoComplete="one-time-code"
                                placeholder={mode === 'totp' ? '123456' : 'ABCD-EFGH'}
                                value={form.data.code}
                                onChange={(e) => form.setData('code', e.target.value)}
                                className="min-h-[48px] w-full rounded-full border border-[#E8DCC4]/35 bg-[#355240]/65 px-5 font-mono text-[17px] font-bold tracking-[0.12em] text-[#FAF8F3] placeholder:text-[#E8DCC4]/55"
                            />
                            <FormError message={form.errors.code} tone="on-dark" />
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="min-h-[46px] w-full rounded-full bg-[#E8DCC4] text-[#1F3D2B] font-label text-[14.5px] font-semibold hover:bg-[#DFD1B4] transition-colors disabled:opacity-60"
                        >
                            {form.processing ? t('security.verifying') : t('authPages.twoFaSubmit')}
                        </button>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/12 text-[13px]">
                            <button
                                type="button"
                                onClick={toggleMode}
                                className="text-[#ACBD5E] font-semibold underline underline-offset-4 hover:text-[#FAF8F3]"
                            >
                                {mode === 'totp'
                                    ? t('authPages.twoFaUseRecovery')
                                    : t('authPages.twoFaUseAuthenticator')}
                            </button>
                            <button
                                type="button"
                                onClick={handleCancel}
                                className="text-[#E8DCC4]/85 hover:text-[#FAF8F3]"
                            >
                                {t('authPages.backToLoginShort')}
                            </button>
                        </div>
                    </form>
                </div>
            </main>

            <CredixFooter />
        </div>
    );
}
