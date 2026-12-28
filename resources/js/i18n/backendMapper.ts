import type { TFunction } from 'i18next';

const EXACT_MAP: Record<string, string> = {
    // Dashboard Action Center badges & CTAs
    'Cek Gudang': 'backend.badgeCheckWarehouse',
    'Brankas Bukti': 'backend.badgeEvidenceVault',
    'Batas < 48 Jam': 'backend.badgeSla48h',
    'Retur COD': 'backend.badgeCodReturn',
    'Fisik Gudang': 'backend.badgePhysicalWarehouse',
    'Pra-Kirim COD': 'backend.badgePreShipCod',
    'Persetujuan Toko': 'backend.badgeStoreApprovals',
    'Margin SKU': 'backend.badgeSkuMargin',
    'Proses Klaim': 'backend.ctaProcessClaim',
    'Verifikasi Retur': 'backend.ctaVerifyReturn',
    'Cek Fisik Retur': 'backend.ctaInspectReturn',
    'Konfirmasi COD': 'backend.ctaConfirmCod',
    'Tinjau Pengajuan': 'backend.ctaReviewSubmission',
    'Tinjau Pajak': 'backend.ctaReviewTax',
    'Buka Lab Margin': 'backend.ctaOpenMarginLab',
    'Unggah Foto Packing': 'backend.ctaUploadPackingPhoto',

    // Dashboard Action Center static titles & details
    'Catat kondisi unboxing dan pindai label resi dengan OCR agar barang rusak atau tertukar bisa segera diklaim.':
        'backend.actWhReturnsDetail',
    'Unggah foto timbangan dan resi pengiriman': 'backend.actWhEvidenceTitle',
    'Simpan foto paket sebelum diserahkan ke kurir untuk memperkuat bukti klaim selisih ongkir.':
        'backend.actWhEvidenceDetail',
    'Tinjau dan terbitkan berkas banding sebelum batas waktu komplain marketplace berakhir.':
        'backend.actUrgentPayoutDetail',
    'Tim gudang sudah memeriksa fisik barang retur. Setujui agar nominalnya masuk ke berkas banding.':
        'backend.actPendingReturnsDetail',
    'Pindai foto resi dengan OCR dan catat kondisi barang saat tiba kembali di gudang.':
        'backend.actUninspectedReturnsDetail',
    'Kirim pesan konfirmasi alamat ke pembeli sebelum paket diserahkan ke kurir.': 'backend.actCodRisksDetail',
    'Periksa pengajuan pengeluaran operasional dan simulasi paket bundling dari tim keuangan.':
        'backend.actStoreFinDetail',
    'Periksa selisih dasar pemotongan PPh 22 0,5% pada voucher toko dan pesanan retur.': 'backend.actTaxDetail',

    // Dashboard KPIs
    'Kas Terpulihkan': 'backend.kpiRecovered',
    'Payout Tertahan': 'backend.kpiPayoutHeld',
    'Kuota PMK 37/2025': 'backend.kpiTaxQuota',
    'SKU Merugi': 'backend.kpiBleedingSku',
    'Dana sudah cair': 'backend.kpiBadgeRecovered',
    'Sedang diajukan': 'backend.kpiBadgeSubmitted',
    'Siap diajukan': 'backend.kpiBadgeReady',
    'Hampir penuh': 'backend.kpiBadgeCritical',
    'Hampir batas': 'backend.kpiBadgeWarning',
    Aman: 'backend.kpiBadgeSafe',
    'Perlu dicek': 'backend.kpiBadgeCheck',
    Sehat: 'backend.kpiBadgeHealthy',

    // Ingest schema mappings & notes
    'Total Settlement (IDR) / Dana Cair': 'backend.mapActualPayoutSrc',
    'Service & Admin Fee / Komisi': 'backend.mapAdminFeeSrc',
    'Seller Discount / Voucher Toko': 'backend.mapSellerVoucherSrc',
    'Ongkir Retur / Return Shipping Fee': 'backend.mapCodReturnSrc',
    'PPh 22 / Pajak Dipotong': 'backend.mapPph22Src',
    'Belum ada': 'backend.hashNone',
    Sesuai: 'backend.bupotOk',
    'Potongan PPh 22 pesanan retur atau batal belum dikembalikan': 'backend.bupotReturnUnreversed',
    'Voucher toko ikut dihitung ke dasar pajak PPh 22 0,5%': 'backend.bupotVoucherTaxed',
    'Voucher toko ikut dihitung ke dasar pajak PPh 22': 'backend.bupotVoucherTaxedShort',
    'Voucher toko ikut dipotong PPh 22 0,5%': 'backend.bupotVoucherCut',
    'Selisih dasar pajak e-Bupot terhadap aturan PMK 37/2025': 'backend.bupotDppDiff',

    // Agent static step & findings cards
    'Berhenti di 3 gerbang persetujuan (menunggu keputusan pemilik)': 'backend.step5Summary',
    'Prioritas Klaim': 'backend.findPayoutBadgeUrgent',
    Terkendali: 'backend.findPayoutBadgeOk',
    'Tinjau Berkas Klaim': 'backend.findPayoutCta',
    'Margin Bocor': 'backend.findSkuBadgeBad',
    'Margin Sehat': 'backend.findSkuBadgeOk',
    'Potensi pemulihan margin bulanan bila harga jual disesuaikan dengan biaya admin kanal terbaru dan cadangan retur COD.':
        'backend.findSkuSummary',
    'Simulasi Harga & Promo': 'backend.findSkuCta',
    'Tinjau Kertas Kerja Pajak': 'backend.findTaxCta',
    'Operasional Tim': 'backend.findOpsBadge',
    'Temuan cek fisik paket retur dari gudang dan pencatatan nota biaya operasional luar marketplace yang menunggu keputusan.':
        'backend.findOpsSummary',
    'Buka Data & Bukti': 'backend.findOpsCta',

    // Approvals anomaly reasons & evidence labels
    'Mutasi saldo & resi marketplace': 'backend.evMutationDefault',
    'Berita acara cek fisik retur gudang': 'backend.evReturnReport',
    'Foto paket utuh retur COD TikTok Shop': 'backend.evSeededTikTok',
    'Paket hilang ekspedisi belum dikompensasi asuransi': 'backend.issueLostParcel',
    'Ongkir retur COD dipotong ganda melebihi tarif standar': 'backend.issueDoubleCod',
    'Salah dasar pajak PPh 22 (voucher toko ikut terpotong)': 'backend.issueWrongPph22',
    'Selisih biaya layanan & subsidi ongkir kampanye': 'backend.issueServiceFee',
    'Selisih payout bersih & biaya volumetrik ekspedisi': 'backend.issueVolumetric',
    'Selisih pencairan bersih': 'backend.issueNetDiff',

    // Analytics COD recommendations
    'Batasi COD di atas Rp 250 ribu atau minta konfirmasi WhatsApp': 'backend.codRecUrgent',
    'Pantau ongkir retur ekspedisi dan konfirmasi alamat penerima': 'backend.codRecWarning',
    'COD berjalan normal tanpa pembatasan': 'backend.codRecHealthy',

    // Audit pack categories, statuses & static logs
    'Berkas Banding': 'backend.packCatDispute',
    'CSV Coretax PMK 37/2025': 'backend.packCatCoretax',
    'Surat & Rekap PMK 37/2025': 'backend.packCatPmkLetter',
    'Lampiran Harga SKU': 'backend.packCatSkuPricing',
    'Tercatat lokal': 'backend.webhookLocal',
    'Belum Diajukan': 'backend.statusDraft',
    Diajukan: 'backend.statusSubmitted',
    'Diproses Marketplace': 'backend.statusInReview',
    'Dana Cair': 'backend.statusRecovered',
    Ditolak: 'backend.statusRejected',
    'Menunggu izin': 'backend.statusAwaitingPerm',
    'Siap diaudit': 'backend.statusReadyAudit',
    'Dihitung ulang': 'backend.statusReplanned',
    Selesai: 'backend.statusDone',
    Terkirim: 'backend.statusSent',
    Diperbarui: 'backend.statusUpdated',
    Dicabut: 'backend.statusRevoked',
    Tersimpan: 'backend.statusSaved',
    Terverifikasi: 'backend.statusVerified',
    'Siap rekonsiliasi': 'backend.statusReadyReconcile',
    'Masuk stok': 'backend.statusRestocked',
    'Menunggu pemilik': 'backend.statusWaitingOwner',
    'Menunggu Pemilik': 'backend.statusWaitingOwner',
    'Siap diklaim': 'backend.statusReadyClaim',
    Ditutup: 'backend.statusClosed',
    'Menunggu konfirmasi': 'backend.statusWaitingConfirm',
    Disetujui: 'backend.statusApproved',
    'Menyiapkan antrean Gerbang A, B, dan C untuk ditinjau pemilik': 'backend.logPrepareGates',

    // Role labels
    'Super Admin · Pemilik Website': 'backend.roleSuperAdmin',
    'Owner · CEO UMKM': 'backend.roleOwner',
    'Staf Keuangan': 'backend.roleFinance',
    'Staf Gudang': 'backend.roleWarehouse',
    'Akuntan Pajak': 'backend.roleAccountant',

    // Flash toast messages
    'Profil akun berhasil diperbarui.': 'backend.toastProfileUpdated',
    'Permintaan ganti email dibatalkan.': 'backend.toastEmailOtpCancelled',
    'Permintaan OTP kata sandi dibatalkan.': 'backend.toastPwOtpCancelled',
    'Seluruh sesi aktif telah dikeluarkan. Silakan masuk kembali.': 'backend.toastSessionsRevoked',
    'Persiapan 2FA dibatalkan.': 'backend.toast2faSetupCancelled',
    '8 kode pemulihan baru dibuat. Kode lama tidak lagi berlaku.': 'backend.toastRecoveryRegenerated',
    '2FA berhasil dinonaktifkan pada akun Anda.': 'backend.toast2faDisabled',
    'Email Anda sudah terverifikasi.': 'backend.toastEmailAlreadyVerified',
    'Tautan verifikasi email tidak valid.': 'backend.toastVerifyInvalid',
    'Tautan verifikasi sudah dipakai atau tidak ditemukan.': 'backend.toastVerifyUsed',
    'Tautan verifikasi sudah kedaluwarsa. Silakan kirim ulang.': 'backend.toastVerifyExpired',
    'Alamat email Anda berhasil diverifikasi.': 'backend.toastEmailVerified',
    'Sesi verifikasi 2FA kedaluwarsa. Silakan masuk ulang.': 'backend.toast2faSessionExpired',
    'Kode OTP dicatat secara lokal karena layanan email belum aktif.': 'backend.toastOtpLocal',
    'Selamat datang kembali di Konsol Super Admin Nusawache.': 'backend.toastWelcomeAdmin',
    'Selamat datang kembali di Nusawache.': 'backend.toastWelcomeUser',
    'Anda telah keluar dari Nusawache.': 'backend.toastLoggedOut',
};

interface PatternRule {
    re: RegExp;
    render: (m: RegExpMatchArray, t: TFunction) => string;
}

const PATTERN_RULES: PatternRule[] = [
    // Dashboard Action Center dynamic titles & details
    {
        re: /^(\d+) paket retur COD belum dicek fisik$/,
        render: (m, t) => t('backend.actWhReturnsTitle', { count: m[1] }),
    },
    {
        re: /^(\d+) klaim selisih pencairan mendesak \((.+)\)$/,
        render: (m, t) => t('backend.actUrgentPayoutTitle', { count: m[1], amount: m[2] }),
    },
    {
        re: /^(\d+) paket retur rusak atau tertukar menunggu izin klaim \((.+)\)$/,
        render: (m, t) => t('backend.actPendingReturnsTitle', { count: m[1], amount: m[2] }),
    },
    {
        re: /^(\d+) pesanan retur atau hilang belum dicek fisik$/,
        render: (m, t) => t('backend.actUninspectedReturnsTitle', { count: m[1] }),
    },
    {
        re: /^(\d+) pesanan COD berisiko menunggu konfirmasi WhatsApp$/,
        render: (m, t) => t('backend.actCodRisksTitle', { count: m[1] }),
    },
    {
        re: /^(\d+) nota biaya luar & (\d+) paket promo menunggu keputusan$/,
        render: (m, t) => t('backend.actStoreFinTitle', { expenses: m[1], promos: m[2] }),
    },
    {
        re: /^Kuota bebas pajak terpakai ([\d.,]+%) · Lebih potong (.+)$/,
        render: (m, t) => t('backend.actTaxTitle', { pct: m[1], amount: m[2] }),
    },
    {
        re: /^(\d+) SKU merugi bersih setelah biaya kanal dan retur$/,
        render: (m, t) => t('backend.actBleedingSkuTitle', { count: m[1] }),
    },
    {
        re: /^Sesuaikan harga jual atau batasi COD wilayah rawan untuk memulihkan sekitar (.+)\/bulan\.$/,
        render: (m, t) => t('backend.actBleedingSkuDetail', { amount: m[1] }),
    },

    // Dashboard KPI dynamic values & subtitles
    {
        re: /^(\d+) pesanan$/,
        render: (m, t) => t('backend.kpiOrdersCount', { count: m[1] }),
    },
    {
        re: /^(\d+) SKU$/,
        render: (m, t) => t('backend.kpiSkusCount', { count: m[1] }),
    },
    {
        re: /^(\d+) berkas sudah cair · (.+) masih diproses$/,
        render: (m, t) => t('backend.kpiSubRecoveredMixed', { count: m[1], amount: m[2] }),
    },
    {
        re: /^(\d+) berkas klaim sudah masuk rekening toko$/,
        render: (m, t) => t('backend.kpiSubRecoveredOnly', { count: m[1] }),
    },
    {
        re: /^(.+) sedang diajukan \((\d+) berkas\) di marketplace$/,
        render: (m, t) => t('backend.kpiSubSubmittedOnly', { amount: m[1], count: m[2] }),
    },
    {
        re: /^Belum ada klaim cair · Potensi (.+) dari (\d+) pesanan$/,
        render: (m, t) => t('backend.kpiSubNoClaim', { amount: m[1], count: m[2] }),
    },
    {
        re: /^(\d+) pesanan mendesak sisa waktu di bawah 48 jam$/,
        render: (m, t) => t('backend.kpiSubUrgent48h', { count: m[1] }),
    },
    {
        re: /^(.+) dari batas bebas Rp 500 juta$/,
        render: (m, t) => t('backend.kpiSubTaxQuota', { amount: m[1] }),
    },
    {
        re: /^Potensi penghematan (.+)\/bulan$/,
        render: (m, t) => t('backend.kpiSubPotentialSave', { amount: m[1] }),
    },

    // Gate titles & HITL queue
    {
        re: /^Gerbang A: Banding Payout & COD \((\d+) pesanan\)$/,
        render: (m, t) => t('backend.gateATitle', { count: m[1] }),
    },
    {
        re: /^Gerbang B: Penyesuaian Harga (\d+) SKU Rugi$/,
        render: (m, t) => t('backend.gateBTitle', { count: m[1] }),
    },
    {
        re: /^Gerbang C: Kunci Pajak PMK 37\/2025 \(([\d.,]+%) kuota\)$/,
        render: (m, t) => t('backend.gateCTitle', { pct: m[1] }),
    },
    {
        re: /^Nilai (.+)$/,
        render: (m, t) => t('backend.gateImpactValue', { amount: m[1] }),
    },
    {
        re: /^(\d+)j lagi$/,
        render: (m, t) => t('backend.slaHoursLeft', { hours: m[1] }),
    },

    // Agent 5-step progress log summaries & adaptive replan
    {
        re: /^Membaca (\d+) pesanan dari (\d+) toko aktif(?: \(filter: ([^,)]+), periode ([^)]+)\)| \(filter: ([^)]+)\)| \(periode ([^)]+)\))?$/,
        render: (m, t) => {
            let scope = '';
            if (m[3] && m[4]) {
                scope = t('backend.step1ScopeBoth', { platform: m[3], period: m[4] });
            } else if (m[5]) {
                scope = t('backend.step1ScopePlatform', { platform: m[5] });
            } else if (m[6]) {
                scope = t('backend.step1ScopePeriod', { period: m[6] });
            }
            return t('backend.step1Summary', { orders: m[1], stores: m[2], scope });
        },
    },
    {
        re: /^Menemukan (\d+) pesanan selisih potongan dan ongkir \((.+)\)$/,
        render: (m, t) => t('backend.step2Summary', { count: m[1], amount: m[2] }),
    },
    {
        re: /^Omzet gabungan (.+) \(([\d.,]+%) dari batas bebas Rp 500 juta\), (\d+) pesanan selisih PPh 22$/,
        render: (m, t) => t('backend.step3Summary', { gross: m[1], pct: m[2], count: m[3] }),
    },
    {
        re: /^Menemukan (\d+) SKU merugi, potensi penghematan (.+)\/bulan$/,
        render: (m, t) => t('backend.step4Summary', { count: m[1], amount: m[2] }),
    },
    {
        re: /^Menghitung ulang usulan ([A-Z_]+) sesuai catatan pemilik$/,
        render: (m, t) => t('backend.stepReplanSummary', { gate: m[1] }),
    },

    // Agent findings cards
    {
        re: /^(\d+) pesanan selisih dana cair$/,
        render: (m, t) => t('backend.findPayoutTitle', { count: m[1] }),
    },
    {
        re: /^(\d+) pesanan memiliki bukti foto timbangan atau cek retur, (\d+) di antaranya sisa waktu komplain di bawah 48 jam\.$/,
        render: (m, t) => t('backend.findPayoutSummary', { evidence: m[1], urgent: m[2] }),
    },
    {
        re: /^(\d+) SKU rugi · (\d+) SKU margin tipis$/,
        render: (m, t) => t('backend.findSkuTitle', { bleeding: m[1], thin: m[2] }),
    },
    {
        re: /^(.+)\/bln$/,
        render: (m, t) => t('backend.findSkuMetric', { amount: m[1] }),
    },
    {
        re: /^Kuota ([\d.,]+%)$/,
        render: (m, t) => t('backend.findTaxBadge', { pct: m[1] }),
    },
    {
        re: /^(\d+) bukti potong PPh 22 perlu koreksi$/,
        render: (m, t) => t('backend.findTaxTitle', { count: m[1] }),
    },
    {
        re: /^Sisa kuota omzet bebas pajak Rp 500 juta sebesar (.+)\. Ditemukan potongan pajak atas voucher toko dan retur COD\.$/,
        render: (m, t) => t('backend.findTaxSummary', { amount: m[1] }),
    },
    {
        re: /^(\d+) retur fisik · (\d+) biaya luar$/,
        render: (m, t) => t('backend.findOpsTitle', { returns: m[1], expenses: m[2] }),
    },
    {
        re: /^(\d+) antrean$/,
        render: (m, t) => t('backend.findOpsMetric', { count: m[1] }),
    },

    // Approvals anomaly reasons
    {
        re: /^Kelebihan potongan biaya admin \(> tier kontrak ([\d.,]+)%\)$/,
        render: (m, t) => t('backend.issueAdminOvercharge', { pct: m[1] }),
    },
    {
        re: /^Retur COD hilang di kurir: (.+)$/,
        render: (m, t) => t('backend.issueCodLost', { notes: m[1] }),
    },
    {
        re: /^Retur COD fisik rusak\/ditukar: (.+)$/,
        render: (m, t) => t('backend.issueCodDamaged', { notes: m[1] }),
    },

    // Analytics tariff drift banner
    {
        re: /^Biaya layanan (.+) naik \+([\d.,]+)% dari ([\d.,]+)% pada Nov 2026 menjadi ([\d.,]+)% pada Des 2026$/,
        render: (m, t) =>
            t('backend.tariffDriftMsg', {
                platform: m[1],
                diff: m[2],
                prev: m[3],
                curr: m[4],
            }),
    },

    // Audit pack description & log actions
    {
        re: /^(\d+) baris \((.+)\) · Notifikasi: (.+)$/,
        render: (m, t) =>
            t('backend.packDesc', {
                count: m[1],
                amount: m[2],
                webhook: m[3] === 'Tercatat lokal' ? t('backend.webhookLocal') : m[3],
            }),
    },
    {
        re: /^Muat data Sandbox: (\d+) pesanan dari Shopee, TikTok Shop, dan Tokopedia$/,
        render: (m, t) => t('backend.logLoadSandbox', { count: m[1] }),
    },
    {
        re: /^Tolak dan hitung ulang ([A-Z_]+): (.+)$/,
        render: (m, t) => t('backend.logRejectReplan', { gate: m[1], reason: m[2] }),
    },
    {
        re: /^Setujui Gerbang B: (\d+) SKU diperbarui$/,
        render: (m, t) => t('backend.logApproveGateB', { count: m[1] }),
    },
    {
        re: /^Setujui Gerbang C: kunci kertas kerja PMK 37\/2025 \(([\d.,]+%) kuota\)$/,
        render: (m, t) => t('backend.logApproveGateC', { pct: m[1] }),
    },
    {
        re: /^Impor CSV (.+): (\d+) pesanan baru disimpan \((\d+) duplikat dilewati\)$/,
        render: (m, t) => t('backend.logImportCsv', { file: m[1], inserted: m[2], dups: m[3] }),
    },
    {
        re: /^Impor e-Bupot (.+): (\d+) baris bukti potong disimpan \((\d+) duplikat dilewati\)$/,
        render: (m, t) => t('backend.logImportBupot', { file: m[1], inserted: m[2], dups: m[3] }),
    },
    {
        re: /^Simpan master HPP SKU (.+) \(HPP Rp (\d+), harga jual Rp (\d+)\)$/,
        render: (m, t) => t('backend.logSaveSku', { code: m[1], hpp: m[2], price: m[3] }),
    },
    {
        re: /^Unggah bukti packing (.+) \((\d+) gram\)$/,
        render: (m, t) => t('backend.logUploadEvidence', { code: m[1], weight: m[2] }),
    },
    {
        re: /^Cek fisik retur COD (.+) \((.+)\)$/,
        render: (m, t) => t('backend.logInspectReturn', { code: m[1], cond: m[2] }),
    },
    {
        re: /^Ubah peran (.+) menjadi (.+)$/,
        render: (m, t) => {
            const mappedRole = EXACT_MAP[m[2]] ? t(EXACT_MAP[m[2]]) : m[2];
            return t('backend.logChangeRole', { email: m[1], role: mappedRole });
        },
    },
    {
        re: /^Cabut akses anggota tim (.+) \(([^)]+)\)$/,
        render: (m, t) => t('backend.logRevokeMember', { name: m[1], email: m[2] }),
    },

    // Dynamic flash toasts
    {
        re: /^Kode OTP 6 digit telah dikirim ke (.+) \(berlaku 10 menit\)\.$/,
        render: (m, t) => t('backend.toastOtpSent', { target: m[1] }),
    },
    {
        re: /^Pengiriman email OTP belum berhasil \(([^)]+)\)\. Periksa konfigurasi provider email\.$/,
        render: (m, t) => t('backend.toastOtpFailed', { delivery: m[1] }),
    },
    {
        re: /^Alamat email akun berhasil dipindahkan ke (.+)\.$/,
        render: (m, t) => t('backend.toastEmailChanged', { email: m[1] }),
    },
    {
        re: /^Tautan verifikasi dikirim ke (.+)\.$/,
        render: (m, t) => t('backend.toastVerifySent', { email: m[1] }),
    },
];

export function translateBackendText(text: string | null | undefined, t: TFunction): string {
    if (!text) {
        return '';
    }
    const trimmed = text.trim();
    const exactKey = EXACT_MAP[trimmed];
    if (exactKey) {
        return t(exactKey);
    }

    for (const rule of PATTERN_RULES) {
        const match = trimmed.match(rule.re);
        if (match) {
            return rule.render(match, t);
        }
    }

    const sepIdx = trimmed.lastIndexOf(' · ');
    if (sepIdx > 0) {
        const head = trimmed.slice(0, sepIdx);
        const tail = trimmed.slice(sepIdx + 3);
        const headKey = EXACT_MAP[head];
        if (headKey) {
            return `${t(headKey)} · ${tail}`;
        }
    }

    return text;
}
