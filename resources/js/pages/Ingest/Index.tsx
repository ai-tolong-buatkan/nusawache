import { Link, router, useForm } from '@inertiajs/react';
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type DragEvent,
    type FormEvent,
    type KeyboardEvent,
} from 'react';
import { useTranslation } from 'react-i18next';

import { FeatureGate, useFeatureAccess } from '../../components/FeatureGate';
import { FormError } from '../../components/FormError';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { PlanTierBadge } from '../../components/StatusBadge';
import { usePrefersReducedMotion } from '../../hooks/useScrollMotion';
import { translateBackendText } from '../../i18n/backendMapper';
import { AppShell } from '../../layouts/AppShell';
import { scanDocumentWithFallback, type OcrScanResult } from '../../lib/ocrClient';

type IngestTab = 'sales' | 'skus' | 'evidence' | 'returns';
type SalesDocMode = 'mutation' | 'bupot';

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

interface StoreRowProp {
    id: number;
    name: string;
    platform: string;
    shopCode: string;
    contractFeeBps: number;
    active: boolean;
    orderCount: number;
}

interface IngestProps {
    totalOrders: number;
    storeCount: number;
    stores?: StoreRowProp[];
    maxStores?: number | null;
    currentPlan?: string;
    latestBatchHash?: string;
    schemaMappings: SchemaMapping[];
    evidenceItems: EvidenceProp[];
    returnInspections?: ReturnInspectionProp[];
    uninspectedReturns?: UninspectedReturnProp[];
    skus: SkuCostProp[];
    bupotCount: number;
    bupotRows: BupotRowProp[];
    connectors?: unknown[];
    userRole: string;
    canViewFinancials: boolean;
    canIngestCsv: boolean;
    canUploadEvidence: boolean;
}

const PAGE_SIZE = 6;

const MARKETPLACE_CHIPS = [
    { value: '', labelKey: 'ingest.mpAuto' },
    { value: 'shopee', label: 'Shopee' },
    { value: 'tiktok', label: 'TikTok Shop' },
    { value: 'tokopedia', label: 'Tokopedia' },
] as const;

const CUSTOM_MAP_FIELDS = [
    { key: 'order_code', labelKey: 'ingest.fieldOrderCode' },
    { key: 'sku_code', labelKey: 'ingest.fieldSkuCode' },
    { key: 'gross_amount_idr', labelKey: 'ingest.fieldGross' },
    { key: 'seller_voucher_idr', labelKey: 'ingest.fieldVoucher' },
    { key: 'admin_fee_idr', labelKey: 'ingest.fieldAdminFee' },
    { key: 'cod_return_fee_idr', labelKey: 'ingest.fieldCodReturn' },
    { key: 'pph22_withheld_idr', labelKey: 'ingest.fieldPph22' },
    { key: 'actual_payout_idr', labelKey: 'ingest.fieldNetPayout' },
] as const;

function formatRp(val: number): string {
    return `Rp ${Math.abs(Math.round(val)).toLocaleString('id-ID')}`;
}

function formatFileSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function summarizeBupotIssue(
    note: string,
    diffIdr: number,
    t: (key: string) => string,
): { label: string; icon: string; tone: 'warn' | 'ok' } {
    const lower = note.toLowerCase();
    if (lower.includes('retur') || lower.includes('dikembalikan')) {
        return { label: t('approvals.taxCodReturn'), icon: 'assignment_return', tone: 'warn' };
    }
    if (lower.includes('voucher') || lower.includes('dpp')) {
        return { label: t('ingest.bupotVoucher'), icon: 'sell', tone: 'warn' };
    }
    if (diffIdr === 0 || lower.includes('sesuai')) {
        return { label: t('ingest.bupotMatched'), icon: 'check_circle', tone: 'ok' };
    }
    return { label: t('ingest.bupotNeedsCheck'), icon: 'info', tone: 'warn' };
}

function paginateSlice<T>(items: T[], page: number, pageSize: number): T[] {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
}

export default function IngestIndex({
    totalOrders,
    storeCount,
    stores = [],
    maxStores = null,
    schemaMappings,
    evidenceItems,
    returnInspections = [],
    uninspectedReturns = [],
    skus,
    bupotCount,
    bupotRows,
    canViewFinancials,
    canIngestCsv,
    canUploadEvidence,
}: IngestProps) {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<IngestTab>(() => (canViewFinancials ? 'sales' : 'evidence'));
    const [salesDocMode, setSalesDocMode] = useState<SalesDocMode>('mutation');
    const reducedMotion = usePrefersReducedMotion();
    const [salesPillRect, setSalesPillRect] = useState<{
        x: number;
        y: number;
        width: number;
        height: number;
    } | null>(null);
    const [salesLayoutAnimating, setSalesLayoutAnimating] = useState(false);
    const salesToggleInnerRef = useRef<HTMLDivElement | null>(null);
    const salesTabRefs = useRef<Record<SalesDocMode, HTMLButtonElement | null>>({
        mutation: null,
        bupot: null,
    });
    const salesViewportRef = useRef<HTMLDivElement | null>(null);
    const salesPanelInnerRef = useRef<HTMLDivElement | null>(null);
    const salesPrevModeRef = useRef<SalesDocMode | null>(null);
    const salesPrevHeightRef = useRef<number | null>(null);
    const salesActiveAnimsRef = useRef<Animation[]>([]);
    const salesLayoutTimerRef = useRef<number | null>(null);
    const bupotAccess = useFeatureAccess({ permission: 'tax.coretax', minTier: 'pro' });
    const ocrAccess = useFeatureAccess({ permission: 'ocr.scan', minTier: 'plus' });
    const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
    const [customMap, setCustomMap] = useState<Record<string, string>>({});
    const [errorPulse, setErrorPulse] = useState(0);
    const [csvDragOver, setCsvDragOver] = useState(false);
    const [evDragOver, setEvDragOver] = useState(false);

    // Pagination & filter state
    const [bupotFilter, setBupotFilter] = useState<'all' | 'diff'>('all');
    const [bupotPage, setBupotPage] = useState(1);
    const [skuPage, setSkuPage] = useState(1);
    const [evidencePage, setEvidencePage] = useState(1);
    const [returnsPage, setReturnsPage] = useState(1);

    // Reusable Modal states
    const [schemaModalOpen, setSchemaModalOpen] = useState(false);
    const [storesModalOpen, setStoresModalOpen] = useState(false);
    const [togglingStoreId, setTogglingStoreId] = useState<number | null>(null);
    const [bupotModalOpen, setBupotModalOpen] = useState(false);
    const [selectedBupot, setSelectedBupot] = useState<BupotRowProp | null>(null);
    const [skuModalOpen, setSkuModalOpen] = useState(false);
    const [skuModalMode, setSkuModalMode] = useState<'create' | 'edit'>('create');
    const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
    const [selectedEvidence, setSelectedEvidence] = useState<EvidenceProp | null>(null);
    const [returnModalOpen, setReturnModalOpen] = useState(false);
    const [selectedReturn, setSelectedReturn] = useState<ReturnInspectionProp | null>(null);

    const csvRef = useRef<HTMLInputElement | null>(null);
    const bupotRef = useRef<HTMLInputElement | null>(null);
    const evRef = useRef<HTMLInputElement | null>(null);
    const retRef = useRef<HTMLInputElement | null>(null);
    const tabRefs = useRef<Partial<Record<IngestTab, HTMLButtonElement | null>>>({});

    const selectSalesDocMode = (nextMode: SalesDocMode) => {
        if (nextMode === salesDocMode) {
            return;
        }
        if (!reducedMotion && salesViewportRef.current) {
            salesPrevModeRef.current = salesDocMode;
            salesPrevHeightRef.current = Math.ceil(salesViewportRef.current.getBoundingClientRect().height);
            setSalesLayoutAnimating(true);
            if (salesLayoutTimerRef.current !== null) {
                window.clearTimeout(salesLayoutTimerRef.current);
            }
            salesLayoutTimerRef.current = window.setTimeout(() => {
                setSalesLayoutAnimating(false);
                salesLayoutTimerRef.current = null;
            }, 420);
        } else {
            salesPrevModeRef.current = null;
            salesPrevHeightRef.current = null;
            setSalesLayoutAnimating(false);
        }
        setSalesDocMode(nextMode);
    };

    useEffect(() => {
        return () => {
            if (salesLayoutTimerRef.current !== null) {
                window.clearTimeout(salesLayoutTimerRef.current);
            }
            for (const anim of salesActiveAnimsRef.current) {
                anim.cancel();
            }
            salesActiveAnimsRef.current = [];
        };
    }, []);

    useEffect(() => {
        const measurePill = () => {
            const btn = salesTabRefs.current[salesDocMode];
            if (!btn) {
                return;
            }
            setSalesPillRect((prev) => {
                const next = {
                    x: btn.offsetLeft,
                    y: btn.offsetTop,
                    width: btn.offsetWidth,
                    height: btn.offsetHeight,
                };
                if (
                    prev &&
                    prev.x === next.x &&
                    prev.y === next.y &&
                    prev.width === next.width &&
                    prev.height === next.height
                ) {
                    return prev;
                }
                return next;
            });
        };

        const rafId = window.requestAnimationFrame(measurePill);
        const trackEl = salesToggleInnerRef.current;
        if (!trackEl || typeof ResizeObserver === 'undefined') {
            return () => window.cancelAnimationFrame(rafId);
        }
        const observer = new ResizeObserver(measurePill);
        observer.observe(trackEl);
        return () => {
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
        };
    }, [activeTab, salesDocMode, bupotCount, bupotAccess.canAct]);

    useLayoutEffect(() => {
        const prevMode = salesPrevModeRef.current;
        const prevHeight = salesPrevHeightRef.current;
        const viewportEl = salesViewportRef.current;
        const innerEl = salesPanelInnerRef.current;
        if (!prevMode || !viewportEl || !innerEl || reducedMotion) {
            return;
        }
        salesPrevModeRef.current = null;
        salesPrevHeightRef.current = null;

        for (const anim of salesActiveAnimsRef.current) {
            anim.cancel();
        }
        const nextAnims: Animation[] = [];
        const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
        const duration = 380;
        const fromX = salesDocMode === 'bupot' ? 10 : -10;

        if (typeof innerEl.animate === 'function') {
            nextAnims.push(
                innerEl.animate(
                    [
                        { opacity: 0.2, transform: `translate3d(${fromX}px, 6px, 0)` },
                        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
                    ],
                    { duration, easing, fill: 'backwards' },
                ),
            );
        }

        const nextHeight = Math.ceil(innerEl.getBoundingClientRect().height);
        if (prevHeight !== null && Math.abs(prevHeight - nextHeight) >= 1 && typeof viewportEl.animate === 'function') {
            viewportEl.style.overflow = 'hidden';
            const heightAnim = viewportEl.animate([{ height: `${prevHeight}px` }, { height: `${nextHeight}px` }], {
                duration,
                easing,
            });
            const clearOverflow = () => {
                viewportEl.style.overflow = '';
            };
            heightAnim.onfinish = clearOverflow;
            heightAnim.oncancel = clearOverflow;
            nextAnims.push(heightAnim);
        }

        salesActiveAnimsRef.current = nextAnims;
    }, [salesDocMode, reducedMotion]);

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

    const newStoreForm = useForm({
        name: '',
        platform: 'shopee',
        contract_fee_bps: 600,
    });

    const handleToggleStore = (store: StoreRowProp) => {
        setTogglingStoreId(store.id);
        router.patch(
            `/ingest/stores/${store.id}`,
            { active: !store.active },
            { preserveScroll: true, onFinish: () => setTogglingStoreId(null) },
        );
    };

    const handleCreateStore = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        newStoreForm.post('/ingest/stores', {
            preserveScroll: true,
            onSuccess: () => newStoreForm.reset('name'),
        });
    };

    const skuForm = useForm<{
        sku_code: string;
        sku_name: string;
        category: string;
        current_price_idr: number;
        hpp_idr: number;
        packaging_cost_idr: number;
        target_margin_pct: number;
    }>({
        sku_code: '',
        sku_name: '',
        category: 'Fesyen Muslim',
        current_price_idr: 129_000,
        hpp_idr: 96_000,
        packaging_cost_idr: 4_000,
        target_margin_pct: 10,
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
        description: t('ingest.defaultEvDesc'),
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
        notes: t('ingest.defaultRetNotes'),
        ocr_raw_text: '',
        image: null,
    });

    const visibleTabs: { key: IngestTab; icon: string; label: string; count?: number; countTone?: 'warn' | 'muted' }[] =
        canViewFinancials
            ? [
                  { key: 'sales', icon: 'upload_file', label: t('ingest.tabSales') },
                  { key: 'skus', icon: 'inventory_2', label: t('ingest.tabSkus'), count: skus.length },
                  {
                      key: 'evidence',
                      icon: 'photo_camera',
                      label: t('ingest.tabEvidence'),
                      count: evidenceItems.length,
                  },
                  {
                      key: 'returns',
                      icon: 'assignment_return',
                      label: t('ingest.tabReturns'),
                      count: uninspectedReturns.length > 0 ? uninspectedReturns.length : returnInspections.length,
                      countTone: uninspectedReturns.length > 0 ? 'warn' : 'muted',
                  },
              ]
            : [
                  {
                      key: 'evidence',
                      icon: 'photo_camera',
                      label: t('ingest.tabEvidence'),
                      count: evidenceItems.length,
                  },
                  {
                      key: 'returns',
                      icon: 'assignment_return',
                      label: t('ingest.tabReturns'),
                      count: uninspectedReturns.length,
                      countTone: uninspectedReturns.length > 0 ? 'warn' : 'muted',
                  },
              ];

    const filteredBupotRows = bupotFilter === 'diff' ? bupotRows.filter((row) => row.pph22DiffIdr !== 0) : bupotRows;
    const pagedBupotRows = paginateSlice(filteredBupotRows, bupotPage, PAGE_SIZE);
    const pagedSkus = paginateSlice(skus, skuPage, PAGE_SIZE);
    const pagedEvidence = paginateSlice(evidenceItems, evidencePage, PAGE_SIZE);
    const pagedReturns = paginateSlice(returnInspections, returnsPage, PAGE_SIZE);

    const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
        const lastIndex = visibleTabs.length - 1;
        let nextIndex: number | null = null;
        if (event.key === 'ArrowRight') {
            nextIndex = currentIndex === lastIndex ? 0 : currentIndex + 1;
        } else if (event.key === 'ArrowLeft') {
            nextIndex = currentIndex === 0 ? lastIndex : currentIndex - 1;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = lastIndex;
        }
        if (nextIndex === null) {
            return;
        }
        event.preventDefault();
        const nextTab = visibleTabs[nextIndex];
        setActiveTab(nextTab.key);
        const targetBtn = tabRefs.current[nextTab.key];
        targetBtn?.focus();
        targetBtn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    const inspectPickedCsv = (picked: File | null) => {
        csvForm.setData('file', picked);
        if (!picked) {
            setDetectedHeaders([]);
            return;
        }
        // Skip client-side text preview for binary .xlsx archives; server parses sheet headers safely.
        if (picked.name.toLowerCase().endsWith('.xlsx')) {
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

    const handleCsvDrop = (event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setCsvDragOver(false);
        if (!canIngestCsv) {
            return;
        }
        const dropped = event.dataTransfer.files?.[0] ?? null;
        if (dropped) {
            inspectPickedCsv(dropped);
        }
    };

    const handleEvidenceDrop = (event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setEvDragOver(false);
        if (!canUploadEvidence) {
            return;
        }
        const dropped = event.dataTransfer.files?.[0] ?? null;
        if (dropped) {
            evForm.setData('image', dropped);
            setEvOcrResult(null);
            setEvOcrError(null);
        }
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
                setBupotPage(1);
                setBupotModalOpen(false);
                if (bupotRef.current) {
                    bupotRef.current.value = '';
                }
            },
        });
    };

    const openNewSkuModal = () => {
        setSkuModalMode('create');
        skuForm.clearErrors();
        skuForm.setData({
            sku_code: '',
            sku_name: '',
            category: 'Fesyen Muslim',
            current_price_idr: 129_000,
            hpp_idr: 90_000,
            packaging_cost_idr: 4_000,
            target_margin_pct: 10,
        });
        setSkuModalOpen(true);
    };

    const openEditSkuModal = (item: SkuCostProp) => {
        setSkuModalMode('edit');
        skuForm.clearErrors();
        skuForm.setData({
            sku_code: item.skuCode,
            sku_name: item.skuName,
            category: item.category,
            current_price_idr: item.currentPriceIdr,
            hpp_idr: item.hppIdr,
            packaging_cost_idr: item.packagingCostIdr,
            target_margin_pct: item.targetMarginPct,
        });
        setSkuModalOpen(true);
    };

    const submitSku = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        skuForm.post('/ingest/skus', {
            preserveScroll: true,
            onError: () => setErrorPulse((n) => n + 1),
            onSuccess: () => {
                setSkuModalOpen(false);
            },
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
                setEvOcrResult(null);
                setEvidencePage(1);
                setEvidenceModalOpen(false);
                if (evRef.current) {
                    evRef.current.value = '';
                }
            },
        });
    };

    const handleScanEvidenceOcr = async () => {
        if (!evForm.data.image) {
            setEvOcrError(t('ingest.errPickEvPhoto'));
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
                        ? t('ingest.awbNote', {
                              awb: res.awb_number,
                              courier: res.courier ? ` (${res.courier.toUpperCase()})` : '',
                          })
                        : prev.description),
            }));
        } catch (err) {
            setEvOcrError(err instanceof Error ? err.message : t('ingest.errReadPhoto'));
        } finally {
            setEvOcrStage(null);
        }
    };

    const openReturnModal = (candidate?: UninspectedReturnProp) => {
        retForm.clearErrors();
        setRetOcrResult(null);
        setRetOcrError(null);
        if (candidate) {
            retForm.setData((prev) => ({
                ...prev,
                order_code: candidate.orderCode,
                platform: candidate.platform,
                sku_code: candidate.skuCode,
                physical_condition: candidate.orderStatus === 'lost_parcel' ? 'lost_in_transit' : 'damaged_or_swapped',
                claim_amount_idr: candidate.estimatedClaimIdr ?? 0,
            }));
        }
        setReturnModalOpen(true);
    };

    const handleScanReturnOcr = async () => {
        if (!retForm.data.image) {
            setRetOcrError(t('ingest.errPickRetPhoto'));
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
            setRetOcrError(err instanceof Error ? err.message : t('ingest.errReadRetPhoto'));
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
                setReturnsPage(1);
                setReturnModalOpen(false);
                if (retRef.current) {
                    retRef.current.value = '';
                }
            },
        });
    };

    const activeCustomMapCount = Object.values(customMap).filter((v) => v.trim() !== '').length;

    return (
        <AppShell activeNav="ingest" breadcrumb={t('ingest.breadcrumb')}>
            <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                            {canViewFinancials ? (
                                <>
                                    {t('ingest.titleFin')}{' '}
                                    <span className="text-[#4A551F]">{t('ingest.accentFin')}</span>
                                </>
                            ) : (
                                <>
                                    {t('ingest.titleWh')} <span className="text-[#4A551F]">{t('ingest.accentWh')}</span>
                                </>
                            )}
                        </h1>
                        <p className="font-body text-[14px] text-[#355240] mt-1">
                            {canViewFinancials ? t('ingest.subFin') : t('ingest.subWh')}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {canViewFinancials && (
                            <>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 px-3 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] tabular-nums">
                                    <span
                                        className="material-symbols-outlined text-[16px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        receipt_long
                                    </span>
                                    {t('ingest.ordersPill', { count: totalOrders })}
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 px-3 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] tabular-nums">
                                    <span
                                        className="material-symbols-outlined text-[16px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        store
                                    </span>
                                    <span>
                                        {storeCount}
                                        {typeof maxStores === 'number' ? ` / ${maxStores}` : ''} Toko
                                    </span>
                                    {canIngestCsv && (
                                        <button
                                            type="button"
                                            onClick={() => setStoresModalOpen(true)}
                                            className="ml-1 rounded-full bg-white border border-[#1F3D2B]/16 text-[#1F3D2B] px-2.5 py-0.5 text-[11px] font-semibold hover:bg-[#FAF8F3]"
                                        >
                                            Kelola
                                        </button>
                                    )}
                                    {typeof maxStores === 'number' && storeCount >= maxStores && (
                                        <Link
                                            href="/billing?plan=plus"
                                            className="ml-1 rounded-full bg-[#1F3D2B] text-[#ACBD5E] px-2 py-0.5 text-[10.5px] font-semibold hover:bg-[#13261B]"
                                        >
                                            Upgrade
                                        </Link>
                                    )}
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 px-3 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] tabular-nums">
                                    <span
                                        className="material-symbols-outlined text-[16px] text-[#4A551F]"
                                        aria-hidden="true"
                                    >
                                        description
                                    </span>
                                    {t('ingest.bupotPill', { count: bupotCount })}
                                </span>
                            </>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF1DC] border border-[#4A551F]/22 px-3 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B] tabular-nums">
                            <span className="material-symbols-outlined text-[16px] text-[#15473E]" aria-hidden="true">
                                verified
                            </span>
                            {t('ingest.evidencePill', { count: evidenceItems.length })}
                        </span>
                    </div>
                </div>

                {/* Single-row accessible tablist with Material icons */}
                <div
                    className="flex flex-nowrap items-center gap-2 sm:gap-5 overflow-x-auto snap-x snap-proximity nw-snap-strip border-b border-[#1F3D2B]/12"
                    role="tablist"
                    aria-label={t('ingest.tabsAria')}
                >
                    {visibleTabs.map((tab, idx) => {
                        const isActive = tab.key === activeTab;
                        return (
                            <button
                                key={tab.key}
                                id={`tab-${tab.key}`}
                                ref={(el) => {
                                    tabRefs.current[tab.key] = el;
                                }}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                tabIndex={isActive ? 0 : -1}
                                onClick={() => {
                                    setActiveTab(tab.key);
                                    tabRefs.current[tab.key]?.scrollIntoView({
                                        behavior: reducedMotion ? 'auto' : 'smooth',
                                        block: 'nearest',
                                        inline: 'center',
                                    });
                                }}
                                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                                className={
                                    isActive
                                        ? 'snap-start shrink-0 pb-3 pt-1 px-1 border-b-[3px] border-[#4A551F] inline-flex items-center gap-2 font-label text-[13.5px] font-semibold text-[#1F3D2B] -mb-px'
                                        : 'snap-start shrink-0 pb-3 pt-1 px-1 border-b-[3px] border-transparent inline-flex items-center gap-2 font-label text-[13.5px] text-[#355240] hover:text-[#1F3D2B] -mb-px'
                                }
                            >
                                <span
                                    className={`material-symbols-outlined text-[18px] ${
                                        isActive ? 'text-[#4A551F]' : 'text-[#355240]'
                                    }`}
                                    aria-hidden="true"
                                >
                                    {tab.icon}
                                </span>
                                <span>{tab.label}</span>
                                {typeof tab.count === 'number' && (
                                    <span
                                        className={
                                            tab.countTone === 'warn' && tab.count > 0
                                                ? 'rounded-full bg-[#9B2C26]/14 text-[#7A1F1A] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums'
                                                : 'rounded-full bg-[#E8DCC4]/90 text-[#355240] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums'
                                        }
                                    >
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* TAB 1: PENJUALAN & PAJAK */}
            <div role="tabpanel" aria-labelledby="tab-sales" hidden={!canViewFinancials || activeTab !== 'sales'}>
                {canViewFinancials && activeTab === 'sales' && (
                    <div className="flex flex-col gap-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div
                                className="inline-flex rounded-full bg-[#E8DCC4]/75 border border-[#1F3D2B]/12 p-1"
                                role="group"
                                aria-label={t('ingest.docModeAria')}
                            >
                                <div
                                    ref={salesToggleInnerRef}
                                    className="relative inline-flex flex-wrap sm:flex-nowrap items-center gap-1"
                                >
                                    {salesPillRect && (
                                        <div
                                            aria-hidden="true"
                                            data-animating={salesLayoutAnimating && !reducedMotion ? 'true' : 'false'}
                                            className="kc-gate-layout-pill pointer-events-none absolute top-0 left-0 rounded-full bg-[#1F3D2B] shadow-[0_4px_14px_rgba(31,61,43,0.22)] z-0"
                                            style={{
                                                width: `${salesPillRect.width}px`,
                                                height: `${salesPillRect.height}px`,
                                                transform: `translate3d(${salesPillRect.x}px, ${salesPillRect.y}px, 0)`,
                                            }}
                                        />
                                    )}
                                    <button
                                        ref={(el) => {
                                            salesTabRefs.current.mutation = el;
                                        }}
                                        type="button"
                                        aria-pressed={salesDocMode === 'mutation'}
                                        onClick={() => selectSalesDocMode('mutation')}
                                        className={
                                            salesDocMode === 'mutation'
                                                ? `relative z-10 inline-flex items-center gap-1.5 rounded-full text-[#FAF8F3] px-4 min-h-[36px] font-label text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] ${salesPillRect ? '' : 'bg-[#1F3D2B]'}`
                                                : 'relative z-10 inline-flex items-center gap-1.5 rounded-full px-4 min-h-[36px] font-label text-[13px] text-[#355240] hover:text-[#1F3D2B] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                        }
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            upload_file
                                        </span>
                                        {t('ingest.docMutationBtn')}
                                    </button>
                                    <button
                                        ref={(el) => {
                                            salesTabRefs.current.bupot = el;
                                        }}
                                        type="button"
                                        aria-pressed={salesDocMode === 'bupot'}
                                        onClick={() => selectSalesDocMode('bupot')}
                                        className={
                                            salesDocMode === 'bupot'
                                                ? `relative z-10 inline-flex items-center gap-1.5 rounded-full text-[#FAF8F3] min-h-[36px] font-label text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] ${!bupotAccess.canAct ? 'ps-4 pe-2.5' : 'px-4'} ${salesPillRect ? '' : 'bg-[#1F3D2B]'}`
                                                : `relative z-10 inline-flex items-center gap-1.5 rounded-full min-h-[36px] font-label text-[13px] text-[#355240] hover:text-[#1F3D2B] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] ${!bupotAccess.canAct ? 'ps-4 pe-2.5' : 'px-4'}`
                                        }
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            receipt_long
                                        </span>
                                        <span>{t('ingest.docBupotBtn', { count: bupotCount })}</span>
                                        {!bupotAccess.canAct && (
                                            <span
                                                className={`ms-0.5 inline-flex items-center rounded-full px-2 py-[3px] font-label text-[10.5px] font-bold leading-none transition-colors duration-200 ${
                                                    salesDocMode === 'bupot'
                                                        ? 'bg-[#ACBD5E] text-[#1F3D2B]'
                                                        : 'bg-[#1F3D2B]/12 text-[#1F3D2B]'
                                                }`}
                                            >
                                                {bupotAccess.requiredTier === 'pro'
                                                    ? 'Pro'
                                                    : bupotAccess.requiredTier === 'plus'
                                                      ? 'Plus'
                                                      : 'Free'}
                                            </span>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {salesDocMode === 'mutation' && (
                                <button
                                    type="button"
                                    onClick={() => setSchemaModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#1F3D2B]/14 px-3.5 min-h-[36px] font-label text-[12.5px] font-semibold text-[#355240] hover:text-[#1F3D2B]"
                                >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                        tune
                                    </span>
                                    {activeCustomMapCount > 0
                                        ? t('ingest.schemaMapCountBtn', { count: activeCustomMapCount })
                                        : t('ingest.schemaMapBtn')}
                                </button>
                            )}
                        </div>

                        <div ref={salesViewportRef} className="kc-gate-layout-viewport">
                            <div ref={salesPanelInnerRef}>
                                {salesDocMode === 'mutation' ? (
                                    <FeatureGate
                                        featureKey="ingest.sales"
                                        permission="sales.ingest"
                                        minTier="free"
                                        title={t('ingest.uploadMutationTitle')}
                                    >
                                        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                                            <form
                                                onSubmit={submitCsv}
                                                className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4"
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-[12px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                                                            <span
                                                                className="material-symbols-outlined text-[22px]"
                                                                aria-hidden="true"
                                                            >
                                                                cloud_upload
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <h2 className="font-title text-[17px] font-semibold text-[#1F3D2B]">
                                                                {t('ingest.uploadMutationTitle')}
                                                            </h2>
                                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                                {t('ingest.uploadMutationSub')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <a
                                                        href="/ingest/samples/settlement"
                                                        className="inline-flex items-center gap-1 font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2 shrink-0"
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[16px]"
                                                            aria-hidden="true"
                                                        >
                                                            download
                                                        </span>
                                                        {t('ingest.sampleCsvLink')}
                                                    </a>
                                                </div>

                                                {!canIngestCsv && (
                                                    <p className="rounded-[12px] bg-[#F7EEDB] px-3.5 py-2 font-body text-[12.5px] text-[#613E0E]">
                                                        {t('ingest.readOnlyCsvNotice')}
                                                    </p>
                                                )}

                                                <div className="flex flex-col gap-1.5">
                                                    <span className="font-label text-[12px] text-[#355240]">
                                                        {t('ingest.mpSourceLabel')}
                                                    </span>
                                                    <div
                                                        className="flex flex-wrap gap-1.5"
                                                        role="group"
                                                        aria-label={t('ingest.mpGroupAria')}
                                                    >
                                                        {MARKETPLACE_CHIPS.map((mp) => {
                                                            const active = csvForm.data.platform === mp.value;
                                                            return (
                                                                <button
                                                                    key={mp.value || 'auto'}
                                                                    type="button"
                                                                    disabled={!canIngestCsv}
                                                                    aria-pressed={active}
                                                                    onClick={() =>
                                                                        csvForm.setData('platform', mp.value)
                                                                    }
                                                                    className={
                                                                        active
                                                                            ? 'rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-3.5 min-h-[36px] font-label text-[12.5px] font-semibold'
                                                                            : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 text-[#355240] px-3.5 min-h-[36px] font-label text-[12.5px] hover:border-[#4A551F]'
                                                                    }
                                                                >
                                                                    {'labelKey' in mp ? t(mp.labelKey) : mp.label}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-1.5">
                                                    <label
                                                        htmlFor="csv-file-input"
                                                        onDragOver={(e) => {
                                                            e.preventDefault();
                                                            if (canIngestCsv) {
                                                                setCsvDragOver(true);
                                                            }
                                                        }}
                                                        onDragLeave={() => setCsvDragOver(false)}
                                                        onDrop={handleCsvDrop}
                                                        className={`cursor-pointer rounded-[18px] border-2 border-dashed p-6 flex flex-col items-center text-center gap-2 transition-colors ${
                                                            csvDragOver
                                                                ? 'border-[#4A551F] bg-[#EDF1DC]/60'
                                                                : 'border-[#1F3D2B]/22 bg-[#FAF8F3] hover:border-[#4A551F]/70'
                                                        }`}
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[34px] text-[#4A551F]"
                                                            aria-hidden="true"
                                                        >
                                                            {csvForm.data.file ? 'task' : 'upload_file'}
                                                        </span>
                                                        {csvForm.data.file ? (
                                                            <>
                                                                <span className="font-mono text-[13px] font-semibold text-[#1F3D2B]">
                                                                    {csvForm.data.file.name}
                                                                </span>
                                                                <span className="font-body text-[12px] text-[#355240]">
                                                                    {t('ingest.fileSizeReplace', {
                                                                        size: formatFileSize(csvForm.data.file.size),
                                                                    })}
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <span className="font-label text-[14px] font-semibold text-[#1F3D2B]">
                                                                    {t('ingest.csvDropTitle')}
                                                                </span>
                                                                <span className="font-body text-[12px] text-[#355240]">
                                                                    {t('ingest.csvDropHint')}
                                                                </span>
                                                            </>
                                                        )}
                                                        <input
                                                            id="csv-file-input"
                                                            name="file"
                                                            ref={csvRef}
                                                            type="file"
                                                            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                                            disabled={!canIngestCsv}
                                                            onChange={(e) =>
                                                                inspectPickedCsv(e.target.files?.[0] ?? null)
                                                            }
                                                            aria-invalid={Boolean(csvForm.errors.file)}
                                                            aria-describedby={
                                                                csvForm.errors.file ? 'csv-file-error' : undefined
                                                            }
                                                            className="sr-only"
                                                        />
                                                    </label>
                                                    <FormError
                                                        id="csv-file-error"
                                                        message={csvForm.errors.file}
                                                        errorKey={errorPulse}
                                                        tone="on-light"
                                                    />
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                                    {detectedHeaders.length > 0 ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSchemaModalOpen(true)}
                                                            className="inline-flex items-center gap-1 font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2"
                                                        >
                                                            <span
                                                                className="material-symbols-outlined text-[16px]"
                                                                aria-hidden="true"
                                                            >
                                                                check_circle
                                                            </span>
                                                            {t('ingest.columnsReadBtn', {
                                                                count: detectedHeaders.length,
                                                            })}
                                                        </button>
                                                    ) : csvForm.data.file?.name.toLowerCase().endsWith('.xlsx') ? (
                                                        <span className="font-body text-[12px] text-[#355240]">
                                                            {t('ingest.xlsxServerNote')}
                                                        </span>
                                                    ) : (
                                                        <span className="font-body text-[12px] text-[#355240]">
                                                            {t('ingest.dedupNote')}
                                                        </span>
                                                    )}

                                                    <button
                                                        type="submit"
                                                        disabled={
                                                            !canIngestCsv || !csvForm.data.file || csvForm.processing
                                                        }
                                                        className="credix-btn-purple inline-flex items-center gap-2 px-5 min-h-[42px] text-[13.5px]"
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[18px]"
                                                            aria-hidden="true"
                                                        >
                                                            upload
                                                        </span>
                                                        {csvForm.processing
                                                            ? t('security.processing')
                                                            : t('ingest.saveMutationBtn')}
                                                    </button>
                                                </div>
                                            </form>

                                            <aside className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                                                <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                                                    <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                                        {t('ingest.quickFlowTitle')}
                                                    </h2>
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF1DC] px-2.5 py-0.5 font-label text-[11.5px] font-semibold text-[#15473E]">
                                                        <span
                                                            className="material-symbols-outlined text-[14px]"
                                                            aria-hidden="true"
                                                        >
                                                            bolt
                                                        </span>
                                                        {t('ingest.fastBadge')}
                                                    </span>
                                                </div>

                                                <ol className="flex flex-col gap-3.5">
                                                    <li className="flex items-start gap-3">
                                                        <div className="w-9 h-9 rounded-full bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                                            <span
                                                                className="material-symbols-outlined text-[19px]"
                                                                aria-hidden="true"
                                                            >
                                                                storefront
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <p className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                                                {t('ingest.flow1Title')}
                                                            </p>
                                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                                {t('ingest.flow1Desc')}
                                                            </p>
                                                        </div>
                                                    </li>
                                                    <li className="flex items-start gap-3">
                                                        <div className="w-9 h-9 rounded-full bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                                            <span
                                                                className="material-symbols-outlined text-[19px]"
                                                                aria-hidden="true"
                                                            >
                                                                auto_awesome
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <p className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                                                {t('ingest.flow2Title')}
                                                            </p>
                                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                                {t('ingest.flow2Desc')}
                                                            </p>
                                                        </div>
                                                    </li>
                                                    <li className="flex items-start gap-3">
                                                        <div className="w-9 h-9 rounded-full bg-[#EDF1DC] text-[#15473E] inline-flex items-center justify-center shrink-0">
                                                            <span
                                                                className="material-symbols-outlined text-[19px]"
                                                                aria-hidden="true"
                                                            >
                                                                fact_check
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <p className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                                                {t('ingest.flow3Title')}
                                                            </p>
                                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                                {t('ingest.flow3Desc')}
                                                            </p>
                                                        </div>
                                                    </li>
                                                </ol>
                                            </aside>
                                        </section>
                                    </FeatureGate>
                                ) : (
                                    <FeatureGate
                                        featureKey="ingest.tax_bupot"
                                        permission="tax.coretax"
                                        minTier="pro"
                                        title={t('ingest.bupotGateTitle')}
                                    >
                                        <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3.5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-[10px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                                                        <span
                                                            className="material-symbols-outlined text-[20px]"
                                                            aria-hidden="true"
                                                        >
                                                            receipt_long
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                                            {t('ingest.bupotTableTitle')}
                                                        </h2>
                                                        <p className="font-body text-[12.5px] text-[#355240]">
                                                            {t('ingest.bupotTableSub')}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2">
                                                    <div
                                                        className="inline-flex rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 p-0.5 gap-0.5"
                                                        role="group"
                                                        aria-label={t('ingest.bupotFilterAria')}
                                                    >
                                                        <button
                                                            type="button"
                                                            aria-pressed={bupotFilter === 'all'}
                                                            onClick={() => {
                                                                setBupotFilter('all');
                                                                setBupotPage(1);
                                                            }}
                                                            className={
                                                                bupotFilter === 'all'
                                                                    ? 'rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-3 min-h-[32px] font-label text-[12px] font-semibold'
                                                                    : 'rounded-full px-3 min-h-[32px] font-label text-[12px] text-[#355240]'
                                                            }
                                                        >
                                                            {t('adminUi.allCount', { count: bupotRows.length })}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            aria-pressed={bupotFilter === 'diff'}
                                                            onClick={() => {
                                                                setBupotFilter('diff');
                                                                setBupotPage(1);
                                                            }}
                                                            className={
                                                                bupotFilter === 'diff'
                                                                    ? 'rounded-full bg-[#7A1F1A] text-[#FAF8F3] px-3 min-h-[32px] font-label text-[12px] font-semibold'
                                                                    : 'rounded-full px-3 min-h-[32px] font-label text-[12px] text-[#355240]'
                                                            }
                                                        >
                                                            {t('ingest.filterDiff')}
                                                        </button>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        disabled={!canIngestCsv}
                                                        onClick={() => setBupotModalOpen(true)}
                                                        className="credix-btn-purple inline-flex items-center gap-1.5 px-4 min-h-[38px] text-[13px]"
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[17px]"
                                                            aria-hidden="true"
                                                        >
                                                            add
                                                        </span>
                                                        {t('ingest.uploadBupotBtn')}
                                                    </button>
                                                </div>
                                            </div>

                                            {filteredBupotRows.length === 0 ? (
                                                <p className="py-8 text-center font-body text-[13.5px] text-[#355240]">
                                                    {t('ingest.bupotEmpty')}
                                                </p>
                                            ) : (
                                                <>
                                                    <div
                                                        tabIndex={0}
                                                        role="region"
                                                        aria-labelledby="bupot-table-caption"
                                                        className="overflow-x-auto"
                                                    >
                                                        <table className="w-full text-left border-collapse">
                                                            <caption id="bupot-table-caption" className="sr-only">
                                                                {t('ingest.bupotCaption')}
                                                            </caption>
                                                            <thead>
                                                                <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 whitespace-nowrap"
                                                                    >
                                                                        {t('ingest.colBupotNo')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 whitespace-nowrap"
                                                                    >
                                                                        {t('approvals.colOrder')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 text-right whitespace-nowrap"
                                                                    >
                                                                        {t('approvals.colReportedDpp')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 text-right whitespace-nowrap"
                                                                    >
                                                                        {t('approvals.colValidDpp')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 text-right whitespace-nowrap"
                                                                    >
                                                                        {t('ingest.colDiff')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 pr-4 whitespace-nowrap"
                                                                    >
                                                                        {t('approvals.colFinding')}
                                                                    </th>
                                                                    <th
                                                                        scope="col"
                                                                        className="py-2.5 text-right whitespace-nowrap"
                                                                    >
                                                                        {t('adminUi.colDetail')}
                                                                    </th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                                                {pagedBupotRows.map((row) => {
                                                                    const badge = summarizeBupotIssue(
                                                                        row.issueNote,
                                                                        row.pph22DiffIdr,
                                                                        t,
                                                                    );
                                                                    return (
                                                                        <tr
                                                                            key={row.id}
                                                                            className="hover:bg-[#FAF8F3]/80"
                                                                        >
                                                                            <th
                                                                                scope="row"
                                                                                className="py-3 pr-4 font-semibold text-[#1F3D2B] whitespace-nowrap"
                                                                            >
                                                                                {row.bupotNumber}
                                                                            </th>
                                                                            <td className="py-3 pr-4 text-[#4A551F] whitespace-nowrap">
                                                                                {row.orderCode}
                                                                            </td>
                                                                            <td className="py-3 pr-4 text-right whitespace-nowrap">
                                                                                {formatRp(row.reportedDppIdr)}
                                                                            </td>
                                                                            <td className="py-3 pr-4 text-right whitespace-nowrap">
                                                                                {formatRp(row.validDppIdr)}
                                                                            </td>
                                                                            <td className="py-3 pr-4 text-right font-semibold text-[#7A1F1A] whitespace-nowrap">
                                                                                {formatRp(row.pph22DiffIdr)}
                                                                            </td>
                                                                            <td className="py-3 pr-4 whitespace-nowrap">
                                                                                <span
                                                                                    className={
                                                                                        badge.tone === 'ok'
                                                                                            ? 'inline-flex items-center gap-1 rounded-full bg-[#EDF1DC] px-2.5 py-0.5 font-label text-[11.5px] font-semibold text-[#15473E]'
                                                                                            : 'inline-flex items-center gap-1 rounded-full bg-[#F7EEDB] px-2.5 py-0.5 font-label text-[11.5px] font-semibold text-[#613E0E]'
                                                                                    }
                                                                                >
                                                                                    <span
                                                                                        className="material-symbols-outlined text-[14px]"
                                                                                        aria-hidden="true"
                                                                                    >
                                                                                        {badge.icon}
                                                                                    </span>
                                                                                    {badge.label}
                                                                                </span>
                                                                            </td>
                                                                            <td className="py-3 text-right whitespace-nowrap">
                                                                                <button
                                                                                    type="button"
                                                                                    aria-label={t(
                                                                                        'ingest.bupotDetailAria',
                                                                                        {
                                                                                            num: row.bupotNumber,
                                                                                        },
                                                                                    )}
                                                                                    onClick={() =>
                                                                                        setSelectedBupot(row)
                                                                                    }
                                                                                    className="inline-flex items-center gap-1 rounded-full bg-[#E8DCC4]/75 px-3 min-h-[32px] font-label text-[12px] font-semibold text-[#1F3D2B] hover:bg-[#E8DCC4]"
                                                                                >
                                                                                    <span
                                                                                        className="material-symbols-outlined text-[15px]"
                                                                                        aria-hidden="true"
                                                                                    >
                                                                                        visibility
                                                                                    </span>
                                                                                    {t('adminUi.colDetail')}
                                                                                </button>
                                                                            </td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>

                                                    <Pagination
                                                        page={bupotPage}
                                                        pageSize={PAGE_SIZE}
                                                        totalItems={filteredBupotRows.length}
                                                        onPageChange={setBupotPage}
                                                        itemLabel={t('ingest.bupotItemLabel')}
                                                    />
                                                </>
                                            )}
                                        </section>
                                    </FeatureGate>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* TAB 2: MODAL PRODUK (FULL-WIDTH PAGINATED TABLE + MODAL FORM) */}
            <div role="tabpanel" aria-labelledby="tab-skus" hidden={!canViewFinancials || activeTab !== 'skus'}>
                {canViewFinancials && activeTab === 'skus' && (
                    <FeatureGate
                        featureKey="ingest.skus"
                        permission="sales.ingest"
                        minTier="free"
                        title={t('ingest.skuTableTitle')}
                    >
                        <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3.5">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-[10px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            inventory_2
                                        </span>
                                    </div>
                                    <div>
                                        <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                            {t('ingest.skuTableTitle')}
                                        </h2>
                                        <p className="font-body text-[12.5px] text-[#355240]">
                                            {t('ingest.skuTableSub')}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    disabled={!canIngestCsv}
                                    onClick={openNewSkuModal}
                                    className="credix-btn-purple inline-flex items-center gap-1.5 px-4 min-h-[38px] text-[13px]"
                                >
                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                        add
                                    </span>
                                    {t('ingest.addSkuBtn')}
                                </button>
                            </div>

                            <div
                                tabIndex={0}
                                role="region"
                                aria-labelledby="sku-table-caption"
                                className="overflow-x-auto"
                            >
                                <table className="w-full text-left border-collapse">
                                    <caption id="sku-table-caption" className="sr-only">
                                        {t('ingest.skuCaption')}
                                    </caption>
                                    <thead>
                                        <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                            <th scope="col" className="py-2.5 pr-4 whitespace-nowrap">
                                                {t('approvals.colProduct')}
                                            </th>
                                            <th scope="col" className="py-2.5 pr-4 whitespace-nowrap">
                                                {t('analytics.categoryLabel')}
                                            </th>
                                            <th scope="col" className="py-2.5 pr-4 text-right whitespace-nowrap">
                                                {t('analytics.colSellPrice')}
                                            </th>
                                            <th scope="col" className="py-2.5 pr-4 text-right whitespace-nowrap">
                                                {t('ingest.colCost')}
                                            </th>
                                            <th scope="col" className="py-2.5 pr-4 text-right whitespace-nowrap">
                                                {t('ingest.colPackaging')}
                                            </th>
                                            <th scope="col" className="py-2.5 pr-4 text-right whitespace-nowrap">
                                                {t('ingest.colTarget')}
                                            </th>
                                            <th scope="col" className="py-2.5 text-right whitespace-nowrap">
                                                {t('adminUi.colActions')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                        {pagedSkus.map((item) => (
                                            <tr key={item.id} className="hover:bg-[#FAF8F3]/80">
                                                <th scope="row" className="py-3 pr-4 font-normal">
                                                    <p className="font-mono font-semibold text-[#1F3D2B] whitespace-nowrap">
                                                        {item.skuCode}
                                                    </p>
                                                    <p className="font-body text-[12px] text-[#355240]">
                                                        {item.skuName}
                                                    </p>
                                                </th>
                                                <td className="py-3 pr-4 font-body text-[12.5px] text-[#355240] whitespace-nowrap">
                                                    {item.category}
                                                </td>
                                                <td className="py-3 pr-4 text-right whitespace-nowrap">
                                                    {formatRp(item.currentPriceIdr)}
                                                </td>
                                                <td className="py-3 pr-4 text-right whitespace-nowrap">
                                                    {formatRp(item.hppIdr)}
                                                </td>
                                                <td className="py-3 pr-4 text-right whitespace-nowrap">
                                                    {formatRp(item.packagingCostIdr)}
                                                </td>
                                                <td className="py-3 pr-4 text-right text-[#4A551F] font-semibold whitespace-nowrap">
                                                    {item.targetMarginPct.toFixed(1).replace('.', ',')}%
                                                </td>
                                                <td className="py-3 text-right whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        disabled={!canIngestCsv}
                                                        aria-label={t('ingest.editSkuAria', { sku: item.skuCode })}
                                                        onClick={() => openEditSkuModal(item)}
                                                        className="inline-flex items-center gap-1 rounded-full bg-[#E8DCC4]/75 px-3 min-h-[32px] font-label text-[12px] font-semibold text-[#1F3D2B] hover:bg-[#E8DCC4]"
                                                    >
                                                        <span
                                                            className="material-symbols-outlined text-[15px]"
                                                            aria-hidden="true"
                                                        >
                                                            edit
                                                        </span>
                                                        {t('ingest.editBtn')}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <Pagination
                                page={skuPage}
                                pageSize={PAGE_SIZE}
                                totalItems={skus.length}
                                onPageChange={setSkuPage}
                                itemLabel={t('analytics.productItemLabel')}
                            />
                        </section>
                    </FeatureGate>
                )}
            </div>

            {/* TAB 3: FOTO PACKING (PAGINATED GALLERY + UPLOAD & PREVIEW MODALS) */}
            <div role="tabpanel" aria-labelledby="tab-evidence" hidden={activeTab !== 'evidence'}>
                {activeTab === 'evidence' && (
                    <FeatureGate
                        featureKey="ingest.vault"
                        permission="vault.upload"
                        minTier="free"
                        title={t('ingest.evidenceTitle', { count: evidenceItems.length })}
                    >
                        <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3.5">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-[10px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                            photo_library
                                        </span>
                                    </div>
                                    <div>
                                        <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                            {t('ingest.evidenceTitle', { count: evidenceItems.length })}
                                        </h2>
                                        <p className="font-body text-[12.5px] text-[#355240]">
                                            {t('ingest.evidenceSub')}
                                        </p>
                                    </div>
                                </div>

                                {canUploadEvidence && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEvOcrResult(null);
                                            setEvOcrError(null);
                                            setEvidenceModalOpen(true);
                                        }}
                                        className="credix-btn-purple inline-flex items-center gap-1.5 px-4 min-h-[38px] text-[13px]"
                                    >
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            add_a_photo
                                        </span>
                                        {t('ingest.uploadPhotoBtn')}
                                    </button>
                                )}
                            </div>

                            {evidenceItems.length === 0 ? (
                                <p className="py-8 text-center font-body text-[13.5px] text-[#355240]">
                                    {t('ingest.evidenceEmpty')}
                                </p>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {pagedEvidence.map((item) => (
                                            <article
                                                key={item.id}
                                                className="rounded-[18px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/12 overflow-hidden flex flex-col"
                                            >
                                                <button
                                                    type="button"
                                                    aria-label={t('ingest.zoomPhotoAria', { code: item.orderCode })}
                                                    onClick={() => setSelectedEvidence(item)}
                                                    className="group relative block w-full overflow-hidden bg-[#FAF8F3] border-b border-[#1F3D2B]/12"
                                                >
                                                    <img
                                                        src={item.imageUrl}
                                                        alt={t('ingest.packingPhotoAlt', { code: item.orderCode })}
                                                        width={640}
                                                        height={360}
                                                        loading="lazy"
                                                        className="w-full h-44 object-cover group-hover:scale-[1.02] transition-transform duration-200"
                                                    />
                                                </button>
                                                <div className="p-4 flex flex-col gap-1.5 flex-1 justify-between">
                                                    <div className="flex flex-col gap-1">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-mono text-[13.5px] font-bold text-[#1F3D2B]">
                                                                {item.orderCode}
                                                            </span>
                                                            <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#4A551F] tabular-nums">
                                                                {item.weight}
                                                            </span>
                                                        </div>
                                                        <p className="font-body text-[12.5px] text-[#1F3D2B]/85 line-clamp-2">
                                                            {item.description}
                                                        </p>
                                                    </div>
                                                    <div className="pt-2 mt-1 border-t border-[#1F3D2B]/12 flex items-center justify-between gap-2 text-[11.5px]">
                                                        <span className="font-body text-[#355240] truncate">
                                                            {item.uploadedBy}
                                                        </span>
                                                        <span
                                                            title={item.fullHash}
                                                            className="inline-flex items-center gap-1 font-label font-semibold text-[#15473E] shrink-0"
                                                        >
                                                            <span
                                                                className="material-symbols-outlined text-[15px]"
                                                                aria-hidden="true"
                                                            >
                                                                verified
                                                            </span>
                                                            {t('ingest.validHashBadge')}
                                                        </span>
                                                    </div>
                                                </div>
                                            </article>
                                        ))}
                                    </div>

                                    <Pagination
                                        page={evidencePage}
                                        pageSize={PAGE_SIZE}
                                        totalItems={evidenceItems.length}
                                        onPageChange={setEvidencePage}
                                        itemLabel={t('ingest.photoItemLabel')}
                                    />
                                </>
                            )}
                        </section>
                    </FeatureGate>
                )}
            </div>

            {/* TAB 4: RETUR COD (QUEUE PILLS + FULL-WIDTH PAGINATED TABLE + MODAL FORM) */}
            <div role="tabpanel" aria-labelledby="tab-returns" hidden={activeTab !== 'returns'}>
                {activeTab === 'returns' && (
                    <FeatureGate
                        featureKey="ingest.returns"
                        permission="vault.upload"
                        minTier="free"
                        title={t('ingest.returnHistoryTitle', { count: returnInspections.length })}
                    >
                        <div className="flex flex-col gap-5">
                            {uninspectedReturns.length > 0 && (
                                <section className="rounded-[20px] bg-[#E8DCC4]/65 border border-[#1F3D2B]/14 p-4 flex flex-col gap-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="material-symbols-outlined text-[19px] text-[#4A551F]"
                                                aria-hidden="true"
                                            >
                                                local_shipping
                                            </span>
                                            <h2 className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                                Paket Retur Perlu Dicek ({uninspectedReturns.length})
                                            </h2>
                                        </div>
                                        <span className="font-body text-[12px] text-[#355240]">
                                            Klik pesanan untuk langsung catat
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {uninspectedReturns.slice(0, 10).map((cand) => (
                                            <button
                                                key={cand.orderCode}
                                                type="button"
                                                disabled={!canUploadEvidence}
                                                onClick={() => openReturnModal(cand)}
                                                className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3.5 min-h-[36px] font-mono text-[12px] text-[#1F3D2B] hover:border-[#4A551F] transition-colors"
                                            >
                                                {cand.orderCode} · {cand.skuCode}
                                            </button>
                                        ))}
                                    </div>
                                </section>
                            )}

                            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3.5">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-[10px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                                assignment_return
                                            </span>
                                        </div>
                                        <div>
                                            <h2 className="font-title text-[16.5px] font-semibold text-[#1F3D2B]">
                                                Riwayat Cek Retur COD ({returnInspections.length})
                                            </h2>
                                            <p className="font-body text-[12.5px] text-[#355240]">
                                                Paket utuh masuk stok · Rusak/hilang diteruskan ke klaim
                                            </p>
                                        </div>
                                    </div>

                                    {canUploadEvidence && (
                                        <button
                                            type="button"
                                            onClick={() => openReturnModal()}
                                            className="credix-btn-purple inline-flex items-center gap-1.5 px-4 min-h-[38px] text-[13px]"
                                        >
                                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                                add
                                            </span>
                                            Catat Retur
                                        </button>
                                    )}
                                </div>

                                {returnInspections.length === 0 ? (
                                    <p className="py-8 text-center font-body text-[13.5px] text-[#355240]">
                                        Belum ada catatan retur. Klik Catat Retur atau pilih antrean pesanan di atas.
                                    </p>
                                ) : (
                                    <>
                                        <div
                                            tabIndex={0}
                                            role="region"
                                            aria-labelledby="returns-table-caption"
                                            className="overflow-x-auto"
                                        >
                                            <table className="w-full text-left border-collapse">
                                                <caption id="returns-table-caption" className="sr-only">
                                                    Riwayat pemeriksaan fisik paket retur COD
                                                </caption>
                                                <thead>
                                                    <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                                        <th scope="col" className="py-2.5 pr-4 whitespace-nowrap">
                                                            Pesanan
                                                        </th>
                                                        <th scope="col" className="py-2.5 pr-4 whitespace-nowrap">
                                                            Kondisi
                                                        </th>
                                                        <th scope="col" className="py-2.5 pr-4">
                                                            Ringkasan
                                                        </th>
                                                        {canViewFinancials && (
                                                            <th
                                                                scope="col"
                                                                className="py-2.5 pr-4 text-right whitespace-nowrap"
                                                            >
                                                                Klaim
                                                            </th>
                                                        )}
                                                        <th
                                                            scope="col"
                                                            className="py-2.5 pr-4 text-right whitespace-nowrap"
                                                        >
                                                            Status
                                                        </th>
                                                        <th scope="col" className="py-2.5 text-right whitespace-nowrap">
                                                            Detail
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                                    {pagedReturns.map((row) => (
                                                        <tr key={row.id} className="hover:bg-[#FAF8F3]/80">
                                                            <th
                                                                scope="row"
                                                                className="py-3 pr-4 font-normal whitespace-nowrap"
                                                            >
                                                                <p className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">
                                                                    {row.orderCode}
                                                                </p>
                                                                <p className="font-mono text-[11px] uppercase text-[#4A551F]">
                                                                    {row.platform} · {row.weightGrams}g
                                                                </p>
                                                            </th>
                                                            <td className="py-3 pr-4 whitespace-nowrap">
                                                                <span
                                                                    className={
                                                                        row.physicalCondition === 'good_restock'
                                                                            ? 'inline-flex items-center gap-1 font-semibold text-[#15473E]'
                                                                            : 'inline-flex items-center gap-1 font-semibold text-[#7A1F1A]'
                                                                    }
                                                                >
                                                                    <span
                                                                        className="material-symbols-outlined text-[15px]"
                                                                        aria-hidden="true"
                                                                    >
                                                                        {row.physicalCondition === 'good_restock'
                                                                            ? 'check_circle'
                                                                            : row.physicalCondition ===
                                                                                'lost_in_transit'
                                                                              ? 'inventory_2'
                                                                              : 'report_problem'}
                                                                    </span>
                                                                    {row.physicalCondition === 'good_restock'
                                                                        ? 'Utuh'
                                                                        : row.physicalCondition === 'lost_in_transit'
                                                                          ? 'Hilang'
                                                                          : 'Rusak'}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 pr-4 text-[12.5px] text-[#355240] max-w-[260px] truncate">
                                                                {row.notes}
                                                            </td>
                                                            {canViewFinancials && (
                                                                <td className="py-3 pr-4 text-right font-mono text-[12.5px] tabular-nums whitespace-nowrap">
                                                                    {formatRp(row.claimAmountIdr ?? 0)}
                                                                </td>
                                                            )}
                                                            <td className="py-3 pr-4 text-right font-label text-[12px] font-semibold whitespace-nowrap">
                                                                {row.reviewStatus === 'restocked' && (
                                                                    <span className="inline-flex items-center rounded-full bg-[#EDF1DC] px-2.5 py-0.5 text-[#15473E]">
                                                                        Masuk Stok
                                                                    </span>
                                                                )}
                                                                {row.reviewStatus === 'pending_owner' && (
                                                                    <span className="inline-flex items-center rounded-full bg-[#F7EEDB] px-2.5 py-0.5 text-[#613E0E]">
                                                                        Tunggu Pemilik
                                                                    </span>
                                                                )}
                                                                {row.reviewStatus === 'approved_claim' && (
                                                                    <span className="inline-flex items-center rounded-full bg-[#EDF1DC] px-2.5 py-0.5 text-[#15473E]">
                                                                        Siap Klaim
                                                                    </span>
                                                                )}
                                                                {row.reviewStatus === 'dismissed' && (
                                                                    <span className="inline-flex items-center rounded-full bg-[#E8DCC4] px-2.5 py-0.5 text-[#355240]">
                                                                        Ditutup
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="py-3 text-right whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Detail retur ${row.orderCode}`}
                                                                    onClick={() => setSelectedReturn(row)}
                                                                    className="inline-flex items-center gap-1 rounded-full bg-[#E8DCC4]/75 px-3 min-h-[32px] font-label text-[12px] font-semibold text-[#1F3D2B] hover:bg-[#E8DCC4]"
                                                                >
                                                                    <span
                                                                        className="material-symbols-outlined text-[15px]"
                                                                        aria-hidden="true"
                                                                    >
                                                                        visibility
                                                                    </span>
                                                                    Detail
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        <Pagination
                                            page={returnsPage}
                                            pageSize={PAGE_SIZE}
                                            totalItems={returnInspections.length}
                                            onPageChange={setReturnsPage}
                                            itemLabel="retur"
                                        />
                                    </>
                                )}
                            </section>
                        </div>
                    </FeatureGate>
                )}
            </div>

            {/* MODAL 1: FORMAT & ATUR KOLOM CSV */}
            <Modal
                open={storesModalOpen}
                onClose={() => setStoresModalOpen(false)}
                title="Kelola Toko Marketplace Aktif"
                subtitle={`Saat ini ${storeCount}${typeof maxStores === 'number' ? ` dari maksimal ${maxStores}` : ''} toko aktif sesuai paket Anda.`}
                icon="store"
                size="md"
                footer={
                    <button
                        type="button"
                        onClick={() => setStoresModalOpen(false)}
                        className="credix-btn-solid px-5 min-h-[40px]"
                    >
                        Selesai
                    </button>
                }
            >
                <div className="flex flex-col gap-4">
                    {stores.length === 0 ? (
                        <p className="font-body text-[13px] text-[#355240]">
                            Belum ada kanal toko terdaftar. Tambahkan toko di bawah atau langsung unggah CSV.
                        </p>
                    ) : (
                        <ul className="divide-y divide-[#1F3D2B]/10 rounded-[16px] border border-[#1F3D2B]/12 bg-white">
                            {stores.map((store) => (
                                <li key={store.id} className="px-4 py-3 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B] truncate">
                                            {store.name}
                                        </p>
                                        <p className="font-mono text-[11.5px] text-[#355240]">
                                            {store.platform.toUpperCase()} · {store.orderCount} pesanan ·{' '}
                                            {(store.contractFeeBps / 100).toFixed(1)}% admin
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={store.active}
                                        disabled={togglingStoreId === store.id}
                                        onClick={() => handleToggleStore(store)}
                                        className={
                                            store.active
                                                ? 'min-h-[34px] rounded-full bg-[#EDF1DC] border border-[#4A551F]/30 text-[#15473E] px-3.5 font-label text-[12px] font-semibold shrink-0 disabled:opacity-60'
                                                : 'min-h-[34px] rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 text-[#355240] px-3.5 font-label text-[12px] font-semibold shrink-0 disabled:opacity-60'
                                        }
                                    >
                                        {togglingStoreId === store.id
                                            ? 'Menyimpan...'
                                            : store.active
                                              ? 'Aktif'
                                              : 'Nonaktif'}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    <form
                        onSubmit={handleCreateStore}
                        className="rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-col gap-3"
                    >
                        <p className="font-label text-[12.5px] font-semibold text-[#1F3D2B]">
                            Tambah Kanal Marketplace Baru
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                                type="text"
                                required
                                value={newStoreForm.data.name}
                                onChange={(e) => newStoreForm.setData('name', e.target.value)}
                                placeholder="Nama toko (mis. Shopee Mall)"
                                className="sm:col-span-2 rounded-[10px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[38px] font-body text-[13px]"
                            />
                            <select
                                value={newStoreForm.data.platform}
                                onChange={(e) => newStoreForm.setData('platform', e.target.value)}
                                className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[38px] font-body text-[13px]"
                            >
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>
                        <FormError message={newStoreForm.errors.name || newStoreForm.errors.platform} />
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={newStoreForm.processing}
                                className="min-h-[36px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-4 font-label text-[12px] font-semibold disabled:opacity-60"
                            >
                                {newStoreForm.processing ? 'Menyimpan...' : '+ Tambah Toko'}
                            </button>
                        </div>
                    </form>
                </div>
            </Modal>

            <Modal
                open={schemaModalOpen}
                onClose={() => setSchemaModalOpen(false)}
                title={t('ingest.schemaModalTitle')}
                subtitle={t('ingest.schemaModalSub')}
                icon="tune"
                size="md"
                footer={
                    <button
                        type="button"
                        onClick={() => setSchemaModalOpen(false)}
                        className="credix-btn-solid px-5 min-h-[40px]"
                    >
                        {t('ingest.doneBtn')}
                    </button>
                }
            >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {CUSTOM_MAP_FIELDS.map((field) => (
                        <div key={field.key} className="flex flex-col gap-1">
                            <label htmlFor={`map-${field.key}`} className="font-label text-[11.5px] text-[#355240]">
                                {t(field.labelKey)}
                            </label>
                            {detectedHeaders.length > 0 ? (
                                <select
                                    id={`map-${field.key}`}
                                    value={customMap[field.key] ?? ''}
                                    onChange={(e) => updateCustomMapField(field.key, e.target.value)}
                                    className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 min-h-[38px] font-mono text-[12px]"
                                >
                                    <option value="">{t('ingest.autoDetect')}</option>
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
                                    placeholder={t('ingest.autoDetect')}
                                    value={customMap[field.key] ?? ''}
                                    onChange={(e) => updateCustomMapField(field.key, e.target.value)}
                                    className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 min-h-[38px] font-mono text-[12px]"
                                />
                            )}
                        </div>
                    ))}
                </div>

                <details className="mt-4 rounded-[14px] bg-white border border-[#1F3D2B]/12 px-4 py-3">
                    <summary className="cursor-pointer font-label text-[12.5px] font-semibold text-[#355240]">
                        {t('ingest.schemaRefTitle')}
                    </summary>
                    <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-left border-collapse font-mono text-[11.5px]">
                            <thead>
                                <tr className="border-b border-[#1F3D2B]/12 text-[#355240]">
                                    <th scope="col" className="py-1.5 pr-3">
                                        {t('ingest.schemaColHeader')}
                                    </th>
                                    <th scope="col" className="py-1.5">
                                        {t('ingest.schemaColAttr')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1F3D2B]/10">
                                {schemaMappings.map((row) => (
                                    <tr key={row.target}>
                                        <td className="py-2 pr-3 text-[#1F3D2B]">{row.source}</td>
                                        <td className="py-2 text-[#4A551F] font-semibold">{row.target}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </details>
            </Modal>

            {/* MODAL 2: UPLOAD E-BUPOT PPH 22 */}
            <Modal
                open={bupotModalOpen}
                onClose={() => setBupotModalOpen(false)}
                title={t('ingest.bupotModalTitle')}
                subtitle={t('ingest.bupotModalSub')}
                icon="receipt_long"
                size="sm"
            >
                <form onSubmit={submitBupot} className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-[12px] text-[#355240]">{t('ingest.needSample')}</span>
                        <a
                            href="/ingest/samples/bupot"
                            className="inline-flex items-center gap-1 font-label text-[12.5px] font-semibold text-[#4A551F] underline underline-offset-2"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                download
                            </span>
                            {t('ingest.downloadSampleCsv')}
                        </a>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="bupot-platform" className="font-label text-[12px] text-[#355240]">
                            {t('ingest.marketplaceLabel')}
                        </label>
                        <select
                            id="bupot-platform"
                            value={bupotForm.data.platform}
                            onChange={(e) => bupotForm.setData('platform', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/14 px-3 min-h-[40px] font-label text-[13px]"
                        >
                            <option value="">{t('ingest.autoDetect')}</option>
                            <option value="shopee">Shopee</option>
                            <option value="tiktok">TikTok Shop</option>
                            <option value="tokopedia">Tokopedia</option>
                        </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label
                            htmlFor="bupot-file"
                            className="cursor-pointer rounded-[16px] border-2 border-dashed border-[#1F3D2B]/22 bg-white p-6 flex flex-col items-center text-center gap-1.5 hover:border-[#4A551F]/70 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[30px] text-[#4A551F]" aria-hidden="true">
                                {bupotForm.data.file ? 'task' : 'upload_file'}
                            </span>
                            <span className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                {bupotForm.data.file ? bupotForm.data.file.name : t('ingest.pickBupotFile')}
                            </span>
                            <input
                                id="bupot-file"
                                name="file"
                                ref={bupotRef}
                                type="file"
                                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                disabled={!canIngestCsv}
                                onChange={(e) => bupotForm.setData('file', e.target.files?.[0] ?? null)}
                                aria-invalid={Boolean(bupotForm.errors.file)}
                                className="sr-only"
                            />
                        </label>
                        <FormError
                            id="bupot-file-error"
                            message={bupotForm.errors.file}
                            errorKey={errorPulse}
                            tone="on-light"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setBupotModalOpen(false)}
                            className="credix-btn px-4 min-h-[40px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={!canIngestCsv || !bupotForm.data.file || bupotForm.processing}
                            className="credix-btn-purple inline-flex items-center gap-1.5 px-5 min-h-[40px] text-[13px]"
                        >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                upload
                            </span>
                            {bupotForm.processing ? t('security.saving') : t('ingest.saveBupotBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* MODAL 3: DETAIL BARIS E-BUPOT */}
            <Modal
                open={selectedBupot !== null}
                onClose={() => setSelectedBupot(null)}
                title={
                    selectedBupot
                        ? t('ingest.bupotDetailTitle', { num: selectedBupot.bupotNumber })
                        : t('ingest.bupotDetailFallback')
                }
                subtitle={
                    selectedBupot
                        ? `${selectedBupot.orderCode} · ${selectedBupot.platform.toUpperCase()} (${selectedBupot.periodMonth})`
                        : undefined
                }
                icon="receipt_long"
                size="sm"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedBupot(null)}
                        className="credix-btn-solid px-5 min-h-[40px]"
                    >
                        {t('common.close')}
                    </button>
                }
            >
                {selectedBupot && (
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <span className="font-label text-[11.5px] text-[#355240]">
                                    {t('approvals.colReportedDpp')}
                                </span>
                                <p className="font-mono text-[14px] font-semibold text-[#1F3D2B] mt-0.5 tabular-nums">
                                    {formatRp(selectedBupot.reportedDppIdr)}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <span className="font-label text-[11.5px] text-[#355240]">
                                    {t('ingest.validDppPmk')}
                                </span>
                                <p className="font-mono text-[14px] font-semibold text-[#15473E] mt-0.5 tabular-nums">
                                    {formatRp(selectedBupot.validDppIdr)}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <span className="font-label text-[11.5px] text-[#355240]">
                                    {t('ingest.pph22WithheldLabel')}
                                </span>
                                <p className="font-mono text-[14px] font-semibold text-[#1F3D2B] mt-0.5 tabular-nums">
                                    {formatRp(selectedBupot.pph22ReportedIdr)}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-[#F7E4E2] border border-[#9B2C26]/20 p-3">
                                <span className="font-label text-[11.5px] text-[#7A1F1A]">
                                    {t('ingest.taxDiffLabel')}
                                </span>
                                <p className="font-mono text-[14px] font-bold text-[#7A1F1A] mt-0.5 tabular-nums">
                                    {formatRp(selectedBupot.pph22DiffIdr)}
                                </p>
                            </div>
                        </div>

                        <div className="rounded-[14px] bg-[#E8DCC4]/60 border border-[#1F3D2B]/12 p-3.5">
                            <span className="font-label text-[11.5px] font-semibold text-[#355240]">
                                {t('ingest.taxAuditNoteLabel')}
                            </span>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">
                                {translateBackendText(selectedBupot.issueNote, t)}
                            </p>
                        </div>
                    </div>
                )}
            </Modal>

            {/* MODAL 4: TAMBAH / UBAH MODAL SKU */}
            <Modal
                open={skuModalOpen}
                onClose={() => setSkuModalOpen(false)}
                title={
                    skuModalMode === 'create'
                        ? t('ingest.skuCreateTitle')
                        : t('ingest.skuEditTitle', { sku: skuForm.data.sku_code })
                }
                subtitle={t('ingest.skuModalSub')}
                icon="sell"
                size="md"
            >
                <form onSubmit={submitSku} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-code" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.fieldSkuCode')}
                            </label>
                            <input
                                id="sku-code"
                                type="text"
                                required
                                disabled={!canIngestCsv}
                                value={skuForm.data.sku_code}
                                onChange={(e) => skuForm.setData('sku_code', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-cat" className="font-label text-[12px] text-[#355240]">
                                {t('analytics.categoryLabel')}
                            </label>
                            <input
                                id="sku-cat"
                                type="text"
                                disabled={!canIngestCsv}
                                value={skuForm.data.category}
                                onChange={(e) => skuForm.setData('category', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label htmlFor="sku-name" className="font-label text-[12px] text-[#355240]">
                            {t('ingest.productNameLabel')}
                        </label>
                        <input
                            id="sku-name"
                            type="text"
                            required
                            disabled={!canIngestCsv}
                            value={skuForm.data.sku_name}
                            onChange={(e) => skuForm.setData('sku_name', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-price" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.sellPriceIdrLabel')}
                            </label>
                            <input
                                id="sku-price"
                                type="number"
                                min={1000}
                                step={500}
                                disabled={!canIngestCsv}
                                value={skuForm.data.current_price_idr}
                                onChange={(e) => skuForm.setData('current_price_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-hpp" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.hppIdrLabel')}
                            </label>
                            <input
                                id="sku-hpp"
                                type="number"
                                min={0}
                                step={500}
                                disabled={!canIngestCsv}
                                value={skuForm.data.hpp_idr}
                                onChange={(e) => skuForm.setData('hpp_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-pkg" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.packagingIdrLabel')}
                            </label>
                            <input
                                id="sku-pkg"
                                type="number"
                                min={0}
                                step={250}
                                disabled={!canIngestCsv}
                                value={skuForm.data.packaging_cost_idr}
                                onChange={(e) => skuForm.setData('packaging_cost_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sku-target" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.targetMarginPctLabel')}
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
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setSkuModalOpen(false)}
                            className="credix-btn px-4 min-h-[40px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={!canIngestCsv || skuForm.processing}
                            className="credix-btn-purple inline-flex items-center gap-1.5 px-5 min-h-[40px] text-[13px]"
                        >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                save
                            </span>
                            {skuForm.processing ? t('security.saving') : t('ingest.saveSkuBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* MODAL 5: UPLOAD FOTO PACKING */}
            <Modal
                open={evidenceModalOpen}
                onClose={() => setEvidenceModalOpen(false)}
                title={t('ingest.evModalTitle')}
                subtitle={t('ingest.evModalSub')}
                icon="add_a_photo"
                size="md"
            >
                <form onSubmit={submitEvidence} className="flex flex-col gap-3.5">
                    <label
                        htmlFor="ev-file"
                        onDragOver={(e) => {
                            e.preventDefault();
                            if (canUploadEvidence) {
                                setEvDragOver(true);
                            }
                        }}
                        onDragLeave={() => setEvDragOver(false)}
                        onDrop={handleEvidenceDrop}
                        className={`cursor-pointer rounded-[14px] border-2 border-dashed p-5 flex flex-col items-center text-center gap-1.5 transition-colors ${
                            evDragOver
                                ? 'border-[#4A551F] bg-[#EDF1DC]/60'
                                : 'border-[#1F3D2B]/22 bg-white hover:border-[#4A551F]/70'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[28px] text-[#4A551F]" aria-hidden="true">
                            {evForm.data.image ? 'image' : 'add_photo_alternate'}
                        </span>
                        <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                            {evForm.data.image
                                ? `${evForm.data.image.name} (${formatFileSize(evForm.data.image.size)})`
                                : t('ingest.evDropLabel')}
                        </span>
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
                            className="sr-only"
                        />
                    </label>

                    {evForm.data.image && (
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={!canUploadEvidence || !ocrAccess.canAct || Boolean(evOcrStage)}
                                    onClick={handleScanEvidenceOcr}
                                    className="credix-btn flex-1 inline-flex items-center justify-center gap-2 min-h-[40px] text-[13px] disabled:opacity-55"
                                >
                                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                        document_scanner
                                    </span>
                                    <span>{evOcrStage ? evOcrStage : t('ingest.ocrAutoBtn')}</span>
                                    {!ocrAccess.canAct && <PlanTierBadge tier={ocrAccess.requiredTier} />}
                                </button>
                                {!ocrAccess.canAct && ocrAccess.lockReason === 'tier_locked' && (
                                    <Link
                                        href={`/billing?plan=${ocrAccess.requiredTier === 'free' ? 'plus' : ocrAccess.requiredTier}`}
                                        className="min-h-[40px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-3.5 font-label text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                                    >
                                        <span>Upgrade</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    )}

                    {evOcrError && (
                        <p role="alert" className="font-body text-[12.5px] text-[#7A1F1A]">
                            {evOcrError}
                        </p>
                    )}

                    {evOcrResult && (
                        <div className="rounded-[12px] bg-[#EDF1DC] border border-[#4A551F]/30 px-3.5 py-2.5 flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2 text-[12px] font-semibold">
                                <span className="text-[#1F3D2B]">OCR ({evOcrResult.engine})</span>
                                {evOcrResult.ledger_check && (
                                    <span
                                        className={
                                            evOcrResult.ledger_check.matched ? 'text-[#15473E]' : 'text-[#613E0E]'
                                        }
                                    >
                                        {evOcrResult.ledger_check.matched
                                            ? t('ingest.ocrMatched')
                                            : t('ingest.ocrUnmatched')}
                                    </span>
                                )}
                            </div>
                            {evOcrResult.ledger_check && (
                                <p className="font-body text-[12.5px] text-[#1F3D2B]">
                                    {translateBackendText(evOcrResult.ledger_check.summary, t)}
                                </p>
                            )}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-order">
                                {t('billing.colOrderNo')}
                            </label>
                            <input
                                id="ev-order"
                                name="order_code"
                                type="text"
                                value={evForm.data.order_code}
                                onChange={(e) => evForm.setData('order_code', e.target.value)}
                                required
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-platform">
                                {t('ingest.marketplaceLabel')}
                            </label>
                            <select
                                id="ev-platform"
                                value={evForm.data.platform}
                                onChange={(e) => evForm.setData('platform', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-label text-[13px]"
                            >
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-weight">
                                {t('ingest.weightGramsLabel')}
                            </label>
                            <input
                                id="ev-weight"
                                type="number"
                                min={0}
                                value={evForm.data.weight_grams}
                                onChange={(e) => evForm.setData('weight_grams', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="font-label text-[12px] text-[#355240]" htmlFor="ev-desc">
                            {t('ingest.packageNoteLabel')}
                        </label>
                        <input
                            id="ev-desc"
                            type="text"
                            value={evForm.data.description}
                            onChange={(e) => evForm.setData('description', e.target.value)}
                            required
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-body text-[13px]"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setEvidenceModalOpen(false)}
                            className="credix-btn px-4 min-h-[40px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={!canUploadEvidence || !evForm.data.image || evForm.processing}
                            className="credix-btn-purple inline-flex items-center gap-1.5 px-5 min-h-[40px] text-[13px]"
                        >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                cloud_upload
                            </span>
                            {evForm.processing ? t('security.saving') : t('ingest.savePhotoBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* MODAL 6: PREVIEW FOTO PACKING */}
            <Modal
                open={selectedEvidence !== null}
                onClose={() => setSelectedEvidence(null)}
                title={
                    selectedEvidence
                        ? t('ingest.evPreviewTitle', { code: selectedEvidence.orderCode })
                        : t('ingest.evPreviewFallback')
                }
                subtitle={selectedEvidence ? `${selectedEvidence.weight} · ${selectedEvidence.uploadedBy}` : undefined}
                icon="photo"
                size="md"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedEvidence(null)}
                        className="credix-btn-solid px-5 min-h-[40px]"
                    >
                        {t('common.close')}
                    </button>
                }
            >
                {selectedEvidence && (
                    <div className="flex flex-col gap-3">
                        <img
                            src={selectedEvidence.imageUrl}
                            alt={t('ingest.packingPhotoAlt', { code: selectedEvidence.orderCode })}
                            className="w-full max-h-[55dvh] object-contain rounded-[16px] bg-white border border-[#1F3D2B]/12"
                        />
                        <p className="font-body text-[13.5px] text-[#1F3D2B]">{selectedEvidence.description}</p>
                    </div>
                )}
            </Modal>

            {/* MODAL 7: CATAT CEK RETUR COD */}
            <Modal
                open={returnModalOpen}
                onClose={() => setReturnModalOpen(false)}
                title={t('ingest.retModalTitle')}
                subtitle={t('ingest.returnHistorySub')}
                icon="assignment_return"
                size="md"
            >
                <form onSubmit={submitReturnInspection} className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="ret-image"
                            className="cursor-pointer rounded-[14px] border-2 border-dashed border-[#1F3D2B]/22 bg-white px-3.5 py-3 flex items-center gap-2.5 hover:border-[#4A551F]/70 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[22px] text-[#4A551F]" aria-hidden="true">
                                add_photo_alternate
                            </span>
                            <span className="font-label text-[13px] font-semibold text-[#1F3D2B] truncate">
                                {retForm.data.image ? retForm.data.image.name : t('ingest.retImageLabel')}
                            </span>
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
                                className="sr-only"
                            />
                        </label>
                        {retForm.data.image && (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={!canUploadEvidence || !ocrAccess.canAct || Boolean(retOcrStage)}
                                    onClick={handleScanReturnOcr}
                                    className="credix-btn flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] text-[12.5px] disabled:opacity-55"
                                >
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                        document_scanner
                                    </span>
                                    <span>{retOcrStage ? retOcrStage : t('ingest.scanAwbBtn')}</span>
                                    {!ocrAccess.canAct && <PlanTierBadge tier={ocrAccess.requiredTier} />}
                                </button>
                                {!ocrAccess.canAct && ocrAccess.lockReason === 'tier_locked' && (
                                    <Link
                                        href={`/billing?plan=${ocrAccess.requiredTier === 'free' ? 'plus' : ocrAccess.requiredTier}`}
                                        className="min-h-[38px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-3.5 font-label text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                                    >
                                        <span>Upgrade</span>
                                    </Link>
                                )}
                            </div>
                        )}
                        {retOcrError && (
                            <p role="alert" className="font-body text-[12px] text-[#7A1F1A]">
                                {retOcrError}
                            </p>
                        )}
                        {retOcrResult?.ledger_check && (
                            <div className="rounded-[12px] bg-[#EDF1DC] border border-[#4A551F]/30 px-3 py-2 font-body text-[12px] text-[#1F3D2B]">
                                <strong>OCR:</strong> {translateBackendText(retOcrResult.ledger_check.summary, t)}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="ret-order" className="font-label text-[12px] text-[#355240]">
                                {t('billing.colOrderNo')}
                            </label>
                            <input
                                id="ret-order"
                                type="text"
                                required
                                disabled={!canUploadEvidence}
                                value={retForm.data.order_code}
                                onChange={(e) => retForm.setData('order_code', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="ret-platform" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.marketplaceLabel')}
                            </label>
                            <select
                                id="ret-platform"
                                disabled={!canUploadEvidence}
                                value={retForm.data.platform}
                                onChange={(e) => retForm.setData('platform', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-label text-[13px]"
                            >
                                <option value="shopee">Shopee</option>
                                <option value="tiktok">TikTok Shop</option>
                                <option value="tokopedia">Tokopedia</option>
                            </select>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="ret-awb" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.awbLabel')}
                            </label>
                            <input
                                id="ret-awb"
                                type="text"
                                placeholder="JP88192011"
                                disabled={!canUploadEvidence}
                                value={retForm.data.awb_number}
                                onChange={(e) => retForm.setData('awb_number', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px]"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="ret-weight" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.weightGramsLabel')}
                            </label>
                            <input
                                id="ret-weight"
                                type="number"
                                min={0}
                                disabled={!canUploadEvidence}
                                value={retForm.data.weight_grams}
                                onChange={(e) => retForm.setData('weight_grams', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label htmlFor="ret-cond" className="font-label text-[12px] text-[#355240]">
                            {t('ingest.itemConditionLabel')}
                        </label>
                        <select
                            id="ret-cond"
                            disabled={!canUploadEvidence}
                            value={retForm.data.physical_condition}
                            onChange={(e) => retForm.setData('physical_condition', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                        >
                            <option value="good_restock">{t('ingest.optGoodRestock')}</option>
                            <option value="damaged_or_swapped">{t('ingest.optDamaged')}</option>
                            <option value="lost_in_transit">{t('ingest.optLost')}</option>
                        </select>
                    </div>

                    {canViewFinancials && retForm.data.physical_condition !== 'good_restock' && (
                        <div className="flex flex-col gap-1">
                            <label htmlFor="ret-claim" className="font-label text-[12px] text-[#355240]">
                                {t('ingest.estClaimIdrLabel')}
                            </label>
                            <input
                                id="ret-claim"
                                type="number"
                                min={0}
                                step={1}
                                value={retForm.data.claim_amount_idr}
                                onChange={(e) => retForm.setData('claim_amount_idr', Number(e.target.value))}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[40px] font-mono text-[12.5px] tabular-nums"
                            />
                        </div>
                    )}

                    <div className="flex flex-col gap-1">
                        <label htmlFor="ret-notes" className="font-label text-[12px] text-[#355240]">
                            {t('ingest.conditionNoteLabel')}
                        </label>
                        <textarea
                            id="ret-notes"
                            rows={2}
                            required
                            disabled={!canUploadEvidence}
                            value={retForm.data.notes}
                            onChange={(e) => retForm.setData('notes', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 py-2 font-body text-[13px]"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setReturnModalOpen(false)}
                            className="credix-btn px-4 min-h-[40px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={!canUploadEvidence || retForm.processing}
                            className="credix-btn-purple inline-flex items-center gap-1.5 px-5 min-h-[40px] text-[13px]"
                        >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                save
                            </span>
                            {retForm.processing ? t('security.saving') : t('ingest.saveReturnBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* MODAL 8: DETAIL RIWAYAT RETUR COD */}
            <Modal
                open={selectedReturn !== null}
                onClose={() => setSelectedReturn(null)}
                title={
                    selectedReturn
                        ? t('approvals.returnModalTitle', { code: selectedReturn.orderCode })
                        : t('ingest.returnDetailFallback')
                }
                subtitle={
                    selectedReturn
                        ? `${selectedReturn.platform.toUpperCase()} · ${selectedReturn.weightGrams}g · ${selectedReturn.inspectedBy}`
                        : undefined
                }
                icon="assignment_return"
                size="sm"
                footer={
                    <button
                        type="button"
                        onClick={() => setSelectedReturn(null)}
                        className="credix-btn-solid px-5 min-h-[40px]"
                    >
                        {t('common.close')}
                    </button>
                }
            >
                {selectedReturn && (
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <span className="font-label text-[11.5px] text-[#355240]">SKU</span>
                                <p className="font-mono text-[13px] font-semibold text-[#1F3D2B] mt-0.5">
                                    {selectedReturn.skuCode}
                                </p>
                            </div>
                            {canViewFinancials && (
                                <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                    <span className="font-label text-[11.5px] text-[#355240]">
                                        {t('approvals.colClaimAmount')}
                                    </span>
                                    <p className="font-mono text-[13px] font-semibold text-[#1F3D2B] mt-0.5 tabular-nums">
                                        {formatRp(selectedReturn.claimAmountIdr ?? 0)}
                                    </p>
                                </div>
                            )}
                        </div>
                        <div className="rounded-[14px] bg-[#E8DCC4]/60 border border-[#1F3D2B]/12 p-3.5">
                            <span className="font-label text-[11.5px] font-semibold text-[#355240]">
                                {t('ingest.inspectionNoteLabel')}
                            </span>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedReturn.notes}</p>
                        </div>
                        {selectedReturn.evidenceUrl && (
                            <a
                                href={selectedReturn.evidenceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 font-label text-[13px] font-semibold text-[#4A551F] underline underline-offset-2"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    photo
                                </span>
                                {t('ingest.openReturnPhoto')}
                            </a>
                        )}
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
