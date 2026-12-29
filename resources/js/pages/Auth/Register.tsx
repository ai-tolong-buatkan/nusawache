import { Link, useForm } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import { FormError } from '../../components/FormError';

interface RegisterProps {
    googleAuthEnabled?: boolean;
    registrationEnabled?: boolean;
}

function GoogleMark() {
    return (
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
            <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
        </svg>
    );
}

export default function Register({ googleAuthEnabled = false, registrationEnabled = true }: RegisterProps) {
    const { t } = useTranslation();
    const [selectedPlan, setSelectedPlan] = useState<'free' | 'plus' | 'pro' | ''>('');
    const [errorPulse, setErrorPulse] = useState(0);

    const form = useForm({
        name: '',
        email: '',
        password: '',
        entity_name: '',
        tax_id: '',
        tax_status: 'under_500m' as 'under_500m' | 'pkp_over_500m',
        shopee: true,
        tiktok: true,
        tokopedia: true,
        load_sample: false,
        intended_plan: '',
    });

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const queryEmail = params.get('email')?.trim() ?? '';
        const rawPlan = (params.get('plan') ?? '').trim().toLowerCase();
        const queryPlan = rawPlan === 'free' || rawPlan === 'plus' || rawPlan === 'pro' ? rawPlan : '';

        if (queryPlan) {
            setSelectedPlan(queryPlan);
        }
        if (queryEmail || queryPlan) {
            form.setData((prev) => ({
                ...prev,
                email: queryEmail && !prev.email ? queryEmail : prev.email,
                intended_plan: queryPlan || prev.intended_plan,
            }));
        }
    }, []);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/register', {
            onError: () => setErrorPulse((n) => n + 1),
        });
    };

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="register" />

            <main className="flex-1 pt-[110px] sm:pt-[124px] pb-[84px]">
                <div className="credix-container flex flex-col items-center">
                    <div className="flex flex-col items-center text-center gap-[10px]">
                        <div className="flex items-center gap-3">
                            <img
                                src="/images/brand/nusawache-icon-192.png"
                                alt="Ikon Nusawache"
                                width={44}
                                height={44}
                                data-nw-brand="true"
                                className="w-11 h-11 rounded-[12px] object-contain shadow-sm"
                            />
                            <span className="font-display text-[20px] font-extrabold tracking-[0.04em] uppercase text-[#1F3D2B] leading-none">
                                Nusa<span className="text-[#4A551F]">wache</span>
                            </span>
                        </div>
                        <h1 className="font-display text-[34px] sm:text-[48px] font-semibold leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                            {t('auth.registerTitle')}
                        </h1>
                        <p className="font-body text-[16px] leading-[1.55] tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                            {t('auth.registerSubtitle')}
                        </p>
                        {selectedPlan && (
                            <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-[#EDF1DC] border border-[#4A551F]/28 px-4 py-1.5 font-label text-[13px] font-semibold text-[#1F3D2B]">
                                <span
                                    className="material-symbols-outlined text-[16px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    workspace_premium
                                </span>
                                <span>
                                    Paket dipilih: {selectedPlan.toUpperCase()} ·{' '}
                                    {selectedPlan === 'free'
                                        ? 'Langsung aktif setelah daftar'
                                        : 'Lanjut pembayaran Midtrans setelah daftar'}
                                </span>
                                <Link
                                    href="/pricing"
                                    className="text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B]"
                                >
                                    Ganti paket
                                </Link>
                            </div>
                        )}
                    </div>

                    <div className="mt-[38px] sm:mt-[46px] w-full max-w-[850px] rounded-[20px] p-[10px] sm:p-[29px] bg-[#1F3D2B] relative overflow-hidden credix-shadow">
                        <picture>
                            <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                            <img
                                src="/images/credix/hero-canopy.jpg"
                                alt=""
                                aria-hidden="true"
                                width={1200}
                                height={720}
                                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
                            />
                        </picture>
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#13261B]/66" />

                        <div className="relative z-10 p-[18px] sm:p-[30px] flex flex-col gap-[18px]">
                            {!registrationEnabled ? (
                                <div
                                    role="status"
                                    className="rounded-[16px] bg-[#FAF8F3] text-[#1F3D2B] p-6 text-center flex flex-col items-center gap-3"
                                >
                                    <span
                                        className="material-symbols-outlined text-[32px] text-[#855718]"
                                        aria-hidden="true"
                                    >
                                        lock
                                    </span>
                                    <h2 className="font-title text-[18px] font-semibold">
                                        Pendaftaran Akun Baru Ditutup Sementara
                                    </h2>
                                    <p className="font-body text-[14px] text-[#355240] max-w-[460px]">
                                        Super Admin platform sedang membatasi registrasi akun UMKM baru untuk saat ini.
                                        Jika sudah memiliki akun, silakan masuk melalui halaman Login.
                                    </p>
                                    <Link href="/login" className="credix-btn-solid mt-1 px-6">
                                        Buka Halaman Masuk
                                    </Link>
                                </div>
                            ) : (
                                <>
                                    {googleAuthEnabled ? (
                                        <a
                                            id="google-register-btn"
                                            href="/auth/google/redirect"
                                            className="h-[48px] w-full sm:max-w-[380px] sm:mx-auto rounded-full bg-[#FAF8F3] text-[#1F3D2B] font-label text-[15px] font-semibold flex items-center justify-center gap-3 hover:bg-[#E8DCC4] transition-colors shadow-sm"
                                        >
                                            <GoogleMark />
                                            <span>{t('auth.googleRegister')}</span>
                                        </a>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled
                                            className="h-[48px] w-full sm:max-w-[380px] sm:mx-auto rounded-full bg-[#FAF8F3]/75 text-[#1F3D2B]/70 font-label text-[15px] font-semibold flex items-center justify-center gap-3 cursor-not-allowed"
                                        >
                                            <GoogleMark />
                                            <span>
                                                {t('auth.googleRegister')} ({t('auth.googlePending')})
                                            </span>
                                        </button>
                                    )}

                                    <div className="flex items-center gap-3">
                                        <span aria-hidden="true" className="h-px flex-1 bg-[#E8DCC4]/25" />
                                        <span className="font-label text-[12px] font-medium uppercase tracking-[0.06em] text-[#E8DCC4]/85">
                                            {t('auth.orRegisterEmail')}
                                        </span>
                                        <span aria-hidden="true" className="h-px flex-1 bg-[#E8DCC4]/25" />
                                    </div>

                                    <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-[16px]">
                                            <div className="flex flex-col gap-2">
                                                <label
                                                    htmlFor="reg-name"
                                                    className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                                >
                                                    {t('auth.fullName')}
                                                </label>
                                                <input
                                                    id="reg-name"
                                                    name="name"
                                                    type="text"
                                                    autoComplete="name"
                                                    placeholder={t('auth.fullNamePlaceholder')}
                                                    value={form.data.name}
                                                    onChange={(event) => form.setData('name', event.target.value)}
                                                    required
                                                    aria-invalid={Boolean(form.errors.name)}
                                                    className="credix-input-glass w-full"
                                                />
                                                <FormError
                                                    id="reg-name-error"
                                                    message={form.errors.name}
                                                    errorKey={errorPulse}
                                                    tone="on-dark"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <label
                                                    htmlFor="reg-email"
                                                    className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                                >
                                                    {t('auth.businessEmail')}
                                                </label>
                                                <input
                                                    id="reg-email"
                                                    name="email"
                                                    type="email"
                                                    autoComplete="email"
                                                    placeholder={t('common.emailPlaceholder')}
                                                    value={form.data.email}
                                                    onChange={(event) => form.setData('email', event.target.value)}
                                                    required
                                                    aria-invalid={Boolean(form.errors.email)}
                                                    className="credix-input-glass w-full"
                                                />
                                                <FormError
                                                    id="reg-email-error"
                                                    message={form.errors.email}
                                                    errorKey={errorPulse}
                                                    tone="on-dark"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <label
                                                    htmlFor="reg-password"
                                                    className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                                >
                                                    {t('auth.passwordMin')}
                                                </label>
                                                <input
                                                    id="reg-password"
                                                    name="password"
                                                    type="password"
                                                    autoComplete="new-password"
                                                    minLength={8}
                                                    placeholder={t('auth.passwordMinPlaceholder')}
                                                    value={form.data.password}
                                                    onChange={(event) => form.setData('password', event.target.value)}
                                                    required
                                                    aria-invalid={Boolean(form.errors.password)}
                                                    className="credix-input-glass w-full"
                                                />
                                                <FormError
                                                    id="reg-password-error"
                                                    message={form.errors.password}
                                                    errorKey={errorPulse}
                                                    tone="on-dark"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <label
                                                    htmlFor="reg-entity"
                                                    className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                                >
                                                    {t('auth.storeName')}
                                                </label>
                                                <input
                                                    id="reg-entity"
                                                    name="entity_name"
                                                    type="text"
                                                    autoComplete="organization"
                                                    placeholder={t('auth.storeNamePlaceholder')}
                                                    value={form.data.entity_name}
                                                    onChange={(event) =>
                                                        form.setData('entity_name', event.target.value)
                                                    }
                                                    required
                                                    aria-invalid={Boolean(form.errors.entity_name)}
                                                    className="credix-input-glass w-full"
                                                />
                                                <FormError
                                                    id="reg-entity-error"
                                                    message={form.errors.entity_name}
                                                    errorKey={errorPulse}
                                                    tone="on-dark"
                                                />
                                            </div>

                                            <div className="flex flex-col gap-2 md:col-span-2">
                                                <label
                                                    htmlFor="reg-npwp"
                                                    className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                                >
                                                    {t('auth.taxIdLabel')}
                                                </label>
                                                <input
                                                    id="reg-npwp"
                                                    name="tax_id"
                                                    type="text"
                                                    inputMode="numeric"
                                                    placeholder={t('auth.taxIdPlaceholder')}
                                                    value={form.data.tax_id}
                                                    onChange={(event) => form.setData('tax_id', event.target.value)}
                                                    required
                                                    aria-invalid={Boolean(form.errors.tax_id)}
                                                    className="credix-input-glass w-full font-mono tabular-nums"
                                                />
                                                <FormError
                                                    id="reg-npwp-error"
                                                    message={form.errors.tax_id}
                                                    errorKey={errorPulse}
                                                    tone="on-dark"
                                                />
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <span className="font-body text-[15.5px] font-medium text-[#FAF8F3]">
                                                {t('auth.taxStatusLabel')}
                                            </span>
                                            <div
                                                className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-full bg-white/10 border border-[#E8DCC4]/30"
                                                role="group"
                                                aria-label={t('auth.taxStatusLabel')}
                                            >
                                                <button
                                                    type="button"
                                                    aria-pressed={form.data.tax_status === 'under_500m'}
                                                    onClick={() => form.setData('tax_status', 'under_500m')}
                                                    className={
                                                        form.data.tax_status === 'under_500m'
                                                            ? 'h-[40px] px-4 rounded-full bg-[#E8DCC4] text-[#1F3D2B] font-label text-[14px] font-semibold'
                                                            : 'h-[40px] px-4 rounded-full font-label text-[14px] text-[#E8DCC4] hover:text-[#FAF8F3]'
                                                    }
                                                >
                                                    {t('auth.under500m')}
                                                </button>
                                                <button
                                                    type="button"
                                                    aria-pressed={form.data.tax_status === 'pkp_over_500m'}
                                                    onClick={() => form.setData('tax_status', 'pkp_over_500m')}
                                                    className={
                                                        form.data.tax_status === 'pkp_over_500m'
                                                            ? 'h-[40px] px-4 rounded-full bg-[#E8DCC4] text-[#1F3D2B] font-label text-[14px] font-semibold'
                                                            : 'h-[40px] px-4 rounded-full font-label text-[14px] text-[#E8DCC4] hover:text-[#FAF8F3]'
                                                    }
                                                >
                                                    {t('auth.over500m')}
                                                </button>
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <span className="font-body text-[15.5px] font-medium text-[#FAF8F3]">
                                                {t('auth.activeChannels')}
                                            </span>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                {(
                                                    [
                                                        { key: 'shopee', name: 'Shopee' },
                                                        { key: 'tiktok', name: 'TikTok Shop' },
                                                        { key: 'tokopedia', name: 'Tokopedia' },
                                                    ] as const
                                                ).map((mp) => (
                                                    <label
                                                        key={mp.key}
                                                        className="rounded-full bg-white/10 border border-[#E8DCC4]/30 px-4 py-2.5 flex items-center justify-between text-[#FAF8F3]"
                                                    >
                                                        <span className="font-label text-[14px] font-medium">
                                                            {mp.name}
                                                        </span>
                                                        <input
                                                            type="checkbox"
                                                            checked={form.data[mp.key]}
                                                            onChange={(event) =>
                                                                form.setData(mp.key, event.target.checked)
                                                            }
                                                        />
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="pt-3 border-t border-[#E8DCC4]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                            <label className="inline-flex items-center gap-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={form.data.load_sample}
                                                    onChange={(event) =>
                                                        form.setData('load_sample', event.target.checked)
                                                    }
                                                />
                                                <span className="font-body text-[14px] text-[#E8DCC4]">
                                                    {t('auth.loadSample')}
                                                </span>
                                            </label>

                                            <button
                                                type="submit"
                                                disabled={form.processing}
                                                className="credix-btn sm:w-auto w-full"
                                            >
                                                {form.processing ? t('auth.creatingAccount') : t('auth.createAndStart')}
                                            </button>
                                        </div>
                                    </form>
                                </>
                            )}
                        </div>
                    </div>

                    <p className="mt-6 font-body text-[15px] text-[#1F3D2B]/80">
                        {t('auth.hasAccount')}{' '}
                        <Link
                            href="/login"
                            className="font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                        >
                            {t('auth.loginTitle')}
                        </Link>
                    </p>
                </div>
            </main>

            <CredixFooter />
        </div>
    );
}
