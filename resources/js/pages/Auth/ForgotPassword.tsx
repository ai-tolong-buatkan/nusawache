import { Link, useForm, usePage } from '@inertiajs/react';
import { EnvelopeSimpleIcon } from '@phosphor-icons/react/dist/csr/EnvelopeSimple';
import { type FormEvent } from 'react';

import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import { FormError } from '../../components/FormError';
import type { SharedPageProps } from '../../layouts/AppShell';

export default function ForgotPassword() {
    const page = usePage<SharedPageProps>();
    const statusMessage = typeof page.props.status === 'string' ? page.props.status : null;
    const form = useForm({ email: '' });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/forgot-password', { preserveScroll: true });
    };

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
                            <EnvelopeSimpleIcon weight="duotone" size={30} />
                        </span>
                        <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] text-[#1F3D2B]">
                            Lupa Kata Sandi
                        </h1>
                        <p className="text-[14.5px] leading-[1.6] text-[#355240]">
                            Masukkan email toko terdaftar. Jika cocok, kami kirim tautan sekali pakai yang berlaku 60
                            menit.
                        </p>
                    </div>

                    <form
                        onSubmit={handleSubmit}
                        className="w-full rounded-[24px] bg-[#1F3D2B] border border-[#13261B] p-6 sm:p-7 flex flex-col gap-4 text-[#FAF8F3] credix-shadow"
                    >
                        {statusMessage && (
                            <div
                                role="status"
                                className="rounded-[12px] bg-[#E1F0ED] text-[#15473E] px-4 py-3 text-[13.5px] font-medium leading-[1.5]"
                            >
                                {statusMessage}
                            </div>
                        )}

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="forgot-email"
                                className="font-label text-[13px] font-semibold text-[#E8DCC4]"
                            >
                                Email Toko Terdaftar
                            </label>
                            <input
                                id="forgot-email"
                                type="email"
                                autoComplete="email"
                                required
                                placeholder="nama@tokoanda.id"
                                value={form.data.email}
                                onChange={(e) => form.setData('email', e.target.value)}
                                className="min-h-[48px] w-full rounded-full border border-[#E8DCC4]/35 bg-[#355240]/65 px-5 text-[15px] text-[#FAF8F3] placeholder:text-[#E8DCC4]/55"
                            />
                            <FormError message={form.errors.email} tone="on-dark" />
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="min-h-[46px] w-full rounded-full bg-[#E8DCC4] text-[#1F3D2B] font-label text-[14.5px] font-semibold hover:bg-[#DFD1B4] transition-colors disabled:opacity-60"
                        >
                            {form.processing ? 'Mengirim Tautan...' : 'Kirim Tautan Reset'}
                        </button>

                        <div className="flex items-center justify-center pt-2 border-t border-white/12 text-[13.5px]">
                            <Link
                                href="/login"
                                className="text-[#ACBD5E] font-semibold underline underline-offset-4 hover:text-[#FAF8F3]"
                            >
                                Kembali ke halaman Masuk
                            </Link>
                        </div>
                    </form>
                </div>
            </main>

            <CredixFooter />
        </div>
    );
}
