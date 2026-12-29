import { router } from '@inertiajs/react';

export type BillingCycle = 'monthly' | 'yearly';

export interface SaasPlanProp {
    tier: 'free' | 'plus' | 'pro';
    name: string;
    tagline: string;
    monthlyPriceIdr: number;
    yearlyPriceIdr: number;
    maxStoresLabel: string;
    features: string[];
}

export interface MidtransClientProp {
    configured: boolean;
    clientKey: string;
    snapUrl: string;
    isProduction: boolean;
}

export interface MidtransSnapResult {
    order_id?: string;
    transaction_status?: string;
    payment_type?: string;
    status_message?: string;
}

export interface SubscriptionSyncResponse {
    status: string;
    planTier: string;
    message: string;
}

export interface SubscriptionCancelResponse {
    status: string;
    orderCode: string;
    message: string;
}

export interface CheckoutQuoteResponse {
    planTier: 'free' | 'plus' | 'pro';
    billingCycle: BillingCycle;
    itemName: string;
    basePriceIdr: number;
    prorateCreditIdr: number;
    voucherDiscountIdr: number;
    finalAmountIdr: number;
    voucherCode?: string | null;
    voucherDescription?: string | null;
}

export interface TrialActivationResponse {
    mode: string;
    orderCode: string;
    planTier: string;
    expiresAt?: string | null;
    message: string;
}

interface MidtransSnapCallbacks {
    onSuccess?: (result: MidtransSnapResult) => void;
    onPending?: (result: MidtransSnapResult) => void;
    onError?: (result: MidtransSnapResult) => void;
    onClose?: () => void;
}

declare global {
    interface Window {
        snap?: {
            pay: (token: string, callbacks?: MidtransSnapCallbacks) => void;
            hide?: () => void;
        };
    }
}

let activeScriptUrl = '';
let snapScriptPromise: Promise<boolean> | null = null;
let checkoutInFlight = false;

function readXsrfCookie(): string {
    if (typeof document === 'undefined') {
        return '';
    }
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

export function loadMidtransSnapScript(snapUrl: string, clientKey: string): Promise<boolean> {
    if (typeof window === 'undefined' || !snapUrl || !clientKey) {
        return Promise.resolve(false);
    }
    if (typeof window.snap?.pay === 'function') {
        return Promise.resolve(true);
    }
    if (snapScriptPromise && activeScriptUrl === snapUrl) {
        return snapScriptPromise;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-midtrans-snap="true"]');
    if (existing && existing.src === snapUrl) {
        activeScriptUrl = snapUrl;
        snapScriptPromise = new Promise((resolve) => {
            if (typeof window.snap?.pay === 'function') {
                resolve(true);
                return;
            }
            existing.addEventListener('load', () => resolve(typeof window.snap?.pay === 'function'), { once: true });
            existing.addEventListener('error', () => resolve(false), { once: true });
        });
        return snapScriptPromise;
    }

    activeScriptUrl = snapUrl;
    snapScriptPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = snapUrl;
        script.async = true;
        script.setAttribute('data-client-key', clientKey);
        script.setAttribute('data-midtrans-snap', 'true');
        script.onload = () => resolve(typeof window.snap?.pay === 'function');
        script.onerror = () => {
            snapScriptPromise = null;
            resolve(false);
        };
        document.head.appendChild(script);
    });

    return snapScriptPromise;
}

export async function syncSubscriptionOrder(orderCode: string): Promise<SubscriptionSyncResponse> {
    const response = await fetch(`/billing/subscriptions/${encodeURIComponent(orderCode)}`, {
        method: 'PATCH',
        headers: {
            Accept: 'application/json',
            'X-XSRF-TOKEN': readXsrfCookie(),
        },
    });

    const payload = (await response.json().catch(() => ({}))) as Partial<SubscriptionSyncResponse>;
    if (!response.ok) {
        throw new Error(payload.message ?? 'Gagal memeriksa status pembayaran Midtrans.');
    }

    return {
        status: payload.status ?? 'pending',
        planTier: payload.planTier ?? 'free',
        message: payload.message ?? 'Status pembayaran diperbarui.',
    };
}

export async function cancelSubscriptionOrder(orderCode: string): Promise<SubscriptionCancelResponse> {
    const response = await fetch(`/billing/subscriptions/${encodeURIComponent(orderCode)}/cancel`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'X-XSRF-TOKEN': readXsrfCookie(),
        },
    });

    const payload = (await response.json().catch(() => ({}))) as Partial<SubscriptionCancelResponse>;
    if (!response.ok) {
        throw new Error(payload.message ?? 'Gagal membatalkan invoice tertunda.');
    }

    return {
        status: payload.status ?? 'canceled',
        orderCode: payload.orderCode ?? orderCode,
        message: payload.message ?? 'Invoice tertunda berhasil dibatalkan.',
    };
}

export async function fetchCheckoutQuote(options: {
    planTier: 'plus' | 'pro';
    billingCycle: BillingCycle;
    voucherCode?: string;
}): Promise<CheckoutQuoteResponse> {
    const params = new URLSearchParams({
        plan_tier: options.planTier,
        billing_cycle: options.billingCycle,
    });
    if (options.voucherCode?.trim()) {
        params.set('voucher_code', options.voucherCode.trim());
    }
    const response = await fetch(`/billing/quote?${params.toString()}`, {
        headers: { Accept: 'application/json' },
    });
    const payload = (await response.json().catch(() => ({}))) as Partial<CheckoutQuoteResponse> & {
        message?: string;
    };
    if (!response.ok) {
        throw new Error(payload.message ?? 'Kode voucher tidak dapat diterapkan.');
    }
    return {
        planTier: (payload.planTier as 'plus' | 'pro') ?? options.planTier,
        billingCycle: (payload.billingCycle as BillingCycle) ?? options.billingCycle,
        itemName: payload.itemName ?? '',
        basePriceIdr: payload.basePriceIdr ?? 0,
        prorateCreditIdr: payload.prorateCreditIdr ?? 0,
        voucherDiscountIdr: payload.voucherDiscountIdr ?? 0,
        finalAmountIdr: payload.finalAmountIdr ?? 0,
        voucherCode: payload.voucherCode ?? null,
        voucherDescription: payload.voucherDescription ?? null,
    };
}

export async function startSaasFreeTrial(planTier: 'plus' | 'pro'): Promise<TrialActivationResponse> {
    const response = await fetch('/billing/trial', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-XSRF-TOKEN': readXsrfCookie(),
        },
        body: JSON.stringify({ plan_tier: planTier }),
    });
    const payload = (await response.json().catch(() => ({}))) as Partial<TrialActivationResponse>;
    if (!response.ok) {
        throw new Error(payload.message ?? 'Gagal mengaktifkan masa uji coba gratis.');
    }
    return {
        mode: payload.mode ?? 'trial',
        orderCode: payload.orderCode ?? '',
        planTier: payload.planTier ?? planTier,
        expiresAt: payload.expiresAt ?? null,
        message: payload.message ?? 'Uji coba gratis 7 hari berhasil diaktifkan.',
    };
}

export async function openMidtransSnapPopup(options: {
    token: string;
    redirectUrl?: string;
    orderCode: string;
    midtrans: MidtransClientProp;
    onNotice?: (message: string) => void;
    onError?: (message: string) => void;
}): Promise<void> {
    const { token, redirectUrl, orderCode, midtrans, onNotice, onError } = options;
    const loaded = await loadMidtransSnapScript(midtrans.snapUrl, midtrans.clientKey);

    if (loaded && typeof window.snap?.pay === 'function') {
        window.snap.pay(token, {
            onSuccess: () => {
                void syncSubscriptionOrder(orderCode)
                    .then((res) => {
                        onNotice?.(res.message);
                    })
                    .catch((err: unknown) => {
                        onError?.(err instanceof Error ? err.message : 'Gagal menyinkronkan status lunas.');
                    })
                    .finally(() => {
                        router.reload();
                    });
            },
            onPending: () => {
                void syncSubscriptionOrder(orderCode)
                    .then((res) => {
                        onNotice?.(res.message);
                    })
                    .catch(() => {
                        onNotice?.('Tagihan menunggu pembayaran tercatat di riwayat Paket & Tagihan.');
                    })
                    .finally(() => {
                        router.reload();
                    });
            },
            onError: () => {
                void syncSubscriptionOrder(orderCode)
                    .catch(() => null)
                    .finally(() => {
                        onError?.('Pembayaran gagal diproses di Midtrans. Silakan coba kembali.');
                        router.reload();
                    });
            },
            onClose: () => {
                onNotice?.('Jendela Midtrans ditutup. Memeriksa status terbaru transaksi di Paket & Tagihan...');
                void syncSubscriptionOrder(orderCode)
                    .catch(() => null)
                    .finally(() => {
                        router.reload();
                    });
            },
        });
        return;
    }

    if (redirectUrl) {
        window.location.assign(redirectUrl);
        return;
    }

    throw new Error('Skrip Midtrans Snap tidak dapat dimuat. Periksa koneksi internet atau pemblokir iklan.');
}

interface CheckoutApiResponse {
    mode?: 'free' | 'snap' | 'voucher_free';
    reused?: boolean;
    token?: string;
    redirectUrl?: string;
    orderCode?: string;
    paymentExpiresAt?: string;
    planTier?: string;
    message?: string;
}

export async function checkoutSaasPlan(options: {
    planTier: 'free' | 'plus' | 'pro';
    billingCycle: BillingCycle;
    voucherCode?: string;
    midtrans?: MidtransClientProp;
    onNotice?: (message: string) => void;
    onError?: (message: string) => void;
}): Promise<void> {
    const { planTier, billingCycle, voucherCode, midtrans, onNotice, onError } = options;

    if (checkoutInFlight) {
        throw new Error('Permintaan pembayaran sebelumnya masih diproses. Mohon tunggu sebentar.');
    }

    checkoutInFlight = true;
    try {
        const response = await fetch('/billing/checkout', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': readXsrfCookie(),
            },
            body: JSON.stringify({
                plan_tier: planTier,
                billing_cycle: billingCycle,
                voucher_code: voucherCode?.trim() || undefined,
            }),
        });

        const payload = (await response.json().catch(() => ({}))) as CheckoutApiResponse;
        if (!response.ok) {
            throw new Error(payload.message ?? 'Gagal membuat sesi pembayaran Midtrans.');
        }

        if (payload.mode === 'free' || payload.mode === 'voucher_free') {
            onNotice?.(payload.message ?? 'Paket langganan sudah aktif untuk toko Anda.');
            router.reload();
            return;
        }

        if (payload.mode === 'snap' && payload.token && payload.orderCode && midtrans) {
            if (payload.reused && payload.message) {
                onNotice?.(payload.message);
            }
            await openMidtransSnapPopup({
                token: payload.token,
                redirectUrl: payload.redirectUrl,
                orderCode: payload.orderCode,
                midtrans,
                onNotice,
                onError,
            });
            return;
        }

        throw new Error('Respons pembayaran Midtrans tidak lengkap. Silakan muat ulang halaman.');
    } finally {
        checkoutInFlight = false;
    }
}
