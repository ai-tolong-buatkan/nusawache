import { Link, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import type { SharedPageProps } from '../../layouts/AppShell';

interface SeedShortcut {
    email: string;
    password: string;
}

interface AdminLoginProps {
    seedShortcut?: SeedShortcut | null;
}

export default function AdminLogin({ seedShortcut = null }: AdminLoginProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const statusMessage = typeof page.props.status === 'string' ? page.props.status : null;
    const [showPassword, setShowPassword] = useState(false);

    const form = useForm({
        email: 'root@nusawache.id',
        password: '',
        remember: false,
    });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/admin/login');
    };

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="login" />

            <main className="flex-1 pt-[110px] sm:pt-[124px] pb-[84px]">
                <div className="credix-container flex flex-col items-center">
                    <div className="flex flex-col items-center text-center gap-[9px]">
                        <span className="credix-tag">{t('authPages.adminTag')}</span>
                        <h1 className="font-display text-[32px] sm:text-[46px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                            {t('authPages.adminTitle')}
                        </h1>
                        <p className="font-body text-[16px] leading-[1.55] tracking-[0.02em] text-[#1F3D2B]/80 max-w-[540px]">
                            {t('authPages.adminSubtitle')}
                        </p>
                    </div>

                    {statusMessage && (
                        <div
                            role="alert"
                            className="mt-6 w-full max-w-[600px] tag-urgent rounded-2xl px-5 py-3 font-body text-[14px]"
                        >
                            {statusMessage}
                        </div>
                    )}

                    <div className="mt-[36px] sm:mt-[44px] w-full max-w-[600px] rounded-[20px] p-[10px] sm:p-[28px] bg-[#1F3D2B] relative overflow-hidden credix-shadow">
                        <img
                            src="/images/credix/hero-canopy.jpg"
                            alt=""
                            width={1200}
                            height={720}
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
                        />
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#13261B]/68" />

                        <form
                            onSubmit={handleSubmit}
                            className="relative z-10 p-[18px] sm:p-[28px] flex flex-col gap-[18px]"
                        >
                            <div className="flex flex-wrap gap-2">
                                <span className="rounded-full border border-[#ACBD5E]/40 bg-[#ACBD5E]/15 px-3 py-1 font-mono text-[11px] text-[#E8DCC4]">
                                    role:super_admin
                                </span>
                                <span className="rounded-full border border-[#E8DCC4]/25 bg-white/10 px-3 py-1 font-mono text-[11px] text-[#E8DCC4]">
                                    Lockout 5x / 15m
                                </span>
                                <span className="rounded-full border border-[#E8DCC4]/25 bg-white/10 px-3 py-1 font-mono text-[11px] text-[#E8DCC4]">
                                    {t('authPages.adminAuditBadge')}
                                </span>
                            </div>

                            <div className="flex flex-col gap-2">
                                <label
                                    htmlFor="admin-email"
                                    className="font-body text-[16px] font-medium text-[#FAF8F3]"
                                >
                                    {t('authPages.adminEmailLabel')}
                                </label>
                                <input
                                    id="admin-email"
                                    name="email"
                                    type="email"
                                    autoComplete="username"
                                    value={form.data.email}
                                    onChange={(event) => form.setData('email', event.target.value)}
                                    placeholder="root@nusawache.id"
                                    required
                                    className="credix-input-glass w-full"
                                />
                                {form.errors.email && (
                                    <span className="font-body text-[13px] text-[#F2B8B3]">{form.errors.email}</span>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <label
                                    htmlFor="admin-password"
                                    className="font-body text-[16px] font-medium text-[#FAF8F3]"
                                >
                                    {t('auth.password')}
                                </label>
                                <div className="relative">
                                    <input
                                        id="admin-password"
                                        name="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        value={form.data.password}
                                        onChange={(event) => form.setData('password', event.target.value)}
                                        placeholder={t('authPages.adminPasswordPlaceholder')}
                                        required
                                        className="credix-input-glass w-full pr-12"
                                    />
                                    <button
                                        type="button"
                                        aria-label={t('authPages.togglePasswordAria')}
                                        aria-pressed={showPassword}
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-[#E8DCC4] hover:text-[#FAF8F3]"
                                    >
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                                {form.errors.password && (
                                    <span className="font-body text-[13px] text-[#F2B8B3]">{form.errors.password}</span>
                                )}
                            </div>

                            {seedShortcut && (
                                <div className="rounded-[14px] border border-[#E8DCC4]/20 bg-white/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-mono text-[11.5px] text-[#E8DCC4]/85">
                                        {t('auth.seedShortcutLabel')}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            form.clearErrors();
                                            form.setData((prev) => ({
                                                ...prev,
                                                email: seedShortcut.email,
                                                password: seedShortcut.password,
                                            }));
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[#ACBD5E]/50 bg-[#ACBD5E]/20 px-3 py-1 font-label text-[12px] font-semibold text-[#FAF8F3] hover:bg-[#ACBD5E] hover:text-[#1F3D2B] transition-colors"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            bolt
                                        </span>
                                        <span>{t('authPages.adminFillSeed')}</span>
                                    </button>
                                </div>
                            )}

                            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <label className="inline-flex items-center gap-2.5 text-[#FAF8F3]">
                                    <input
                                        type="checkbox"
                                        checked={form.data.remember}
                                        onChange={(event) => form.setData('remember', event.target.checked)}
                                    />
                                    <span className="font-body text-[14px] text-[#E8DCC4]">
                                        {t('authPages.adminRemember')}
                                    </span>
                                </label>

                                <button
                                    type="submit"
                                    disabled={form.processing}
                                    className="credix-btn sm:w-auto w-full"
                                >
                                    {form.processing ? t('authPages.adminVerifying') : t('authPages.adminSubmit')}
                                </button>
                            </div>

                            <p className="pt-2 border-t border-[#E8DCC4]/20 font-mono text-[12px] leading-[1.5] text-[#E8DCC4]/80">
                                {t('authPages.adminSeedNote')}
                            </p>
                        </form>
                    </div>

                    <p className="mt-6 font-body text-[15px] text-[#1F3D2B]/80">
                        {t('authPages.notSiteOwner')}{' '}
                        <Link
                            href="/login"
                            className="font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                        >
                            {t('authPages.loginAsStore')}
                        </Link>
                    </p>
                </div>
            </main>

            <CredixFooter />
        </div>
    );
}
