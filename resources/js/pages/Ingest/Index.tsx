import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import { FormError } from '../../components/FormError';
import { AppShell } from '../../layouts/AppShell';
import { scanDocumentWithFallback, type OcrScanResult } from '../../lib/ocrClient';

type IngestTab = 'mutation' | 'bupot' | 'skus' | 'evidence' | 'returns' | 'connectors';

interface ConnectorProp {
    id: string;
    name: string;
    category: string;
    mode: string;
    configured: boolean;
    env_keys: string[];
    endpoint_preview: string;
    summary: string;
    pricing_note: string;
}

interface OngkirOption {
    courier: string;
    service: string;
    description: string;
    cost_idr: number;
    etd: string;
}

interface ProviderAttempt {
    provider: string;
    status: string;
    http_status?: number | null;
    message: string;
}

interface OngkirResult {
    configured: boolean;
    provider: string;
    mode: string;
    cache_hit?: boolean;
    cache_ttl_hours?: number;
    failover_used?: boolean;
    message?: string;
    options?: OngkirOption[];
    attempts?: ProviderAttempt[];
}

interface ContractTestResult {
    provider: string;
    endpoint: string;
    signature_algorithm: string;
    signature_preview: string;
    signature_verified: boolean;
    timestamp: number;
    payload: Record<string, unknown>;
}

function getXsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

interface SchemaMapping {
    source: string;
    target: string;
    accuracy: string;
}

interface EvidenceProp {
    id: number;
    orderCode: string;
    platform: string;
    weight: string;
    description: string;
    hash: string;
    fullHash: string;
    imageUrl: string;
    uploadedBy: string;
}

interface SkuCostProp {
    id: number;
    skuCode: string;
    skuName: string;
    category: string;
    currentPriceIdr: number;
    hppIdr: number;
    packagingCostIdr: number;
    targetMarginPct: number;
}

interface BupotRowProp {
    id: number;
    bupotNumber: string;
    platform: string;
    periodMonth: string;
    orderCode: string;
    reportedDppIdr: number;
    validDppIdr: number;
    pph22ReportedIdr: number;
    pph22DiffIdr: number;
    issueNote: string;
}

interface ReturnInspectionProp {
    id: number;
    orderCode: string;
    platform: string;
    skuCode: string;
    awbNumber?: string | null;
    physicalCondition: string;
    weightGrams: number;
    claimAmountIdr?: number | null;
    notes: string;
    inspectedBy: string;
    reviewStatus: string;
    reviewNote?: string | null;
    evidenceUrl?: string | null;
}

interface UninspectedReturnProp {
    orderCode: string;
    platform: string;
    skuCode: string;
    quantity: number;
    orderStatus: string;
    shippingRegion: string;
    periodMonth: string;
    estimatedClaimIdr?: number | null;
}

interface IngestProps {
    totalOrders: number;
    storeCount: number;
    latestBatchHash: string;
    schemaMappings: SchemaMapping[];
    evidenceItems: EvidenceProp[];
    returnInspections?: ReturnInspectionProp[];
    uninspectedReturns?: UninspectedReturnProp[];
    skus: SkuCostProp[];
    bupotCount: number;
    bupotRows: BupotRowProp[];
    connectors: ConnectorProp[];
    userRole: string;
    canViewFinancials: boolean;
    canIngestCsv: boolean;
    canUploadEvidence: boolean;
}

const CUSTOM_MAP_FIELDS = [
    { key: 'order_code', label: 'Kolom Nomor Pesanan / Invoice' },
    { key: 'sku_code', label: 'Kolom Kode SKU' },
    { key: 'gross_amount_idr', label: 'Kolom Harga Bruto' },
    { key: 'seller_voucher_idr', label: 'Kolom Voucher Toko' },
    { key: 'admin_fee_idr', label: 'Kolom Biaya Admin' },
    { key: 'cod_return_fee_idr', label: 'Kolom Ongkir Retur COD' },
    { key: 'pph22_withheld_idr', label: 'Kolom Potongan PPh 22' },
    { key: 'actual_payout_idr', label: 'Kolom Dana Cair Bersih' },
] as const;

function formatRp(val: number): string {
    return `Rp ${Math.abs(Math.round(val)).toLocaleString('id-ID')}`;
}

export default function IngestIndex({
    totalOrders,
    storeCount,
    latestBatchHash,
    schemaMappings,
    evidenceItems,
    returnInspections = [],
    uninspectedReturns = [],
    skus,
    bupotCount,
    bupotRows,
    connectors,
    canViewFinancials,
    canIngestCsv,
    canUploadEvidence,
}: IngestProps) {
    const [activeTab, setActiveTab] = useState<IngestTab>(() => (canViewFinancials ? 'mutation' : 'evidence'));
    const [resetting, setResetting] = useState(false);
    const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
    const [showCustomMapper, setShowCustomMapper] = useState(false);
    const [customMap, setCustomMap] = useState<Record<string, string>>({});
    const [errorPulse, setErrorPulse] = useState(0);
    const [originId, setOriginId] = useState('501');
    const [destinationId, setDestinationId] = useState('114');
    const [weightGrams, setWeightGrams] = useState(1000);
    const [courierCode, setCourierCode] = useState('jne');
    const [originPostalCode, setOriginPostalCode] = useState('');
    const [destinationPostalCode, setDestinationPostalCode] = useState('');
    const [binderbyteOrigin, setBinderbyteOrigin] = useState('');
    const [binderbyteDestination, setBinderbyteDestination] = useState('');
    const [checkingOngkir, setCheckingOngkir] = useState(false);
    const [ongkirResult, setOngkirResult] = useState<OngkirResult | null>(null);
    const [testingContract, setTestingContract] = useState<string | null>(null);
    const [contractResult, setContractResult] = useState<ContractTestResult | null>(null);
    const [connectorError, setConnectorError] = useState<string | null>(null);

    const handleCheckOngkir = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setCheckingOngkir(true);
        setConnectorError(null);
        try {
            const resp = await fetch('/ingest/connectors/check-ongkir', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getXsrfToken(),
                },
                body: JSON.stringify({
                    origin_id: originId,
                    destination_id: destinationId,
                    weight_grams: weightGrams,
                    courier: courierCode,
                    origin_postal_code: originPostalCode.trim() || undefined,
                    destination_postal_code: destinationPostalCode.trim() || undefined,
                    binderbyte_origin: binderbyteOrigin.trim() || undefined,
                    binderbyte_destination: binderbyteDestination.trim() || undefined,
                }),
            });
            const data = (await resp.json()) as OngkirResult & { message?: string };
            if (!resp.ok) {
                setConnectorError(data.message ?? 'Gagal memeriksa ongkir.');
            } else {
                setOngkirResult(data);
            }
        } catch {
            setConnectorError('Koneksi ke server lokal gagal.');
        } finally {
            setCheckingOngkir(false);
        }
    };

    const handleTestContract = async (provider: 'shopee_v2' | 'tiktok_shop_v2') => {
        setTestingContract(provider);
        setConnectorError(null);
        try {
            const resp = await fetch('/ingest/connectors/test-contract', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getXsrfToken(),
                },
                body: JSON.stringify({
                    provider,
                    order_code: provider === 'shopee_v2' ? 'SHP-SANDBOX-261201' : 'TTS-SANDBOX-88101',
                }),
            });
            const data = (await resp.json()) as ContractTestResult & { message?: string };
            if (!resp.ok) {
                setConnectorError(data.message ?? 'Uji kontrak sandbox gagal.');
            } else {
                setContractResult(data);
            }
        } catch {
            setConnectorError('Koneksi ke server lokal gagal.');
        } finally {
            setTestingContract(null);
        }
    };

    const csvRef = useRef<HTMLInputElement | null>(null);
    const bupotRef = useRef<HTMLInputElement | null>(null);
    const evRef = useRef<HTMLInputElement | null>(null);
    const retRef = useRef<HTMLInputElement | null>(null);

    const [evOcrStage, setEvOcrStage] = useState<string | null>(null);
    const [evOcrError, setEvOcrError] = useState<string | null>(null);
    const [evOcrResult, setEvOcrResult] = useState<OcrScanResult | null>(null);

    const [retOcrStage, setRetOcrStage] = useState<string | null>(null);
    const [retOcrError, setRetOcrError] = useState<string | null>(null);
    const [retOcrResult, setRetOcrResult] = useState<OcrScanResult | null>(null);

    const csvForm = useForm<{ platform: string; column_map_json: string; file: File | null }>({
        platform: '',
        column_map_json: '',
        file: null,
    });

    const bupotForm = useForm<{ platform: string; file: File | null }>({
        platform: '',
        file: null,
    });

    const skuForm = useForm<{
        sku_code: string;
        sku_name: string;
        category: string;
        current_price_idr: number;
        hpp_idr: number;
        packaging_cost_idr: number;
        target_margin_pct: number;
    }>({
        sku_code: skus[0]?.skuCode ?? 'Kamis-Batik-M',
        sku_name: skus[0]?.skuName ?? 'Kamis Batik Modern Lengan Panjang',
        category: skus[0]?.category ?? 'Fesyen Muslim',
        current_price_idr: skus[0]?.currentPriceIdr ?? 129_000,
        hpp_idr: skus[0]?.hppIdr ?? 96_000,
        packaging_cost_idr: skus[0]?.packagingCostIdr ?? 4_000,
        target_margin_pct: skus[0]?.targetMarginPct ?? 10,
    });

    const evForm = useForm<{
        order_code: string;
        platform: string;
        weight_grams: number;
        description: string;
        image: File | null;
    }>({
        order_code: '#SHP-2612-9001',
        platform: 'shopee',
        weight_grams: 1200,
        description: 'Foto timbangan dan label resi sebelum diserahkan ke kurir',
        image: null,
    });

    const retForm = useForm<{
        order_code: string;
        platform: string;
        sku_code: string;
        awb_number: string;
        physical_condition: string;
        weight_grams: number;
        claim_amount_idr: number;
        notes: string;
        ocr_raw_text: string;
        image: File | null;
    }>({
        order_code: uninspectedReturns[0]?.orderCode ?? '#SHP-2612-0018',
        platform: uninspectedReturns[0]?.platform ?? 'shopee',
        sku_code: uninspectedReturns[0]?.skuCode ?? 'Kamis-Batik-M',
        awb_number: '',
        physical_condition: 'damaged_or_swapped',
        weight_grams: 850,
        claim_amount_idr: uninspectedReturns[0]?.estimatedClaimIdr ?? 0,
        notes: 'Kemasan sobek saat tiba di gudang, perlu verifikasi klaim retur.',
        ocr_raw_text: '',
        image: null,
    });

    const handleScanEvidenceOcr = async () => {
        if (!evForm.data.image) {
            setEvOcrError('Pilih foto label resi atau timbangan terlebih dahulu.');
            return;
        }
        setEvOcrError(null);
        try {
            const res = await scanDocumentWithFallback(evForm.data.image, 'evidence', setEvOcrStage);
            setEvOcrResult(res);
            evForm.setData((prev) => ({
                ...prev,
                order_code: res.order_code || prev.order_code,
                platform: res.platform || prev.platform,
                weight_grams: res.weight_grams && res.weight_grams > 0 ? res.weight_grams : prev.weight_grams,
                description:
                    res.notes ||
                    (res.awb_number
                        ? `Resi ${res.awb_number}${res.courier ? ` (${res.courier.toUpperCase()})` : ''} terbaca via OCR`
                        : prev.description),
            }));
        } catch (err) {
            setEvOcrError(err instanceof Error ? err.message : 'Gagal membaca gambar OCR.');
        } finally {
            setEvOcrStage(null);
        }
    };

    const handleScanReturnOcr = async () => {
        if (!retForm.data.image) {
            setRetOcrError('Pilih foto resi atau unboxing paket retur terlebih dahulu.');
            return;
        }
        setRetOcrError(null);
        try {
            const res = await scanDocumentWithFallback(retForm.data.image, 'evidence', setRetOcrStage);
            setRetOcrResult(res);
            retForm.setData((prev) => ({
                ...prev,
                order_code: res.order_code || prev.order_code,
                platform: res.platform || prev.platform,
                sku_code: res.ledger_check?.sku_code || prev.sku_code,
                awb_number: res.awb_number || prev.awb_number,
                weight_grams: res.weight_grams && res.weight_grams > 0 ? res.weight_grams : prev.weight_grams,
                physical_condition: res.physical_condition || prev.physical_condition,
                claim_amount_idr:
                    res.ledger_check?.recommended_claim_idr && res.ledger_check.recommended_claim_idr > 0
                        ? res.ledger_check.recommended_claim_idr
                        : prev.claim_amount_idr,
                notes: res.notes || prev.notes,
                ocr_raw_text: res.raw_text || prev.ocr_raw_text,
            }));
        } catch (err) {
            setRetOcrError(err instanceof Error ? err.message : 'Gagal memindai foto retur dengan OCR.');
        } finally {
            setRetOcrStage(null);
        }
    };

    const submitReturnInspection = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        retForm.post('/ingest/returns', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                retForm.reset('image', 'awb_number', 'ocr_raw_text');
                setRetOcrResult(null);
                if (retRef.current) {
                    retRef.current.value = '';
                }
            },
        });
    };

    const visibleTabs: { key: IngestTab; label: string }[] = canViewFinancials
        ? [
              { key: 'mutation', label: 'Mutasi Pencairan (CSV)' },
              { key: 'bupot', label: `Rekap e-Bupot PPh 22 (${bupotCount})` },
              { key: 'skus', label: `Master HPP SKU (${skus.length})` },
              { key: 'evidence', label: `Brankas Foto Packing (${evidenceItems.length})` },
              { key: 'returns', label: `Cek Fisik Retur COD (${returnInspections.length})` },
              { key: 'connectors', label: 'Koneksi API & Cek Ongkir' },
          ]
        : [
              { key: 'evidence', label: `Brankas Foto Packing (${evidenceItems.length})` },
              { key: 'returns', label: `Cek Fisik Retur COD (${uninspectedReturns.length} antrean)` },
          ];

    const handleCsvPicked = (event: ChangeEvent<HTMLInputElement>) => {
        const picked = event.target.files?.[0] ?? null;
        csvForm.setData('file', picked);
        if (!picked) {
            setDetectedHeaders([]);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const text = typeof reader.result === 'string' ? reader.result : '';
            const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
            const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
            const cols = firstLine
                .split(delim)
                .map((h) => h.replace(/^"|"$/g, '').trim())
                .filter(Boolean);
            setDetectedHeaders(cols);
        };
        reader.readAsText(picked.slice(0, 4096));
    };

    const updateCustomMapField = (targetKey: string, headerVal: string) => {
        const next = { ...customMap, [targetKey]: headerVal };
        setCustomMap(next);
        const nonEmpty = Object.fromEntries(Object.entries(next).filter(([, v]) => v.trim() !== ''));
        csvForm.setData('column_map_json', Object.keys(nonEmpty).length > 0 ? JSON.stringify(nonEmpty) : '');
    };

    const submitCsv = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!csvForm.data.file) {
            return;
        }
        csvForm.post('/ingest/csv', {
            forceFormData: true,
            preserveScroll: true,
            onError: () => setErrorPulse((n) => n + 1),
            onSuccess: () => {
                csvForm.reset();
                setDetectedHeaders([]);
                setCustomMap({});
                if (csvRef.current) {
                    csvRef.current.value = '';
                }
            },
        });
    };

    const submitBupot = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!bupotForm.data.file) {
            return;
        }
        bupotForm.post('/ingest/bupot', {
            forceFormData: true,
            preserveScroll: true,
            onError: () => setErrorPulse((n) => n + 1),
            onSuccess: () => {
                bupotForm.reset();
                if (bupotRef.current) {
                    bupotRef.current.value = '';
                }
            },
        });
    };

    const submitSku = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        skuForm.post('/ingest/skus', {
            preserveScroll: true,
            onError: () => setErrorPulse((n) => n + 1),
        });
    };

    const loadSkuIntoForm = (item: SkuCostProp) => {
        skuForm.setData({
            sku_code: item.skuCode,
            sku_name: item.skuName,
            category: item.category,
            current_price_idr: item.currentPriceIdr,
            hpp_idr: item.hppIdr,
            packaging_cost_idr: item.packagingCostIdr,
            target_margin_pct: item.targetMarginPct,
        });
    };

    const submitEvidence = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!evForm.data.image) {
            return;
        }
        evForm.post('/ingest/evidence', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                evForm.reset('image');
                if (evRef.current) {
                    evRef.current.value = '';
                }
            },
        });
    };

    const handleResetSandbox = () => {
        setResetting(true);
        router.post('/sandbox/reset', {}, { preserveScroll: true, onFinish: () => setResetting(false) });
    };

    return (
        <AppShell activeNav="ingest" breadcrumb="Impor & Vault">
            <div className="flex flex-col gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        {canViewFinancials ? (
                            <>
                                Impor Data &amp; <span className="text-[#4A551F]">Brankas Bukti</span>
                            </>
                        ) : (
                            <>
                                Brankas <span className="text-[#4A551F]">Bukti Packing</span> Gudang
                            </>
                        )}
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        {canViewFinancials
                            ? `${totalOrders} pesanan tersimpan dari ${storeCount} toko · ${bupotCount} baris e-Bupot PPh 22 · ${evidenceItems.length} foto bukti ber-hash SHA-256.`
                            : `Portal khusus Admin Gudang untuk menyimpan foto timbangan dan resi per nomor pesanan (${evidenceItems.length} berkas tersimpan).`}
                    </p>
                </div>

                <div
                    className="flex flex-wrap items-center gap-6 border-b border-[#1F3D2B]/12"
                    role="tablist"
                    aria-label="Kategori data impor dan bukti"
                >
                    {visibleTabs.map((tab) => {
                        const isActive = tab.key === activeTab;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setActiveTab(tab.key)}
                                className={
                                    isActive
                                        ? 'pb-3 border-b-[3px] border-[#4A551F] font-label text-[13.5px] font-semibold text-[#1F3D2B] -mb-px'
                                        : 'pb-3 border-b-[3px] border-transparent font-label text-[13.5px] text-[#355240] hover:text-[#1F3D2B] -mb-px'
                                }
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* TAB 1: MUTASI PENCAIRAN CSV + CUSTOM COLUMN MAPPER */}
            {canViewFinancials && activeTab === 'mutation' && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                        onSubmit={submitCsv}
                        className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4"
                    >
                        <div className="border border-dashed border-[#4A551F]/40 rounded-[18px] bg-[#FAF8F3] p-5 flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                        Unggah File Mutasi Pencairan (.csv)
                                    </p>
                                    <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                        Mendukung format Shopee, TikTok Shop, dan Tokopedia dengan pencegah data ganda.
                                    </p>
                                </div>
                                <a
                                    href="/ingest/samples/settlement"
                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 shrink-0"
                                >
                                    Unduh Contoh CSV
                                </a>
                            </div>

                            {!canIngestCsv && (
                                <p className="font-body text-[12.5px] font-medium text-[#613E0E]">
                                    Peran Anda saat ini hanya dapat membaca data. Unggah CSV khusus Pemilik Toko atau
                                    Admin Keuangan.
                                </p>
                            )}

                            <div className="flex flex-col gap-2.5 mt-1">
                                <label htmlFor="csv-platform" className="font-label text-[12px] text-[#355240]">
                                    Asal Marketplace
                                </label>
                                <select
                                    id="csv-platform"
                                    value={csvForm.data.platform}
                                    onChange={(e) => csvForm.setData('platform', e.target.value)}
                                    className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-label text-[13px] text-[#1F3D2B]"
                                >
                                    <option value="">Deteksi otomatis dari judul kolom</option>
                                    <option value="shopee">Shopee</option>
                                    <option value="tiktok">TikTok Shop</option>
                                    <option value="tokopedia">Tokopedia</option>
                                </select>

                                <label htmlFor="csv-file-input" className="font-label text-[12px] text-[#355240]">
                                    Pilih File CSV
                                </label>
                                <input
                                    id="csv-file-input"
                                    name="file"
                                    ref={csvRef}
                                    type="file"
                                    accept=".csv,text/csv"
                                    disabled={!canIngestCsv}
                                    onChange={handleCsvPicked}
                                    aria-invalid={Boolean(csvForm.errors.file)}
                                    className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-mono text-[12px] w-full"
                                />
                                <FormError
                                    id="csv-file-error"
                                    message={csvForm.errors.file}
                                    errorKey={errorPulse}
                                    tone="on-light"
                                />
                            </div>

                            {/* Custom Column Mapping Dialog (F1 Exception Handler) */}
                            <div className="pt-1">
                                <button
                                    type="button"
                                    onClick={() => setShowCustomMapper((prev) => !prev)}
                                    className="font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2"
                                >
                                    {showCustomMapper
                                        ? 'Tutup pemetaan kolom manual'
                                        : 'Format kolom kustom? Atur pemetaan manual'}
                                </button>

                                {showCustomMapper && (
                                    <div className="mt-3 rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex flex-col gap-2.5">
                                        <p className="font-body text-[12px] text-[#355240]">
                                            {detectedHeaders.length > 0
                                                ? `${detectedHeaders.length} kolom terdeteksi dari file Anda. Pilih pencocokan bila nama kolom berbeda dari standar marketplace:`
                                                : 'Pilih file CSV terlebih dahulu atau ketik nama kolom sumber pada file Anda:'}
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {CUSTOM_MAP_FIELDS.map((field) => (
                                                <div key={field.key} className="flex flex-col gap-1">
                                                    <label
                                                        htmlFor={`map-${field.key}`}
                                                        className="font-label text-[11px] text-[#355240]"
                                                    >
                                                        {field.label}
                                                    </label>
                                                    {detectedHeaders.length > 0 ? (
                                                        <select
                                                            id={`map-${field.key}`}
                                                            value={customMap[field.key] ?? ''}
                                                            onChange={(e) =>
                                                                updateCustomMapField(field.key, e.target.value)
                                                            }
                                                            className="rounded-[8px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2 py-1 font-mono text-[11.5px]"
                                                        >
                                                            <option value="">Otomatis</option>
                                                            {detectedHeaders.map((hdr) => (
                                                                <option key={hdr} value={hdr}>
                                                                    {hdr}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <input
                                                            id={`map-${field.key}`}
                                                            type="text"
                                                            placeholder="Otomatis"
                                                            value={customMap[field.key] ?? ''}
                                                            onChange={(e) =>
                                                                updateCustomMapField(field.key, e.target.value)
                                                            }
                                                            className="rounded-[8px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2 py-1 font-mono text-[11.5px]"
                                                        />
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                <button
                                    type="submit"
                                    disabled={!canIngestCsv || !csvForm.data.file || csvForm.processing}
                                    className="credix-btn-purple px-5 h-[42px] text-[13.5px]"
                                >
                                    {csvForm.processing ? 'Memproses CSV...' : 'Simpan Mutasi CSV'}
                                </button>
                                <button
                                    type="button"
                                    disabled={resetting}
                                    onClick={handleResetSandbox}
                                    className="credix-btn px-4 h-[42px] text-[13px]"
                                >
                                    {resetting ? 'Memuat...' : 'Muat Ulang 450 Pesanan'}
                                </button>
                            </div>
                        </div>

                        <div className="rounded-[16px] bg-[#E8DCC4]/65 p-4 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-mono text-[14px] font-bold text-[#1F3D2B] truncate tabular-nums">
                                    {totalOrders} pesanan aktif di basis data
                                </p>
                                <p className="font-mono text-[12px] text-[#355240]">
                                    Hash batch terakhir: {latestBatchHash}
                                </p>
                            </div>
                            <span className="font-body text-[12.5px] font-semibold text-[#15473E] shrink-0">
                                Siap diaudit
                            </span>
                        </div>
                    </form>

                    <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3.5">
                            <div>
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Pemetaan Kolom Standar Nusawache
                                </h2>
                                <p className="font-body text-[13px] text-[#355240]">
                                    Menyatukan istilah kolom dari tiap Seller Center ke satu skema perhitungan yang sama
                                </p>
                            </div>
                            <span className="font-body text-[12.5px] font-medium text-[#4A551F]">
                                Otomatis &amp; Manual
                            </span>
                        </div>

                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Tabel pemetaan kolom CSV"
                            className="overflow-x-auto"
                        >
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                        <th className="py-2.5 pr-4">Kolom Laporan Marketplace</th>
                                        <th className="py-2.5 pr-4">Atribut Nusawache</th>
                                        <th className="py-2.5 text-right">Kecocokan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px]">
                                    {schemaMappings.map((row) => (
                                        <tr key={row.target}>
                                            <td className="py-3 pr-4 text-[#1F3D2B]">{row.source}</td>
                                            <td className="py-3 pr-4 text-[#4A551F] font-semibold">{row.target}</td>
                                            <td className="py-3 text-right tabular-nums text-[#15473E] font-semibold">
                                                {row.accuracy}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>
            )}

            {/* TAB 2: REKAP E-BUPOT PPH 22 (F1 + F3) */}
            {canViewFinancials && activeTab === 'bupot' && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                        onSubmit={submitBupot}
                        className="lg:col-span-4 credix-card rounded-[24px] p-6 flex flex-col gap-4"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Unggah Rekap e-Bupot PPh 22
                                </h2>
                                <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                    Impor bukti pungut bulanan marketplace untuk dicocokkan dengan dasar pajak PMK
                                    37/2025 dan Coretax DJP.
                                </p>
                            </div>
                        </div>

                        <a
                            href="/ingest/samples/bupot"
                            className="font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2 w-fit"
                        >
                            Unduh Contoh CSV e-Bupot
                        </a>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="bupot-platform" className="font-label text-[12px] text-[#355240]">
                                Kanal Pemungut
                            </label>
                            <select
                                id="bupot-platform"
                                value={bupotForm.data.platform}
                                onChange={(e) => bupotForm.setData('platform', e.target.value)}
                                className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-label text-[13px]"
                            >
                                <option value="">Deteksi otomatis</option>
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="bupot-file" className="font-label text-[12px] text-[#355240]">
                                File CSV Rekap Bukti Potong
                            </label>
                            <input
                                id="bupot-file"
                                name="file"
                                ref={bupotRef}
                                type="file"
                                accept=".csv,text/csv"
                                disabled={!canIngestCsv}
                                onChange={(e) => bupotForm.setData('file', e.target.files?.[0] ?? null)}
                                aria-invalid={Boolean(bupotForm.errors.file)}
                                className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-mono text-[12px]"
                            />
                            <FormError
                                id="bupot-file-error"
                                message={bupotForm.errors.file}
                                errorKey={errorPulse}
                                tone="on-light"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={!canIngestCsv || !bupotForm.data.file || bupotForm.processing}
                            className="credix-btn-purple w-full h-[42px] text-[13.5px]"
                        >
                            {bupotForm.processing ? 'Memproses...' : 'Simpan Rekap e-Bupot'}
                        </button>
                    </form>

                    <div className="lg:col-span-8 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Daftar Bukti Potong PPh 22 Tersimpan
                            </h2>
                            <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                                {bupotCount} baris bukti potong
                            </span>
                        </div>

                        {bupotRows.length === 0 ? (
                            <p className="py-6 font-body text-[14px] text-[#355240]">
                                Belum ada baris e-Bupot tersimpan. Unggah file CSV rekap e-Bupot atau muat ulang 450
                                pesanan contoh.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th className="py-2 pr-3">No. Bupot</th>
                                            <th className="py-2 pr-3">Pesanan</th>
                                            <th className="py-2 pr-3 text-right">DPP Platform</th>
                                            <th className="py-2 pr-3 text-right">DPP Valid</th>
                                            <th className="py-2 pr-3 text-right">Selisih</th>
                                            <th className="py-2">Keterangan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12px] tabular-nums">
                                        {bupotRows.map((row) => (
                                            <tr key={row.id}>
                                                <td className="py-2.5 pr-3 font-semibold text-[#1F3D2B]">
                                                    {row.bupotNumber}
                                                </td>
                                                <td className="py-2.5 pr-3 text-[#4A551F]">{row.orderCode}</td>
                                                <td className="py-2.5 pr-3 text-right">
                                                    {formatRp(row.reportedDppIdr)}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right">{formatRp(row.validDppIdr)}</td>
                                                <td className="py-2.5 pr-3 text-right font-semibold text-[#7A1F1A]">
                                                    {formatRp(row.pph22DiffIdr)}
                                                </td>
                                                <td className="py-2.5 font-body text-[12px] text-[#355240]">
                                                    {row.issueNote}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* TAB 3: MASTER HPP & TARGET MARGIN SKU (F1 + F4) */}
            {canViewFinancials && activeTab === 'skus' && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                        onSubmit={submitSku}
                        className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col gap-3.5"
                    >
                        <div className="border-b border-[#1F3D2B]/12 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Tambah atau Ubah Master HPP SKU
                            </h2>
                            <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                Klik salah satu baris SKU di tabel kanan untuk memuat angkanya ke formulir ini.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-code" className="font-label text-[12px] text-[#355240]">
                                    Kode SKU
                                </label>
                                <input
                                    id="sku-code"
                                    type="text"
                                    required
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.sku_code}
                                    onChange={(e) => skuForm.setData('sku_code', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px]"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-cat" className="font-label text-[12px] text-[#355240]">
                                    Kategori
                                </label>
                                <input
                                    id="sku-cat"
                                    type="text"
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.category}
                                    onChange={(e) => skuForm.setData('category', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-body text-[13px]"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-name" className="font-label text-[12px] text-[#355240]">
                                Nama Produk
                            </label>
                            <input
                                id="sku-name"
                                type="text"
                                required
                                disabled={!canIngestCsv}
                                value={skuForm.data.sku_name}
                                onChange={(e) => skuForm.setData('sku_name', e.target.value)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-body text-[13px]"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-price" className="font-label text-[12px] text-[#355240]">
                                    Harga Jual (Rp)
                                </label>
                                <input
                                    id="sku-price"
                                    type="number"
                                    min={1000}
                                    step={500}
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.current_price_idr}
                                    onChange={(e) => skuForm.setData('current_price_idr', Number(e.target.value))}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-hpp" className="font-label text-[12px] text-[#355240]">
                                    Modal / HPP (Rp)
                                </label>
                                <input
                                    id="sku-hpp"
                                    type="number"
                                    min={0}
                                    step={500}
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.hpp_idr}
                                    onChange={(e) => skuForm.setData('hpp_idr', Number(e.target.value))}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-pkg" className="font-label text-[12px] text-[#355240]">
                                    Biaya Kemasan (Rp)
                                </label>
                                <input
                                    id="sku-pkg"
                                    type="number"
                                    min={0}
                                    step={250}
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.packaging_cost_idr}
                                    onChange={(e) => skuForm.setData('packaging_cost_idr', Number(e.target.value))}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="sku-target" className="font-label text-[12px] text-[#355240]">
                                    Target Margin Bersih (%)
                                </label>
                                <input
                                    id="sku-target"
                                    type="number"
                                    min={1}
                                    max={60}
                                    step={0.5}
                                    disabled={!canIngestCsv}
                                    value={skuForm.data.target_margin_pct}
                                    onChange={(e) => skuForm.setData('target_margin_pct', Number(e.target.value))}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={!canIngestCsv || skuForm.processing}
                            className="credix-btn-purple w-full h-[42px] text-[13.5px] mt-1"
                        >
                            {skuForm.processing ? 'Menyimpan...' : 'Simpan Master SKU'}
                        </button>
                    </form>

                    <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                        <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Katalog Master SKU &amp; HPP Toko
                            </h2>
                            <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                                {skus.length} SKU aktif
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                        <th className="py-2 pr-3">Kode SKU</th>
                                        <th className="py-2 pr-3 text-right">Harga Jual</th>
                                        <th className="py-2 pr-3 text-right">HPP</th>
                                        <th className="py-2 pr-3 text-right">Kemasan</th>
                                        <th className="py-2 pr-3 text-right">Target</th>
                                        <th className="py-2 text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                    {skus.map((item) => (
                                        <tr key={item.id}>
                                            <td className="py-3 pr-3">
                                                <p className="font-semibold text-[#1F3D2B]">{item.skuCode}</p>
                                                <p className="font-body text-[11.5px] text-[#355240]">{item.skuName}</p>
                                            </td>
                                            <td className="py-3 pr-3 text-right">{formatRp(item.currentPriceIdr)}</td>
                                            <td className="py-3 pr-3 text-right">{formatRp(item.hppIdr)}</td>
                                            <td className="py-3 pr-3 text-right">{formatRp(item.packagingCostIdr)}</td>
                                            <td className="py-3 pr-3 text-right text-[#4A551F] font-semibold">
                                                {item.targetMarginPct.toFixed(1).replace('.', ',')}%
                                            </td>
                                            <td className="py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => loadSkuIntoForm(item)}
                                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B]"
                                                >
                                                    Ubah
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>
            )}

            {/* TAB 5: KONEKSI API & CEK ONGKIR (HONEST LIVE + HMAC SANDBOX) */}
            {canViewFinancials && activeTab === 'connectors' && (
                <div className="flex flex-col gap-5">
                    <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {connectors.map((conn) => {
                            const statusLabel =
                                conn.mode === 'live_ready'
                                    ? 'Tersambung (.env)'
                                    : conn.mode === 'sandbox_contract'
                                      ? 'Simulator Kontrak v2'
                                      : 'Belum Dikonfigurasi';
                            const statusClass =
                                conn.mode === 'live_ready'
                                    ? 'text-[#15473E]'
                                    : conn.mode === 'sandbox_contract'
                                      ? 'text-[#4A551F]'
                                      : 'text-[#613E0E]';
                            return (
                                <article
                                    key={conn.id}
                                    className="credix-card rounded-[22px] p-5 flex flex-col justify-between gap-3"
                                >
                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#355240]">
                                                {conn.category}
                                            </span>
                                            <span className={`font-label text-[12px] font-semibold ${statusClass}`}>
                                                {statusLabel}
                                            </span>
                                        </div>
                                        <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                            {conn.name}
                                        </h2>
                                        <p className="font-body text-[13px] text-[#1F3D2B]/82">{conn.summary}</p>
                                    </div>
                                    <div className="pt-3 border-t border-[#1F3D2B]/10 flex flex-col gap-1 font-mono text-[11.5px] text-[#355240]">
                                        <span className="truncate text-[#4A551F] font-semibold">
                                            {conn.endpoint_preview}
                                        </span>
                                        <span>Env: {conn.env_keys.join(', ')}</span>
                                        <span className="font-body text-[12px] text-[#355240]">
                                            {conn.pricing_note}
                                        </span>
                                    </div>
                                </article>
                            );
                        })}
                    </section>

                    {connectorError && (
                        <div
                            role="alert"
                            className="rounded-[16px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-4 py-3 font-body text-[13px] text-[#7A1F1A]"
                        >
                            {connectorError}
                        </div>
                    )}

                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        <form
                            onSubmit={handleCheckOngkir}
                            className="lg:col-span-6 credix-card rounded-[24px] p-6 flex flex-col gap-4"
                        >
                            <div className="border-b border-[#1F3D2B]/12 pb-3">
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Cek Ongkir Otomatis (Cache 24 Jam + Failover)
                                </h2>
                                <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                    Urutan otomatis: <strong>RajaOngkir → BinderByte → Biteship</strong>. Hasil sukses
                                    disimpan 24 jam di cache MySQL agar kuota 100 hit/hari tetap hemat.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ro-origin" className="font-label text-[12px] text-[#355240]">
                                        ID Kota Asal
                                    </label>
                                    <input
                                        id="ro-origin"
                                        type="text"
                                        value={originId}
                                        onChange={(e) => setOriginId(e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ro-dest" className="font-label text-[12px] text-[#355240]">
                                        ID Kota Tujuan
                                    </label>
                                    <input
                                        id="ro-dest"
                                        type="text"
                                        value={destinationId}
                                        onChange={(e) => setDestinationId(e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ro-weight" className="font-label text-[12px] text-[#355240]">
                                        Berat (gram)
                                    </label>
                                    <input
                                        id="ro-weight"
                                        type="number"
                                        min={100}
                                        step={100}
                                        value={weightGrams}
                                        onChange={(e) => setWeightGrams(Number(e.target.value))}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ro-courier" className="font-label text-[12px] text-[#355240]">
                                        Ekspedisi
                                    </label>
                                    <select
                                        id="ro-courier"
                                        value={courierCode}
                                        onChange={(e) => setCourierCode(e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-label text-[13px]"
                                    >
                                        <option value="jne">JNE</option>
                                        <option value="jnt">J&amp;T</option>
                                        <option value="sicepat">SiCepat</option>
                                        <option value="pos">Pos Indonesia</option>
                                    </select>
                                </div>
                            </div>

                            <details className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/12 px-3.5 py-2.5">
                                <summary className="cursor-pointer font-label text-[12px] font-semibold text-[#355240]">
                                    Parameter Cadangan BinderByte &amp; Biteship (Opsional)
                                </summary>
                                <div className="grid grid-cols-2 gap-2.5 mt-3">
                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="bs-origin" className="font-label text-[11px] text-[#355240]">
                                            Kode Pos Asal (Biteship)
                                        </label>
                                        <input
                                            id="bs-origin"
                                            type="text"
                                            placeholder="12440"
                                            value={originPostalCode}
                                            onChange={(e) => setOriginPostalCode(e.target.value)}
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[12px]"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="bs-dest" className="font-label text-[11px] text-[#355240]">
                                            Kode Pos Tujuan (Biteship)
                                        </label>
                                        <input
                                            id="bs-dest"
                                            type="text"
                                            placeholder="12430"
                                            value={destinationPostalCode}
                                            onChange={(e) => setDestinationPostalCode(e.target.value)}
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[12px]"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="bb-origin" className="font-label text-[11px] text-[#355240]">
                                            ID Wilayah Asal (BinderByte)
                                        </label>
                                        <input
                                            id="bb-origin"
                                            type="text"
                                            placeholder="village_17602"
                                            value={binderbyteOrigin}
                                            onChange={(e) => setBinderbyteOrigin(e.target.value)}
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[12px]"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="bb-dest" className="font-label text-[11px] text-[#355240]">
                                            ID Wilayah Tujuan (BinderByte)
                                        </label>
                                        <input
                                            id="bb-dest"
                                            type="text"
                                            placeholder="village_49443"
                                            value={binderbyteDestination}
                                            onChange={(e) => setBinderbyteDestination(e.target.value)}
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[12px]"
                                        />
                                    </div>
                                </div>
                            </details>

                            <button
                                type="submit"
                                disabled={checkingOngkir}
                                className="credix-btn-purple w-full h-[42px] text-[13.5px]"
                            >
                                {checkingOngkir ? 'Memeriksa Tarif...' : 'Cek Ongkir Sekarang'}
                            </button>

                            {ongkirResult && (
                                <div className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col gap-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-body text-[13px] font-medium text-[#1F3D2B]">
                                            {ongkirResult.message}
                                        </p>
                                        <span className="font-mono text-[11px] font-semibold text-[#4A551F]">
                                            {ongkirResult.cache_hit ? 'Cache 24 jam' : 'Live API'} ·{' '}
                                            {ongkirResult.provider}
                                        </span>
                                    </div>
                                    {ongkirResult.options && ongkirResult.options.length > 0 && (
                                        <ul className="divide-y divide-[#1F3D2B]/10 font-mono text-[12px] tabular-nums">
                                            {ongkirResult.options.map((opt, idx) => (
                                                <li
                                                    key={`${opt.service}-${idx}`}
                                                    className="py-2 flex justify-between gap-2"
                                                >
                                                    <span>
                                                        {opt.courier.toUpperCase()} {opt.service} ({opt.etd})
                                                    </span>
                                                    <strong className="text-[#15473E]">{formatRp(opt.cost_idr)}</strong>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    {ongkirResult.attempts && ongkirResult.attempts.length > 0 && (
                                        <div className="pt-2 border-t border-[#1F3D2B]/10 flex flex-col gap-1 font-mono text-[11px] text-[#355240]">
                                            {ongkirResult.attempts.map((att, idx) => (
                                                <span key={`${att.provider}-${idx}`}>
                                                    {idx + 1}. {att.provider} [{att.status}
                                                    {att.http_status ? ` ${att.http_status}` : ''}] · {att.message}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </form>

                        <div className="lg:col-span-6 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="border-b border-[#1F3D2B]/12 pb-3">
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Uji Kontrak Marketplace (HMAC-SHA256)
                                </h2>
                                <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                    Menjalankan tanda tangan HMAC-SHA256 asli sesuai spesifikasi resmi Shopee v2 dan
                                    TikTok Shop/Tokopedia terhadap payload contoh sandbox.
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-2.5">
                                <button
                                    type="button"
                                    disabled={testingContract !== null}
                                    onClick={() => handleTestContract('shopee_v2')}
                                    className="credix-btn-solid px-4 h-[40px] text-[13px]"
                                >
                                    {testingContract === 'shopee_v2' ? 'Menguji...' : 'Uji Shopee v2 Escrow'}
                                </button>
                                <button
                                    type="button"
                                    disabled={testingContract !== null}
                                    onClick={() => handleTestContract('tiktok_shop_v2')}
                                    className="credix-btn px-4 h-[40px] text-[13px]"
                                >
                                    {testingContract === 'tiktok_shop_v2' ? 'Menguji...' : 'Uji TikTok Finance 202501'}
                                </button>
                            </div>

                            {contractResult && (
                                <div className="rounded-[18px] bg-[#13261B] text-[#FAF8F3] p-4 font-mono text-[11.5px] flex flex-col gap-2 overflow-x-auto">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[#ACBD5E] border-b border-[#E8DCC4]/15 pb-2">
                                        <span>{contractResult.endpoint}</span>
                                        <span>
                                            {contractResult.signature_algorithm} ·{' '}
                                            {contractResult.signature_verified ? 'Valid' : 'Invalid'}
                                        </span>
                                    </div>
                                    <span className="text-[#E8DCC4]/80">
                                        Sign: {contractResult.signature_preview} · ts: {contractResult.timestamp}
                                    </span>
                                    <pre className="max-h-56 overflow-auto leading-relaxed text-[#E8DCC4]/92">
                                        {JSON.stringify(contractResult.payload, null, 2)}
                                    </pre>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            )}

            {/* TAB 4: BRANKAS FOTO PACKING & SHA-256 + DUAL-ENGINE OCR (T3) */}
            {activeTab === 'evidence' && (
                <div className="flex flex-col gap-5">
                    <form
                        onSubmit={submitEvidence}
                        className="credix-card rounded-[24px] p-6 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end"
                    >
                        <div className="md:col-span-3 flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-order">
                                Nomor Pesanan
                            </label>
                            <input
                                id="ev-order"
                                name="order_code"
                                type="text"
                                value={evForm.data.order_code}
                                onChange={(e) => evForm.setData('order_code', e.target.value)}
                                required
                                aria-invalid={Boolean(evForm.errors.order_code)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="md:col-span-2 flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-platform">
                                Marketplace
                            </label>
                            <select
                                id="ev-platform"
                                value={evForm.data.platform}
                                onChange={(e) => evForm.setData('platform', e.target.value)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-label text-[13px]"
                            >
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>
                        <div className="md:col-span-2 flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-weight">
                                Berat Timbangan (gram)
                            </label>
                            <input
                                id="ev-weight"
                                type="number"
                                min={0}
                                value={evForm.data.weight_grams}
                                onChange={(e) => evForm.setData('weight_grams', Number(e.target.value))}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                        <div className="md:col-span-3 flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-file">
                                File Foto atau SVG/PDF Resi
                            </label>
                            <input
                                ref={evRef}
                                id="ev-file"
                                name="image"
                                type="file"
                                accept="image/*,.pdf"
                                disabled={!canUploadEvidence}
                                onChange={(e) => {
                                    evForm.setData('image', e.target.files?.[0] ?? null);
                                    setEvOcrResult(null);
                                    setEvOcrError(null);
                                }}
                                aria-invalid={Boolean(evForm.errors.image)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[11.5px]"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                disabled={!canUploadEvidence || !evForm.data.image || evForm.processing}
                                className="credix-btn-purple w-full h-[44px] px-4 text-[13px]"
                            >
                                {evForm.processing ? 'Menyimpan...' : 'Simpan Bukti'}
                            </button>
                        </div>

                        <div className="md:col-span-12 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                            <div className="flex-1 flex flex-col gap-1">
                                <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-desc">
                                    Keterangan Kondisi Paket
                                </label>
                                <input
                                    id="ev-desc"
                                    type="text"
                                    value={evForm.data.description}
                                    onChange={(e) => evForm.setData('description', e.target.value)}
                                    required
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-body text-[13px]"
                                />
                            </div>
                            <button
                                type="button"
                                disabled={!canUploadEvidence || !evForm.data.image || Boolean(evOcrStage)}
                                onClick={handleScanEvidenceOcr}
                                className="credix-btn px-4 h-[44px] text-[13px] shrink-0"
                            >
                                {evOcrStage ? evOcrStage : 'Baca Otomatis dari Foto (OCR)'}
                            </button>
                        </div>

                        {evOcrError && (
                            <p role="alert" className="md:col-span-12 font-body text-[12.5px] text-[#7A1F1A]">
                                {evOcrError}
                            </p>
                        )}

                        {evOcrResult && (
                            <div className="md:col-span-12 rounded-[16px] bg-[#EDF1DC] border border-[#4A551F]/30 p-4 flex flex-col gap-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-label text-[12px] font-semibold text-[#1F3D2B]">
                                        Hasil Pembacaan OCR ({evOcrResult.engine})
                                    </span>
                                    {evOcrResult.ledger_check && (
                                        <span
                                            className={
                                                evOcrResult.ledger_check.matched
                                                    ? 'font-mono text-[11.5px] font-bold text-[#15473E]'
                                                    : 'font-mono text-[11.5px] font-bold text-[#613E0E]'
                                            }
                                        >
                                            {evOcrResult.ledger_check.matched
                                                ? 'Terverifikasi di Mutasi Toko'
                                                : 'Belum Ada di Mutasi'}
                                        </span>
                                    )}
                                </div>
                                {evOcrResult.ledger_check && (
                                    <p className="font-body text-[13px] text-[#1F3D2B]">
                                        {evOcrResult.ledger_check.summary}
                                    </p>
                                )}
                            </div>
                        )}

                        {!canUploadEvidence && (
                            <span className="md:col-span-12 font-body text-[12px] text-[#613E0E]">
                                Akuntan Eksternal hanya memiliki akses baca. Unggah foto bukti khusus Admin Gudang,
                                Admin Keuangan, atau Pemilik Toko.
                            </span>
                        )}
                    </form>

                    <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3.5">
                            <div>
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Daftar Foto Timbangan &amp; Resi Tersimpan
                                </h2>
                                <p className="font-body text-[13px] text-[#355240]">
                                    Otomatis disertakan ke halaman lampiran PDF Berkas Banding saat nomor pesanan cocok
                                </p>
                            </div>
                            <span className="font-mono text-[12.5px] font-semibold text-[#15473E] tabular-nums">
                                {evidenceItems.length} berkas terverifikasi SHA-256
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                            {evidenceItems.map((item) => (
                                <article
                                    key={item.id}
                                    className="rounded-[18px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/12 overflow-hidden flex flex-col"
                                >
                                    <img
                                        src={item.imageUrl}
                                        alt={`Bukti packing pesanan ${item.orderCode}`}
                                        width={640}
                                        height={360}
                                        loading="lazy"
                                        className="w-full h-44 object-cover border-b border-[#1F3D2B]/12 bg-[#FAF8F3]"
                                    />
                                    <div className="p-4 flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[13.5px] font-bold text-[#1F3D2B]">
                                                {item.orderCode}
                                            </span>
                                            <span className="font-mono text-[12px] font-semibold text-[#4A551F] tabular-nums">
                                                {item.weight}
                                            </span>
                                        </div>
                                        <p className="font-body text-[13px] text-[#1F3D2B]/85">{item.description}</p>
                                        <div className="pt-2 mt-1 border-t border-[#1F3D2B]/12 flex items-center justify-between gap-2 font-mono text-[11px] text-[#355240]">
                                            <span title={item.fullHash}>{item.hash}</span>
                                            <span className="text-[#15473E] font-semibold">Bukti valid</span>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                </div>
            )}

            {/* TAB 6: CEK FISIK PAKET RETUR COD + OCR UNBOXING (HITL GUDANG -> PEMILIK) */}
            {activeTab === 'returns' && (
                <div className="flex flex-col gap-5">
                    {uninspectedReturns.length > 0 && (
                        <section className="rounded-[22px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/14 p-5 flex flex-col gap-3">
                            <div>
                                <span className="font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                    Antrean Retur &amp; Paket Hilang dari Mutasi
                                </span>
                                <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B] mt-0.5">
                                    Pilih Pesanan yang Baru Tiba Kembali di Gudang ({uninspectedReturns.length} belum
                                    dicek)
                                </h2>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {uninspectedReturns.slice(0, 10).map((cand) => (
                                    <button
                                        key={cand.orderCode}
                                        type="button"
                                        onClick={() =>
                                            retForm.setData((prev) => ({
                                                ...prev,
                                                order_code: cand.orderCode,
                                                platform: cand.platform,
                                                sku_code: cand.skuCode,
                                                physical_condition:
                                                    cand.orderStatus === 'lost_parcel'
                                                        ? 'lost_in_transit'
                                                        : 'damaged_or_swapped',
                                                claim_amount_idr: cand.estimatedClaimIdr ?? 0,
                                            }))
                                        }
                                        className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[38px] font-mono text-[12px] text-[#1F3D2B] hover:border-[#4A551F] transition-colors"
                                    >
                                        {cand.orderCode} · {cand.skuCode} ({cand.shippingRegion})
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}

                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        <form
                            onSubmit={submitReturnInspection}
                            className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col gap-3.5"
                        >
                            <div className="border-b border-[#1F3D2B]/12 pb-3">
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Formulir Cek Fisik Paket Retur COD
                                </h2>
                                <p className="font-body text-[13px] text-[#355240] mt-0.5">
                                    Barang utuh otomatis masuk stok. Barang rusak, kosong, atau tertukar diteruskan ke
                                    Pemilik Toko untuk klaim banding.
                                </p>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="ret-image" className="font-label text-[12px] text-[#355240]">
                                    Foto Label Resi / Kondisi Unboxing (Opsional untuk OCR)
                                </label>
                                <input
                                    ref={retRef}
                                    id="ret-image"
                                    type="file"
                                    accept="image/*"
                                    disabled={!canUploadEvidence}
                                    onChange={(e) => {
                                        retForm.setData('image', e.target.files?.[0] ?? null);
                                        setRetOcrResult(null);
                                        setRetOcrError(null);
                                    }}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-mono text-[11.5px]"
                                />
                                <button
                                    type="button"
                                    disabled={!canUploadEvidence || !retForm.data.image || Boolean(retOcrStage)}
                                    onClick={handleScanReturnOcr}
                                    className="credix-btn w-full h-[42px] text-[12.5px] mt-1"
                                >
                                    {retOcrStage ? retOcrStage : 'Pindai Nomor Pesanan & Resi dari Foto (OCR)'}
                                </button>
                                {retOcrError && (
                                    <p role="alert" className="font-body text-[12px] text-[#7A1F1A]">
                                        {retOcrError}
                                    </p>
                                )}
                                {retOcrResult?.ledger_check && (
                                    <div className="rounded-[12px] bg-[#EDF1DC] border border-[#4A551F]/30 px-3 py-2 font-body text-[12px] text-[#1F3D2B]">
                                        <strong>OCR ({retOcrResult.engine}):</strong>{' '}
                                        {retOcrResult.ledger_check.summary}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ret-order" className="font-label text-[12px] text-[#355240]">
                                        Nomor Pesanan
                                    </label>
                                    <input
                                        id="ret-order"
                                        type="text"
                                        required
                                        disabled={!canUploadEvidence}
                                        value={retForm.data.order_code}
                                        onChange={(e) => retForm.setData('order_code', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ret-platform" className="font-label text-[12px] text-[#355240]">
                                        Marketplace
                                    </label>
                                    <select
                                        id="ret-platform"
                                        disabled={!canUploadEvidence}
                                        value={retForm.data.platform}
                                        onChange={(e) => retForm.setData('platform', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                                    >
                                        <option value="shopee">Shopee</option>
                                        <option value="tiktok">TikTok Shop</option>
                                        <option value="tokopedia">Tokopedia</option>
                                    </select>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ret-awb" className="font-label text-[12px] text-[#355240]">
                                        Nomor Resi / AWB
                                    </label>
                                    <input
                                        id="ret-awb"
                                        type="text"
                                        placeholder="JP88192011"
                                        disabled={!canUploadEvidence}
                                        value={retForm.data.awb_number}
                                        onChange={(e) => retForm.setData('awb_number', e.target.value)}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ret-weight" className="font-label text-[12px] text-[#355240]">
                                        Berat Aktual (gram)
                                    </label>
                                    <input
                                        id="ret-weight"
                                        type="number"
                                        min={0}
                                        disabled={!canUploadEvidence}
                                        value={retForm.data.weight_grams}
                                        onChange={(e) => retForm.setData('weight_grams', Number(e.target.value))}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="ret-cond" className="font-label text-[12px] text-[#355240]">
                                    Hasil Pemeriksaan Kondisi Fisik
                                </label>
                                <select
                                    id="ret-cond"
                                    disabled={!canUploadEvidence}
                                    value={retForm.data.physical_condition}
                                    onChange={(e) => retForm.setData('physical_condition', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[44px] font-label text-[13px] text-[#1F3D2B]"
                                >
                                    <option value="good_restock">Utuh &amp; Layak Jual (Langsung Masuk Stok)</option>
                                    <option value="damaged_or_swapped">
                                        Rusak / Isi Kosong / Ditukar (Ajukan Klaim)
                                    </option>
                                    <option value="lost_in_transit">Paket Hilang di Ekspedisi (Ajukan Klaim)</option>
                                </select>
                            </div>

                            {canViewFinancials && retForm.data.physical_condition !== 'good_restock' && (
                                <div className="flex flex-col gap-1">
                                    <label htmlFor="ret-claim" className="font-label text-[12px] text-[#355240]">
                                        Estimasi Nilai Klaim (Rp, isi 0 untuk hitung otomatis dari mutasi)
                                    </label>
                                    <input
                                        id="ret-claim"
                                        type="number"
                                        min={0}
                                        step={1}
                                        value={retForm.data.claim_amount_idr}
                                        onChange={(e) => retForm.setData('claim_amount_idr', Number(e.target.value))}
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                    />
                                </div>
                            )}

                            <div className="flex flex-col gap-1">
                                <label htmlFor="ret-notes" className="font-label text-[12px] text-[#355240]">
                                    Catatan Pemeriksaan Gudang
                                </label>
                                <textarea
                                    id="ret-notes"
                                    rows={2}
                                    required
                                    disabled={!canUploadEvidence}
                                    value={retForm.data.notes}
                                    onChange={(e) => retForm.setData('notes', e.target.value)}
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-2 font-body text-[13px]"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={!canUploadEvidence || retForm.processing}
                                className="credix-btn-purple w-full h-[44px] text-[13.5px]"
                            >
                                {retForm.processing ? 'Menyimpan...' : 'Simpan Hasil Cek Fisik Retur'}
                            </button>
                        </form>

                        <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    Riwayat Cek Fisik Retur COD
                                </h2>
                                <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                                    {returnInspections.length} paket tercatat
                                </span>
                            </div>

                            {returnInspections.length === 0 ? (
                                <p className="py-6 font-body text-[14px] text-[#355240]">
                                    Belum ada riwayat pemeriksaan paket retur. Pilih salah satu pesanan retur di atas
                                    atau pindai foto label resi dengan OCR.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                                <th className="py-2 pr-3">Pesanan</th>
                                                <th className="py-2 pr-3">Kondisi</th>
                                                <th className="py-2 pr-3">Catatan</th>
                                                {canViewFinancials && <th className="py-2 pr-3 text-right">Klaim</th>}
                                                <th className="py-2 text-right">Status Tindak Lanjut</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                            {returnInspections.map((row) => (
                                                <tr key={row.id}>
                                                    <td className="py-3 pr-3">
                                                        <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">
                                                            {row.orderCode}
                                                        </p>
                                                        <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                                                            {row.platform} · {row.weightGrams}g
                                                        </p>
                                                    </td>
                                                    <td className="py-3 pr-3">
                                                        <span
                                                            className={
                                                                row.physicalCondition === 'good_restock'
                                                                    ? 'font-semibold text-[#15473E]'
                                                                    : 'font-semibold text-[#7A1F1A]'
                                                            }
                                                        >
                                                            {row.physicalCondition === 'good_restock'
                                                                ? 'Utuh'
                                                                : row.physicalCondition === 'lost_in_transit'
                                                                  ? 'Hilang'
                                                                  : 'Rusak / Ditukar'}
                                                        </span>
                                                        <p className="text-[11px] text-[#355240]">{row.inspectedBy}</p>
                                                    </td>
                                                    <td className="py-3 pr-3 text-[12.5px] text-[#1F3D2B]">
                                                        <p>{row.notes}</p>
                                                        {row.evidenceUrl && (
                                                            <a
                                                                href={row.evidenceUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="font-label text-[11px] font-semibold text-[#4A551F] underline underline-offset-2"
                                                            >
                                                                Lihat Foto
                                                            </a>
                                                        )}
                                                    </td>
                                                    {canViewFinancials && (
                                                        <td className="py-3 pr-3 text-right font-mono text-[12.5px] tabular-nums">
                                                            {formatRp(row.claimAmountIdr ?? 0)}
                                                        </td>
                                                    )}
                                                    <td className="py-3 text-right font-label text-[12px] font-semibold">
                                                        {row.reviewStatus === 'restocked' && (
                                                            <span className="text-[#15473E]">Masuk Stok</span>
                                                        )}
                                                        {row.reviewStatus === 'pending_owner' && (
                                                            <span className="text-[#613E0E]">Menunggu Pemilik</span>
                                                        )}
                                                        {row.reviewStatus === 'approved_claim' && (
                                                            <span className="text-[#15473E]">Siap Diklaim</span>
                                                        )}
                                                        {row.reviewStatus === 'dismissed' && (
                                                            <span className="text-[#355240]">Ditutup</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            )}
        </AppShell>
    );
}
