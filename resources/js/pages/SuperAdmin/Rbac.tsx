import { Link, router } from '@inertiajs/react';
import { useState } from 'react';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { PlanTierBadge, StatusBadge, type PlanTierDisplay } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell } from '../../layouts/AppShell';

interface RbacRoleItem {
    id: number;
    name: string;
    guardName: string;
    displayName: string;
    description: string;
    permissionIds: number[];
}

interface RbacPermissionItem {
    id: number;
    name: string;
    guardName: string;
    groupName: string;
    description: string;
    minTier?: PlanTierDisplay;
}

interface RbacMatrix {
    roles: RbacRoleItem[];
    permissions: RbacPermissionItem[];
    modelRoleAssignmentsCount: number;
}

const PROTECTED_SUPER_ADMIN_PERMISSIONS = new Set(['platform.admin', 'platform.rbac.manage', 'platform.users.manage']);

const ROLE_SHORT_LABELS: Record<string, { label: string; icon: string }> = {
    super_admin: { label: 'Super Admin', icon: 'admin_panel_settings' },
    owner: { label: 'Pemilik', icon: 'storefront' },
    finance_admin: { label: 'Keuangan', icon: 'payments' },
    warehouse_admin: { label: 'Gudang', icon: 'inventory_2' },
    accountant: { label: 'Akuntan', icon: 'policy' },
};

const PERMISSION_META: Record<string, { label: string; icon: string; tier: PlanTierDisplay }> = {
    'platform.admin': { label: 'Konsol Super Admin', icon: 'admin_panel_settings', tier: 'internal' },
    'platform.maintenance': { label: 'Mode Maintenance 503', icon: 'construction', tier: 'internal' },
    'platform.users.manage': { label: 'Kelola Akun & Sesi', icon: 'manage_accounts', tier: 'internal' },
    'platform.rbac.manage': { label: 'Matriks Hak Akses', icon: 'key', tier: 'internal' },
    'platform.sandbox.seed': { label: 'Reset Dataset Sandbox', icon: 'science', tier: 'internal' },
    'sales.ingest': { label: 'Impor Mutasi & HPP', icon: 'upload_file', tier: 'free' },
    'vault.upload': { label: 'Brankas Bukti Foto', icon: 'photo_camera', tier: 'free' },
    'agent.run': { label: 'Cek Toko Otomatis', icon: 'fact_check', tier: 'free' },
    'gate.approve_low': { label: 'Gerbang A: Banding Klaim', icon: 'gavel', tier: 'free' },
    'tax.export': { label: 'Jejak Audit & PDF Banding', icon: 'history_edu', tier: 'free' },
    'gate.approve_b': { label: 'Gerbang B: Harga & COD', icon: 'sell', tier: 'plus' },
    'ops.manage': { label: 'Biaya Luar, Promo & Aturan', icon: 'tune', tier: 'plus' },
    'ocr.scan': { label: 'Scan OCR Resi & Nota', icon: 'document_scanner', tier: 'plus' },
    'cod.screen': { label: 'Skrining COD WhatsApp', icon: 'local_shipping', tier: 'plus' },
    'team.manage': { label: 'Manajemen Anggota Tim', icon: 'group_add', tier: 'plus' },
    'gate.approve_c': { label: 'Gerbang C: Kunci Pajak PMK 37', icon: 'account_balance', tier: 'pro' },
    'tax.coretax': { label: 'e-Bupot & Ekspor Coretax DJP', icon: 'download', tier: 'pro' },
    'market.price': { label: 'Cek Harga Pasar Kompetitor', icon: 'travel_explore', tier: 'pro' },
    'alerts.dispatch': { label: 'Peringatan SLA Telegram/Email', icon: 'notifications_active', tier: 'pro' },
};

function computeRoleTier(role: RbacRoleItem, permissions: RbacPermissionItem[]): PlanTierDisplay {
    const grantedNames = permissions.filter((perm) => role.permissionIds.includes(perm.id)).map((perm) => perm.name);
    if (role.name === 'super_admin' || grantedNames.some((name) => name.startsWith('platform.'))) {
        return 'internal';
    }
    if (grantedNames.includes('gate.approve_c')) {
        return 'pro';
    }
    if (grantedNames.includes('gate.approve_b') || grantedNames.includes('ops.manage')) {
        return 'plus';
    }
    return 'free';
}

function tierOfPermission(perm: RbacPermissionItem): PlanTierDisplay {
    if (perm.minTier) {
        return perm.minTier;
    }
    return PERMISSION_META[perm.name]?.tier ?? 'free';
}

export default function SuperAdminRbac({ rbacMatrix }: { rbacMatrix: RbacMatrix }) {
    const [selectedGroup, setSelectedGroup] = useState<string>('all');
    const [seedingRbac, setSeedingRbac] = useState(false);
    const [updatingPermissionKey, setUpdatingPermissionKey] = useState<string | null>(null);
    const [updatingTierId, setUpdatingTierId] = useState<number | null>(null);
    const [selectedPerm, setSelectedPerm] = useState<RbacPermissionItem | null>(null);

    const groups = Array.from(new Set(rbacMatrix.permissions.map((perm) => perm.groupName)));
    const visiblePermissions =
        selectedGroup === 'all'
            ? rbacMatrix.permissions
            : rbacMatrix.permissions.filter((perm) => perm.groupName === selectedGroup);

    const handleTogglePermission = (roleId: number, permissionId: number, currentlyGranted: boolean) => {
        const key = `${roleId}:${permissionId}`;
        setUpdatingPermissionKey(key);
        router.post(
            '/admin/rbac/permissions',
            {
                role_id: roleId,
                permission_id: permissionId,
                granted: !currentlyGranted,
            },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingPermissionKey(null),
            },
        );
    };

    const handleChangePermissionTier = (permissionId: number, nextTier: string) => {
        setUpdatingTierId(permissionId);
        router.patch(
            `/admin/rbac/permissions/${permissionId}/tier`,
            { min_tier: nextTier },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingTierId(null),
            },
        );
    };

    const handleSeedRbac = () => {
        setSeedingRbac(true);
        router.post(
            '/admin/rbac/seed',
            {},
            {
                preserveScroll: true,
                onFinish: () => setSeedingRbac(false),
            },
        );
    };

    const columns: DataTableColumn<RbacPermissionItem>[] = [
        {
            key: 'perm',
            header: 'Fitur & Izin',
            render: (perm) => {
                const meta = PERMISSION_META[perm.name] ?? {
                    label: perm.name,
                    icon: 'key',
                    tier: 'free' as PlanTierDisplay,
                };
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
                            aria-label={`Detail izin ${perm.name}`}
                            onClick={() => setSelectedPerm(perm)}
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
            header: 'Paket SaaS',
            render: (perm) => {
                const tier = tierOfPermission(perm);
                if (tier === 'internal' || perm.name.startsWith('platform.')) {
                    return <PlanTierBadge tier="internal" />;
                }
                return (
                    <div className="inline-flex items-center gap-2">
                        <PlanTierBadge tier={tier} />
                        <select
                            aria-label={`Paket SaaS minimum untuk ${perm.name}`}
                            value={tier}
                            disabled={updatingTierId === perm.id}
                            onChange={(e) => handleChangePermissionTier(perm.id, e.target.value)}
                            className="rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 py-1 font-label text-[11.5px] font-semibold text-[#1F3D2B] disabled:opacity-50"
                        >
                            <option value="free">Free</option>
                            <option value="plus">Plus</option>
                            <option value="pro">Pro</option>
                        </select>
                    </div>
                );
            },
        },
        ...rbacMatrix.roles.map((role): DataTableColumn<RbacPermissionItem> => ({
            key: `role-${role.id}`,
            header: ROLE_SHORT_LABELS[role.name]?.label ?? role.name,
            align: 'center',
            render: (perm) => {
                const granted = role.permissionIds.includes(perm.id);
                const lockedCore = role.name === 'super_admin' && PROTECTED_SUPER_ADMIN_PERMISSIONS.has(perm.name);
                const busy = updatingPermissionKey === `${role.id}:${perm.id}`;
                return (
                    <input
                        type="checkbox"
                        aria-label={`${role.name} - ${perm.name}`}
                        checked={granted}
                        disabled={busy || lockedCore}
                        title={
                            lockedCore
                                ? 'Izin inti Super Admin tidak dapat dicabut'
                                : `${granted ? 'Cabut' : 'Berikan'} ${perm.name} untuk ${role.name}`
                        }
                        onChange={() => handleTogglePermission(role.id, perm.id, granted)}
                        className="w-4 h-4 accent-[#1F3D2B] disabled:opacity-50"
                    />
                );
            },
        })),
    ];

    return (
        <AppShell activeNav="admin-rbac" breadcrumb="Hak Akses & SaaS">
            <SuperAdminSubnav active="rbac" />

            <PageHeader
                icon="key"
                title="Hak Akses"
                accent="& Paket SaaS"
                subtitle="Atur izin Spatie per role dan pemetaan paket Free, Plus, dan Pro."
                badge={
                    <StatusBadge tone="accent" icon="verified_user">
                        {rbacMatrix.modelRoleAssignmentsCount} penugasan
                    </StatusBadge>
                }
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Link href="/admin/features" className="credix-btn-purple h-[40px] px-4 text-[12.5px]">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                tune
                            </span>
                            <span>Atur Fitur Per User</span>
                        </Link>
                        <button
                            type="button"
                            disabled={seedingRbac}
                            onClick={handleSeedRbac}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                sync
                            </span>
                            <span>{seedingRbac ? 'Menyinkronkan...' : 'Sinkronkan Default'}</span>
                        </button>
                    </div>
                }
            />

            {/* Compact 5-Role Summary Strip */}
            {rbacMatrix.roles.length > 0 && (
                <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {rbacMatrix.roles.map((role) => {
                        const meta = ROLE_SHORT_LABELS[role.name] ?? { label: role.displayName, icon: 'badge' };
                        const roleTier = computeRoleTier(role, rbacMatrix.permissions);
                        return (
                            <div
                                key={role.id}
                                className="rounded-[18px] bg-white border border-[#1F3D2B]/12 px-4 py-3 flex flex-col gap-2"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-[10px] bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            {meta.icon}
                                        </span>
                                    </div>
                                    <span className="font-title text-[13.5px] font-semibold text-[#1F3D2B] truncate">
                                        {meta.label}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <PlanTierBadge tier={roleTier} />
                                    <span className="font-mono text-[11.5px] font-semibold text-[#355240] tabular-nums">
                                        {role.permissionIds.length} izin
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </section>
            )}

            {/* Permission Matrix */}
            <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                {rbacMatrix.roles.length === 0 ? (
                    <div className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/12 p-8 text-center flex flex-col items-center gap-3">
                        <span className="material-symbols-outlined text-[32px] text-[#4A551F]" aria-hidden="true">
                            key_off
                        </span>
                        <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                            Matriks RBAC Spatie belum disemai
                        </p>
                        <button
                            type="button"
                            disabled={seedingRbac}
                            onClick={handleSeedRbac}
                            className="credix-btn-solid h-[40px] px-5 text-[13px]"
                        >
                            {seedingRbac ? 'Menyemai...' : 'Inisialisasi RBAC Spatie'}
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter grup izin">
                                <button
                                    type="button"
                                    aria-pressed={selectedGroup === 'all'}
                                    onClick={() => setSelectedGroup('all')}
                                    className={
                                        selectedGroup === 'all'
                                            ? 'inline-flex items-center gap-1.5 rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                            : 'inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                    }
                                >
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                        apps
                                    </span>
                                    <span>Semua ({rbacMatrix.permissions.length})</span>
                                </button>
                                {groups.map((group) => {
                                    const active = selectedGroup === group;
                                    return (
                                        <button
                                            key={group}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setSelectedGroup(group)}
                                            className={
                                                active
                                                    ? 'rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                                    : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                            }
                                        >
                                            {group}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="flex items-center gap-1.5">
                                <PlanTierBadge tier="free" />
                                <PlanTierBadge tier="plus" />
                                <PlanTierBadge tier="pro" />
                            </div>
                        </div>

                        <DataTable
                            caption="Matriks hak akses Spatie role dan permission"
                            columns={columns}
                            rows={visiblePermissions}
                            rowKey={(perm) => perm.id}
                            pageSize={20}
                            itemLabel="izin"
                        />
                    </>
                )}
            </section>

            {/* Permission Info Modal */}
            <Modal
                open={Boolean(selectedPerm)}
                onClose={() => setSelectedPerm(null)}
                icon={selectedPerm ? (PERMISSION_META[selectedPerm.name]?.icon ?? 'key') : 'key'}
                title={selectedPerm ? (PERMISSION_META[selectedPerm.name]?.label ?? selectedPerm.name) : ''}
                subtitle={selectedPerm ? `${selectedPerm.name} · ${selectedPerm.groupName}` : undefined}
                size="sm"
            >
                {selectedPerm && (
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <span className="font-label text-[12px] text-[#355240]">Pemetaan Paket SaaS</span>
                            <PlanTierBadge tier={tierOfPermission(selectedPerm)} />
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">Deskripsi Izin</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedPerm.description}</p>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
