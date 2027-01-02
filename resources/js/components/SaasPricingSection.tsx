import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { usePricingContent } from '../i18n/pricingContent';
import {
    checkoutSaasPlan,
    type BillingCycle,
    type CheckoutQuoteResponse,
    type MidtransClientProp,
    type SaasPlanProp,
} from '../lib/midtransSnap';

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

// Official brand logo files saved locally in public/images/payments/ (mobile < 640px marquee).
const MOBILE_PAYMENT_MARKS: readonly { id: string; label: string; src: string; imgClass?: string }[] = [
    { id: 'qris', label: 'QRIS', src: '/images/payments/qris.svg', imgClass: 'h-[17px]' },
    { id: 'gopay', label: 'GoPay', src: '/images/payments/gopay.svg', imgClass: 'h-[16px]' },
    { id: 'shopeepay', label: 'ShopeePay', src: '/images/payments/shopeepay.svg', imgClass: 'h-[22px] rounded-[4px]' },
    { id: 'bca', label: 'BCA Virtual Account', src: '/images/payments/bca.svg', imgClass: 'h-[17px]' },
    { id: 'mandiri', label: 'Mandiri Virtual Account', src: '/images/payments/mandiri.svg', imgClass: 'h-[16px]' },
    { id: 'bni', label: 'BNI Virtual Account', src: '/images/payments/bni.svg', imgClass: 'h-[16px]' },
    { id: 'bri', label: 'BRI Virtual Account', src: '/images/payments/bri.svg', imgClass: 'h-[17px]' },
    { id: 'permata', label: 'Permata Bank Virtual Account', src: '/images/payments/permata.svg', imgClass: 'h-[15px]' },
    { id: 'cimb', label: 'CIMB Niaga Virtual Account', src: '/images/payments/cimb.svg', imgClass: 'h-[13px]' },
    { id: 'visa', label: 'Visa', src: '/images/payments/visa.svg', imgClass: 'h-[14px]' },
    { id: 'mastercard', label: 'Mastercard', src: '/images/payments/mastercard.svg', imgClass: 'h-[20px]' },
    { id: 'jcb', label: 'JCB', src: '/images/payments/jcb.svg', imgClass: 'h-[20px]' },
    { id: 'alfamart', label: 'Alfamart', src: '/images/payments/alfamart.svg', imgClass: 'h-[18px]' },
    { id: 'indomaret', label: 'Indomaret', src: '/images/payments/indomaret.svg', imgClass: 'h-[17px]' },
];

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
    const { section: copy } = usePricingContent();
    const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
    const [activeTier, setActiveTier] = useState<SaasPlanProp['tier']>(
        () =>
            plans.find((p) => p.tier === initialHighlightPlan)?.tier ??
            (signedIn ? plans.find((p) => p.tier === currentPlan)?.tier : undefined) ??
            plans.find((p) => p.tier === 'pro')?.tier ??
            plans[0]?.tier ??
            'free',
    );
    const [busyTier, setBusyTier] = useState<SaasPlanProp['tier'] | null>(null);
    const [localNotice, setLocalNotice] = useState<string | null>(null);
    const [localError, setLocalError] = useState<string | null>(null);

    useEffect(() => {
        setCycle(initialCycle);
    }, [initialCycle]);

    useEffect(() => {
        if (initialHighlightPlan && plans.some((p) => p.tier === initialHighlightPlan)) {
            setActiveTier(initialHighlightPlan as SaasPlanProp['tier']);
        }
    }, [initialHighlightPlan, plans]);

    const activeIdx = Math.max(
        0,
        plans.findIndex((p) => p.tier === activeTier),
    );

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
            reportError(err instanceof Error ? err.message : copy.checkoutError);
        } finally {
            setBusyTier(null);
        }
    };

    return (
        <div className="flex flex-col gap-6">
            {/* Billing Cycle Switcher */}
            <div className="flex items-center justify-center">
                <div
                    role="group"
                    aria-label={copy.cycleAria}
                    className="inline-flex items-center rounded-[10px] border border-[#1F3D2B]/18 bg-[#F4EFE4] p-1"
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
                                ? 'min-h-[44px] cursor-pointer rounded-[8px] bg-[#1F3D2B] px-4 font-label text-[13.5px] font-semibold text-[#FAF8F3] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F]'
                                : 'min-h-[44px] cursor-pointer rounded-[8px] px-4 font-label text-[13.5px] font-medium text-[#1F3D2B] transition-colors duration-150 hover:bg-[#E8DCC4]/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F]'
                        }
                    >
                        {copy.monthly}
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
                                ? 'min-h-[44px] cursor-pointer rounded-[8px] bg-[#1F3D2B] px-4 font-label text-[13.5px] font-semibold text-[#FAF8F3] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F]'
                                : 'min-h-[44px] cursor-pointer rounded-[8px] px-4 font-label text-[13.5px] font-medium text-[#1F3D2B] transition-colors duration-150 hover:bg-[#E8DCC4]/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A551F]'
                        }
                    >
                        {copy.yearly}
                    </button>
                </div>
            </div>

            {localNotice && (
                <div
                    role="status"
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-[#4A551F]/25 bg-[#EDF1DC] px-4 py-3 font-body text-[13.5px] text-[#1F3D2B]"
                >
                    <span>{localNotice}</span>
                    <button
                        type="button"
                        onClick={() => setLocalNotice(null)}
                        className="shrink-0 cursor-pointer font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2"
                    >
                        {copy.closeNotice}
                    </button>
                </div>
            )}

            {localError && (
                <div
                    role="alert"
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-[#9B2C26]/25 bg-[#F7E4E2] px-4 py-3 font-body text-[13.5px] text-[#7A1F1A]"
                >
                    <span>{localError}</span>
                    <button
                        type="button"
                        onClick={() => setLocalError(null)}
                        className="shrink-0 cursor-pointer font-label text-[12px] font-semibold text-[#7A1F1A] underline underline-offset-2"
                    >
                        {copy.closeNotice}
                    </button>
                </div>
            )}

            {/* Mobile Deck Tier Switcher (matches Gerbang A/B/C glowing sliding pill) */}
            {plans.length > 1 && (
                <div
                    role="tablist"
                    aria-label="Pilih paket SaaS"
                    className="relative rounded-full bg-[#1F3D2B] p-1.5 shadow-[0_12px_28px_-18px_rgba(19,38,27,0.55)] lg:hidden"
                    onKeyDown={(event) => {
                        if (event.key === 'ArrowRight') {
                            event.preventDefault();
                            setActiveTier(plans[(activeIdx + 1) % plans.length].tier);
                        } else if (event.key === 'ArrowLeft') {
                            event.preventDefault();
                            setActiveTier(plans[(activeIdx - 1 + plans.length) % plans.length].tier);
                        }
                    }}
                >
                    <div
                        className="relative grid rounded-full bg-white/8"
                        style={{ gridTemplateColumns: `repeat(${plans.length}, minmax(0, 1fr))` }}
                    >
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0 left-0 z-0 h-full rounded-full bg-[#ACBD5E] shadow-[0_4px_14px_rgba(172,189,94,0.34)] transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                            style={{
                                width: `${100 / plans.length}%`,
                                transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
                            }}
                        />
                        {plans.map((plan) => {
                            const selected = plan.tier === plans[activeIdx]?.tier;
                            return (
                                <button
                                    key={`tab-${plan.tier}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    onClick={() => setActiveTier(plan.tier)}
                                    className={
                                        selected
                                            ? 'relative z-10 min-h-[38px] cursor-pointer rounded-full py-1.5 font-label text-[13px] font-bold text-[#1F3D2B] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]'
                                            : 'relative z-10 min-h-[38px] cursor-pointer rounded-full py-1.5 font-label text-[13px] font-medium text-[#E8DCC4]/85 transition-colors duration-200 hover:text-[#FAF8F3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ACBD5E]'
                                    }
                                >
                                    {plan.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Mobile: Stacked Card Deck; Desktop (lg+): Equal-gap 3-column Editorial Ledger Cards */}
            <div className="relative z-0 isolate grid grid-cols-1 items-stretch pb-8 lg:grid-cols-[1fr_1fr_1.06fr] lg:gap-5 lg:pb-0">
                {plans.map((plan, idx) => {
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
                    const localizedPlan = copy.plans[plan.tier];
                    const registerHref =
                        cycle === 'yearly' && plan.tier !== 'free'
                            ? `/register?plan=${plan.tier}&cycle=yearly`
                            : `/register?plan=${plan.tier}`;
                    const deckDepth = (idx - activeIdx + plans.length) % plans.length;
                    const isDeckFront = deckDepth === 0;
                    const deckClasses =
                        deckDepth === 0
                            ? 'z-30 translate-y-0 scale-100 opacity-100'
                            : deckDepth === 1
                              ? 'z-20 translate-y-4 scale-[0.955] cursor-pointer opacity-95'
                              : 'z-10 translate-y-8 scale-[0.91] cursor-pointer opacity-90';

                    return (
                        <article
                            key={plan.tier}
                            onClick={isDeckFront ? undefined : () => setActiveTier(plan.tier)}
                            className={`col-start-1 row-start-1 origin-bottom flex flex-col justify-between gap-6 rounded-[16px] border p-6 transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-7 lg:col-auto lg:row-auto lg:z-auto lg:translate-y-0 lg:scale-100 lg:cursor-default lg:opacity-100 ${deckClasses} ${
                                isPro
                                    ? 'border-[#13261B] bg-[#1F3D2B] text-[#FAF8F3] shadow-[0_18px_38px_-22px_rgba(19,38,27,0.48)]'
                                    : isPlus
                                      ? 'border-[#1F3D2B]/18 bg-[#F2EBDC] text-[#1F3D2B] shadow-[0_12px_26px_-18px_rgba(19,38,27,0.28)] lg:shadow-none'
                                      : 'border-[#1F3D2B]/16 bg-white text-[#1F3D2B] shadow-[0_12px_26px_-18px_rgba(19,38,27,0.22)] lg:shadow-none'
                            } ${
                                isHighlighted
                                    ? isPro
                                        ? 'ring-2 ring-[#ACBD5E] ring-offset-2 ring-offset-[#FAF8F3]'
                                        : 'ring-2 ring-inset ring-[#1F3D2B]'
                                    : ''
                            }`}
                        >
                            <div className={`flex flex-col gap-5 ${isDeckFront ? '' : 'pointer-events-none lg:pointer-events-auto'}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h3
                                            className={`font-display text-[20px] font-bold tracking-[-0.015em] ${
                                                isPro ? 'text-[#FAF8F3]' : 'text-[#1F3D2B]'
                                            }`}
                                        >
                                            {plan.name}
                                        </h3>
                                        <p
                                            className={`mt-1 font-body text-[12.5px] font-medium ${
                                                isPro ? 'text-[#E8DCC4]' : 'text-[#355240]'
                                            }`}
                                        >
                                            {localizedPlan?.maxStoresLabel ?? plan.maxStoresLabel}
                                        </p>
                                    </div>
                                    {isHighlighted ? (
                                        <span
                                            className={`shrink-0 rounded-[6px] px-2 py-1 font-label text-[11px] font-semibold ${
                                                isPro
                                                    ? 'bg-[#ACBD5E] text-[#13261B]'
                                                    : 'border border-[#1F3D2B]/25 bg-white text-[#1F3D2B]'
                                            }`}
                                        >
                                            {copy.selectedBadge}
                                        </span>
                                    ) : isActive ? (
                                        <span
                                            className={`shrink-0 rounded-[6px] px-2 py-1 font-label text-[11px] font-semibold ${
                                                isPro ? 'bg-[#ACBD5E] text-[#13261B]' : 'bg-[#1F3D2B] text-[#FAF8F3]'
                                            }`}
                                        >
                                            {copy.activeBadge}
                                        </span>
                                    ) : null}
                                </div>

                                <div
                                    className={`border-y py-4 ${isPro ? 'border-[#E8DCC4]/18' : 'border-[#1F3D2B]/12'}`}
                                >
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
                                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                                        <span
                                            className={`font-mono text-[30px] font-bold leading-none tabular-nums sm:text-[34px] ${
                                                isPro ? 'text-[#FAF8F3]' : 'text-[#1F3D2B]'
                                            }`}
                                        >
                                            {formatRupiah(effectivePrice)}
                                        </span>
                                        <span
                                            className={`font-body text-[13px] ${
                                                isPro ? 'text-[#E8DCC4]' : 'text-[#355240]'
                                            }`}
                                        >
                                            {effectivePrice === 0
                                                ? plan.tier === 'free'
                                                    ? copy.forever
                                                    : 'Gratis (Promo)'
                                                : cycle === 'yearly'
                                                  ? copy.perYear
                                                  : copy.perMonth}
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
                                            className={`mt-1.5 font-mono text-[12px] tabular-nums ${
                                                isPro ? 'text-[#C2D275]' : 'text-[#4A551F]'
                                            }`}
                                        >
                                            {copy.monthlyEquiv.replace('{price}', formatRupiah(monthlyEquivalent))}
                                        </p>
                                    )}
                                    <p
                                        className={`mt-2.5 font-body text-[13.5px] leading-[1.5] ${
                                            isPro ? 'text-[#E8DCC4]' : 'text-[#355240]'
                                        }`}
                                    >
                                        {localizedPlan?.tagline ?? plan.tagline}
                                    </p>
                                </div>

                                <ul className="flex flex-col gap-3">
                                    {(localizedPlan?.features ?? plan.features).map((feature) => (
                                        <li
                                            key={feature}
                                            className={`flex items-start gap-2.5 font-body text-[13.5px] leading-[1.45] ${
                                                isPro ? 'text-[#FAF8F3]/95' : 'text-[#1F3D2B]'
                                            }`}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className={`mt-2 h-1.5 w-1.5 shrink-0 ${
                                                    isPro ? 'bg-[#ACBD5E]' : 'bg-[#1F3D2B]'
                                                }`}
                                            />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className={`pt-2 ${isDeckFront ? '' : 'pointer-events-none lg:pointer-events-auto'}`}>
                                {!signedIn ? (
                                    <Link
                                        href={registerHref}
                                        className={
                                            isPro
                                                ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#ACBD5E] px-5 font-label text-[14px] font-semibold text-[#13261B] transition-colors duration-150 hover:bg-[#C2D275] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2D275]'
                                                : isPlus
                                                  ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#1F3D2B] px-5 font-label text-[14px] font-semibold text-[#FAF8F3] transition-colors duration-150 hover:bg-[#13261B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                                  : 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] border border-[#1F3D2B]/28 bg-white px-5 font-label text-[14px] font-semibold text-[#1F3D2B] transition-colors duration-150 hover:bg-[#E8DCC4]/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                        }
                                    >
                                        {plan.tier === 'free'
                                            ? copy.registerFree
                                            : copy.registerPlan.replace('{plan}', plan.name)}
                                    </Link>
                                ) : isActive ? (
                                    <button
                                        type="button"
                                        disabled
                                        className={`inline-flex min-h-[46px] w-full cursor-not-allowed items-center justify-center rounded-[10px] border px-5 font-label text-[14px] font-semibold ${
                                            isPro
                                                ? 'border-[#ACBD5E]/40 bg-white/10 text-[#FAF8F3]'
                                                : 'border-[#1F3D2B]/18 bg-[#EDF1DC] text-[#1F3D2B]'
                                        }`}
                                    >
                                        {copy.currentPlanBtn}
                                    </button>
                                ) : currentPlan === 'internal' ? (
                                    <Link
                                        href="/admin/users"
                                        className={
                                            isPro
                                                ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#ACBD5E] px-5 font-label text-[14px] font-semibold text-[#13261B] transition-colors duration-150 hover:bg-[#C2D275] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2D275]'
                                                : 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#1F3D2B] px-5 font-label text-[14px] font-semibold text-[#FAF8F3] transition-colors duration-150 hover:bg-[#13261B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                        }
                                    >
                                        {copy.manageSuperAdmin}
                                    </Link>
                                ) : canPurchase ? (
                                    <button
                                        type="button"
                                        disabled={busyTier !== null}
                                        onClick={() => void handleSelectPlan(plan.tier)}
                                        className={
                                            isPro
                                                ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#ACBD5E] px-5 font-label text-[14px] font-semibold text-[#13261B] transition-colors duration-150 hover:bg-[#C2D275] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2D275] disabled:cursor-not-allowed disabled:opacity-60'
                                                : isPlus
                                                  ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-[#1F3D2B] px-5 font-label text-[14px] font-semibold text-[#FAF8F3] transition-colors duration-150 hover:bg-[#13261B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] disabled:cursor-not-allowed disabled:opacity-60'
                                                  : 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] border border-[#1F3D2B]/28 bg-white px-5 font-label text-[14px] font-semibold text-[#1F3D2B] transition-colors duration-150 hover:bg-[#E8DCC4]/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] disabled:cursor-not-allowed disabled:opacity-60'
                                        }
                                    >
                                        {busyTier === plan.tier
                                            ? copy.connectingMidtrans
                                            : plan.tier === 'free'
                                              ? copy.switchToFree
                                              : copy.activatePlan.replace('{plan}', plan.name)}
                                    </button>
                                ) : variant === 'public' ? (
                                    <Link
                                        href="/billing"
                                        className={
                                            isPro
                                                ? 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] border border-white/22 bg-white/12 px-5 font-label text-[14px] font-semibold text-[#FAF8F3] transition-colors duration-150 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2D275]'
                                                : 'inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[10px] border border-[#1F3D2B]/28 bg-white px-5 font-label text-[14px] font-semibold text-[#1F3D2B] transition-colors duration-150 hover:bg-[#E8DCC4]/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                        }
                                    >
                                        {copy.viewWorkspacePlans}
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        className={`inline-flex min-h-[46px] w-full cursor-not-allowed items-center justify-center rounded-[10px] border px-5 font-label text-[13.5px] font-medium ${
                                            isPro
                                                ? 'border-white/14 bg-white/8 text-[#E8DCC4]/85'
                                                : 'border-[#1F3D2B]/14 bg-[#FAF8F3] text-[#355240]'
                                        }`}
                                    >
                                        {copy.managedByOwner}
                                    </button>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* Supported Midtrans Payment Channels */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-3 border-t border-[#1F3D2B]/14 pt-4">
                <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">{copy.paymentMethodsLabel}</span>

                {/* Mobile (< 640px): icon-only infinite marquee */}
                <div
                    dir="ltr"
                    role="region"
                    aria-label={copy.paymentMethodsLabel}
                    className="sm:hidden w-full overflow-hidden py-0.5"
                    style={{
                        maskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                        WebkitMaskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                    }}
                >
                    <div className="credix-marquee-track" style={{ animationDuration: '26s' }}>
                        <div className="flex items-center gap-2.5 pe-2.5">
                            {MOBILE_PAYMENT_MARKS.map((item) => (
                                <span
                                    key={item.id}
                                    title={item.label}
                                    className="inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] border border-[#1F3D2B]/12 bg-white px-3 shadow-[0_1px_2px_rgba(31,61,43,0.06)]"
                                >
                                    <img
                                        src={item.src}
                                        alt={item.label}
                                        loading="lazy"
                                        decoding="async"
                                        className={`w-auto max-w-[88px] object-contain ${item.imgClass ?? 'h-[16px]'}`}
                                    />
                                </span>
                            ))}
                        </div>
                        <div className="credix-marquee-dup flex items-center gap-2.5 pe-2.5" aria-hidden="true">
                            {MOBILE_PAYMENT_MARKS.map((item) => (
                                <span
                                    key={`dup-${item.id}`}
                                    className="inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] border border-[#1F3D2B]/12 bg-white px-3 shadow-[0_1px_2px_rgba(31,61,43,0.06)]"
                                >
                                    <img
                                        src={item.src}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        className={`w-auto max-w-[88px] object-contain ${item.imgClass ?? 'h-[16px]'}`}
                                    />
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Tablet / Desktop (>= 640px): unchanged text + icon list */}
                <div className="hidden sm:flex sm:flex-wrap items-center gap-x-5 gap-y-2">
                    {PAYMENT_CHANNELS.map((item) => (
                        <span
                            key={item.icon}
                            className="inline-flex items-center gap-1.5 font-body text-[12.5px] text-[#355240]"
                        >
                            <span
                                className="material-symbols-outlined shrink-0 text-[16px]! text-[#4A551F]"
                                aria-hidden="true"
                            >
                                {item.icon}
                            </span>
                            <span>{item.icon === 'credit_card' ? copy.paymentCardLabel : item.label}</span>
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}
