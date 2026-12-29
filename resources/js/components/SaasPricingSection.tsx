import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import {
    checkoutSaasPlan,
    type BillingCycle,
    type CheckoutQuoteResponse,
    type MidtransClientProp,
    type SaasPlanProp,
} from '../lib/midtransSnap';
import { PlanTierBadge, StatusBadge } from './StatusBadge';

interface SaasPricingSectionProps {
    plans: SaasPlanProp[];
    signedIn: boolean;
    currentPlan?: string | null;
    canPurchase?: boolean;
    midtrans?: MidtransClientProp;
    initialHighlightPlan?: string | null;
    initialCycle?: BillingCycle;
    voucherCode?: string;
    quotesByTier?: Partial<Record<'plus' | 'pro', CheckoutQuoteResponse | null>>;
    onCycleChange?: (cycle: BillingCycle) => void;
    variant?: 'public' | 'workspace';
    onNotice?: (message: string) => void;
    onError?: (message: string) => void;
}

const PAYMENT_CHANNELS = [
    { icon: 'qr_code_2', label: 'QRIS' },
    { icon: 'account_balance_wallet', label: 'GoPay & ShopeePay' },
    { icon: 'account_balance', label: 'Virtual Account BCA · Mandiri · BNI · BRI' },
    { icon: 'credit_card', label: 'Kartu Kredit / Debit 3DS' },
] as const;

function formatRupiah(amount: number): string {
    return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function SaasPricingSection({
    plans,
    signedIn,
    currentPlan = null,
    canPurchase = false,
    midtrans,
    initialHighlightPlan = null,
    initialCycle = 'monthly',
    voucherCode,
    quotesByTier,
    onCycleChange,
    variant = 'public',
    onNotice,
    onError,
}: SaasPricingSectionProps) {
    const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
    const [busyTier, setBusyTier] = useState<SaasPlanProp['tier'] | null>(null);
    const [localNotice, setLocalNotice] = useState<string | null>(null);
    const [localError, setLocalError] = useState<string | null>(null);

    useEffect(() => {
        setCycle(initialCycle);
    }, [initialCycle]);

    const reportNotice = (message: string) => {
        setLocalError(null);
        if (onNotice) {
            onNotice(message);
        } else {
            setLocalNotice(message);
        }
    };

    const reportError = (message: string) => {
        setLocalNotice(null);
        if (onError) {
            onError(message);
        } else {
            setLocalError(message);
        }
    };

    const handleSelectPlan = async (tier: SaasPlanProp['tier']) => {
        setBusyTier(tier);
        setLocalNotice(null);
        setLocalError(null);
        try {
            await checkoutSaasPlan({
                planTier: tier,
                billingCycle: cycle,
                voucherCode,
                midtrans,
                onNotice: reportNotice,
                onError: reportError,
            });
        } catch (err) {
            reportError(err instanceof Error ? err.message : 'Gagal memulai pembayaran Midtrans.');
        } finally {
            setBusyTier(null);
        }
    };

    return (
        <div className="flex flex-col gap-6">
            {/* Billing Cycle Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div
                    role="group"
                    aria-label="Pilih siklus langganan"
                    className="inline-flex items-center rounded-full bg-[#E8DCC4]/80 border border-[#1F3D2B]/14 p-1"
                >
                    <button
                        type="button"
                        aria-pressed={cycle === 'monthly'}
                        onClick={() => {
                            setCycle('monthly');
                            onCycleChange?.('monthly');
                        }}
                        className={
                            cycle === 'monthly'
                                ? 'min-h-[44px] px-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[13.5px] font-semibold transition-colors'
                                : 'min-h-[44px] px-5 rounded-full text-[#1F3D2B] font-label text-[13.5px] font-medium hover:bg-white/50 transition-colors'
                        }
                    >
                        Bulanan
                    </button>
                    <button
                        type="button"
                        aria-pressed={cycle === 'yearly'}
                        onClick={() => {
                            setCycle('yearly');
                            onCycleChange?.('yearly');
                        }}
                        className={
                            cycle === 'yearly'
                                ? 'min-h-[44px] px-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-label text-[13.5px] font-semibold transition-colors'
                                : 'min-h-[44px] px-5 rounded-full text-[#1F3D2B] font-label text-[13.5px] font-medium hover:bg-white/50 transition-colors'
                        }
                    >
                        Tahunan · Hemat 2 Bulan
                    </button>
                </div>

                {midtrans && (
                    <StatusBadge
                        tone={midtrans.configured ? 'ok' : 'warn'}
                        icon={midtrans.configured ? 'verified' : 'warning'}
                    >
                        {midtrans.configured
                            ? midtrans.isProduction
                                ? 'Midtrans Snap Live'
                                : 'Midtrans Snap Sandbox'
                            : 'Midtrans Belum Dikonfigurasi'}
                    </StatusBadge>
                )}
            </div>

            {localNotice && (
                <div
                    role="status"
                    className="rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/25 px-4 py-3 flex items-center justify-between gap-3 font-body text-[13.5px] text-[#1F3D2B]"
                >
                    <span>{localNotice}</span>
                    <button
                        type="button"
                        onClick={() => setLocalNotice(null)}
                        className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 shrink-0"
                    >
                        Tutup
                    </button>
                </div>
            )}

            {localError && (
                <div
                    role="alert"
                    className="rounded-[16px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-4 py-3 flex items-center justify-between gap-3 font-body text-[13.5px] text-[#7A1F1A]"
                >
                    <span>{localError}</span>
                    <button
                        type="button"
                        onClick={() => setLocalError(null)}
                        className="font-label text-[12px] font-semibold text-[#7A1F1A] underline underline-offset-2 shrink-0"
                    >
                        Tutup
                    </button>
                </div>
            )}

            {/* Tier Cards with Surface Hierarchy: Free (White), Plus (Sand), Pro (Forest) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {plans.map((plan) => {
                    const isPro = plan.tier === 'pro';
                    const isPlus = plan.tier === 'plus';
                    const isActive = signedIn && currentPlan === plan.tier;
                    const isHighlighted = initialHighlightPlan === plan.tier && !isActive;
                    const activePrice = cycle === 'yearly' ? plan.yearlyPriceIdr : plan.monthlyPriceIdr;
                    const quote = plan.tier === 'plus' || plan.tier === 'pro' ? quotesByTier?.[plan.tier] : null;
                    const effectivePrice = quote ? quote.finalAmountIdr : activePrice;
                    const hasDiscount = Boolean(quote && quote.finalAmountIdr < activePrice);
                    const monthlyEquivalent =
                        cycle === 'yearly' && effectivePrice > 0 ? Math.round(effectivePrice / 12) : null;

                    const cardClass = isPro
                        ? `rounded-[24px] bg-[#1F3D2B] border border-[#1F3D2B] text-[#FAF8F3] credix-shadow p-6 flex flex-col justify-between gap-6 ${
                              isHighlighted ? 'ring-2 ring-[#ACBD5E] ring-offset-2 ring-offset-[#FAF8F3]' : ''
                          }`
                        : isPlus
                          ? `rounded-[24px] bg-[#E8DCC4]/80 border border-[#4A551F]/30 text-[#1F3D2B] p-6 flex flex-col justify-between gap-6 ${
                                isHighlighted ? 'ring-2 ring-[#4A551F] ring-offset-2 ring-offset-[#FAF8F3]' : ''
                            }`
                          : `rounded-[24px] bg-white border border-[#1F3D2B]/14 text-[#1F3D2B] p-6 flex flex-col justify-between gap-6 ${
                                isHighlighted ? 'ring-2 ring-[#4A551F] ring-offset-2 ring-offset-[#FAF8F3]' : ''
                            }`;

                    const registerHref =
                        cycle === 'yearly' && plan.tier !== 'free'
                            ? `/register?plan=${plan.tier}&cycle=yearly`
                            : `/register?plan=${plan.tier}`;

                    return (
                        <article key={plan.tier} className={cardClass}>
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    {isPro ? (
                                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ACBD5E]/45 bg-[#ACBD5E]/15 px-2.5 py-1 font-label text-[11.5px] font-semibold leading-none text-[#FAF8F3]">
                                            <span
                                                className="material-symbols-outlined text-[14px] text-[#C2D275]"
                                                aria-hidden="true"
                                            >
                                                workspace_premium
                                            </span>
                                            <span>{plan.name}</span>
                                        </span>
                                    ) : (
                                        <PlanTierBadge tier={plan.tier} />
                                    )}

                                    <div className="flex items-center gap-2">
                                        {isHighlighted && (
                                            <StatusBadge tone="accent" icon="bookmark">
                                                Pilihan Anda
                                            </StatusBadge>
                                        )}
                                        <span
                                            className={
                                                isPro
                                                    ? 'font-label text-[12px] font-medium text-[#E8DCC4]'
                                                    : 'font-label text-[12px] font-medium text-[#355240]'
                                            }
                                        >
                                            {plan.maxStoresLabel}
                                        </span>
                                    </div>
                                </div>

                                <div>
                                    {hasDiscount && (
                                        <p
                                            className={
                                                isPro
                                                    ? 'font-mono text-[13px] line-through text-[#E8DCC4]/60 tabular-nums mb-1'
                                                    : 'font-mono text-[13px] line-through text-[#355240]/60 tabular-nums mb-1'
                                            }
                                        >
                                            {formatRupiah(activePrice)}
                                        </p>
                                    )}
                                    <div className="flex items-baseline gap-1.5 flex-wrap">
                                        <span
                                            className={
                                                isPro
                                                    ? 'font-mono text-[30px] sm:text-[32px] font-bold text-[#FAF8F3] tabular-nums leading-none'
                                                    : 'font-mono text-[30px] sm:text-[32px] font-bold text-[#1F3D2B] tabular-nums leading-none'
                                            }
                                        >
                                            {formatRupiah(effectivePrice)}
                                        </span>
                                        <span
                                            className={
                                                isPro
                                                    ? 'font-body text-[13px] text-[#E8DCC4]/90'
                                                    : 'font-body text-[13px] text-[#355240]'
                                            }
                                        >
                                            {effectivePrice === 0
                                                ? plan.tier === 'free'
                                                    ? 'Selamanya'
                                                    : 'Gratis (Promo)'
                                                : cycle === 'yearly'
                                                  ? '/tahun'
                                                  : '/bulan'}
                                        </span>
                                    </div>
                                    {quote && (quote.prorateCreditIdr > 0 || quote.voucherDiscountIdr > 0) && (
                                        <p
                                            className={
                                                isPro
                                                    ? 'mt-1.5 font-body text-[12px] text-[#C2D275]'
                                                    : 'mt-1.5 font-body text-[12px] text-[#15473E]'
                                            }
                                        >
                                            {[
                                                quote.prorateCreditIdr > 0
                                                    ? `Prorate -${formatRupiah(quote.prorateCreditIdr)}`
                                                    : null,
                                                quote.voucherDiscountIdr > 0
                                                    ? `Voucher -${formatRupiah(quote.voucherDiscountIdr)}`
                                                    : null,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </p>
                                    )}
                                    {monthlyEquivalent !== null && (
                                        <p
                                            className={
                                                isPro
                                                    ? 'mt-1 font-mono text-[12px] text-[#C2D275] tabular-nums'
                                                    : 'mt-1 font-mono text-[12px] text-[#4A551F] tabular-nums'
                                            }
                                        >
                                            Setara {formatRupiah(monthlyEquivalent)}/bln
                                        </p>
                                    )}
                                </div>

                                <p
                                    className={
                                        isPro
                                            ? 'font-body text-[14px] leading-[1.5] text-[#E8DCC4]'
                                            : 'font-body text-[14px] leading-[1.5] text-[#355240]'
                                    }
                                >
                                    {plan.tagline}
                                </p>

                                <div
                                    className={
                                        isPro
                                            ? 'border-t border-[#E8DCC4]/16 pt-4'
                                            : 'border-t border-[#1F3D2B]/12 pt-4'
                                    }
                                >
                                    <ul className="flex flex-col gap-2.5">
                                        {plan.features.map((feature) => (
                                            <li
                                                key={feature}
                                                className="flex items-start gap-2.5 font-body text-[13.5px] leading-[1.45]"
                                            >
                                                <span
                                                    className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                                                        isPro ? 'text-[#C2D275]' : 'text-[#4A551F]'
                                                    }`}
                                                    aria-hidden="true"
                                                >
                                                    check_circle
                                                </span>
                                                <span className={isPro ? 'text-[#FAF8F3]/95' : 'text-[#1F3D2B]'}>
                                                    {feature}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            <div className="pt-2">
                                {!signedIn ? (
                                    <Link
                                        href={registerHref}
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                                : isPlus
                                                  ? 'min-h-[46px] w-full rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                                  : 'min-h-[46px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/25 text-[#1F3D2B] hover:bg-[#E8DCC4] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                        }
                                    >
                                        <span>
                                            {plan.tier === 'free'
                                                ? 'Daftar Paket Free'
                                                : `Daftar & Aktifkan ${plan.name}`}
                                        </span>
                                    </Link>
                                ) : isActive ? (
                                    <button
                                        type="button"
                                        disabled
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-white/14 border border-[#ACBD5E]/40 text-[#FAF8F3] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 cursor-default'
                                                : 'min-h-[46px] w-full rounded-full bg-[#EDF1DC] border border-[#4A551F]/28 text-[#1F3D2B] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 cursor-default'
                                        }
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            verified
                                        </span>
                                        <span>Paket Aktif Saat Ini</span>
                                    </button>
                                ) : currentPlan === 'internal' ? (
                                    <Link
                                        href="/admin/users"
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                                : 'min-h-[46px] w-full rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                        }
                                    >
                                        <span>Kelola di Super Admin</span>
                                    </Link>
                                ) : canPurchase ? (
                                    <button
                                        type="button"
                                        disabled={busyTier !== null}
                                        onClick={() => void handleSelectPlan(plan.tier)}
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-[#ACBD5E] text-[#13261B] hover:bg-[#C2D275] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors disabled:opacity-60'
                                                : isPlus
                                                  ? 'min-h-[46px] w-full rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors disabled:opacity-60'
                                                  : 'min-h-[46px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/25 text-[#1F3D2B] hover:bg-[#E8DCC4] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors disabled:opacity-60'
                                        }
                                    >
                                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                            {plan.tier === 'free' ? 'layers' : 'payments'}
                                        </span>
                                        <span>
                                            {busyTier === plan.tier
                                                ? 'Menghubungkan Midtrans...'
                                                : plan.tier === 'free'
                                                  ? 'Beralih ke Paket Free'
                                                  : `Aktifkan ${plan.name} via Midtrans`}
                                        </span>
                                    </button>
                                ) : variant === 'public' ? (
                                    <Link
                                        href="/billing"
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-white/15 text-[#FAF8F3] hover:bg-white/25 font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                                : 'min-h-[46px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/25 text-[#1F3D2B] hover:bg-[#E8DCC4] font-label text-[14px] font-semibold inline-flex items-center justify-center gap-2 px-5 transition-colors'
                                        }
                                    >
                                        <span>Lihat Paket Workspace</span>
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        className={
                                            isPro
                                                ? 'min-h-[46px] w-full rounded-full bg-white/10 text-[#E8DCC4]/80 font-label text-[13.5px] font-medium inline-flex items-center justify-center px-5 cursor-not-allowed'
                                                : 'min-h-[46px] w-full rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 text-[#355240] font-label text-[13.5px] font-medium inline-flex items-center justify-center px-5 cursor-not-allowed'
                                        }
                                    >
                                        Dikelola Akun Owner
                                    </button>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* Supported Midtrans Payment Channels */}
            <div className="rounded-[20px] bg-white border border-[#1F3D2B]/12 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[20px] text-[#4A551F]" aria-hidden="true">
                        verified_user
                    </span>
                    <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                        Metode Pembayaran Midtrans
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    {PAYMENT_CHANNELS.map((item) => (
                        <span
                            key={item.label}
                            className="inline-flex items-center gap-1.5 font-body text-[12.5px] text-[#355240]"
                        >
                            <span className="material-symbols-outlined text-[16px] text-[#4A551F]" aria-hidden="true">
                                {item.icon}
                            </span>
                            <span>{item.label}</span>
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}
