import { Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { FormError } from '../../components/FormError';
import { AppShell } from '../../layouts/AppShell';

type FilterCategory = 'all' | 'hitl' | 'claim' | 'tax' | 'pricing' | 'ingest';

interface PackProp {
    id: number;
    category: string;
    title: string;
    fileName: string;
    description: string;
    status: string;
    fullHash: string;
    totalAmountIdr?: number;
    recoveredAmountIdr?: number;
    claimNote?: string;
    claimStatus: string;
    claimStatusLabel: string;
    ticketNo: string;
    downloadUrl: string;
    primaryAction: boolean;
}

interface AuditLogProp {
    id: number;
    time: string;
    actor: string;
    actorType: string;
    action: string;
    hash: string;
    fullHash: string;
    status: string;
    category: string;
}

interface TeamMemberProp {
    id: number;
    name: string;
    email: string;
    role: string;
    roleLabel: string;
    createdAt: string;
}

interface AuditProps {
    packs: PackProp[];
    logs: AuditLogProp[];
    teamMembers?: TeamMemberProp[];
    canExportTax: boolean;
    canDispatchAlerts: boolean;
    canUpdateClaimStatus: boolean;
    canManageTeam?: boolean;
    isSandbox?: boolean;
    canViewFinancials: boolean;
}

const CLAIM_STATUS_OPTIONS = [
    { value: 'draft', label: 'Belum Diajukan' },
    { value: 'submitted', label: 'Diajukan' },
    { value: 'in_review', label: 'Diproses Marketplace' },
    { value: 'recovered', label: 'Dana Cair' },
    { value: 'rejected', label: 'Ditolak' },
] as const;

function claimStatusToneClass(status: string): string {
    if (status === 'recovered') {
        return 'text-[#15473E]';
    }
    if (status === 'rejected') {
        return 'text-[#7A1F1A]';
    }
    if (status === 'in_review' || status === 'submitted') {
        return 'text-[#4A551F]';
    }
    return 'text-[#613E0E]';
}

function formatRp(val: number): string {
    return `Rp ${Math.abs(Math.round(val)).toLocaleString('id-ID')}`;
}

export default function AuditIndex({
    packs,
    logs,
    teamMembers = [],
    canDispatchAlerts,
    canUpdateClaimStatus,
    canManageTeam = false,
    canViewFinancials,
}: AuditProps) {
    const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
    const [sendingAlert, setSendingAlert] = useState(false);
    const [draftStatuses, setDraftStatuses] = useState<Record<number, string>>({});
    const [draftTickets, setDraftTickets] = useState<Record<number, string>>({});
    const [draftRecovered, setDraftRecovered] = useState<Record<number, number>>({});
    const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});
    const [savingPackId, setSavingPackId] = useState<number | null>(null);
    const [updatingMemberId, setUpdatingMemberId] = useState<number | null>(null);
    const [teamErrorPulse, setTeamErrorPulse] = useState(0);

    const teamForm = useForm({
        name: '',
        email: '',
        role: 'warehouse_admin',
        password: '',
    });

    const handleSaveClaimStatus = (pack: PackProp) => {
        if (!canUpdateClaimStatus) {
            return;
        }
        const selectedStatus = draftStatuses[pack.id] ?? pack.claimStatus;
        const defaultAmount =
            selectedStatus === 'recovered'
                ? pack.recoveredAmountIdr && pack.recoveredAmountIdr > 0
                    ? pack.recoveredAmountIdr
                    : (pack.totalAmountIdr ?? 0)
                : (pack.recoveredAmountIdr ?? 0);
        setSavingPackId(pack.id);
        router.patch(
            `/audit/packs/${pack.id}/status`,
            {
                claim_status: selectedStatus,
                marketplace_ticket_no: draftTickets[pack.id] ?? pack.ticketNo,
                recovered_amount_idr: draftRecovered[pack.id] ?? defaultAmount,
                claim_note: draftNotes[pack.id] ?? pack.claimNote ?? '',
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingPackId(null),
            },
        );
    };

    const handleCreateTeamMember = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!canManageTeam) {
            return;
        }
        teamForm.post('/audit/team', {
            preserveScroll: true,
            onError: () => setTeamErrorPulse((n) => n + 1),
            onSuccess: () => teamForm.reset('name', 'email', 'password'),
        });
    };

    const handleChangeMemberRole = (memberId: number, role: string) => {
        if (!canManageTeam) {
            return;
        }
        setUpdatingMemberId(memberId);
        router.patch(
            `/audit/team/${memberId}/role`,
            { role },
            { preserveScroll: true, onFinish: () => setUpdatingMemberId(null) },
        );
    };

    const handleRemoveMember = (memberId: number) => {
        if (!canManageTeam) {
            return;
        }
        setUpdatingMemberId(memberId);
        router.delete(`/audit/team/${memberId}`, {
            preserveScroll: true,
            onFinish: () => setUpdatingMemberId(null),
        });
    };

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="audit" breadcrumb="Audit & Arsip">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Arsip Pajak &amp; Berkas Keuangan Disembunyikan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Riwayat nilai klaim, perubahan harga, dan unduhan CSV Coretax hanya dapat diakses oleh Pemilik
                        Toko, Admin Keuangan, atau Akuntan Eksternal. Untuk memeriksa hash foto resi gudang, silakan
                        buka Brankas Bukti Packing.
                    </p>
                    <div className="pt-2">
                        <Link href="/ingest" className="credix-btn-solid">
                            Buka Brankas Bukti Packing
                        </Link>
                    </div>
                </section>
            </AppShell>
        );
    }

    const visibleLogs = activeFilter === 'all' ? logs : logs.filter((row) => row.category === activeFilter);

    const filterTabs: { key: FilterCategory; label: string }[] = [
        { key: 'all', label: `Semua (${logs.length})` },
        { key: 'hitl', label: 'Persetujuan' },
        { key: 'claim', label: 'Klaim Banding' },
        { key: 'tax', label: 'Pajak PMK 37' },
        { key: 'pricing', label: 'Harga SKU' },
        { key: 'ingest', label: 'Impor Data' },
    ];

    const handleTriggerAlerts = () => {
        if (!canDispatchAlerts) {
            return;
        }
        setSendingAlert(true);
        router.post('/audit/alerts/dispatch', {}, { preserveScroll: true, onFinish: () => setSendingAlert(false) });
    };

    return (
        <AppShell activeNav="audit" breadcrumb="Audit & Arsip">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                        Riwayat Audit &amp; <span className="text-[#4A551F]">Arsip Dokumen</span>
                    </h1>
                    <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                        Catatan permanen ber-hash SHA-256 beserta unduhan PDF banding dan CSV Coretax yang sudah
                        disetujui.
                    </p>
                </div>
                <div className="flex flex-col items-start md:items-end gap-1">
                    <button
                        type="button"
                        disabled={!canDispatchAlerts || sendingAlert}
                        onClick={handleTriggerAlerts}
                        className="credix-btn-purple px-5 h-[44px] text-[13px] w-fit disabled:opacity-50"
                    >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            notifications_active
                        </span>
                        <span>
                            {sendingAlert ? 'Mengirim Peringatan...' : 'Kirim Peringatan SLA & Kuota Rp 500 Juta'}
                        </span>
                    </button>
                    {!canDispatchAlerts && (
                        <span className="font-body text-[11.5px] text-[#613E0E]">
                            Pengiriman webhook khusus Pemilik Toko &amp; Admin Keuangan
                        </span>
                    )}
                </div>
            </div>

            {/* Generated PDF / CSV Artifacts */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {packs.length === 0 ? (
                    <article className="md:col-span-3 credix-card rounded-[24px] p-6 text-center flex flex-col items-center gap-2">
                        <p className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                            Belum ada berkas PDF atau CSV yang diterbitkan
                        </p>
                        <p className="font-body text-[13.5px] text-[#355240]">
                            Setujui Gerbang A (PDF Banding), Gerbang B (Lampiran Harga SKU), atau Gerbang C (CSV Coretax
                            &amp; Surat PMK 37/2025) di halaman Approval Inbox.
                        </p>
                        <Link href="/approvals" className="credix-btn-solid mt-2">
                            Buka Approval Inbox
                        </Link>
                    </article>
                ) : (
                    packs.map((artifact) => (
                        <article
                            key={artifact.id}
                            className="credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4"
                        >
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-label text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                        {artifact.category}
                                    </span>
                                    <span
                                        className={`font-label text-[11.5px] font-semibold ${claimStatusToneClass(artifact.claimStatus)}`}
                                    >
                                        {artifact.claimStatusLabel}
                                    </span>
                                </div>
                                <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                    {artifact.title}
                                </h2>
                                <p className="font-body text-[13px] text-[#355240]">{artifact.description}</p>
                            </div>

                            {canUpdateClaimStatus ? (
                                <div className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-3 flex flex-col gap-2">
                                    <label
                                        htmlFor={`claim-status-${artifact.id}`}
                                        className="font-label text-[11.5px] text-[#355240]"
                                    >
                                        Pelacak Status Klaim &amp; Kas Cair
                                    </label>
                                    <select
                                        id={`claim-status-${artifact.id}`}
                                        value={draftStatuses[artifact.id] ?? artifact.claimStatus}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setDraftStatuses((prev) => ({
                                                ...prev,
                                                [artifact.id]: val,
                                            }));
                                            if (
                                                val === 'recovered' &&
                                                draftRecovered[artifact.id] === undefined &&
                                                (!artifact.recoveredAmountIdr || artifact.recoveredAmountIdr === 0)
                                            ) {
                                                setDraftRecovered((prev) => ({
                                                    ...prev,
                                                    [artifact.id]: artifact.totalAmountIdr ?? 0,
                                                }));
                                            }
                                        }}
                                        className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 min-h-[40px] font-label text-[12.5px] text-[#1F3D2B]"
                                    >
                                        {CLAIM_STATUS_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div className="flex flex-col gap-1">
                                            <label
                                                htmlFor={`claim-ticket-${artifact.id}`}
                                                className="font-label text-[11px] text-[#355240]"
                                            >
                                                No. Tiket CS
                                            </label>
                                            <input
                                                id={`claim-ticket-${artifact.id}`}
                                                type="text"
                                                placeholder="CS-SHP-2026..."
                                                value={draftTickets[artifact.id] ?? artifact.ticketNo}
                                                onChange={(e) =>
                                                    setDraftTickets((prev) => ({
                                                        ...prev,
                                                        [artifact.id]: e.target.value,
                                                    }))
                                                }
                                                className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[11.5px] text-[#1F3D2B]"
                                            />
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <label
                                                htmlFor={`claim-recovered-${artifact.id}`}
                                                className="font-label text-[11px] text-[#355240]"
                                            >
                                                Nominal Cair (Rp)
                                            </label>
                                            <input
                                                id={`claim-recovered-${artifact.id}`}
                                                type="number"
                                                min={0}
                                                step={1}
                                                value={draftRecovered[artifact.id] ?? artifact.recoveredAmountIdr ?? 0}
                                                onChange={(e) =>
                                                    setDraftRecovered((prev) => ({
                                                        ...prev,
                                                        [artifact.id]: Number(e.target.value),
                                                    }))
                                                }
                                                className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-mono text-[11.5px] text-[#1F3D2B] tabular-nums"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor={`claim-note-${artifact.id}`}
                                            className="font-label text-[11px] text-[#355240]"
                                        >
                                            Catatan Penyelesaian Klaim
                                        </label>
                                        <input
                                            id={`claim-note-${artifact.id}`}
                                            type="text"
                                            placeholder="Contoh: Dana dikembalikan sebagian oleh ekspedisi"
                                            value={draftNotes[artifact.id] ?? artifact.claimNote ?? ''}
                                            onChange={(e) =>
                                                setDraftNotes((prev) => ({
                                                    ...prev,
                                                    [artifact.id]: e.target.value,
                                                }))
                                            }
                                            className="rounded-[10px] bg-white border border-[#1F3D2B]/16 px-2.5 py-1.5 font-body text-[12px] text-[#1F3D2B]"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        disabled={savingPackId === artifact.id}
                                        onClick={() => handleSaveClaimStatus(artifact)}
                                        className="self-end font-label text-[12px] font-semibold text-[#4A551F] underline underline-offset-2 hover:text-[#1F3D2B] disabled:opacity-60 py-1"
                                    >
                                        {savingPackId === artifact.id ? 'Menyimpan...' : 'Simpan Status & Kas Cair'}
                                    </button>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-1 font-mono text-[11.5px] text-[#355240]">
                                    {artifact.ticketNo && <p>No. Tiket: {artifact.ticketNo}</p>}
                                    {(artifact.recoveredAmountIdr ?? 0) > 0 && (
                                        <p className="text-[#15473E] font-semibold">
                                            Cair: {formatRp(artifact.recoveredAmountIdr ?? 0)}
                                        </p>
                                    )}
                                    {artifact.claimNote && (
                                        <p className="font-body text-[12px]">{artifact.claimNote}</p>
                                    )}
                                </div>
                            )}
                            <div className="flex items-center justify-between pt-3 border-t border-[#1F3D2B]/12 gap-2">
                                <span
                                    className="font-mono text-[11.5px] font-medium text-[#15473E] truncate"
                                    title={artifact.fullHash}
                                >
                                    {artifact.status}
                                </span>
                                <a
                                    href={artifact.downloadUrl}
                                    className={
                                        artifact.primaryAction
                                            ? 'credix-btn-solid px-4 h-[38px] text-[13px] shrink-0'
                                            : 'credix-btn px-4 h-[38px] text-[13px] shrink-0'
                                    }
                                >
                                    Unduh Berkas
                                </a>
                            </div>
                        </article>
                    ))
                )}
            </section>

            {/* Real Multi-User Team & Role Management */}
            <section
                aria-label="Manajemen anggota tim toko"
                className="credix-card rounded-[24px] p-6 flex flex-col gap-5"
            >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                    <div>
                        <span className="font-label text-[12px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            Akses Staf &amp; Akuntan
                        </span>
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B] mt-0.5">
                            Anggota Tim &amp; Pembagian Wewenang
                        </h2>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            Staf masuk dengan email dan kata sandi masing-masing ke ruang kerja toko yang sama sesuai
                            batasan wewenang server.
                        </p>
                    </div>
                    <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                        {teamMembers.length} akun staf terdaftar
                    </span>
                </div>

                {canManageTeam ? (
                    <form
                        onSubmit={handleCreateTeamMember}
                        className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
                    >
                        <div className="lg:col-span-3 flex flex-col gap-1">
                            <label htmlFor="team-name" className="font-label text-[12px] text-[#355240]">
                                Nama Staf
                            </label>
                            <input
                                id="team-name"
                                type="text"
                                required
                                placeholder="Siti Rahma"
                                value={teamForm.data.name}
                                onChange={(e) => teamForm.setData('name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-body text-[13px] text-[#1F3D2B]"
                            />
                            <FormError
                                id="team-name-err"
                                message={teamForm.errors.name}
                                errorKey={teamErrorPulse}
                                tone="on-light"
                            />
                        </div>
                        <div className="lg:col-span-3 flex flex-col gap-1">
                            <label htmlFor="team-email" className="font-label text-[12px] text-[#355240]">
                                Email Login Staf
                            </label>
                            <input
                                id="team-email"
                                type="email"
                                required
                                placeholder="gudang@tokoanda.id"
                                value={teamForm.data.email}
                                onChange={(e) => teamForm.setData('email', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-mono text-[12.5px] text-[#1F3D2B]"
                            />
                            <FormError
                                id="team-email-err"
                                message={teamForm.errors.email}
                                errorKey={teamErrorPulse}
                                tone="on-light"
                            />
                        </div>
                        <div className="lg:col-span-2 flex flex-col gap-1">
                            <label htmlFor="team-role" className="font-label text-[12px] text-[#355240]">
                                Peran Wewenang
                            </label>
                            <select
                                id="team-role"
                                value={teamForm.data.role}
                                onChange={(e) => teamForm.setData('role', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-label text-[13px] text-[#1F3D2B]"
                            >
                                <option value="warehouse_admin">Admin Gudang</option>
                                <option value="finance_admin">Admin Keuangan</option>
                                <option value="accountant">Akuntan Eksternal</option>
                            </select>
                        </div>
                        <div className="lg:col-span-2 flex flex-col gap-1">
                            <label htmlFor="team-password" className="font-label text-[12px] text-[#355240]">
                                Kata Sandi Awal
                            </label>
                            <input
                                id="team-password"
                                type="password"
                                autoComplete="new-password"
                                required
                                minLength={8}
                                placeholder="Minimal 8 karakter"
                                value={teamForm.data.password}
                                onChange={(e) => teamForm.setData('password', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[44px] font-mono text-[12.5px] text-[#1F3D2B]"
                            />
                            <FormError
                                id="team-pass-err"
                                message={teamForm.errors.password}
                                errorKey={teamErrorPulse}
                                tone="on-light"
                            />
                        </div>
                        <div className="lg:col-span-2">
                            <button
                                type="submit"
                                disabled={teamForm.processing}
                                className="credix-btn-purple w-full h-[44px] px-4 text-[13px]"
                            >
                                {teamForm.processing ? 'Menambah...' : 'Tambah Staf'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <p className="rounded-[14px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-4 py-3 font-body text-[13px] text-[#355240]">
                        Penambahan dan pencabutan akun anggota tim hanya dapat dilakukan oleh Pemilik Toko utama.
                    </p>
                )}

                {teamMembers.length === 0 ? (
                    <p className="font-body text-[13.5px] text-[#355240]">
                        Belum ada akun staf tambahan. Tambahkan Admin Gudang untuk cek fisik retur dan foto timbangan,
                        Admin Keuangan untuk rekonsiliasi CSV, atau Akuntan Eksternal untuk akses baca laporan pajak.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                    <th className="py-2.5 pr-4">Nama</th>
                                    <th className="py-2.5 pr-4">Email Login</th>
                                    <th className="py-2.5 pr-4">Peran</th>
                                    <th className="py-2.5 pr-4">Terdaftar</th>
                                    {canManageTeam && <th className="py-2.5 text-right">Aksi</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px]">
                                {teamMembers.map((member) => (
                                    <tr key={member.id}>
                                        <td className="py-3 pr-4 font-title font-semibold text-[#1F3D2B]">
                                            {member.name}
                                        </td>
                                        <td className="py-3 pr-4 font-mono text-[12.5px] text-[#355240]">
                                            {member.email}
                                        </td>
                                        <td className="py-3 pr-4">
                                            {canManageTeam ? (
                                                <select
                                                    aria-label={`Ubah peran untuk ${member.name}`}
                                                    value={member.role}
                                                    disabled={updatingMemberId === member.id}
                                                    onChange={(e) => handleChangeMemberRole(member.id, e.target.value)}
                                                    className="rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]"
                                                >
                                                    <option value="warehouse_admin">Admin Gudang</option>
                                                    <option value="finance_admin">Admin Keuangan</option>
                                                    <option value="accountant">Akuntan Eksternal</option>
                                                </select>
                                            ) : (
                                                <span className="font-label text-[12.5px] font-semibold text-[#4A551F]">
                                                    {member.roleLabel}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3 pr-4 font-mono text-[12px] text-[#355240]">
                                            {member.createdAt}
                                        </td>
                                        {canManageTeam && (
                                            <td className="py-3 text-right">
                                                <button
                                                    type="button"
                                                    disabled={updatingMemberId === member.id}
                                                    onClick={() => handleRemoveMember(member.id)}
                                                    className="font-label text-[12px] font-semibold text-[#7A1F1A] underline underline-offset-2 hover:opacity-80 disabled:opacity-50 py-1"
                                                >
                                                    Cabut Akses
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Filter Strip */}
            <div
                className="flex flex-wrap items-center gap-6 border-b border-[#1F3D2B]/12"
                role="tablist"
                aria-label="Filter kategori catatan audit"
            >
                {filterTabs.map((tab) => {
                    const isActive = tab.key === activeFilter;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveFilter(tab.key)}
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

            {/* Append-Only Ledger */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                        Catatan Tindakan Agen &amp; Manusia
                    </h2>
                    <span className="font-body text-[12.5px] font-medium text-[#4A551F]">
                        Tersimpan permanen (append-only SHA-256)
                    </span>
                </div>

                {visibleLogs.length === 0 ? (
                    <p className="py-6 text-center font-body text-[14px] text-[#355240]">
                        Belum ada catatan pada kategori ini.
                    </p>
                ) : (
                    <div
                        tabIndex={0}
                        role="region"
                        aria-label="Tabel catatan audit permanen"
                        className="overflow-x-auto"
                    >
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                    <th className="py-2.5 pr-4">Waktu (UTC)</th>
                                    <th className="py-2.5 pr-4">Pelaku</th>
                                    <th className="py-2.5 pr-4">Rincian Tindakan</th>
                                    <th className="py-2.5 pr-4">Hash SHA-256</th>
                                    <th className="py-2.5 pl-3 pr-2 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                                {visibleLogs.map((row) => (
                                    <tr key={row.id}>
                                        <td className="py-3.5 pr-4 text-[#355240]">{row.time}</td>
                                        <td className="py-3.5 pr-4 font-title font-semibold text-[#1F3D2B]">
                                            {row.actor}
                                        </td>
                                        <td className="py-3.5 pr-4 font-body text-[13.5px] text-[#1F3D2B]">
                                            {row.action}
                                        </td>
                                        <td className="py-3.5 pr-4 text-[#4A551F]" title={row.fullHash}>
                                            {row.hash}
                                        </td>
                                        <td className="py-3.5 pl-3 pr-2 text-right whitespace-nowrap font-body text-[12.5px] font-semibold text-[#15473E]">
                                            {row.status}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </AppShell>
    );
}
