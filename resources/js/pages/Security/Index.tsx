import { router, useForm, usePage } from '@inertiajs/react';
import { CheckCircleIcon } from '@phosphor-icons/react/dist/csr/CheckCircle';
import { CopyIcon } from '@phosphor-icons/react/dist/csr/Copy';
import { DownloadSimpleIcon } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react/dist/csr/EnvelopeSimple';
import { KeyIcon } from '@phosphor-icons/react/dist/csr/Key';
import { LockKeyIcon } from '@phosphor-icons/react/dist/csr/LockKey';
import { ShieldCheckIcon } from '@phosphor-icons/react/dist/csr/ShieldCheck';
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';

import { FormError } from '../../components/FormError';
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
    posture: {
        sessionEncrypted: boolean;
        bcryptRounds: number;
        resendConfigured: boolean;
        httpsEnforced: boolean;
    };
}

export default function SecurityIndex({ account, pendingTwoFactor, posture }: SecurityProps) {
    const page = usePage<SharedPageProps>();
    const recoveryCodes = Array.isArray(page.flash?.recovery_codes) ? (page.flash?.recovery_codes as string[]) : null;

    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
    const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
    const [resending, setResending] = useState(false);
    const [resendError, setResendError] = useState<string | null>(null);
    const [enabling, setEnabling] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [reauthMode, setReauthMode] = useState<'none' | 'regenerate' | 'disable'>('none');

    const confirmForm = useForm({ code: '' });
    const reauthForm = useForm({ password: '', code: '' });

    useEffect(() => {
        let active = true;
        if (pendingTwoFactor.active && pendingTwoFactor.otpauthUri) {
            void QRCode.toDataURL(pendingTwoFactor.otpauthUri, {
                width: 220,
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
                onFinish: () => setCancelling(false),
            },
        );
    };

    const handleConfirm2fa = (event: FormEvent) => {
        event.preventDefault();
        confirmForm.post('/security/2fa/confirm', {
            preserveScroll: true,
            onSuccess: () => confirmForm.reset(),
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
            <div className="flex flex-col gap-5 max-w-[980px]">
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6">
                    <div className="flex items-start gap-3 mb-5">
                        <span
                            aria-hidden="true"
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#EDF1DC] text-[#1F3D2B] border border-[#4A551F]/20"
                        >
                            <ShieldCheckIcon weight="duotone" size={24} />
                        </span>
                        <div>
                            <h1 className="font-display text-[22px] sm:text-[26px] font-bold tracking-[-0.02em] text-[#1F3D2B]">
                                Keamanan Akun &amp; Autentikasi Dua Faktor
                            </h1>
                            <p className="font-body text-[14px] text-[#355240] mt-1">
                                Ringkasan konfigurasi aktif yang sedang berjalan pada server dan akun{' '}
                                <span className="font-semibold text-[#1F3D2B]">{account.email}</span>.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                            <p className="font-label text-[12px] text-[#355240]">Enkripsi Sesi DB</p>
                            <p className="mt-1 inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-[#1F3D2B]">
                                {posture.sessionEncrypted ? (
                                    <CheckCircleIcon weight="duotone" size={18} className="text-[#15473E]" />
                                ) : (
                                    <WarningCircleIcon weight="duotone" size={18} className="text-[#613E0E]" />
                                )}
                                <span>{posture.sessionEncrypted ? 'Aktif (APP_KEY)' : 'Nonaktif'}</span>
                            </p>
                        </div>
                        <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                            <p className="font-label text-[12px] text-[#355240]">Hash Kata Sandi</p>
                            <p className="mt-1 inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-[#1F3D2B]">
                                <CheckCircleIcon weight="duotone" size={18} className="text-[#15473E]" />
                                <span>bcrypt ({posture.bcryptRounds} rounds)</span>
                            </p>
                        </div>
                        <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                            <p className="font-label text-[12px] text-[#355240]">Layanan Email Resend</p>
                            <p className="mt-1 inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-[#1F3D2B]">
                                {posture.resendConfigured ? (
                                    <CheckCircleIcon weight="duotone" size={18} className="text-[#15473E]" />
                                ) : (
                                    <WarningCircleIcon weight="duotone" size={18} className="text-[#613E0E]" />
                                )}
                                <span>{posture.resendConfigured ? 'Terhubung' : 'Mode log lokal'}</span>
                            </p>
                        </div>
                        <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-3.5">
                            <p className="font-label text-[12px] text-[#355240]">Mode HSTS / HTTPS</p>
                            <p className="mt-1 inline-flex items-center gap-1.5 font-display text-[15px] font-bold text-[#1F3D2B]">
                                {posture.httpsEnforced ? (
                                    <CheckCircleIcon weight="duotone" size={18} className="text-[#15473E]" />
                                ) : (
                                    <WarningCircleIcon weight="duotone" size={18} className="text-[#613E0E]" />
                                )}
                                <span>{posture.httpsEnforced ? 'HTTPS aktif' : 'HTTP lokal'}</span>
                            </p>
                        </div>
                    </div>
                </section>

                {/* Email Verification Card */}
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <span
                                aria-hidden="true"
                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#F3ECDE] text-[#1F3D2B]"
                            >
                                <EnvelopeSimpleIcon weight="duotone" size={22} />
                            </span>
                            <div>
                                <h2 className="font-display text-[18px] font-bold text-[#1F3D2B]">Verifikasi Email</h2>
                                <p className="font-body text-[14px] text-[#355240] mt-0.5">
                                    {account.emailVerified
                                        ? `Alamat email ${account.email} sudah terverifikasi.`
                                        : `Alamat email ${account.email} belum dikonfirmasi. Tautan verifikasi berlaku 24 jam dan hanya sekali pakai.`}
                                </p>
                            </div>
                        </div>

                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-label text-[12.5px] font-semibold ${
                                account.emailVerified
                                    ? 'bg-[#E1F0ED] text-[#15473E] border border-[#1E5C50]/28'
                                    : 'bg-[#F7EEDB] text-[#613E0E] border border-[#855718]/28'
                            }`}
                        >
                            {account.emailVerified ? (
                                <CheckCircleIcon weight="duotone" size={16} />
                            ) : (
                                <WarningCircleIcon weight="duotone" size={16} />
                            )}
                            <span>{account.emailVerified ? 'Terverifikasi' : 'Menunggu Verifikasi'}</span>
                        </span>
                    </div>

                    {!account.emailVerified && (
                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                disabled={resending}
                                onClick={handleResendVerification}
                                className="self-start inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1F3D2B] px-5 font-label text-[13.5px] font-semibold text-[#FAF8F3] hover:bg-[#13261B] disabled:opacity-60"
                            >
                                <EnvelopeSimpleIcon weight="bold" size={17} aria-hidden="true" />
                                <span>{resending ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}</span>
                            </button>
                            <FormError message={resendError ?? undefined} tone="on-light" />
                        </div>
                    )}
                </section>

                {/* One-time Recovery Codes Reveal */}
                {recoveryCodes && recoveryCodes.length > 0 && (
                    <section
                        aria-labelledby="recovery-title"
                        className="rounded-[24px] bg-[#1F3D2B] text-[#FAF8F3] border border-[#ACBD5E]/40 p-5 sm:p-6 flex flex-col gap-4"
                    >
                        <div className="flex items-start gap-3">
                            <KeyIcon weight="duotone" size={26} className="text-[#ACBD5E] shrink-0 mt-0.5" />
                            <div>
                                <h2 id="recovery-title" className="font-display text-[19px] font-bold">
                                    Simpan 8 Kode Pemulihan Anda Sekarang
                                </h2>
                                <p className="font-body text-[14px] text-[#E8DCC4] mt-1">
                                    Kode ini hanya ditampilkan <strong>satu kali</strong> dan disimpan di server dalam
                                    bentuk hash SHA-256. Gunakan salah satu jika ponsel authenticator hilang.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {recoveryCodes.map((code) => (
                                <code
                                    key={code}
                                    dir="ltr"
                                    className="rounded-[12px] bg-[#13261B] border border-[#ACBD5E]/35 px-3 py-2.5 text-center font-mono text-[14px] font-bold tracking-[0.06em] text-[#FAF8F3]"
                                >
                                    {code}
                                </code>
                            ))}
                        </div>

                        <div className="flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ACBD5E] px-5 font-label text-[13.5px] font-semibold text-[#1F3D2B] hover:bg-[#98A84B]"
                            >
                                <CopyIcon weight="bold" size={16} aria-hidden="true" />
                                <span>{copiedLabel === 'codes' ? 'Tersalin' : 'Salin Semua Kode'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => downloadRecoveryCodes(recoveryCodes)}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#E8DCC4] px-5 font-label text-[13.5px] font-semibold text-[#1F3D2B] hover:bg-[#DFD1B4]"
                            >
                                <DownloadSimpleIcon weight="bold" size={16} aria-hidden="true" />
                                <span>Unduh .txt</span>
                            </button>
                        </div>
                    </section>
                )}

                {/* 2FA TOTP Card */}
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-5 sm:p-6 flex flex-col gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <span
                                aria-hidden="true"
                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#F3ECDE] text-[#1F3D2B]"
                            >
                                <LockKeyIcon weight="duotone" size={22} />
                            </span>
                            <div>
                                <h2 className="font-display text-[18px] font-bold text-[#1F3D2B]">
                                    Autentikasi Dua Faktor (TOTP)
                                </h2>
                                <p className="font-body text-[14px] text-[#355240] mt-0.5 max-w-[58ch]">
                                    Lindungi login dengan kode 6 digit berubah tiap 30 detik dari Google Authenticator,
                                    Authy, atau pengelola kata sandi.
                                </p>
                            </div>
                        </div>

                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-label text-[12.5px] font-semibold ${
                                account.twoFactorEnabled
                                    ? 'bg-[#E1F0ED] text-[#15473E] border border-[#1E5C50]/28'
                                    : 'bg-[#F3ECDE] text-[#355240] border border-[#1F3D2B]/18'
                            }`}
                        >
                            {account.twoFactorEnabled ? (
                                <CheckCircleIcon weight="duotone" size={16} />
                            ) : (
                                <WarningCircleIcon weight="duotone" size={16} />
                            )}
                            <span>{account.twoFactorEnabled ? 'Aktif' : 'Belum Aktif'}</span>
                        </span>
                    </div>

                    {!account.twoFactorEnabled && !pendingTwoFactor.active && (
                        <button
                            type="button"
                            disabled={enabling}
                            onClick={handleBegin2fa}
                            className="self-start inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#1F3D2B] px-6 font-label text-[14px] font-semibold text-[#FAF8F3] hover:bg-[#13261B] disabled:opacity-60"
                        >
                            <ShieldCheckIcon weight="duotone" size={19} aria-hidden="true" />
                            <span>{enabling ? 'Menyiapkan QR...' : 'Aktifkan 2FA'}</span>
                        </button>
                    )}

                    {!account.twoFactorEnabled && pendingTwoFactor.active && pendingTwoFactor.secret && (
                        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 rounded-[20px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-5">
                            <div className="flex flex-col items-center justify-center gap-2">
                                {qrDataUrl ? (
                                    <img
                                        src={qrDataUrl}
                                        alt="Kode QR setup 2FA Nusawache"
                                        width={220}
                                        height={220}
                                        className="rounded-[14px] border border-[#1F3D2B]/14 bg-white p-1"
                                    />
                                ) : (
                                    <div className="w-[220px] h-[220px] rounded-[14px] bg-[#E8DCC4] flex items-center justify-center text-[13px] text-[#355240]">
                                        Membuat kode QR...
                                    </div>
                                )}
                                <p className="font-body text-[12px] text-[#355240] text-center">
                                    QR dibuat langsung di browser Anda
                                </p>
                            </div>

                            <div className="flex flex-col gap-4">
                                <div>
                                    <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B] mb-1.5">
                                        1. Pindai QR atau salin kunci manual berikut:
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <code
                                            dir="ltr"
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/18 px-3 py-2 font-mono text-[13px] font-bold tracking-[0.06em] text-[#1F3D2B] break-all"
                                        >
                                            {pendingTwoFactor.secret}
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() => void copyText(pendingTwoFactor.secret ?? '', 'secret')}
                                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#E8DCC4] px-4 font-label text-[12.5px] font-semibold text-[#1F3D2B] hover:bg-[#DFD1B4]"
                                        >
                                            <CopyIcon weight="bold" size={14} aria-hidden="true" />
                                            <span>{copiedLabel === 'secret' ? 'Tersalin' : 'Salin'}</span>
                                        </button>
                                    </div>
                                </div>

                                <form onSubmit={handleConfirm2fa} className="flex flex-col gap-3">
                                    <label
                                        htmlFor="totp-confirm-code"
                                        className="font-label text-[12.5px] font-semibold text-[#1F3D2B]"
                                    >
                                        2. Masukkan 6 digit kode dari aplikasi authenticator:
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <input
                                            id="totp-confirm-code"
                                            type="text"
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            maxLength={8}
                                            placeholder="123456"
                                            value={confirmForm.data.code}
                                            onChange={(e) => confirmForm.setData('code', e.target.value)}
                                            className="min-h-[44px] w-[170px] rounded-full border border-[#1F3D2B]/24 bg-white px-4 font-mono text-[16px] font-bold tracking-[0.14em] text-[#1F3D2B]"
                                        />
                                        <button
                                            type="submit"
                                            disabled={confirmForm.processing}
                                            className="inline-flex min-h-[44px] items-center rounded-full bg-[#1F3D2B] px-5 font-label text-[13.5px] font-semibold text-[#FAF8F3] hover:bg-[#13261B] disabled:opacity-60"
                                        >
                                            {confirmForm.processing ? 'Memverifikasi...' : 'Konfirmasi & Aktifkan'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={cancelling}
                                            onClick={handleCancel2fa}
                                            className="inline-flex min-h-[44px] items-center rounded-full border border-[#1F3D2B]/24 bg-white px-4 font-label text-[13px] font-semibold text-[#355240] hover:bg-[#E8DCC4]"
                                        >
                                            Batal
                                        </button>
                                    </div>
                                    <FormError message={confirmForm.errors.code} tone="on-light" />
                                </form>
                            </div>
                        </div>
                    )}

                    {account.twoFactorEnabled && (
                        <div className="flex flex-col gap-4">
                            <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/10 p-4 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                                        Kode Pemulihan Tersisa
                                    </p>
                                    <p className="font-body text-[13.5px] text-[#355240]">
                                        {account.recoveryCodesRemaining} dari 8 kode sekali pakai masih tersedia.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            reauthForm.clearErrors();
                                            setReauthMode(reauthMode === 'regenerate' ? 'none' : 'regenerate');
                                        }}
                                        className="inline-flex min-h-[44px] items-center rounded-full bg-[#E8DCC4] border border-[#1F3D2B]/20 px-4 font-label text-[13px] font-semibold text-[#1F3D2B] hover:bg-[#DFD1B4]"
                                    >
                                        Buat Ulang Kode Pemulihan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            reauthForm.clearErrors();
                                            setReauthMode(reauthMode === 'disable' ? 'none' : 'disable');
                                        }}
                                        className="inline-flex min-h-[44px] items-center rounded-full border border-[#9B2C26]/35 bg-[#F7E4E2] px-4 font-label text-[13px] font-semibold text-[#7A1F1A] hover:bg-[#F0D3CF]"
                                    >
                                        Nonaktifkan 2FA
                                    </button>
                                </div>
                            </div>

                            {reauthMode !== 'none' && (
                                <form
                                    onSubmit={handleReauthSubmit}
                                    className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/16 p-4 flex flex-col gap-3"
                                >
                                    <p className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                        {reauthMode === 'disable'
                                            ? 'Konfirmasi identitas untuk menonaktifkan 2FA:'
                                            : 'Konfirmasi identitas untuk mengganti 8 kode pemulihan:'}
                                    </p>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {account.hasPassword && (
                                            <div className="flex flex-col gap-1">
                                                <label
                                                    htmlFor="reauth-password"
                                                    className="font-label text-[12px] font-semibold text-[#355240]"
                                                >
                                                    Kata sandi saat ini
                                                </label>
                                                <input
                                                    id="reauth-password"
                                                    type="password"
                                                    autoComplete="current-password"
                                                    value={reauthForm.data.password}
                                                    onChange={(e) => reauthForm.setData('password', e.target.value)}
                                                    className="min-h-[44px] rounded-full border border-[#1F3D2B]/22 bg-white px-4 text-[14px] text-[#1F3D2B]"
                                                />
                                                <FormError message={reauthForm.errors.password} tone="on-light" />
                                            </div>
                                        )}
                                        <div className="flex flex-col gap-1">
                                            <label
                                                htmlFor="reauth-code"
                                                className="font-label text-[12px] font-semibold text-[#355240]"
                                            >
                                                {account.hasPassword
                                                    ? 'Atau kode authenticator 6 digit'
                                                    : 'Kode authenticator 6 digit'}
                                            </label>
                                            <input
                                                id="reauth-code"
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                placeholder="123456"
                                                value={reauthForm.data.code}
                                                onChange={(e) => reauthForm.setData('code', e.target.value)}
                                                className="min-h-[44px] rounded-full border border-[#1F3D2B]/22 bg-white px-4 font-mono text-[14px] font-semibold tracking-[0.1em] text-[#1F3D2B]"
                                            />
                                            <FormError message={reauthForm.errors.code} tone="on-light" />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="submit"
                                            disabled={reauthForm.processing}
                                            className={`inline-flex min-h-[44px] items-center rounded-full px-5 font-label text-[13.5px] font-semibold disabled:opacity-60 ${
                                                reauthMode === 'disable'
                                                    ? 'bg-[#9B2C26] text-white hover:bg-[#7A1F1A]'
                                                    : 'bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B]'
                                            }`}
                                        >
                                            {reauthForm.processing
                                                ? 'Memproses...'
                                                : reauthMode === 'disable'
                                                  ? 'Ya, Nonaktifkan 2FA'
                                                  : 'Buat Kode Baru'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setReauthMode('none')}
                                            className="inline-flex min-h-[44px] items-center rounded-full border border-[#1F3D2B]/22 bg-white px-4 font-label text-[13px] font-semibold text-[#355240]"
                                        >
                                            Batal
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}
                </section>
            </div>
        </AppShell>
    );
}
