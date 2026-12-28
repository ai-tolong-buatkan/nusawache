import { router, useForm, usePage } from '@inertiajs/react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';

import { FeatureGate } from '../../components/FeatureGate';
import { FormError } from '../../components/FormError';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { AppShell, type SharedPageProps } from '../../layouts/AppShell';

interface SecurityProps {
    account: {
        email: string;
        provider: string | null;
        hasPassword: boolean;
        emailVerified: boolean;
        emailVerifiedAt: string | null;
        twoFactorEnabled: boolean;
        twoFactorConfirmedAt: string | null;
        recoveryCodesRemaining: number;
        isSandbox: boolean;
    };
    pendingTwoFactor: {
        active: boolean;
        secret: string | null;
        otpauthUri: string | null;
    };
    posture?: {
        sessionEncrypted: boolean;
        bcryptRounds: number;
        resendConfigured: boolean;
        httpsEnforced: boolean;
    };
}

export default function SecurityIndex({ account, pendingTwoFactor }: SecurityProps) {
    const page = usePage<SharedPageProps>();
    const recoveryCodes = Array.isArray(page.flash?.recovery_codes) ? (page.flash?.recovery_codes as string[]) : null;

    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
    const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
    const [resending, setResending] = useState(false);
    const [resendError, setResendError] = useState<string | null>(null);
    const [enabling, setEnabling] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [setupModalOpen, setSetupModalOpen] = useState(false);
    const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
    const [reauthMode, setReauthMode] = useState<'none' | 'regenerate' | 'disable'>('none');

    const confirmForm = useForm({ code: '' });
    const reauthForm = useForm({ password: '', code: '' });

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
            'Nusawache - Kode Pemulihan 2FA Sekali Pakai',
            `Akun: ${account.email}`,
            'Simpan berkas ini di tempat aman. Setiap kode hanya dapat dipakai satu kali.',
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

    const handleResendVerification = () => {
        setResendError(null);
        setResending(true);
        router.post(
            '/security/email/resend',
            {},
            {
                preserveScroll: true,
                onError: (errors) => {
                    setResendError(errors.email ?? 'Gagal mengirim ulang email verifikasi.');
                },
                onFinish: () => setResending(false),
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

    return (
        <AppShell activeNav="security" breadcrumb="Keamanan & 2FA">
            <PageHeader
                icon="shield_lock"
                title="Keamanan"
                accent="Akun & 2FA"
                subtitle={account.email}
                badge={
                    <StatusBadge
                        tone={account.twoFactorEnabled ? 'ok' : 'warn'}
                        icon={account.twoFactorEnabled ? 'verified_user' : 'gpp_maybe'}
                    >
                        {account.twoFactorEnabled ? '2FA Aktif' : '2FA Nonaktif'}
                    </StatusBadge>
                }
            />

            <FeatureGate featureKey="security.account" minTier="free">
                <section className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-[960px]">
                    {/* Card 1: Email Verification */}
                    <article className="credix-card rounded-[24px] p-6 flex flex-col justify-between gap-5">
                        <div className="flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="w-10 h-10 rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        mark_email_read
                                    </span>
                                </div>
                                <StatusBadge
                                    tone={account.emailVerified ? 'ok' : 'warn'}
                                    icon={account.emailVerified ? 'check_circle' : 'schedule'}
                                >
                                    {account.emailVerified ? 'Terverifikasi' : 'Belum Verifikasi'}
                                </StatusBadge>
                            </div>

                            <div>
                                <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                    Verifikasi Email
                                </h2>
                                <p className="font-mono text-[13px] font-semibold text-[#4A551F] mt-1 break-all">
                                    {account.email}
                                </p>
                                <p className="font-body text-[13px] text-[#355240] mt-1">
                                    Digunakan untuk pemulihan kata sandi dan notifikasi penting.
                                </p>
                            </div>
                        </div>

                        {!account.emailVerified ? (
                            <div className="flex flex-col gap-2">
                                <button
                                    type="button"
                                    disabled={resending}
                                    onClick={handleResendVerification}
                                    className="credix-btn-solid w-fit h-[42px] px-5 text-[13px]"
                                >
                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                        send
                                    </span>
                                    <span>{resending ? 'Mengirim...' : 'Kirim Ulang Verifikasi'}</span>
                                </button>
                                <FormError message={resendError ?? undefined} tone="on-light" />
                            </div>
                        ) : (
                            <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-3.5 py-2.5 flex items-center gap-2 font-body text-[12.5px] text-[#15473E]">
                                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                    verified
                                </span>
                                <span>Email akun siap menerima peringatan keamanan.</span>
                            </div>
                        )}
                    </article>

                    {/* Card 2: 2FA TOTP */}
                    <article className="credix-card rounded-[24px] p-6 flex flex-col justify-between gap-5">
                        <div className="flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="w-10 h-10 rounded-[12px] bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        phonelink_lock
                                    </span>
                                </div>
                                <StatusBadge
                                    tone={account.twoFactorEnabled ? 'ok' : 'neutral'}
                                    icon={account.twoFactorEnabled ? 'lock' : 'lock_open'}
                                >
                                    {account.twoFactorEnabled ? 'Aktif' : 'Belum Aktif'}
                                </StatusBadge>
                            </div>

                            <div>
                                <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                    Autentikasi Dua Faktor (2FA)
                                </h2>
                                <p className="font-body text-[13px] text-[#355240] mt-1">
                                    Kode 6 digit dari Google Authenticator atau Authy saat masuk.
                                </p>
                            </div>

                            {account.twoFactorEnabled && (
                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <span className="font-body text-[12.5px] text-[#355240]">Kode pemulihan</span>
                                    <StatusBadge tone="accent" icon="key">
                                        {account.recoveryCodesRemaining} / 8 tersisa
                                    </StatusBadge>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {!account.twoFactorEnabled ? (
                                pendingTwoFactor.active ? (
                                    <button
                                        type="button"
                                        onClick={() => setSetupModalOpen(true)}
                                        className="credix-btn-solid h-[42px] px-5 text-[13px]"
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            qr_code_2
                                        </span>
                                        <span>Lanjutkan Setup QR</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={enabling}
                                        onClick={handleBegin2fa}
                                        className="credix-btn-solid h-[42px] px-5 text-[13px]"
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            verified_user
                                        </span>
                                        <span>{enabling ? 'Menyiapkan...' : 'Aktifkan 2FA'}</span>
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
                                        className="credix-btn h-[40px] px-4 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            key
                                        </span>
                                        <span>Kode Baru</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            reauthForm.clearErrors();
                                            setReauthMode('disable');
                                        }}
                                        className="inline-flex h-[40px] items-center gap-1.5 rounded-full border border-[#9B2C26]/35 bg-[#F7E4E2] px-4 font-label text-[12.5px] font-semibold text-[#7A1F1A] hover:bg-[#F0D3CF]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            no_encryption
                                        </span>
                                        <span>Matikan 2FA</span>
                                    </button>
                                    {recoveryCodes && recoveryCodes.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setRecoveryModalOpen(true)}
                                            className="credix-btn-purple h-[40px] px-4 text-[12.5px]"
                                        >
                                            Lihat Kode Pemulihan
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </article>
                </section>
            </FeatureGate>

            {/* Modal 1: 2FA QR Setup */}
            <Modal
                open={setupModalOpen && pendingTwoFactor.active && !account.twoFactorEnabled}
                onClose={() => setSetupModalOpen(false)}
                icon="qr_code_2"
                title="Aktifkan Autentikasi 2FA"
                subtitle="Pindai QR lalu masukkan kode 6 digit dari aplikasi authenticator."
                size="md"
            >
                <div className="grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-5 items-center">
                    <div className="flex flex-col items-center gap-2">
                        {qrDataUrl ? (
                            <img
                                src={qrDataUrl}
                                alt="Kode QR setup 2FA Nusawache"
                                width={210}
                                height={210}
                                className="rounded-[14px] border border-[#1F3D2B]/14 bg-white p-1"
                            />
                        ) : (
                            <div className="w-[210px] h-[210px] rounded-[14px] bg-[#E8DCC4] flex items-center justify-center text-[13px] text-[#355240]">
                                Membuat QR...
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-4">
                        {pendingTwoFactor.secret && (
                            <div className="flex flex-col gap-1.5">
                                <span className="font-label text-[12px] font-semibold text-[#355240]">
                                    Kunci Manual
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    <code
                                        dir="ltr"
                                        className="rounded-[10px] bg-white border border-[#1F3D2B]/18 px-3 py-1.5 font-mono text-[12.5px] font-bold tracking-[0.06em] text-[#1F3D2B] break-all"
                                    >
                                        {pendingTwoFactor.secret}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => void copyText(pendingTwoFactor.secret ?? '', 'secret')}
                                        className="credix-btn h-[36px] px-3 text-[12px]"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            content_copy
                                        </span>
                                        <span>{copiedLabel === 'secret' ? 'Tersalin' : 'Salin'}</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleConfirm2fa} className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1">
                                <label
                                    htmlFor="totp-confirm-code"
                                    className="font-label text-[12px] font-semibold text-[#355240]"
                                >
                                    Kode 6 Digit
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
                                    className="min-h-[44px] w-full rounded-[12px] border border-[#1F3D2B]/24 bg-white px-4 font-mono text-[16px] font-bold tracking-[0.14em] text-[#1F3D2B]"
                                />
                                <FormError message={confirmForm.errors.code} tone="on-light" />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="submit"
                                    disabled={confirmForm.processing}
                                    className="credix-btn-solid h-[42px] px-5 text-[13px]"
                                >
                                    {confirmForm.processing ? 'Memverifikasi...' : 'Konfirmasi & Aktifkan'}
                                </button>
                                <button
                                    type="button"
                                    disabled={cancelling}
                                    onClick={handleCancel2fa}
                                    className="credix-btn h-[42px] px-4 text-[13px]"
                                >
                                    Batal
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
                title={reauthMode === 'disable' ? 'Matikan Autentikasi 2FA' : 'Buat Ulang Kode Pemulihan'}
                subtitle="Konfirmasi kata sandi atau kode authenticator 6 digit Anda."
                size="sm"
            >
                <form onSubmit={handleReauthSubmit} className="flex flex-col gap-4">
                    {account.hasPassword && (
                        <div className="flex flex-col gap-1">
                            <label
                                htmlFor="reauth-password"
                                className="font-label text-[12px] font-semibold text-[#355240]"
                            >
                                Kata Sandi Saat Ini
                            </label>
                            <input
                                id="reauth-password"
                                type="password"
                                autoComplete="current-password"
                                value={reauthForm.data.password}
                                onChange={(e) => reauthForm.setData('password', e.target.value)}
                                className="min-h-[44px] rounded-[12px] border border-[#1F3D2B]/22 bg-white px-4 text-[14px] text-[#1F3D2B]"
                            />
                            <FormError message={reauthForm.errors.password} tone="on-light" />
                        </div>
                    )}

                    <div className="flex flex-col gap-1">
                        <label htmlFor="reauth-code" className="font-label text-[12px] font-semibold text-[#355240]">
                            {account.hasPassword ? 'Atau Kode 6 Digit Authenticator' : 'Kode 6 Digit Authenticator'}
                        </label>
                        <input
                            id="reauth-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="123456"
                            value={reauthForm.data.code}
                            onChange={(e) => reauthForm.setData('code', e.target.value)}
                            className="min-h-[44px] rounded-[12px] border border-[#1F3D2B]/22 bg-white px-4 font-mono text-[14px] font-semibold tracking-[0.1em] text-[#1F3D2B]"
                        />
                        <FormError message={reauthForm.errors.code} tone="on-light" />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setReauthMode('none')}
                            className="credix-btn h-[42px] px-4 text-[13px]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={reauthForm.processing}
                            className={`inline-flex h-[42px] items-center rounded-full px-5 font-label text-[13px] font-semibold disabled:opacity-60 ${
                                reauthMode === 'disable'
                                    ? 'bg-[#9B2C26] text-white hover:bg-[#7A1F1A]'
                                    : 'bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B]'
                            }`}
                        >
                            {reauthForm.processing
                                ? 'Memproses...'
                                : reauthMode === 'disable'
                                  ? 'Ya, Matikan 2FA'
                                  : 'Buat Kode Baru'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal 3: One-Time Recovery Codes */}
            <Modal
                open={recoveryModalOpen && Boolean(recoveryCodes && recoveryCodes.length > 0)}
                onClose={() => setRecoveryModalOpen(false)}
                icon="key"
                title="Simpan 8 Kode Pemulihan"
                subtitle="Hanya ditampilkan satu kali. Pakai bila ponsel authenticator hilang."
                size="md"
                footer={
                    recoveryCodes && (
                        <>
                            <button
                                type="button"
                                onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                                className="credix-btn-purple h-[40px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    content_copy
                                </span>
                                <span>{copiedLabel === 'codes' ? 'Tersalin' : 'Salin Semua'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => downloadRecoveryCodes(recoveryCodes)}
                                className="credix-btn-solid h-[40px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    download
                                </span>
                                <span>Unduh .txt</span>
                            </button>
                        </>
                    )
                }
            >
                {recoveryCodes && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {recoveryCodes.map((code) => (
                            <code
                                key={code}
                                dir="ltr"
                                className="rounded-[12px] bg-[#13261B] border border-[#ACBD5E]/35 px-3 py-2.5 text-center font-mono text-[13.5px] font-bold tracking-[0.06em] text-[#FAF8F3]"
                            >
                                {code}
                            </code>
                        ))}
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
