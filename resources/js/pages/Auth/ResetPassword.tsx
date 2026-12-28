import { Link, useForm } from '@inertiajs/react';
import { LockKeyIcon } from '@phosphor-icons/react/dist/csr/LockKey';
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import { FormError } from '../../components/FormError';

interface ResetPasswordProps {
    token: string;
    validToken: boolean;
    emailHint: string | null;
}

export default function ResetPassword({ token, validToken, emailHint }: ResetPasswordProps) {
    const { t } = useTranslation();
    const [showPassword, setShowPassword] = useState(false);
    const form = useForm({
        token,
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/reset-password', {
            preserveScroll: true,
        });
    };

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="login" />

            <main className="flex-1 pt-[118px] pb-16 px-5">
                <div className="mx-auto max-w-[460px] flex flex-col items-center gap-6">
                    <div className="flex flex-col items-center gap-2 text-center">
                        <span
                            aria-hidden="true"
                            className={`inline-flex h-14 w-14 items-center justify-center rounded-[18px] border ${
                                validToken
                                    ? 'bg-[#EDF1DC] border-[#4A551F]/24 text-[#1F3D2B]'
                                    : 'bg-[#F7E4E2] border-[#9B2C26]/28 text-[#7A1F1A]'
                            }`}
                        >
                            {validToken ? (
                                <LockKeyIcon weight="duotone" size={30} />
                            ) : (
                                <WarningCircleIcon weight="duotone" size={30} />
                            )}
                        </span>
                        <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] text-[#1F3D2B]">
                            {validToken ? t('authPages.resetTitle') : t('authPages.resetInvalidTitle')}
                        </h1>
                        <p className="text-[14.5px] leading-[1.6] text-[#355240]">
                            {validToken
                                ? emailHint
                                    ? t('authPages.resetSubtitleEmail', { email: emailHint })
                                    : t('authPages.resetSubtitle')
                                : t('authPages.resetInvalidSubtitle')}
                        </p>
                    </div>

                    {validToken ? (
                        <form
                            onSubmit={handleSubmit}
                            className="w-full rounded-[24px] bg-[#1F3D2B] border border-[#13261B] p-6 sm:p-7 flex flex-col gap-4 text-[#FAF8F3] credix-shadow"
                        >
                            <FormError message={form.errors.token} tone="on-dark" />

                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="reset-password"
                                    className="font-label text-[13px] font-semibold text-[#E8DCC4]"
                                >
                                    {t('authPages.resetNewPasswordLabel')}
                                </label>
                                <div className="relative">
                                    <input
                                        id="reset-password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        minLength={8}
                                        required
                                        value={form.data.password}
                                        onChange={(e) => form.setData('password', e.target.value)}
                                        className="min-h-[48px] w-full rounded-full border border-[#E8DCC4]/35 bg-[#355240]/65 px-5 pe-12 text-[15px] text-[#FAF8F3]"
                                    />
                                    <button
                                        type="button"
                                        aria-label={t('authPages.togglePasswordAria')}
                                        aria-pressed={showPassword}
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute end-4 top-1/2 -translate-y-1/2 text-[#E8DCC4] hover:text-[#FAF8F3]"
                                    >
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                                <FormError message={form.errors.password} tone="on-dark" />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="reset-password-confirm"
                                    className="font-label text-[13px] font-semibold text-[#E8DCC4]"
                                >
                                    {t('authPages.resetConfirmPasswordLabel')}
                                </label>
                                <input
                                    id="reset-password-confirm"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={form.data.password_confirmation}
                                    onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                    className="min-h-[48px] w-full rounded-full border border-[#E8DCC4]/35 bg-[#355240]/65 px-5 text-[15px] text-[#FAF8F3]"
                                />
                                <FormError message={form.errors.password_confirmation} tone="on-dark" />
                            </div>

                            <button
                                type="submit"
                                disabled={form.processing}
                                className="min-h-[46px] w-full rounded-full bg-[#E8DCC4] text-[#1F3D2B] font-label text-[14.5px] font-semibold hover:bg-[#DFD1B4] transition-colors disabled:opacity-60"
                            >
                                {form.processing ? t('security.saving') : t('authPages.resetSubmit')}
                            </button>
                        </form>
                    ) : (
                        <div className="w-full rounded-[24px] bg-white border border-[#1F3D2B]/14 p-6 flex flex-col items-center gap-4 text-center">
                            <Link
                                href="/forgot-password"
                                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#1F3D2B] px-6 font-label text-[14px] font-semibold text-[#FAF8F3] hover:bg-[#13261B]"
                            >
                                {t('authPages.requestNewResetLink')}
                            </Link>
                            <Link
                                href="/login"
                                className="font-label text-[13.5px] font-semibold text-[#4A551F] underline underline-offset-4"
                            >
                                {t('authPages.backToLoginShort')}
                            </Link>
                        </div>
                    )}
                </div>
            </main>

            <CredixFooter />
        </div>
    );
}
