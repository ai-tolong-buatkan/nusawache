import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import { FormError } from '../../components/FormError';
import type { SharedPageProps } from '../../layouts/AppShell';

interface SeedShortcut {
    label: string;
    email: string;
    password: string;
}

interface LoginProps {
    googleAuthEnabled?: boolean;
    seedShortcuts?: SeedShortcut[];
}

const SANDBOX_CHIPS = [
    {
        key: 'owner',
        labelKey: 'auth.chipOwner',
        desc: '1 akun utama pemilik UMKM saat registrasi: kontrol penuh penjualan, pajak PPh 22 & otorisasi eksklusif Gate C.',
    },
    {
        key: 'finance_admin',
        labelKey: 'auth.chipFinance',
        desc: 'Staf keuangan internal: unggah CSV, jalankan agen audit, dan putuskan Gate A/B <=10% (Gate C diblokir HTTP 403).',
    },
    {
        key: 'warehouse_admin',
        labelKey: 'auth.chipWarehouse',
        desc: 'Staf packing gudang: hanya unggah foto timbangan & resi ke Brankas Bukti (tanpa akses omzet, pajak, atau agen AI).',
    },
    {
        key: 'accountant',
        labelKey: 'auth.chipAccountant',
        desc: 'Akuntan pajak eksternal: mode baca-saja audit penjualan, kuota PMK 37/2025 & unduh CSV Coretax.',
    },
] as const;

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

const LOCK_STORAGE_PREFIX = 'nw-login-lock:';

function lockStorageKey(email: string): string {
    return `${LOCK_STORAGE_PREFIX}${email.trim().toLowerCase()}`;
}

function readStoredLockUntil(email: string): number {
    if (typeof window === 'undefined' || !email.trim()) {
        return 0;
    }
    try {
        const raw = window.sessionStorage.getItem(lockStorageKey(email));
        const parsed = raw ? Number.parseInt(raw, 10) : 0;
        return Number.isFinite(parsed) && parsed > Date.now() ? parsed : 0;
    } catch {
        return 0;
    }
}

function writeStoredLockUntil(email: string, untilMs: number): void {
    if (typeof window === 'undefined' || !email.trim()) {
        return;
    }
    try {
        if (untilMs > Date.now()) {
            window.sessionStorage.setItem(lockStorageKey(email), String(untilMs));
        } else {
            window.sessionStorage.removeItem(lockStorageKey(email));
        }
    } catch {
        // Ignore storage restrictions
    }
}

function parseWaitSeconds(message?: string): number {
    if (!message) {
        return 0;
    }
    const idMatch = message.match(/tunggu\s+(\d+)\s+detik\s+sebelum/i);
    if (idMatch) {
        return Number.parseInt(idMatch[1], 10);
    }
    const enMatch = message.match(/try again in\s+(\d+)\s+second/i);
    if (enMatch) {
        return Number.parseInt(enMatch[1], 10);
    }
    return 0;
}

export default function Login({ googleAuthEnabled = false, seedShortcuts = [] }: LoginProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const statusMessage = typeof page.props.status === 'string' ? page.props.status : null;

    const [showPassword, setShowPassword] = useState(false);
    const [selectedRole, setSelectedRole] = useState<string>('owner');
    const [enteringSandbox, setEnteringSandbox] = useState(false);
    const [errorPulse, setErrorPulse] = useState(0);
    const [lockUntilMs, setLockUntilMs] = useState<number>(0);
    const [lockDurationSec, setLockDurationSec] = useState<number>(60);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());

    const form = useForm({
        email: '',
        password: '',
        remember: true,
    });

    const lockoutRemaining = lockUntilMs > nowMs ? Math.ceil((lockUntilMs - nowMs) / 1000) : 0;
    const lockoutProgress = lockDurationSec > 0 ? Math.max(0, Math.min(1, lockoutRemaining / lockDurationSec)) : 0;
    const formattedCountdown = `${String(Math.floor(lockoutRemaining / 60)).padStart(2, '0')}:${String(
        lockoutRemaining % 60,
    ).padStart(2, '0')}`;

    useEffect(() => {
        const stored = readStoredLockUntil(form.data.email);
        setLockUntilMs(stored);
        if (stored > Date.now()) {
            const rem = Math.ceil((stored - Date.now()) / 1000);
            setLockDurationSec((prev) => Math.max(prev, rem, 60));
        }
        setNowMs(Date.now());
    }, [form.data.email]);

    useEffect(() => {
        if (lockUntilMs <= Date.now()) {
            return;
        }
        const timer = window.setInterval(() => {
            const current = Date.now();
            setNowMs(current);
            if (current >= lockUntilMs) {
                setLockUntilMs(0);
                writeStoredLockUntil(form.data.email, 0);
            }
        }, 250);
        return () => window.clearInterval(timer);
    }, [lockUntilMs, form.data.email]);

    useEffect(() => {
        if (lockoutRemaining <= 0 || typeof document === 'undefined') {
            return;
        }
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [lockoutRemaining > 0]);

    const handleUseOtherEmail = () => {
        setLockUntilMs(0);
        form.clearErrors();
        form.setData({ email: '', password: '', remember: form.data.remember });
        window.requestAnimationFrame(() => document.getElementById('login-email')?.focus());
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (lockoutRemaining > 0) {
            return;
        }
        form.post('/login', {
            onSuccess: () => writeStoredLockUntil(form.data.email, 0),
            onError: (errors) => {
                const secs = parseWaitSeconds(errors.email);
                if (secs > 0) {
                    const until = Date.now() + secs * 1000;
                    writeStoredLockUntil(form.data.email, until);
                    setLockDurationSec(Math.max(secs, 60));
                    setLockUntilMs(until);
                    setNowMs(Date.now());
                    return;
                }
                setErrorPulse((n) => n + 1);
            },
        });
    };

    const handleEnterSandbox = () => {
        setEnteringSandbox(true);
        router.post('/sandbox/enter', { role: selectedRole }, { onFinish: () => setEnteringSandbox(false) });
    };

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="login" />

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
                            {t('auth.loginTitle')}
                        </h1>
                        <p className="font-body text-[16px] leading-[1.55] tracking-[0.02em] text-[#1F3D2B]/80 max-w-[520px]">
                            {t('auth.loginSubtitle')}
                        </p>
                    </div>

                    <div className="mt-[38px] sm:mt-[46px] w-full max-w-[600px] rounded-[20px] p-[10px] sm:p-[28px] bg-[#1F3D2B] relative overflow-hidden credix-shadow">
                        <img
                            src="/images/credix/hero-canopy.jpg"
                            alt=""
                            width={1200}
                            height={720}
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55"
                        />
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#13261B]/66" />

                        <div className="relative z-10 p-[18px] sm:p-[26px] flex flex-col gap-[18px]">
                            {statusMessage && (
                                <div
                                    role="status"
                                    className="rounded-[12px] bg-[#F7EEDB] text-[#613E0E] px-4 py-3 font-body text-[13.5px] font-medium"
                                >
                                    {statusMessage}
                                </div>
                            )}

                            {/* Google OAuth Button */}
                            {googleAuthEnabled ? (
                                <a
                                    id="google-login-btn"
                                    href="/auth/google/redirect"
                                    className="h-[48px] w-full rounded-full bg-[#FAF8F3] text-[#1F3D2B] font-label text-[15px] font-semibold flex items-center justify-center gap-3 hover:bg-[#E8DCC4] transition-colors shadow-sm"
                                >
                                    <GoogleMark />
                                    <span>{t('auth.googleLogin')}</span>
                                </a>
                            ) : (
                                <div className="flex flex-col gap-1.5">
                                    <button
                                        type="button"
                                        disabled
                                        className="h-[48px] w-full rounded-full bg-[#FAF8F3]/75 text-[#1F3D2B]/70 font-label text-[15px] font-semibold flex items-center justify-center gap-3 cursor-not-allowed"
                                    >
                                        <GoogleMark />
                                        <span>
                                            {t('auth.googleLogin')} ({t('auth.googlePending')})
                                        </span>
                                    </button>
                                </div>
                            )}

                            <div className="flex items-center gap-3">
                                <span aria-hidden="true" className="h-px flex-1 bg-[#E8DCC4]/25" />
                                <span className="font-label text-[12px] font-medium uppercase tracking-[0.06em] text-[#E8DCC4]/85">
                                    {t('auth.orEmail')}
                                </span>
                                <span aria-hidden="true" className="h-px flex-1 bg-[#E8DCC4]/25" />
                            </div>

                            <form onSubmit={handleSubmit} className="flex flex-col gap-[16px]">
                                <div className="flex flex-col gap-2">
                                    <label
                                        htmlFor="login-email"
                                        className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                    >
                                        {t('auth.storeEmail')}
                                    </label>
                                    <input
                                        id="login-email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        value={form.data.email}
                                        onChange={(event) => form.setData('email', event.target.value)}
                                        placeholder={t('common.emailPlaceholder')}
                                        required
                                        aria-invalid={Boolean(form.errors.email)}
                                        aria-describedby={form.errors.email ? 'login-email-error' : undefined}
                                        className="credix-input-glass w-full"
                                    />
                                    <FormError
                                        id="login-email-error"
                                        message={lockoutRemaining > 0 ? undefined : form.errors.email}
                                        errorKey={errorPulse}
                                        tone="on-dark"
                                    />
                                </div>

                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <label
                                            htmlFor="password-input"
                                            className="font-body text-[15.5px] font-medium text-[#FAF8F3]"
                                        >
                                            {t('auth.password')}
                                        </label>
                                        <Link
                                            href="/forgot-password"
                                            className="font-label text-[12.5px] font-medium text-[#E8DCC4] underline underline-offset-4 decoration-[#ACBD5E]/80 hover:text-[#FAF8F3]"
                                        >
                                            Lupa kata sandi?
                                        </Link>
                                    </div>
                                    <div className="relative">
                                        <input
                                            id="password-input"
                                            name="password"
                                            type={showPassword ? 'text' : 'password'}
                                            autoComplete="current-password"
                                            value={form.data.password}
                                            onChange={(event) => form.setData('password', event.target.value)}
                                            placeholder={t('auth.passwordPlaceholder')}
                                            required
                                            aria-invalid={Boolean(form.errors.password || form.errors.email)}
                                            aria-describedby={form.errors.password ? 'login-password-error' : undefined}
                                            className="credix-input-glass w-full pe-12"
                                        />
                                        <button
                                            id="toggle-pw"
                                            type="button"
                                            aria-label={t('auth.password')}
                                            aria-pressed={showPassword}
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            className="absolute end-4 top-1/2 -translate-y-1/2 text-[#E8DCC4] hover:text-[#FAF8F3]"
                                        >
                                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                                {showPassword ? 'visibility_off' : 'visibility'}
                                            </span>
                                        </button>
                                    </div>
                                    <FormError
                                        id="login-password-error"
                                        message={form.errors.password}
                                        errorKey={errorPulse}
                                        tone="on-dark"
                                    />
                                </div>

                                {seedShortcuts.length > 0 && (
                                    <div className="rounded-[14px] border border-[#E8DCC4]/20 bg-white/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono text-[11.5px] text-[#E8DCC4]/85">
                                            Shortcut Data Seed:
                                        </span>
                                        <div className="flex flex-wrap items-center gap-2">
                                            {seedShortcuts.map((shortcut) => (
                                                <button
                                                    key={shortcut.email}
                                                    type="button"
                                                    onClick={() => {
                                                        form.clearErrors();
                                                        form.setData((prev) => ({
                                                            ...prev,
                                                            email: shortcut.email,
                                                            password: shortcut.password,
                                                        }));
                                                    }}
                                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#ACBD5E]/50 bg-[#ACBD5E]/20 px-3 py-1 font-label text-[12px] font-semibold text-[#FAF8F3] hover:bg-[#ACBD5E] hover:text-[#1F3D2B] transition-colors"
                                                >
                                                    <span
                                                        className="material-symbols-outlined text-[15px]"
                                                        aria-hidden="true"
                                                    >
                                                        bolt
                                                    </span>
                                                    <span>Isi {shortcut.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <label className="inline-flex items-center gap-2.5 text-[#FAF8F3]">
                                        <input
                                            type="checkbox"
                                            checked={form.data.remember}
                                            onChange={(event) => form.setData('remember', event.target.checked)}
                                        />
                                        <span className="font-body text-[14px] text-[#E8DCC4]">
                                            {t('auth.rememberSession')}
                                        </span>
                                    </label>

                                    <button
                                        type="submit"
                                        disabled={form.processing || lockoutRemaining > 0}
                                        className="credix-btn sm:w-auto w-full disabled:opacity-60 disabled:cursor-not-allowed tabular-nums"
                                    >
                                        {lockoutRemaining > 0
                                            ? t('auth.waitSeconds', { seconds: lockoutRemaining })
                                            : form.processing
                                              ? t('auth.verifying')
                                              : t('common.login')}
                                    </button>
                                </div>
                            </form>

                            {/* Optional Sandbox Trial */}
                            <div className="mt-1 pt-5 border-t border-[#E8DCC4]/25 flex flex-col gap-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-body text-[13px] text-[#E8DCC4]/90">
                                        {t('auth.trySandboxFirst')}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={enteringSandbox}
                                        onClick={handleEnterSandbox}
                                        className="font-label text-[13px] font-semibold text-[#E8DCC4] underline underline-offset-4 decoration-[#ACBD5E] hover:text-[#FAF8F3] disabled:opacity-60"
                                    >
                                        {enteringSandbox ? t('common.loading') : t('auth.openSandbox')}
                                    </button>
                                </div>
                                <div
                                    className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl sm:rounded-full bg-white/10 border border-[#E8DCC4]/25"
                                    role="group"
                                    aria-label={t('app.activeRoleAria')}
                                >
                                    {SANDBOX_CHIPS.map((chip) => {
                                        const isActive = chip.key === selectedRole;
                                        return (
                                            <button
                                                key={chip.key}
                                                type="button"
                                                aria-pressed={isActive}
                                                onClick={() => setSelectedRole(chip.key)}
                                                className={
                                                    isActive
                                                        ? 'py-1.5 px-2 rounded-full bg-[#ACBD5E] text-[#1F3D2B] font-label text-[12px] font-semibold'
                                                        : 'py-1.5 px-2 rounded-full font-label text-[12px] text-[#E8DCC4] hover:text-[#FAF8F3]'
                                                }
                                            >
                                                {t(chip.labelKey)}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="font-body text-[12.5px] leading-[1.45] text-[#E8DCC4]/90">
                                    {SANDBOX_CHIPS.find((chip) => chip.key === selectedRole)?.desc}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-body text-[15px] text-[#1F3D2B]/80">
                        <span>
                            {t('auth.noAccount')}{' '}
                            <Link
                                href="/register"
                                className="font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                            >
                                {t('common.registerSme')}
                            </Link>
                        </span>
                        <span className="text-[#1F3D2B]/35">·</span>
                        <span>
                            Pemilik website?{' '}
                            <Link
                                href="/admin/login"
                                className="font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                            >
                                Portal Super Admin
                            </Link>
                        </span>
                    </div>
                </div>
            </main>

            <CredixFooter onEnterSandbox={handleEnterSandbox} />

            {/* Full-Screen Blocking Lockout Popup (cannot be dismissed by outside click or Esc) */}
            {lockoutRemaining > 0 && (
                <div
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="nw-lockout-title"
                    aria-describedby="nw-lockout-desc"
                    className="nw-lockout-backdrop fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-[#0B1710]/74 backdrop-blur-[6px]"
                >
                    <div className="nw-lockout-card relative w-full max-w-[440px] rounded-[24px] bg-[#1F3D2B] text-[#FAF8F3] border border-[#E8DCC4]/22 p-7 sm:p-8 shadow-[0_28px_72px_rgba(11,23,16,0.55)] overflow-hidden text-center flex flex-col items-center gap-5">
                        <div className="w-14 h-14 rounded-full bg-[#ACBD5E]/16 border border-[#ACBD5E]/40 text-[#ACBD5E] inline-flex items-center justify-center">
                            <span className="material-symbols-outlined" style={{ fontSize: '28px' }} aria-hidden="true">
                                lock_clock
                            </span>
                        </div>

                        <div className="flex flex-col gap-2">
                            <h2
                                id="nw-lockout-title"
                                className="font-display text-[24px] sm:text-[26px] font-semibold leading-[1.2] text-[#FAF8F3]"
                            >
                                {t('auth.lockoutModalTitle')}
                            </h2>
                            <p
                                id="nw-lockout-desc"
                                className="font-body text-[14.5px] leading-[1.55] text-[#E8DCC4]/92"
                            >
                                {t('auth.lockoutModalDesc', { email: form.data.email.trim() })}
                            </p>
                        </div>

                        <div className="w-full rounded-[16px] bg-[#13261B] border border-[#E8DCC4]/16 px-5 py-4 flex flex-col items-center gap-3">
                            <p
                                aria-live="off"
                                className="font-mono text-[42px] font-extrabold tracking-[0.04em] text-[#ACBD5E] leading-none tabular-nums"
                            >
                                {formattedCountdown}
                            </p>
                            <div aria-hidden="true" className="w-full h-2 rounded-full bg-[#E8DCC4]/14 overflow-hidden">
                                <div
                                    style={{ transform: `scaleX(${lockoutProgress.toFixed(4)})` }}
                                    className="h-full w-full origin-left rounded-full bg-[#ACBD5E] transition-transform duration-300 ease-linear will-change-transform"
                                />
                            </div>
                            <p className="font-body text-[12.5px] text-[#E8DCC4]/82">
                                {t('auth.lockoutModalRetryHint')}
                            </p>
                        </div>

                        <div className="w-full flex flex-col items-center gap-3 pt-1">
                            <button
                                type="button"
                                onClick={handleUseOtherEmail}
                                className="credix-btn w-full justify-center"
                            >
                                {t('auth.lockoutUseOtherEmail')}
                            </button>
                            <Link
                                href="/"
                                className="font-label text-[13.5px] font-semibold text-[#E8DCC4] underline underline-offset-4 decoration-[#ACBD5E] hover:text-[#FAF8F3] transition-colors"
                            >
                                {t('auth.lockoutBackHome')}
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
