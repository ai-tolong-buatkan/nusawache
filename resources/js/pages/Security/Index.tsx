import { router, useForm, usePage } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { FeatureGate } from '../../components/FeatureGate';
import { FormError } from '../../components/FormError';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { translateBackendText } from '../../i18n/backendMapper';
import { AppShell, type SharedPageProps } from '../../layouts/AppShell';

interface SecurityProps {
    account: {
        name: string;
        entityName: string;
        roleLabel: string;
        canEditEntity: boolean;
        email: string;
        provider: string | null;
        hasPassword: boolean;
        emailVerified: boolean;
        emailVerifiedAt: string | null;
        twoFactorEnabled: boolean;
        twoFactorConfirmedAt: string | null;
        recoveryCodesRemaining: number;
        lastLoginAt: string | null;
        lastLoginIp: string | null;
        isSandbox: boolean;
    };
    pendingTwoFactor: {
        active: boolean;
        secret: string | null;
        otpauthUri: string | null;
    };
    pendingEmailChange: {
        active: boolean;
        targetEmailHint: string | null;
        expiresInSecs: number;
    };
    pendingPasswordOtp: {
        active: boolean;
        expiresInSecs: number;
    };
    posture: {
        sessionEncrypted: boolean;
        bcryptRounds: number;
        resendConfigured: boolean;
        httpsEnforced: boolean;
        idleTimeoutMinutes: number;
    };
}

function formatDateTime(raw: string | null, fallback: string): string {
    if (!raw) {
        return fallback;
    }
    return raw.replace('T', ' ').slice(0, 19) + ' UTC';
}

function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (name.trim().slice(0, 2) || 'NW').toUpperCase();
}

const SECTION_LINKS = [
    { href: '#profil', icon: 'badge', labelKey: 'security.navProfile' },
    { href: '#email', icon: 'mark_email_read', labelKey: 'security.navEmail' },
    { href: '#sandi', icon: 'lock_reset', labelKey: 'security.navPassword' },
    { href: '#2fa', icon: 'phonelink_lock', labelKey: 'security.nav2fa' },
    { href: '#sesi', icon: 'shield_lock', labelKey: 'security.navSessions' },
] as const;

const ROLE_LABEL_KEYS: Record<string, string> = {
    super_admin: 'backend.roleSuperAdmin',
    owner: 'backend.roleOwner',
    finance_admin: 'backend.roleFinance',
    warehouse_admin: 'backend.roleWarehouse',
    accountant: 'backend.roleAccountant',
};

const INPUT_CLASS =
    'min-h-[44px] w-full rounded-[12px] border border-[#1F3D2B]/55 bg-white px-3.5 font-body text-[14px] text-[#1F3D2B] placeholder:text-[#355240]/70 hover:border-[#1F3D2B]/75 focus:border-[#1F3D2B] disabled:border-[#1F3D2B]/20 disabled:bg-[#F4EFE4] disabled:text-[#355240]';

export default function SecurityIndex({
    account,
    pendingTwoFactor,
    pendingEmailChange,
    pendingPasswordOtp,
    posture,
}: SecurityProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const avatarUrl = page.props.auth?.user?.avatar_url ?? null;
    const userRole = page.props.auth?.user?.role;
    const translatedRoleLabel =
        userRole && ROLE_LABEL_KEYS[userRole]
            ? t(ROLE_LABEL_KEYS[userRole])
            : translateBackendText(account.roleLabel, t);
    const recoveryCodes = Array.isArray(page.flash?.recovery_codes) ? (page.flash?.recovery_codes as string[]) : null;

    const [avatarFailed, setAvatarFailed] = useState(false);
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
    const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
    const [resending, setResending] = useState(false);
    const [resendError, setResendError] = useState<string | null>(null);
    const [enabling, setEnabling] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [setupModalOpen, setSetupModalOpen] = useState(false);
    const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
    const [reauthMode, setReauthMode] = useState<'none' | 'regenerate' | 'disable'>('none');
    const [revokeModalOpen, setRevokeModalOpen] = useState(false);
    const [revokingSessions, setRevokingSessions] = useState(false);
    const [sendingPwOtp, setSendingPwOtp] = useState(false);
    const [pwOtpSendError, setPwOtpSendError] = useState<string | null>(null);
    const [cancellingEmailOtp, setCancellingEmailOtp] = useState(false);
    const [cancellingPwOtp, setCancellingPwOtp] = useState(false);

    const profileForm = useForm({
        name: account.name,
        entity_name: account.entityName,
    });
    const emailRequestForm = useForm({
        new_email: '',
        password: '',
        code: '',
    });
    const emailConfirmForm = useForm({ otp: '' });
    const passwordConfirmForm = useForm({
        otp: '',
        current_password: '',
        password: '',
        password_confirmation: '',
    });
    const confirmForm = useForm({ code: '' });
    const reauthForm = useForm({ password: '', code: '' });

    useEffect(() => {
        setAvatarFailed(false);
    }, [avatarUrl]);

    useEffect(() => {
        profileForm.setData({
            name: account.name,
            entity_name: account.entityName,
        });
    }, [account.name, account.entityName]);

    useEffect(() => {
        if (pendingTwoFactor.active && !account.twoFactorEnabled) {
            setSetupModalOpen(true);
        } else {
            setSetupModalOpen(false);
        }
    }, [pendingTwoFactor.active, account.twoFactorEnabled]);

    useEffect(() => {
        if (recoveryCodes && recoveryCodes.length > 0) {
            setRecoveryModalOpen(true);
        }
    }, [recoveryCodes]);

    useEffect(() => {
        let active = true;
        if (pendingTwoFactor.active && pendingTwoFactor.otpauthUri) {
            void QRCode.toDataURL(pendingTwoFactor.otpauthUri, {
                width: 210,
                margin: 2,
                color: { dark: '#1F3D2B', light: '#FFFFFF' },
            })
                .then((url) => {
                    if (active) setQrDataUrl(url);
                })
                .catch(() => {
                    if (active) setQrDataUrl(null);
                });
        } else {
            setQrDataUrl(null);
        }
        return () => {
            active = false;
        };
    }, [pendingTwoFactor.active, pendingTwoFactor.otpauthUri]);

    const copyText = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedLabel(label);
            window.setTimeout(() => setCopiedLabel(null), 2200);
        } catch {
            setCopiedLabel(null);
        }
    };

    const downloadRecoveryCodes = (codes: string[]) => {
        const body = [
            t('security.recoveryFileTitle'),
            t('security.recoveryFileAccount', { email: account.email }),
            t('security.recoveryFileNote'),
            '',
            ...codes,
            '',
        ].join('\n');
        const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'nusawache-2fa-recovery-codes.txt';
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleSaveProfile = (event: FormEvent) => {
        event.preventDefault();
        profileForm.patch('/security/profile', { preserveScroll: true });
    };

    const handleResendVerification = () => {
        setResendError(null);
        setResending(true);
        router.post(
            '/security/email/resend',
            {},
            {
                preserveScroll: true,
                onError: (errors) => {
                    setResendError(errors.email ?? t('security.resendVerifyFailed'));
                },
                onFinish: () => setResending(false),
            },
        );
    };

    const handleRequestEmailOtp = (event: FormEvent) => {
        event.preventDefault();
        emailRequestForm.post('/security/email/request-otp', {
            preserveScroll: true,
            onSuccess: () => {
                emailRequestForm.reset('password', 'code');
            },
        });
    };

    const handleConfirmEmailOtp = (event: FormEvent) => {
        event.preventDefault();
        emailConfirmForm.post('/security/email/confirm-otp', {
            preserveScroll: true,
            onSuccess: () => {
                emailConfirmForm.reset();
                emailRequestForm.reset();
            },
        });
    };

    const handleCancelEmailOtp = () => {
        setCancellingEmailOtp(true);
        router.post(
            '/security/email/cancel-otp',
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancellingEmailOtp(false);
                    emailConfirmForm.reset();
                },
            },
        );
    };

    const handleRequestPasswordOtp = () => {
        setPwOtpSendError(null);
        setSendingPwOtp(true);
        router.post(
            '/security/password/request-otp',
            {},
            {
                preserveScroll: true,
                onError: (errors) => {
                    setPwOtpSendError(errors.otp ?? t('security.pwOtpSendFailed'));
                },
                onFinish: () => setSendingPwOtp(false),
            },
        );
    };

    const handleConfirmPasswordOtp = (event: FormEvent) => {
        event.preventDefault();
        passwordConfirmForm.post('/security/password/confirm-otp', {
            preserveScroll: true,
            onSuccess: () => {
                passwordConfirmForm.reset();
            },
        });
    };

    const handleCancelPasswordOtp = () => {
        setCancellingPwOtp(true);
        router.post(
            '/security/password/cancel-otp',
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancellingPwOtp(false);
                    passwordConfirmForm.reset();
                },
            },
        );
    };

    const handleBegin2fa = () => {
        setEnabling(true);
        router.post(
            '/security/2fa/enable',
            {},
            {
                preserveScroll: true,
                onFinish: () => setEnabling(false),
            },
        );
    };

    const handleCancel2fa = () => {
        setCancelling(true);
        router.post(
            '/security/2fa/cancel',
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancelling(false);
                    setSetupModalOpen(false);
                },
            },
        );
    };

    const handleConfirm2fa = (event: FormEvent) => {
        event.preventDefault();
        confirmForm.post('/security/2fa/confirm', {
            preserveScroll: true,
            onSuccess: () => {
                confirmForm.reset();
                setSetupModalOpen(false);
            },
        });
    };

    const handleReauthSubmit = (event: FormEvent) => {
        event.preventDefault();
        const endpoint = reauthMode === 'disable' ? '/security/2fa/disable' : '/security/2fa/recovery-codes';
        reauthForm.post(endpoint, {
            preserveScroll: true,
            onSuccess: () => {
                reauthForm.reset();
                setReauthMode('none');
            },
        });
    };

    const handleRevokeAllSessions = () => {
        setRevokingSessions(true);
        router.post(
            '/security/sessions/revoke-all',
            {},
            {
                onFinish: () => {
                    setRevokingSessions(false);
                    setRevokeModalOpen(false);
                },
            },
        );
    };

    const googleNeedsPassword = Boolean(account.provider && !account.hasPassword);
    const loginMethodLabel = account.provider
        ? account.hasPassword
            ? t('security.loginProviderPassword', { provider: account.provider.toUpperCase() })
            : t('security.loginProviderOnly', { provider: account.provider.toUpperCase() })
        : t('security.loginEmailPassword');
    const hasAvatarImage = Boolean(avatarUrl) && !avatarFailed;
    const avatarSourceNote = hasAvatarImage
        ? account.provider?.toLowerCase() === 'google'
            ? t('security.avatarGoogle')
            : t('security.avatarCurrent')
        : t('security.avatarInitials');
    const notRecorded = t('security.notRecorded');

    return (
        <AppShell activeNav="security" breadcrumb={t('security.breadcrumb')}>
            <div className="mx-auto flex w-full max-w-[780px] flex-col gap-6 pb-8">
                <PageHeader
                    icon="manage_accounts"
                    title={t('security.title')}
                    accent={t('security.titleAccent')}
                    subtitle={t('security.subtitle')}
                />

                {account.isSandbox && (
                    <div
                        role="status"
                        className="rounded-[16px] border border-[#855718]/30 bg-[#F7EEDB] px-5 py-3.5 font-body text-[13.5px] leading-[1.55] text-[#613E0E]"
                    >
                        {t('security.sandboxNotice')}
                    </div>
                )}

                <FeatureGate featureKey="security.account" minTier="free">
                    <div className="flex flex-col gap-6">
                        {/* Account Identity Hero */}
                        <section
                            aria-label={t('security.identityAria')}
                            className="overflow-hidden rounded-[24px] border border-[#1F3D2B]/14 bg-white"
                        >
                            <div className="bg-[#1F3D2B] px-6 py-6 text-[#FAF8F3] sm:px-7">
                                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-4 min-w-0">
                                        {hasAvatarImage ? (
                                            <img
                                                src={avatarUrl ?? ''}
                                                alt={t('security.avatarAlt', { name: account.name })}
                                                width={80}
                                                height={80}
                                                referrerPolicy="no-referrer"
                                                onError={() => setAvatarFailed(true)}
                                                className="h-20 w-20 shrink-0 rounded-[20px] border-2 border-[#ACBD5E]/80 bg-[#FAF8F3] object-cover"
                                            />
                                        ) : (
                                            <div
                                                aria-hidden="true"
                                                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[20px] border-2 border-[#ACBD5E]/70 bg-[#E8DCC4] font-display text-[26px] font-bold text-[#1F3D2B]"
                                            >
                                                {initialsOf(account.name || account.entityName)}
                                            </div>
                                        )}

                                        <div className="min-w-0">
                                            <h2 className="font-display text-[22px] font-bold leading-snug text-[#FAF8F3] break-words sm:text-[24px]">
                                                {account.name}
                                            </h2>
                                            <p className="mt-0.5 font-body text-[14px] text-[#E8DCC4] break-words">
                                                {account.entityName} · {translatedRoleLabel}
                                            </p>
                                            <p className="mt-1 font-mono text-[12.5px] text-[#FAF8F3]/90 break-all">
                                                {account.email}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end shrink-0">
                                        <StatusBadge
                                            tone={account.emailVerified ? 'ok' : 'warn'}
                                            icon={account.emailVerified ? 'mark_email_read' : 'schedule'}
                                        >
                                            {account.emailVerified
                                                ? t('security.emailVerifiedBadge')
                                                : t('security.emailUnverifiedBadge')}
                                        </StatusBadge>
                                        <StatusBadge
                                            tone={account.twoFactorEnabled ? 'ok' : 'warn'}
                                            icon={account.twoFactorEnabled ? 'verified_user' : 'gpp_maybe'}
                                        >
                                            {account.twoFactorEnabled
                                                ? t('security.twoFaActiveBadge')
                                                : t('security.twoFaInactiveBadge')}
                                        </StatusBadge>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 bg-[#FAF8F3] px-6 py-4 sm:grid-cols-3 sm:px-7">
                                <div>
                                    <p className="font-label text-[11.5px] font-medium text-[#355240]">
                                        {t('security.avatarLabel')}
                                    </p>
                                    <p className="mt-0.5 font-body text-[13px] font-medium text-[#1F3D2B]">
                                        {avatarSourceNote}
                                    </p>
                                </div>
                                <div>
                                    <p className="font-label text-[11.5px] font-medium text-[#355240]">
                                        {t('security.loginMethodLabel')}
                                    </p>
                                    <p className="mt-0.5 font-body text-[13px] font-semibold text-[#1F3D2B]">
                                        {loginMethodLabel}
                                    </p>
                                </div>
                                <div>
                                    <p className="font-label text-[11.5px] font-medium text-[#355240]">
                                        {t('security.lastLoginLabel')}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[12.5px] font-semibold text-[#1F3D2B]">
                                        {formatDateTime(account.lastLoginAt, notRecorded)}
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* Section Jump Bar */}
                        <nav aria-label={t('security.navAria')} className="flex flex-wrap items-center gap-2 pb-1">
                            {SECTION_LINKS.map((item) => (
                                <a
                                    key={item.href}
                                    href={item.href}
                                    className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-[#1F3D2B]/22 bg-white px-4 font-label text-[13px] font-semibold text-[#1F3D2B] transition-colors hover:border-[#1F3D2B]/45 hover:bg-[#FAF8F3]"
                                >
                                    <span
                                        className="material-symbols-outlined text-[17px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        {item.icon}
                                    </span>
                                    <span>{t(item.labelKey)}</span>
                                </a>
                            ))}
                        </nav>

                        {/* 1. Profile & Store Identity */}
                        <section
                            id="profil"
                            className="scroll-mt-24 rounded-[20px] border border-[#1F3D2B]/14 bg-white p-6 sm:p-7"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F3D2B]/12 pb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B]">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            badge
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                                            {t('security.profileTitle')}
                                        </h2>
                                        <p className="font-body text-[13px] text-[#355240]">
                                            {t('security.profileSubtitle')}
                                        </p>
                                    </div>
                                </div>
                                <StatusBadge tone="neutral">{translatedRoleLabel}</StatusBadge>
                            </div>

                            <form onSubmit={handleSaveProfile} className="mt-5 flex flex-col gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label
                                        htmlFor="profile-name"
                                        className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                    >
                                        {t('security.fullNameLabel')}
                                    </label>
                                    <input
                                        id="profile-name"
                                        type="text"
                                        required
                                        maxLength={120}
                                        disabled={account.isSandbox}
                                        value={profileForm.data.name}
                                        onChange={(e) => profileForm.setData('name', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                    <FormError message={profileForm.errors.name} tone="on-light" />
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label
                                        htmlFor="profile-entity"
                                        className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                    >
                                        {t('security.entityNameLabel')}
                                    </label>
                                    <input
                                        id="profile-entity"
                                        type="text"
                                        maxLength={120}
                                        disabled={account.isSandbox || !account.canEditEntity}
                                        value={profileForm.data.entity_name}
                                        onChange={(e) => profileForm.setData('entity_name', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                    <p className="font-body text-[12px] text-[#355240]">
                                        {account.canEditEntity
                                            ? t('security.entityOwnerCanEdit')
                                            : t('security.entityOwnerOnly')}
                                    </p>
                                    <FormError message={profileForm.errors.entity_name} tone="on-light" />
                                </div>

                                <div className="pt-1">
                                    <button
                                        type="submit"
                                        disabled={account.isSandbox || profileForm.processing}
                                        className="credix-btn-solid h-[44px] px-6 text-[13.5px] disabled:opacity-60"
                                    >
                                        {profileForm.processing ? t('security.saving') : t('security.saveProfile')}
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* 2. Email Verification & Change Email */}
                        <section
                            id="email"
                            className="scroll-mt-24 rounded-[20px] border border-[#1F3D2B]/14 bg-white p-6 sm:p-7"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F3D2B]/12 pb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B]">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            mark_email_read
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                                            {t('security.emailSectionTitle')}
                                        </h2>
                                        <p className="font-mono text-[13px] font-semibold text-[#4A551F] break-all">
                                            {account.email}
                                        </p>
                                    </div>
                                </div>
                                <StatusBadge
                                    tone={account.emailVerified ? 'ok' : 'warn'}
                                    icon={account.emailVerified ? 'check_circle' : 'schedule'}
                                >
                                    {account.emailVerified
                                        ? t('security.verifiedShort')
                                        : t('security.unverifiedShort')}
                                </StatusBadge>
                            </div>

                            <div className="mt-5 flex flex-col gap-4">
                                {!account.emailVerified && (
                                    <div className="flex flex-col gap-2.5 rounded-[14px] border border-[#855718]/25 bg-[#F7EEDB] p-4">
                                        <p className="font-body text-[13px] leading-[1.55] text-[#613E0E]">
                                            {t('security.verifyPrompt')}
                                        </p>
                                        <button
                                            type="button"
                                            disabled={resending}
                                            onClick={handleResendVerification}
                                            className="credix-btn-solid h-[44px] w-fit px-5 text-[13px]"
                                        >
                                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                                send
                                            </span>
                                            <span>
                                                {resending ? t('security.sending') : t('security.resendVerifyBtn')}
                                            </span>
                                        </button>
                                        <FormError message={resendError ?? undefined} tone="on-light" />
                                    </div>
                                )}

                                <div className="flex flex-col gap-3">
                                    <div>
                                        <h3 className="font-label text-[14px] font-semibold text-[#1F3D2B]">
                                            {t('security.emailChangeTitle')}
                                        </h3>
                                        <p className="mt-0.5 font-body text-[12.5px] text-[#355240]">
                                            {t('security.emailChangeSubtitle')}
                                        </p>
                                    </div>

                                    {googleNeedsPassword ? (
                                        <div className="flex flex-col gap-3 rounded-[14px] border border-[#1F3D2B]/14 bg-[#FAF8F3] p-4">
                                            <p className="font-body text-[13.5px] leading-[1.6] text-[#355240]">
                                                {t('security.googleNeedsPasswordNotice')}
                                            </p>
                                            <a
                                                href="#sandi"
                                                className="inline-flex h-[44px] w-fit items-center gap-2 rounded-full border border-[#1F3D2B]/30 bg-white px-5 font-label text-[13px] font-semibold text-[#1F3D2B] transition-colors hover:bg-[#EDF1DC]"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[17px] text-[#4A551F]"
                                                    aria-hidden="true"
                                                >
                                                    lock_reset
                                                </span>
                                                <span>{t('security.goToPasswordBtn')}</span>
                                            </a>
                                        </div>
                                    ) : pendingEmailChange.active ? (
                                        <form onSubmit={handleConfirmEmailOtp} className="flex flex-col gap-3.5">
                                            <p className="rounded-[12px] border border-[#4A551F]/25 bg-[#EDF1DC] px-4 py-3 font-body text-[13px] text-[#1F3D2B]">
                                                {t('security.emailOtpSentNotice', {
                                                    target:
                                                        pendingEmailChange.targetEmailHint ??
                                                        t('security.newEmailFallback'),
                                                })}
                                            </p>
                                            <div className="flex flex-col gap-1.5">
                                                <label
                                                    htmlFor="email-otp-code"
                                                    className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                                >
                                                    {t('security.otpCodeLabel')}
                                                </label>
                                                <input
                                                    id="email-otp-code"
                                                    type="text"
                                                    inputMode="numeric"
                                                    autoComplete="one-time-code"
                                                    maxLength={8}
                                                    placeholder="123456"
                                                    value={emailConfirmForm.data.otp}
                                                    onChange={(e) => emailConfirmForm.setData('otp', e.target.value)}
                                                    className={`${INPUT_CLASS} font-mono text-[16px] font-bold tracking-[0.16em]`}
                                                />
                                                <FormError message={emailConfirmForm.errors.otp} tone="on-light" />
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2.5">
                                                <button
                                                    type="submit"
                                                    disabled={emailConfirmForm.processing}
                                                    className="credix-btn-solid h-[44px] px-5 text-[13.5px]"
                                                >
                                                    {emailConfirmForm.processing
                                                        ? t('security.verifying')
                                                        : t('security.confirmEmailChangeBtn')}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={cancellingEmailOtp}
                                                    onClick={handleCancelEmailOtp}
                                                    className="credix-btn h-[44px] px-5 text-[13px]"
                                                >
                                                    {t('security.cancelRequestBtn')}
                                                </button>
                                            </div>
                                        </form>
                                    ) : (
                                        <form onSubmit={handleRequestEmailOtp} className="flex flex-col gap-4">
                                            <div className="flex flex-col gap-1.5">
                                                <label
                                                    htmlFor="new-email-input"
                                                    className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                                >
                                                    {t('security.newEmailLabel')}
                                                </label>
                                                <input
                                                    id="new-email-input"
                                                    type="email"
                                                    required
                                                    disabled={account.isSandbox}
                                                    placeholder={t('security.newEmailPlaceholder')}
                                                    value={emailRequestForm.data.new_email}
                                                    onChange={(e) =>
                                                        emailRequestForm.setData('new_email', e.target.value)
                                                    }
                                                    className={INPUT_CLASS}
                                                />
                                                <FormError
                                                    message={emailRequestForm.errors.new_email}
                                                    tone="on-light"
                                                />
                                            </div>

                                            {account.hasPassword ? (
                                                <div className="flex flex-col gap-1.5">
                                                    <label
                                                        htmlFor="email-reauth-password"
                                                        className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                                    >
                                                        {t('security.currentPasswordLabel')}
                                                    </label>
                                                    <input
                                                        id="email-reauth-password"
                                                        type="password"
                                                        autoComplete="current-password"
                                                        disabled={account.isSandbox}
                                                        value={emailRequestForm.data.password}
                                                        onChange={(e) =>
                                                            emailRequestForm.setData('password', e.target.value)
                                                        }
                                                        className={INPUT_CLASS}
                                                    />
                                                    <FormError
                                                        message={emailRequestForm.errors.password}
                                                        tone="on-light"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="flex flex-col gap-1.5">
                                                    <label
                                                        htmlFor="email-reauth-code"
                                                        className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                                    >
                                                        {t('security.twoFaCodeLabel')}
                                                    </label>
                                                    <input
                                                        id="email-reauth-code"
                                                        type="text"
                                                        inputMode="numeric"
                                                        autoComplete="one-time-code"
                                                        disabled={account.isSandbox}
                                                        value={emailRequestForm.data.code}
                                                        onChange={(e) =>
                                                            emailRequestForm.setData('code', e.target.value)
                                                        }
                                                        className={`${INPUT_CLASS} font-mono`}
                                                    />
                                                    <FormError message={emailRequestForm.errors.code} tone="on-light" />
                                                </div>
                                            )}

                                            <div className="pt-1">
                                                <button
                                                    type="submit"
                                                    disabled={account.isSandbox || emailRequestForm.processing}
                                                    className="credix-btn-solid h-[44px] px-6 text-[13.5px] disabled:opacity-60"
                                                >
                                                    {emailRequestForm.processing
                                                        ? t('security.sending')
                                                        : t('security.sendOtpBtn')}
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* 3. Password via Email OTP */}
                        <section
                            id="sandi"
                            className="scroll-mt-24 rounded-[20px] border border-[#1F3D2B]/14 bg-white p-6 sm:p-7"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F3D2B]/12 pb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B]">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            lock_reset
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                                            {account.hasPassword
                                                ? t('security.pwChangeTitle')
                                                : t('security.pwSetTitle')}
                                        </h2>
                                        <p className="font-body text-[13px] text-[#355240]">
                                            {t('security.pwSubtitle')}
                                        </p>
                                    </div>
                                </div>
                                <StatusBadge tone={account.hasPassword ? 'ok' : 'warn'}>
                                    {account.hasPassword ? t('security.activeBadge') : t('security.pwNotSetBadge')}
                                </StatusBadge>
                            </div>

                            <div className="mt-5">
                                {!pendingPasswordOtp.active ? (
                                    <div className="flex flex-col gap-3.5">
                                        <p className="rounded-[14px] border border-[#1F3D2B]/12 bg-[#FAF8F3] px-4 py-3.5 font-body text-[13.5px] leading-[1.6] text-[#355240]">
                                            {account.hasPassword
                                                ? t('security.pwSendExplainExisting', { email: account.email })
                                                : t('security.pwSendExplainGoogle', { email: account.email })}
                                        </p>
                                        <FormError message={pwOtpSendError ?? undefined} tone="on-light" />
                                        <div>
                                            <button
                                                type="button"
                                                disabled={account.isSandbox || sendingPwOtp}
                                                onClick={handleRequestPasswordOtp}
                                                className="credix-btn-solid h-[44px] px-6 text-[13.5px] disabled:opacity-60"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[18px]"
                                                    aria-hidden="true"
                                                >
                                                    mail
                                                </span>
                                                <span>
                                                    {sendingPwOtp
                                                        ? t('security.sendingOtp')
                                                        : t('security.sendPwOtpBtn')}
                                                </span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <form onSubmit={handleConfirmPasswordOtp} className="flex flex-col gap-4">
                                        <p className="rounded-[12px] border border-[#4A551F]/25 bg-[#EDF1DC] px-4 py-3 font-body text-[13px] text-[#1F3D2B]">
                                            {t('security.pwOtpFormHint')}
                                        </p>

                                        <div className="flex flex-col gap-1.5">
                                            <label
                                                htmlFor="pw-otp-code"
                                                className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                            >
                                                Kode OTP 6 Digit
                                            </label>
                                            <input
                                                id="pw-otp-code"
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                maxLength={8}
                                                placeholder="123456"
                                                value={passwordConfirmForm.data.otp}
                                                onChange={(e) => passwordConfirmForm.setData('otp', e.target.value)}
                                                className={`${INPUT_CLASS} font-mono text-[16px] font-bold tracking-[0.16em]`}
                                            />
                                            <FormError message={passwordConfirmForm.errors.otp} tone="on-light" />
                                        </div>

                                        {account.hasPassword && (
                                            <div className="flex flex-col gap-1.5">
                                                <label
                                                    htmlFor="pw-current"
                                                    className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                                >
                                                    Kata Sandi Saat Ini
                                                </label>
                                                <input
                                                    id="pw-current"
                                                    type="password"
                                                    autoComplete="current-password"
                                                    value={passwordConfirmForm.data.current_password}
                                                    onChange={(e) =>
                                                        passwordConfirmForm.setData('current_password', e.target.value)
                                                    }
                                                    className={INPUT_CLASS}
                                                />
                                                <FormError
                                                    message={passwordConfirmForm.errors.current_password}
                                                    tone="on-light"
                                                />
                                            </div>
                                        )}

                                        <div className="flex flex-col gap-1.5">
                                            <label
                                                htmlFor="pw-new"
                                                className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                            >
                                                {t('security.newPasswordLabel')}
                                            </label>
                                            <input
                                                id="pw-new"
                                                type="password"
                                                autoComplete="new-password"
                                                minLength={8}
                                                value={passwordConfirmForm.data.password}
                                                onChange={(e) =>
                                                    passwordConfirmForm.setData('password', e.target.value)
                                                }
                                                className={INPUT_CLASS}
                                            />
                                            <FormError message={passwordConfirmForm.errors.password} tone="on-light" />
                                        </div>

                                        <div className="flex flex-col gap-1.5">
                                            <label
                                                htmlFor="pw-confirm"
                                                className="font-label text-[13px] font-semibold text-[#1F3D2B]"
                                            >
                                                {t('security.confirmNewPasswordLabel')}
                                            </label>
                                            <input
                                                id="pw-confirm"
                                                type="password"
                                                autoComplete="new-password"
                                                minLength={8}
                                                value={passwordConfirmForm.data.password_confirmation}
                                                onChange={(e) =>
                                                    passwordConfirmForm.setData('password_confirmation', e.target.value)
                                                }
                                                className={INPUT_CLASS}
                                            />
                                            <FormError
                                                message={passwordConfirmForm.errors.password_confirmation}
                                                tone="on-light"
                                            />
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                            <button
                                                type="submit"
                                                disabled={passwordConfirmForm.processing}
                                                className="credix-btn-solid h-[44px] px-6 text-[13.5px] disabled:opacity-60"
                                            >
                                                {passwordConfirmForm.processing
                                                    ? t('security.saving')
                                                    : t('security.savePasswordBtn')}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={sendingPwOtp}
                                                onClick={handleRequestPasswordOtp}
                                                className="credix-btn h-[44px] px-5 text-[13px]"
                                            >
                                                {t('security.resendOtpBtn')}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={cancellingPwOtp}
                                                onClick={handleCancelPasswordOtp}
                                                className="credix-btn h-[44px] px-5 text-[13px]"
                                            >
                                                Batalkan
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </section>

                        {/* 4. 2FA TOTP */}
                        <section
                            id="2fa"
                            className="scroll-mt-24 rounded-[20px] border border-[#1F3D2B]/14 bg-white p-6 sm:p-7"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F3D2B]/12 pb-4">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B]">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            phonelink_lock
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                                            {t('security.twoFaTitle')}
                                        </h2>
                                        <p className="font-body text-[13px] text-[#355240]">
                                            {t('security.twoFaSubtitle')}
                                        </p>
                                    </div>
                                </div>
                                <StatusBadge
                                    tone={account.twoFactorEnabled ? 'ok' : 'neutral'}
                                    icon={account.twoFactorEnabled ? 'lock' : 'lock_open'}
                                >
                                    {account.twoFactorEnabled ? t('security.activeBadge') : t('security.inactiveBadge')}
                                </StatusBadge>
                            </div>

                            <div className="mt-5 flex flex-col gap-4">
                                {account.twoFactorEnabled ? (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#1F3D2B]/12 bg-[#FAF8F3] px-4 py-3.5">
                                        <span className="font-body text-[13.5px] text-[#355240]">
                                            {t('security.recoveryRemainingLabel')}
                                        </span>
                                        <StatusBadge tone="accent" icon="key">
                                            {t('security.recoveryRemainingCount', {
                                                count: account.recoveryCodesRemaining,
                                            })}
                                        </StatusBadge>
                                    </div>
                                ) : (
                                    <p className="rounded-[14px] border border-[#1F3D2B]/12 bg-[#FAF8F3] px-4 py-3.5 font-body text-[13.5px] leading-[1.6] text-[#355240]">
                                        {t('security.twoFaEnableDesc')}
                                    </p>
                                )}

                                <div className="flex flex-wrap items-center gap-2.5">
                                    {!account.twoFactorEnabled ? (
                                        pendingTwoFactor.active ? (
                                            <button
                                                type="button"
                                                onClick={() => setSetupModalOpen(true)}
                                                className="credix-btn-solid h-[44px] px-6 text-[13.5px]"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[18px]"
                                                    aria-hidden="true"
                                                >
                                                    qr_code_2
                                                </span>
                                                <span>{t('security.continueQrBtn')}</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={enabling}
                                                onClick={handleBegin2fa}
                                                className="credix-btn-solid h-[44px] px-6 text-[13.5px]"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[18px]"
                                                    aria-hidden="true"
                                                >
                                                    verified_user
                                                </span>
                                                <span>
                                                    {enabling ? t('security.preparing') : t('security.enable2faBtn')}
                                                </span>
                                            </button>
                                        )
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    reauthForm.clearErrors();
                                                    setReauthMode('regenerate');
                                                }}
                                                className="credix-btn h-[44px] px-5 text-[13px]"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[17px]"
                                                    aria-hidden="true"
                                                >
                                                    key
                                                </span>
                                                <span>{t('security.regenerateCodesBtn')}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    reauthForm.clearErrors();
                                                    setReauthMode('disable');
                                                }}
                                                className="inline-flex h-[44px] items-center gap-1.5 rounded-full border border-[#9B2C26]/40 bg-[#F7E4E2] px-5 font-label text-[13px] font-semibold text-[#7A1F1A] hover:bg-[#F0D3CF]"
                                            >
                                                <span
                                                    className="material-symbols-outlined text-[17px]"
                                                    aria-hidden="true"
                                                >
                                                    no_encryption
                                                </span>
                                                <span>{t('security.disable2faBtn')}</span>
                                            </button>
                                            {recoveryCodes && recoveryCodes.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setRecoveryModalOpen(true)}
                                                    className="credix-btn-purple h-[44px] px-5 text-[13px]"
                                                >
                                                    {t('security.viewRecoveryBtn')}
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* 5. Sessions & Security Summary (definition rows, no repeated mini-card grid) */}
                        <section
                            id="sesi"
                            className="scroll-mt-24 rounded-[20px] border border-[#1F3D2B]/14 bg-white p-6 sm:p-7"
                        >
                            <div className="flex items-center gap-3 border-b border-[#1F3D2B]/12 pb-4">
                                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#1F3D2B] text-[#ACBD5E]">
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        shield_lock
                                    </span>
                                </div>
                                <div className="min-w-0">
                                    <h2 className="font-title text-[18px] font-semibold text-[#1F3D2B]">
                                        {t('security.sessionsTitle')}
                                    </h2>
                                    <p className="font-body text-[13px] text-[#355240]">
                                        {t('security.sessionsSubtitle')}
                                    </p>
                                </div>
                            </div>

                            <dl className="divide-y divide-[#1F3D2B]/10">
                                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <dt className="font-label text-[13px] font-semibold text-[#355240]">
                                        {t('security.lastLoginLabel')}
                                    </dt>
                                    <dd className="font-mono text-[13px] font-semibold text-[#1F3D2B] sm:text-end">
                                        {formatDateTime(account.lastLoginAt, notRecorded)}
                                        <span className="block text-[12px] font-normal text-[#4A551F]">
                                            {account.lastLoginIp ?? t('security.ipNotRecorded')}
                                        </span>
                                    </dd>
                                </div>

                                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <dt className="font-label text-[13px] font-semibold text-[#355240]">
                                        {t('security.idleTimeoutLabel')}
                                    </dt>
                                    <dd className="font-body text-[13.5px] font-semibold text-[#1F3D2B] sm:text-end">
                                        {t('security.idleTimeoutValue', { minutes: posture.idleTimeoutMinutes })}
                                        <span className="block text-[12px] font-normal text-[#355240]">
                                            {t('security.idleTimeoutHint')}
                                        </span>
                                    </dd>
                                </div>

                                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <dt className="font-label text-[13px] font-semibold text-[#355240]">
                                        {t('security.hashLabel')}
                                    </dt>
                                    <dd className="font-mono text-[13px] font-semibold text-[#1F3D2B] sm:text-end">
                                        {t('security.hashValue', { rounds: posture.bcryptRounds })}
                                        <span className="block font-body text-[12px] font-normal text-[#355240]">
                                            {t('security.hashHint')}
                                        </span>
                                    </dd>
                                </div>

                                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <dt className="font-label text-[13px] font-semibold text-[#355240]">
                                        {t('security.transportLabel')}
                                    </dt>
                                    <dd className="font-body text-[13.5px] font-semibold text-[#1F3D2B] sm:text-end">
                                        {posture.httpsEnforced ? t('security.httpsActive') : t('security.httpLocal')} ·{' '}
                                        {posture.sessionEncrypted
                                            ? t('security.sessionEncrypted')
                                            : t('security.sessionStandard')}
                                        <span className="block text-[12px] font-normal text-[#355240]">
                                            {t('security.otpChannelLabel')}:{' '}
                                            {posture.resendConfigured
                                                ? t('security.emailProviderActive')
                                                : t('security.localLog')}
                                        </span>
                                    </dd>
                                </div>
                            </dl>

                            <div className="mt-4 flex flex-col gap-3 rounded-[14px] border border-[#9B2C26]/25 bg-[#F7E4E2]/55 p-4 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="font-label text-[13.5px] font-semibold text-[#7A1F1A]">
                                        {t('security.revokeAllTitle')}
                                    </p>
                                    <p className="mt-0.5 font-body text-[12.5px] text-[#7A1F1A]">
                                        {t('security.revokeAllDesc')}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={account.isSandbox}
                                    onClick={() => setRevokeModalOpen(true)}
                                    className="inline-flex h-[44px] w-fit shrink-0 items-center gap-1.5 rounded-full border border-[#9B2C26]/45 bg-[#F7E4E2] px-5 font-label text-[13px] font-semibold text-[#7A1F1A] hover:bg-[#F0D3CF] disabled:opacity-55"
                                >
                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                        logout
                                    </span>
                                    <span>{t('security.revokeAllBtn')}</span>
                                </button>
                            </div>
                        </section>
                    </div>
                </FeatureGate>
            </div>

            {/* Modal 1: 2FA QR Setup */}
            <Modal
                open={setupModalOpen && pendingTwoFactor.active && !account.twoFactorEnabled}
                onClose={() => setSetupModalOpen(false)}
                icon="qr_code_2"
                title={t('security.modalSetupTitle')}
                subtitle={t('security.modalSetupSubtitle')}
                size="md"
            >
                <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[210px_1fr]">
                    <div className="flex flex-col items-center gap-2">
                        {qrDataUrl ? (
                            <img
                                src={qrDataUrl}
                                alt={t('security.qrAlt')}
                                width={210}
                                height={210}
                                className="rounded-[14px] border border-[#1F3D2B]/14 bg-white p-1"
                            />
                        ) : (
                            <div className="flex h-[210px] w-[210px] items-center justify-center rounded-[14px] bg-[#E8DCC4] text-[13px] text-[#355240]">
                                {t('security.generatingQr')}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-4">
                        {pendingTwoFactor.secret && (
                            <div className="flex flex-col gap-1.5">
                                <span className="font-label text-[12px] font-semibold text-[#355240]">
                                    {t('security.manualKeyLabel')}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    <code
                                        dir="ltr"
                                        className="break-all rounded-[10px] border border-[#1F3D2B]/18 bg-white px-3 py-1.5 font-mono text-[12.5px] font-bold tracking-[0.06em] text-[#1F3D2B]"
                                    >
                                        {pendingTwoFactor.secret}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => void copyText(pendingTwoFactor.secret ?? '', 'secret')}
                                        className="credix-btn h-[40px] px-3.5 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            content_copy
                                        </span>
                                        <span>
                                            {copiedLabel === 'secret' ? t('security.copied') : t('security.copy')}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleConfirm2fa} className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="totp-confirm-code"
                                    className="font-label text-[12.5px] font-semibold text-[#1F3D2B]"
                                >
                                    {t('security.sixDigitCodeLabel')}
                                </label>
                                <input
                                    id="totp-confirm-code"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={8}
                                    placeholder="123456"
                                    value={confirmForm.data.code}
                                    onChange={(e) => confirmForm.setData('code', e.target.value)}
                                    className={`${INPUT_CLASS} font-mono text-[16px] font-bold tracking-[0.14em]`}
                                />
                                <FormError message={confirmForm.errors.code} tone="on-light" />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="submit"
                                    disabled={confirmForm.processing}
                                    className="credix-btn-solid h-[44px] px-5 text-[13px]"
                                >
                                    {confirmForm.processing ? t('security.verifying') : t('security.confirmEnableBtn')}
                                </button>
                                <button
                                    type="button"
                                    disabled={cancelling}
                                    onClick={handleCancel2fa}
                                    className="credix-btn h-[44px] px-4 text-[13px]"
                                >
                                    {t('security.cancel')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </Modal>

            {/* Modal 2: Re-auth for Regenerate / Disable 2FA */}
            <Modal
                open={reauthMode !== 'none'}
                onClose={() => setReauthMode('none')}
                icon={reauthMode === 'disable' ? 'no_encryption' : 'key'}
                title={reauthMode === 'disable' ? t('security.modalDisableTitle') : t('security.modalRegenTitle')}
                subtitle={t('security.modalReauthSubtitle')}
                size="sm"
            >
                <form onSubmit={handleReauthSubmit} className="flex flex-col gap-4">
                    {account.hasPassword && (
                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="reauth-password"
                                className="font-label text-[12.5px] font-semibold text-[#1F3D2B]"
                            >
                                {t('security.currentPasswordLabel')}
                            </label>
                            <input
                                id="reauth-password"
                                type="password"
                                autoComplete="current-password"
                                value={reauthForm.data.password}
                                onChange={(e) => reauthForm.setData('password', e.target.value)}
                                className={INPUT_CLASS}
                            />
                            <FormError message={reauthForm.errors.password} tone="on-light" />
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="reauth-code" className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                            {account.hasPassword ? t('security.reauthCodeOrLabel') : t('security.reauthCodeLabel')}
                        </label>
                        <input
                            id="reauth-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="123456"
                            value={reauthForm.data.code}
                            onChange={(e) => reauthForm.setData('code', e.target.value)}
                            className={`${INPUT_CLASS} font-mono font-semibold tracking-[0.1em]`}
                        />
                        <FormError message={reauthForm.errors.code} tone="on-light" />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setReauthMode('none')}
                            className="credix-btn h-[44px] px-4 text-[13px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={reauthForm.processing}
                            className={`inline-flex h-[44px] items-center rounded-full px-5 font-label text-[13px] font-semibold disabled:opacity-60 ${
                                reauthMode === 'disable'
                                    ? 'bg-[#9B2C26] text-white hover:bg-[#7A1F1A]'
                                    : 'bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B]'
                            }`}
                        >
                            {reauthForm.processing
                                ? t('security.processing')
                                : reauthMode === 'disable'
                                  ? t('security.confirmDisableBtn')
                                  : t('security.regenerateCodesBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal 3: One-Time Recovery Codes */}
            <Modal
                open={recoveryModalOpen && Boolean(recoveryCodes && recoveryCodes.length > 0)}
                onClose={() => setRecoveryModalOpen(false)}
                icon="key"
                title={t('security.modalRecoveryTitle')}
                subtitle={t('security.modalRecoverySubtitle')}
                size="md"
                footer={
                    recoveryCodes && (
                        <>
                            <button
                                type="button"
                                onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                                className="credix-btn-purple h-[44px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    content_copy
                                </span>
                                <span>{copiedLabel === 'codes' ? t('security.copied') : t('security.copyAll')}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => downloadRecoveryCodes(recoveryCodes)}
                                className="credix-btn-solid h-[44px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    download
                                </span>
                                <span>{t('security.downloadTxt')}</span>
                            </button>
                        </>
                    )
                }
            >
                {recoveryCodes && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {recoveryCodes.map((code) => (
                            <code
                                key={code}
                                dir="ltr"
                                className="rounded-[12px] border border-[#ACBD5E]/35 bg-[#13261B] px-3 py-2.5 text-center font-mono text-[13.5px] font-bold tracking-[0.06em] text-[#FAF8F3]"
                            >
                                {code}
                            </code>
                        ))}
                    </div>
                )}
            </Modal>

            {/* Modal 4: Confirm Revoke All Sessions */}
            <Modal
                open={revokeModalOpen}
                onClose={() => setRevokeModalOpen(false)}
                icon="logout"
                title={t('security.modalRevokeTitle')}
                subtitle={t('security.modalRevokeSubtitle')}
                size="sm"
            >
                <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={() => setRevokeModalOpen(false)}
                        className="credix-btn h-[44px] px-4 text-[13px]"
                    >
                        {t('security.cancel')}
                    </button>
                    <button
                        type="button"
                        disabled={revokingSessions}
                        onClick={handleRevokeAllSessions}
                        className="inline-flex h-[44px] items-center rounded-full bg-[#9B2C26] px-5 font-label text-[13px] font-semibold text-white hover:bg-[#7A1F1A] disabled:opacity-60"
                    >
                        {revokingSessions ? t('security.revoking') : t('security.confirmRevokeBtn')}
                    </button>
                </div>
            </Modal>
        </AppShell>
    );
}
