import { router, useForm } from '@inertiajs/react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import { FormError } from '../../components/FormError';
import { AppShell } from '../../layouts/AppShell';

type IngestTab = 'mutation' | 'bupot' | 'skus' | 'evidence';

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

interface IngestProps {
    totalOrders: number;
    storeCount: number;
    latestBatchHash: string;
    schemaMappings: SchemaMapping[];
    evidenceItems: EvidenceProp[];
    skus: SkuCostProp[];
    bupotCount: number;
    bupotRows: BupotRowProp[];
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
    skus,
    bupotCount,
    bupotRows,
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

    const csvRef = useRef<HTMLInputElement | null>(null);
    const bupotRef = useRef<HTMLInputElement | null>(null);
    const evRef = useRef<HTMLInputElement | null>(null);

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

    const visibleTabs: { key: IngestTab; label: string }[] = canViewFinancials
        ? [
              { key: 'mutation', label: 'Mutasi Pencairan (CSV)' },
              { key: 'bupot', label: `Rekap e-Bupot PPh 22 (${bupotCount})` },
              { key: 'skus', label: `Master HPP SKU (${skus.length})` },
              { key: 'evidence', label: `Brankas Foto Packing (${evidenceItems.length})` },
          ]
        : [{ key: 'evidence', label: `Brankas Foto Packing (${evidenceItems.length})` }];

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

            {/* TAB 4: BRANKAS FOTO PACKING & SHA-256 (T3) */}
            {(activeTab === 'evidence' || !canViewFinancials) && (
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
                                File Foto atau PDF Resi
                            </label>
                            <input
                                ref={evRef}
                                id="ev-file"
                                name="image"
                                type="file"
                                accept="image/*,.pdf"
                                disabled={!canUploadEvidence}
                                onChange={(e) => evForm.setData('image', e.target.files?.[0] ?? null)}
                                aria-invalid={Boolean(evForm.errors.image)}
                                className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[11.5px]"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                disabled={!canUploadEvidence || !evForm.data.image || evForm.processing}
                                className="credix-btn-purple w-full h-[42px] px-4 text-[13px]"
                            >
                                {evForm.processing ? 'Menyimpan...' : 'Simpan Bukti'}
                            </button>
                        </div>
                        <div className="md:col-span-12 flex flex-col gap-1">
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
                            {!canUploadEvidence && (
                                <span className="font-body text-[12px] text-[#613E0E] mt-1">
                                    Akuntan Eksternal hanya memiliki akses baca. Unggah foto bukti khusus Admin Gudang,
                                    Admin Keuangan, atau Pemilik Toko.
                                </span>
                            )}
                        </div>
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
        </AppShell>
    );
}
