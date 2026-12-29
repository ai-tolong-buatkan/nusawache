import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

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

const ROLE_SHORT_LABELS: Record<string, { labelKey: string; icon: string }> = {
    super_admin: { labelKey: 'adminUi.roleSuperAdminShort', icon: 'admin_panel_settings' },
    owner: { labelKey: 'adminUi.roleOwnerShort', icon: 'storefront' },
    finance_admin: { labelKey: 'adminUi.roleFinanceShort', icon: 'payments' },
    warehouse_admin: { labelKey: 'adminUi.roleWarehouseShort', icon: 'inventory_2' },
    accountant: { labelKey: 'adminUi.roleAccountantShort', icon: 'policy' },
};

const PERMISSION_META: Record<string, { labelKey: string; icon: string; tier: PlanTierDisplay }> = {
    'platform.admin': { labelKey: 'adminUi.permPlatformAdmin', icon: 'admin_panel_settings', tier: 'internal' },
    'platform.maintenance': { labelKey: 'adminUi.permPlatformMaint', icon: 'construction', tier: 'internal' },
    'platform.users.manage': { labelKey: 'adminUi.permPlatformUsers', icon: 'manage_accounts', tier: 'internal' },
    'platform.rbac.manage': { labelKey: 'adminUi.permPlatformRbac', icon: 'key', tier: 'internal' },
    'platform.sandbox.seed': { labelKey: 'adminUi.permPlatformSeed', icon: 'science', tier: 'internal' },
    'sales.ingest': { labelKey: 'adminUi.permSalesIngest', icon: 'upload_file', tier: 'free' },
    'vault.upload': { labelKey: 'adminUi.permVaultUpload', icon: 'photo_camera', tier: 'free' },
    'agent.run': { labelKey: 'adminUi.permAgentRun', icon: 'fact_check', tier: 'free' },
    'gate.approve_low': { labelKey: 'adminUi.permGateA', icon: 'gavel', tier: 'free' },
    'tax.export': { labelKey: 'adminUi.permTaxExport', icon: 'history_edu', tier: 'free' },
    'gate.approve_b': { labelKey: 'adminUi.permGateB', icon: 'sell', tier: 'plus' },
    'ops.manage': { labelKey: 'adminUi.permOpsManage', icon: 'tune', tier: 'plus' },
    'ocr.scan': { labelKey: 'adminUi.permOcrScan', icon: 'document_scanner', tier: 'plus' },
    'cod.screen': { labelKey: 'adminUi.permCodScreen', icon: 'local_shipping', tier: 'plus' },
    'team.manage': { labelKey: 'adminUi.permTeamManage', icon: 'group_add', tier: 'plus' },
    'gate.approve_c': { labelKey: 'adminUi.permGateC', icon: 'account_balance', tier: 'pro' },
    'tax.coretax': { labelKey: 'adminUi.permTaxCoretax', icon: 'download', tier: 'pro' },
    'market.price': { labelKey: 'adminUi.permMarketPrice', icon: 'travel_explore', tier: 'pro' },
    'alerts.dispatch': { labelKey: 'adminUi.permAlerts', icon: 'notifications_active', tier: 'pro' },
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
    const { t } = useTranslation();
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
            header: t('adminUi.rbacColPerm'),
            render: (perm) => {
                const meta = PERMISSION_META[perm.name];
                const label = meta ? t(meta.labelKey) : perm.name;
                return (
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/12 text-[#4A551F] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                {meta?.icon ?? 'key'}
                            </span>
                        </div>
                        <div className="min-w-0">
                            <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{label}</p>
                            <p className="font-mono text-[11px] text-[#355240]">{perm.name}</p>
                        </div>
                        <button
                            type="button"
                            aria-label={t('adminUi.permDetailAria', { name: perm.name })}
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
            header: t('landing.pricingEyebrow'),
            render: (perm) => {
                const tier = tierOfPermission(perm);
                if (tier === 'internal' || perm.name.startsWith('platform.')) {
                    return <PlanTierBadge tier="internal" />;
                }
                return (
                    <div className="inline-flex items-center gap-2">
                        <PlanTierBadge tier={tier} />
                        <select
                            aria-label={t('adminUi.minTierAria', { name: perm.name })}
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
            header: ROLE_SHORT_LABELS[role.name] ? t(ROLE_SHORT_LABELS[role.name].labelKey) : role.name,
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
                                ? t('adminUi.corePermLocked')
                                : granted
                                  ? t('adminUi.revokePerm', { perm: perm.name, role: role.name })
                                  : t('adminUi.grantPerm', { perm: perm.name, role: role.name })
                        }
                        onChange={() => handleTogglePermission(role.id, perm.id, granted)}
                        className="w-4 h-4 accent-[#1F3D2B] disabled:opacity-50"
                    />
                );
            },
        })),
    ];

    return (
        <AppShell activeNav="admin-rbac" breadcrumb={t('adminUi.tabRbac')}>
            <SuperAdminSubnav active="rbac" />

            <PageHeader
                icon="key"
                title={t('adminUi.rbacTitle')}
                accent={t('adminUi.rbacAccent')}
                subtitle={t('adminUi.rbacSubtitle')}
                badge={
                    <StatusBadge tone="accent" icon="verified_user">
                        {t('adminUi.assignmentsBadge', { count: rbacMatrix.modelRoleAssignmentsCount })}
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
                            <span>{seedingRbac ? t('adminUi.syncing') : t('adminUi.syncDefaults')}</span>
                        </button>
                    </div>
                }
            />

            {/* Compact 5-Role Summary Strip */}
            {rbacMatrix.roles.length > 0 && (
                <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {rbacMatrix.roles.map((role) => {
                        const meta = ROLE_SHORT_LABELS[role.name];
                        const roleTier = computeRoleTier(role, rbacMatrix.permissions);
                        return (
                            <div
                                key={role.id}
                                className="rounded-[18px] bg-white border border-[#1F3D2B]/12 px-4 py-3 flex flex-col gap-2"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-[10px] bg-[#E8DCC4] text-[#1F3D2B] inline-flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                            {meta?.icon ?? 'badge'}
                                        </span>
                                    </div>
                                    <span className="font-title text-[13.5px] font-semibold text-[#1F3D2B] truncate">
                                        {meta ? t(meta.labelKey) : role.displayName}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <PlanTierBadge tier={roleTier} />
                                    <span className="font-mono text-[11.5px] font-semibold text-[#355240] tabular-nums">
                                        {t('adminUi.permsCount', { count: role.permissionIds.length })}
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
                            {t('adminUi.rbacNotSeeded')}
                        </p>
                        <button
                            type="button"
                            disabled={seedingRbac}
                            onClick={handleSeedRbac}
                            className="credix-btn-solid h-[40px] px-5 text-[13px]"
                        >
                            {seedingRbac ? t('adminUi.seeding') : t('adminUi.initRbacBtn')}
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                            <div
                                className="flex flex-wrap gap-1.5"
                                role="group"
                                aria-label={t('adminUi.permGroupAria')}
                            >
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
                                    <span>{t('adminUi.allCount', { count: rbacMatrix.permissions.length })}</span>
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
                            caption={t('adminUi.rbacCaption')}
                            columns={columns}
                            rows={visiblePermissions}
                            rowKey={(perm) => perm.id}
                            pageSize={20}
                            itemLabel={t('adminUi.permItemLabel')}
                        />
                    </>
                )}
            </section>

            {/* Permission Info Modal */}
            <Modal
                open={Boolean(selectedPerm)}
                onClose={() => setSelectedPerm(null)}
                icon={selectedPerm ? (PERMISSION_META[selectedPerm.name]?.icon ?? 'key') : 'key'}
                title={
                    selectedPerm
                        ? PERMISSION_META[selectedPerm.name]
                            ? t(PERMISSION_META[selectedPerm.name].labelKey)
                            : selectedPerm.name
                        : ''
                }
                subtitle={selectedPerm ? `${selectedPerm.name} · ${selectedPerm.groupName}` : undefined}
                size="sm"
            >
                {selectedPerm && (
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <span className="font-label text-[12px] text-[#355240]">
                                {t('adminUi.tierMappingLabel')}
                            </span>
                            <PlanTierBadge tier={tierOfPermission(selectedPerm)} />
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">
                                {t('adminUi.permDescLabel')}
                            </p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">{selectedPerm.description}</p>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
