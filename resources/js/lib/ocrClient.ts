export interface LedgerCrossCheck {
    matched: boolean;
    order_code?: string | null;
    platform?: string | null;
    sku_code?: string | null;
    order_status?: string | null;
    shipping_region?: string | null;
    gross_amount_idr?: number | null;
    discrepancy_idr?: number | null;
    recommended_claim_idr?: number | null;
    summary: string;
}

export interface OcrScanResult {
    engine: string;
    fallback_local_ocr: boolean;
    mode: 'evidence' | 'receipt';
    raw_text: string;
    order_code?: string | null;
    awb_number?: string | null;
    platform?: string | null;
    courier?: string | null;
    weight_grams?: number | null;
    physical_condition?: string | null;
    vendor_name?: string | null;
    period_month?: string | null;
    amount_idr?: number | null;
    category?: string | null;
    title?: string | null;
    notes?: string | null;
    ledger_check?: LedgerCrossCheck | null;
}

function readXsrfCookie(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

async function runLocalTesseract(file: File): Promise<string> {
    const tesseract = await import('tesseract.js');
    const result = await tesseract.recognize(file, 'ind+eng');
    return result.data.text ?? '';
}

export async function scanDocumentWithFallback(
    file: File,
    mode: 'evidence' | 'receipt',
    onStage?: (statusText: string) => void,
): Promise<OcrScanResult> {
    onStage?.('Membaca teks gambar dengan OCR Vision...');

    const formData = new FormData();
    formData.append('image', file);
    formData.append('mode', mode);

    const response = await fetch('/ingest/ocr/scan', {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'X-XSRF-TOKEN': readXsrfCookie(),
        },
        body: formData,
    });

    if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as { message?: string };
        throw new Error(errPayload.message ?? 'Gagal memproses gambar OCR.');
    }

    const initial = (await response.json()) as OcrScanResult;
    if (!initial.fallback_local_ocr) {
        return initial;
    }

    onStage?.('Menjalankan OCR lokal browser (Tesseract)...');
    const localRawText = await runLocalTesseract(file);

    onStage?.('Mencocokkan teks OCR dengan data transaksi toko...');
    const verifyResp = await fetch('/ingest/ocr/verify-text', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-XSRF-TOKEN': readXsrfCookie(),
        },
        body: JSON.stringify({
            raw_text: localRawText,
            mode,
        }),
    });

    if (!verifyResp.ok) {
        return {
            ...initial,
            engine: 'tesseract_browser',
            fallback_local_ocr: false,
            raw_text: localRawText,
        };
    }

    const verified = (await verifyResp.json()) as OcrScanResult;
    return {
        ...verified,
        engine: 'tesseract_browser',
        fallback_local_ocr: false,
    };
}
