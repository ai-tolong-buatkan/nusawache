import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { PlanTierBadge, StatusBadge, type PlanTierDisplay } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

type FeatureUserRole = 'super_admin' | 'owner' | 'finance_admin' | 'warehouse_admin' | 'accountant';
type OverrideMode = 'inherit' | 'allow' | 'deny';
type AccessFilter = 'all' | 'active' | 'locked' | 'custom';

interface FeatureUserItem {
    id: number;
    name: string;
    email: string;
    role: FeatureUserRole;
    roleLabel: string;
    entityName: string;
    planTier: PlanTierDisplay;
    isSandbox: boolean;
    isActive: boolean;
    rolePermissionIds: number[];
    allowedPermissionIds: number[];
    deniedPermissionIds: number[];
    effectivePermissionIds: number[];
    effectiveCount: number;
    overrideCount: number;
}

interface FeaturePermissionItem {
    id: number;
    name: string;
    groupName: string;
    description: string;
    minTier: PlanTierDisplay;
}

interface SuperAdminFeaturesProps {
    users: FeatureUserItem[];
    permissions: FeaturePermissionItem[];
    rbacSeeded: boolean;
}

const PROTECTED_SUPER_ADMIN_PERMISSIONS = new Set(['platform.admin', 'platform.rbac.manage', 'platform.users.manage']);

const PERMISSION_META: Record<string, { label: string; icon: string }> = {
    'platform.admin': { label: 'Konsol Super Admin', icon: 'admin_panel_settings' },
    'platform.maintenance': { label: 'Mode Maintenance 503', icon: 'construction' },
    'platform.users.manage': { label: 'Kelola Akun & Sesi', icon: 'manage_accounts' },
    'platform.rbac.manage': { label: 'Matriks Hak Akses', icon: 'key' },
    'platform.sandbox.seed': { label: 'Reset Dataset Sandbox', icon: 'science' },
    'sales.ingest': { label: 'Impor Mutasi & HPP', icon: 'upload_file' },
    'vault.upload': { label: 'Brankas Bukti Foto', icon: 'photo_camera' },
    'agent.run': { label: 'Cek Toko Otomatis', icon: 'fact_check' },
    'gate.approve_low': { label: 'Gerbang A: Banding Klaim', icon: 'gavel' },
    'tax.export': { label: 'Jejak Audit & PDF Banding', icon: 'history_edu' },
    'gate.approve_b': { label: 'Gerbang B: Harga & COD', icon: 'sell' },
    'ops.manage': { label: 'Biaya Luar, Promo & Aturan', icon: 'tune' },
    'ocr.scan': { label: 'Scan OCR Resi & Nota', icon: 'document_scanner' },
    'cod.screen': { label: 'Skrining COD WhatsApp', icon: 'local_shipping' },
    'team.manage': { label: 'Manajemen Anggota Tim', icon: 'group_add' },
    'gate.approve_c': { label: 'Gerbang C: Kunci Pajak PMK 37', icon: 'account_balance' },
    'tax.coretax': { label: 'e-Bupot & Ekspor Coretax DJP', icon: 'download' },
    'market.price': { label: 'Cek Harga Pasar Kompetitor', icon: 'travel_explore' },
    'alerts.dispatch': { label: 'Peringatan SLA Telegram/Email', icon: 'notifications_active' },
};

const TIER_RANK: Record<PlanTierDisplay, number> = {
    free: 0,
    plus: 1,
    pro: 2,
    internal: 3,
};

function tierShortLabel(tier: PlanTierDisplay): string {
    if (tier === 'internal') {
        return 'Internal';
    }
    if (tier === 'pro') {
        return 'Pro';
    }
    if (tier === 'plus') {
        return 'Plus';
    }
    return 'Free';
}

export default function SuperAdminFeatures({ users, permissions, rbacSeeded }: SuperAdminFeaturesProps) {
    const defaultUser = users.find((u) => u.role === 'owner') ?? users[0] ?? null;

    const [selectedUserId, setSelectedUserId] = useState<number | null>(defaultUser?.id ?? null);
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [groupFilter, setGroupFilter] = useState<string>('all');
    const [accessFilter, setAccessFilter] = useState<AccessFilter>('all');
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [updatingPlan, setUpdatingPlan] = useState(false);
    const [seeding, setSeeding] = useState(false);
    const [infoPerm, setInfoPerm] = useState<FeaturePermissionItem | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return;
        }
        const param = new URLSearchParams(window.location.search).get('user');
        if (!param) {
            return;
        }
        const numericId = Number(param);
        if (Number.isFinite(numericId) && users.some((u) => u.id === numericId)) {
            setSelectedUserId(numericId);
        }
    }, [users]);

    const normalizedSearch = searchQuery.trim().toLowerCase();
    const filteredUsers = users.filter((u) => {
        if (roleFilter !== 'all' && u.role !== roleFilter) {
            return false;
        }
        if (!normalizedSearch) {
            return true;
        }
        return (
            u.name.toLowerCase().includes(normalizedSearch) ||
            u.email.toLowerCase().includes(normalizedSearch) ||
            u.entityName.toLowerCase().includes(normalizedSearch)
        );
    });

    const selectedUser = users.find((u) => u.id === selectedUserId) ?? filteredUsers[0] ?? users[0] ?? null;

    const userVisiblePermissions = permissions.filter((perm) => {
        if (!selectedUser) {
            return false;
        }
        if (perm.name.startsWith('platform.') && selectedUser.role !== 'super_admin') {
            return false;
        }
        if (groupFilter !== 'all' && perm.groupName !== groupFilter) {
            return false;
        }
        const isEffective = selectedUser.effectivePermissionIds.includes(perm.id);
        const hasOverride =
            selectedUser.allowedPermissionIds.includes(perm.id) || selectedUser.deniedPermissionIds.includes(perm.id);
        if (accessFilter === 'active') {
            return isEffective;
        }
        if (accessFilter === 'locked') {
            return !isEffective;
        }
        if (accessFilter === 'custom') {
            return hasOverride;
        }
        return true;
    });

    const availableGroups = Array.from(
        new Set(
            permissions
                .filter(
                    (perm) =>
                        !selectedUser || selectedUser.role === 'super_admin' || !perm.name.startsWith('platform.'),
                )
                .map((perm) => perm.groupName),
        ),
    );

    const handleSetOverride = (permissionId: number, mode: OverrideMode) => {
        if (!selectedUser) {
            return;
        }
        const key = `${selectedUser.id}:${permissionId}`;
        setBusyKey(key);
        router.post(
            '/admin/features/user',
            {
                user_id: selectedUser.id,
                permission_id: permissionId,
                mode,
            },
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    const handleResetUser = () => {
        if (!selectedUser) {
            return;
        }
        setBusyKey(`reset:${selectedUser.id}`);
        router.post(
            `/admin/features/user/${selectedUser.id}/reset`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            },
        );
    };

    const handleChangePlan = (nextPlan: string) => {
        if (!selectedUser || selectedUser.role === 'super_admin') {
            return;
        }
        setUpdatingPlan(true);
        router.patch(
            `/admin/users/${selectedUser.id}/plan`,
            { plan_tier: nextPlan },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingPlan(false),
            },
        );
    };

    const handleSeedRbac = () => {
        setSeeding(true);
        router.post(
            '/admin/rbac/seed',
            {},
            {
                preserveScroll: true,
                onFinish: () => setSeeding(false),
            },
        );
    };

    const columns: DataTableColumn<FeaturePermissionItem>[] = [
        {
            key: 'feature',
            header: 'Fitur & Izin Spatie',
            render: (perm) => {
                const meta = PERMISSION_META[perm.name] ?? { label: perm.name, icon: 'key' };
                return (
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/12 text-[#4A551F] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                {meta.icon}
                            </span>
                        </div>
                        <div className="min-w-0">
                            <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{meta.label}</p>
                            <p className="font-mono text-[11px] text-[#355240]">{perm.name}</p>
                        </div>
                        <button
                            type="button"
                            aria-label={`Info fitur ${perm.name}`}
                            onClick={() => setInfoPerm(perm)}
                            className="w-7 h-7 rounded-full border border-[#1F3D2B]/12 bg-[#FAF8F3] inline-flex items-center justify-center text-[#355240] hover:bg-[#E8DCC4] shrink-0"
                        >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                info
                            </span>
                        </button>
                    </div>
                );
            },
        },
        {
            key: 'tier',
            header: 'Paket Minimal',
            render: (perm) => <PlanTierBadge tier={perm.minTier} />,
        },
        {
            key: 'status',
            header: 'Status di User',
            render: (perm) => {
                if (!selectedUser) {
                    return null;
                }
                const allowedDirect = selectedUser.allowedPermissionIds.includes(perm.id);
                const deniedDirect = selectedUser.deniedPermissionIds.includes(perm.id);
                const inRole = selectedUser.rolePermissionIds.includes(perm.id);
                const meetsTier = TIER_RANK[selectedUser.planTier] >= TIER_RANK[perm.minTier];

                if (allowedDirect) {
                    return (
                        <StatusBadge tone="ok" icon="verified">
                            Aktif (Khusus)
                        </StatusBadge>
                    );
                }
                if (deniedDirect) {
                    return (
                        <StatusBadge tone="danger" icon="block">
                            Dinonaktifkan Admin
                        </StatusBadge>
                    );
                }
                if (!inRole) {
                    return (
                        <StatusBadge tone="neutral" icon="person_off">
                            Tidak di Peran
                        </StatusBadge>
                    );
                }
                if (meetsTier) {
                    return (
                        <StatusBadge tone="ok" icon="check_circle">
                            Aktif
                        </StatusBadge>
                    );
                }
                return (
                    <StatusBadge tone="warn" icon="lock">
                        Nonaktif (Butuh {tierShortLabel(perm.minTier)})
                    </StatusBadge>
                );
            },
        },
        {
            key: 'control',
            header: 'Atur Akses User',
            align: 'right',
            render: (perm) => {
                if (!selectedUser) {
                    return null;
                }
                const currentMode: OverrideMode = selectedUser.allowedPermissionIds.includes(perm.id)
                    ? 'allow'
                    : selectedUser.deniedPermissionIds.includes(perm.id)
                      ? 'deny'
                      : 'inherit';
                const rowBusy = busyKey === `${selectedUser.id}:${perm.id}`;
                const lockedCore =
                    selectedUser.role === 'super_admin' && PROTECTED_SUPER_ADMIN_PERMISSIONS.has(perm.name);

                return (
                    <div
                        role="group"
                        aria-label={`Kontrol akses ${perm.name} untuk ${selectedUser.name}`}
                        className="inline-flex rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 p-0.5 gap-0.5"
                    >
                        <button
                            type="button"
                            disabled={rowBusy || currentMode === 'inherit'}
                            aria-pressed={currentMode === 'inherit'}
                            onClick={() => handleSetOverride(perm.id, 'inherit')}
                            className={
                                currentMode === 'inherit'
                                    ? 'rounded-full bg-[#1F3D2B] text-[#FAF8F3] px-2.5 min-h-[30px] font-label text-[11.5px] font-semibold'
                                    : 'rounded-full px-2.5 min-h-[30px] font-label text-[11.5px] text-[#355240] hover:bg-[#E8DCC4]/60 disabled:opacity-50'
                            }
                        >
                            Ikut Paket
                        </button>
                        <button
                            type="button"
                            disabled={rowBusy || currentMode === 'allow'}
                            aria-pressed={currentMode === 'allow'}
                            onClick={() => handleSetOverride(perm.id, 'allow')}
                            className={
                                currentMode === 'allow'
                                    ? 'rounded-full bg-[#15473E] text-[#FAF8F3] px-2.5 min-h-[30px] font-label text-[11.5px] font-semibold'
                                    : 'rounded-full px-2.5 min-h-[30px] font-label text-[11.5px] text-[#15473E] hover:bg-[#E1F0ED] disabled:opacity-50'
                            }
                        >
                            Aktifkan
                        </button>
                        <button
                            type="button"
                            disabled={rowBusy || lockedCore || currentMode === 'deny'}
                            aria-pressed={currentMode === 'deny'}
                            title={
                                lockedCore
                                    ? 'Izin inti Super Admin tidak dapat dinonaktifkan'
                                    : 'Nonaktifkan fitur ini khusus untuk user ini'
                            }
                            onClick={() => handleSetOverride(perm.id, 'deny')}
                            className={
                                currentMode === 'deny'
                                    ? 'rounded-full bg-[#7A1F1A] text-[#FAF8F3] px-2.5 min-h-[30px] font-label text-[11.5px] font-semibold'
                                    : 'rounded-full px-2.5 min-h-[30px] font-label text-[11.5px] text-[#7A1F1A] hover:bg-[#F7E4E2] disabled:opacity-45'
                            }
                        >
                            Nonaktifkan
                        </button>
                    </div>
                );
            },
        },
    ];

    return (
        <AppShell activeNav="admin-features" breadcrumb="Atur Fitur User">
            <SuperAdminSubnav active="features" />

            <PageHeader
                icon="tune"
                title="Atur Fitur"
                accent="Per Pengguna"
                subtitle="Sesuaikan fitur Spatie (model_has_permissions) yang dapat diakses atau dinonaktifkan per akun user."
                badge={
                    <StatusBadge tone="accent" icon="group">
                        {users.length} akun
                    </StatusBadge>
                }
            />

            {!rbacSeeded ? (
                <section className="credix-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
                    <span className="material-symbols-outlined text-[32px] text-[#4A551F]" aria-hidden="true">
                        key_off
                    </span>
                    <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                        Katalog izin Spatie belum disemai di database
                    </p>
                    <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedRbac}
                        className="credix-btn-solid h-[40px] px-5 text-[13px]"
                    >
                        {seeding ? 'Menyemai...' : 'Inisialisasi RBAC Spatie'}
                    </button>
                </section>
            ) : (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Left Column: User Picker */}
                    <aside className="lg:col-span-4 credix-card rounded-[24px] p-4 sm:p-5 flex flex-col gap-3.5">
                        <div className="flex items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex items-center gap-2">
                                <span
                                    className="material-symbols-outlined text-[19px] text-[#4A551F]"
                                    aria-hidden="true"
                                >
                                    manage_accounts
                                </span>
                                <h2 className="font-title text-[15.5px] font-semibold text-[#1F3D2B]">
                                    Pilih Akun User
                                </h2>
                            </div>
                            <span className="font-mono text-[11.5px] text-[#355240]">{filteredUsers.length}</span>
                        </div>

                        <search>
                            <label htmlFor="feature-user-search" className="sr-only">
                                Cari akun pengguna
                            </label>
                            <input
                                id="feature-user-search"
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari nama, email, usaha..."
                                className="w-full rounded-full border border-[#1F3D2B]/18 bg-[#FAF8F3] px-3.5 py-2 font-body text-[13px] text-[#1F3D2B]"
                            />
                        </search>

                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter peran user">
                            {[
                                { key: 'all', label: 'Semua' },
                                { key: 'owner', label: 'Owner' },
                                { key: 'finance_admin', label: 'Keuangan' },
                                { key: 'warehouse_admin', label: 'Gudang' },
                                { key: 'accountant', label: 'Akuntan' },
                            ].map((item) => {
                                const active = roleFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setRoleFilter(item.key)}
                                        className={
                                            active
                                                ? 'rounded-full bg-[#1F3D2B] px-3 py-1 font-label text-[11.5px] font-semibold text-[#FAF8F3]'
                                                : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3 py-1 font-label text-[11.5px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                        }
                                    >
                                        {item.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-0.5">
                            {filteredUsers.length === 0 ? (
                                <p className="py-6 text-center font-body text-[13px] text-[#355240]">
                                    Tidak ada akun cocok.
                                </p>
                            ) : (
                                filteredUsers.map((account) => {
                                    const active = selectedUser?.id === account.id;
                                    return (
                                        <button
                                            key={account.id}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setSelectedUserId(account.id)}
                                            className={
                                                active
                                                    ? 'w-full text-left rounded-[16px] bg-[#1F3D2B] text-[#FAF8F3] p-3.5 flex flex-col gap-2 transition-colors'
                                                    : 'w-full text-left rounded-[16px] bg-[#FAF8F3] border border-[#1F3D2B]/12 text-[#1F3D2B] hover:border-[#4A551F]/50 p-3.5 flex flex-col gap-2 transition-colors'
                                            }
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p
                                                        className={`font-title text-[13.5px] font-semibold truncate ${
                                                            active ? 'text-[#FAF8F3]' : 'text-[#1F3D2B]'
                                                        }`}
                                                    >
                                                        {account.name}
                                                    </p>
                                                    <p
                                                        className={`font-mono text-[11px] truncate ${
                                                            active ? 'text-[#E8DCC4]/85' : 'text-[#355240]'
                                                        }`}
                                                    >
                                                        {account.email}
                                                    </p>
                                                </div>
                                                <PlanTierBadge tier={account.planTier} />
                                            </div>

                                            <div className="flex items-center justify-between gap-2 text-[11px]">
                                                <span
                                                    className={`truncate ${
                                                        active ? 'text-[#C2D275]' : 'text-[#4A551F]'
                                                    } font-label font-semibold`}
                                                >
                                                    {account.roleLabel}
                                                </span>
                                                <span className="font-mono shrink-0 tabular-nums">
                                                    {account.effectiveCount} aktif
                                                    {account.overrideCount > 0
                                                        ? ` · ${account.overrideCount} ubah`
                                                        : ''}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </aside>

                    {/* Right Column: Feature Access Control Table for Selected User */}
                    <div className="lg:col-span-8 credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                        {selectedUser ? (
                            <>
                                <div className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-4 flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">
                                                {selectedUser.name}
                                            </h2>
                                            <PlanTierBadge tier={selectedUser.planTier} />
                                            {selectedUser.isSandbox && <StatusBadge tone="accent">Sandbox</StatusBadge>}
                                        </div>
                                        <p className="font-body text-[12.5px] text-[#355240] mt-0.5">
                                            {selectedUser.roleLabel} · {selectedUser.entityName}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {selectedUser.role !== 'super_admin' && (
                                            <div className="flex items-center gap-1.5">
                                                <label
                                                    htmlFor="feature-user-plan"
                                                    className="font-label text-[11.5px] text-[#355240]"
                                                >
                                                    Paket:
                                                </label>
                                                <select
                                                    id="feature-user-plan"
                                                    disabled={updatingPlan}
                                                    value={selectedUser.planTier}
                                                    onChange={(e) => handleChangePlan(e.target.value)}
                                                    className="rounded-full bg-white border border-[#1F3D2B]/18 px-3 py-1.5 font-label text-[12px] font-semibold text-[#1F3D2B] disabled:opacity-50"
                                                >
                                                    <option value="free">Free</option>
                                                    <option value="plus">Plus</option>
                                                    <option value="pro">Pro</option>
                                                </select>
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            disabled={
                                                selectedUser.overrideCount === 0 ||
                                                busyKey === `reset:${selectedUser.id}`
                                            }
                                            onClick={handleResetUser}
                                            className="credix-btn h-[36px] px-3.5 text-[12px] disabled:opacity-45"
                                        >
                                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                                restart_alt
                                            </span>
                                            <span>Reset Default ({selectedUser.overrideCount})</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Filters */}
                                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1F3D2B]/12 pb-3">
                                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter grup fitur">
                                        <button
                                            type="button"
                                            aria-pressed={groupFilter === 'all'}
                                            onClick={() => setGroupFilter('all')}
                                            className={
                                                groupFilter === 'all'
                                                    ? 'rounded-full bg-[#1F3D2B] px-3 py-1 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                                    : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3 py-1 font-label text-[12px] text-[#355240]'
                                            }
                                        >
                                            Semua Grup
                                        </button>
                                        {availableGroups.map((group) => (
                                            <button
                                                key={group}
                                                type="button"
                                                aria-pressed={groupFilter === group}
                                                onClick={() => setGroupFilter(group)}
                                                className={
                                                    groupFilter === group
                                                        ? 'rounded-full bg-[#1F3D2B] px-3 py-1 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                                        : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3 py-1 font-label text-[12px] text-[#355240]'
                                                }
                                            >
                                                {group}
                                            </button>
                                        ))}
                                    </div>

                                    <select
                                        aria-label="Filter status akses fitur"
                                        value={accessFilter}
                                        onChange={(e) => setAccessFilter(e.target.value as AccessFilter)}
                                        className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 py-1.5 font-label text-[12px] text-[#1F3D2B]"
                                    >
                                        <option value="all">Semua Status</option>
                                        <option value="active">Aktif</option>
                                        <option value="locked">Nonaktif / Terkunci</option>
                                        <option value="custom">Penyesuaian Admin ({selectedUser.overrideCount})</option>
                                    </select>
                                </div>

                                <DataTable
                                    caption={`Daftar fitur Spatie untuk ${selectedUser.name}`}
                                    columns={columns}
                                    rows={userVisiblePermissions}
                                    rowKey={(perm) => perm.id}
                                    pageSize={15}
                                    itemLabel="fitur"
                                    emptyIcon="tune"
                                    emptyTitle="Tidak ada fitur cocok dengan filter"
                                />
                            </>
                        ) : (
                            <p className="py-10 text-center font-body text-[14px] text-[#355240]">
                                Pilih akun pengguna di sebelah kiri untuk mengatur hak akses fiturnya.
                            </p>
                        )}
                    </div>
                </section>
            )}

            <Modal
                open={Boolean(infoPerm)}
                onClose={() => setInfoPerm(null)}
                icon={infoPerm ? (PERMISSION_META[infoPerm.name]?.icon ?? 'key') : 'key'}
                title={infoPerm ? (PERMISSION_META[infoPerm.name]?.label ?? infoPerm.name) : ''}
                subtitle={infoPerm ? `${infoPerm.name} · ${infoPerm.groupName}` : undefined}
                size="sm"
            >
                {infoPerm && (
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <span className="font-label text-[12px] text-[#355240]">Paket Minimal Default</span>
                            <PlanTierBadge tier={infoPerm.minTier} />
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">Deskripsi Fitur</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{infoPerm.description}</p>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
