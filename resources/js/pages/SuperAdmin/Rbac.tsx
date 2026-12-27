import { router } from '@inertiajs/react';
import { useState } from 'react';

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
}

interface RbacMatrix {
    roles: RbacRoleItem[];
    permissions: RbacPermissionItem[];
    modelRoleAssignmentsCount: number;
}

const PROTECTED_SUPER_ADMIN_PERMISSIONS = new Set(['platform.admin', 'platform.rbac.manage', 'platform.users.manage']);

export default function SuperAdminRbac({ rbacMatrix }: { rbacMatrix: RbacMatrix }) {
    const [selectedGroup, setSelectedGroup] = useState<string>('all');
    const [seedingRbac, setSeedingRbac] = useState(false);
    const [updatingPermissionKey, setUpdatingPermissionKey] = useState<string | null>(null);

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

    return (
        <AppShell activeNav="admin-rbac" breadcrumb="Atur Hak Akses (RBAC)">
            <SuperAdminSubnav active="rbac" />

            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="font-display text-[26px] font-semibold text-[#1F3D2B]">
                            Atur Hak Akses Role &times; Permission
                        </h1>
                        <p className="mt-1 font-body text-[14px] text-[#1F3D2B]/75 max-w-[680px]">
                            Fondasi tabel <code>roles</code>, <code>permissions</code>,{' '}
                            <code>role_has_permissions</code>, dan <code>model_has_roles</code> (
                            {rbacMatrix.modelRoleAssignmentsCount} penugasan aktif) yang divalidasi langsung oleh
                            middleware <code>require_permission</code>.
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={seedingRbac}
                        onClick={handleSeedRbac}
                        className="optical-well rounded-full px-4 py-2 font-label text-[13px] font-semibold text-[#1F3D2B] hover:opacity-85 disabled:opacity-60"
                    >
                        {seedingRbac ? 'Menyinkronkan...' : 'Sinkronkan Seeder RBAC'}
                    </button>
                </div>

                {/* Role Cards Overview */}
                {rbacMatrix.roles.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {rbacMatrix.roles.map((role) => (
                            <div key={role.id} className="optical-well rounded-2xl p-3.5 flex flex-col gap-1">
                                <span className="font-mono text-[12px] font-semibold text-[#4A551F]">{role.name}</span>
                                <span className="font-label text-[13.5px] font-semibold text-[#1F3D2B]">
                                    {role.displayName}
                                </span>
                                <span className="font-mono text-[11.5px] text-[#1F3D2B]/70">
                                    {role.permissionIds.length} izin aktif
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Permission Matrix */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                {rbacMatrix.roles.length === 0 ? (
                    <div className="optical-well rounded-2xl p-6 text-center flex flex-col items-center gap-3">
                        <p className="font-body text-[14px] text-[#1F3D2B]/80">
                            Tabel <code>roles</code> dan <code>permissions</code> belum disemai pada database ini.
                        </p>
                        <button
                            type="button"
                            disabled={seedingRbac}
                            onClick={handleSeedRbac}
                            className="credix-btn-solid"
                        >
                            {seedingRbac ? 'Menyemai...' : 'Inisialisasi Tabel RBAC Spatie'}
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                onClick={() => setSelectedGroup('all')}
                                className={
                                    selectedGroup === 'all'
                                        ? 'rounded-full bg-[#ACBD5E] px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]'
                                        : 'rounded-full optical-well px-3.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]/75 hover:text-[#1F3D2B]'
                                }
                            >
                                Semua Grup ({rbacMatrix.permissions.length})
                            </button>
                            {groups.map((group) => (
                                <button
                                    key={group}
                                    type="button"
                                    onClick={() => setSelectedGroup(group)}
                                    className={
                                        selectedGroup === group
                                            ? 'rounded-full bg-[#ACBD5E] px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]'
                                            : 'rounded-full optical-well px-3.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]/75 hover:text-[#1F3D2B]'
                                    }
                                >
                                    {group}
                                </button>
                            ))}
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/12 font-label text-[12px] uppercase tracking-[0.04em] text-[#1F3D2B]/65">
                                        <th className="py-2.5 pr-4">Permission</th>
                                        <th className="py-2.5 pr-4">Grup</th>
                                        {rbacMatrix.roles.map((role) => (
                                            <th key={role.id} className="py-2.5 px-3 text-center">
                                                <span className="block text-[#1F3D2B]">{role.name}</span>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1F3D2B]/8 font-body text-[13px]">
                                    {visiblePermissions.map((perm) => (
                                        <tr key={perm.id}>
                                            <td className="py-2.5 pr-4">
                                                <span className="font-mono text-[12.5px] font-semibold text-[#1F3D2B]">
                                                    {perm.name}
                                                </span>
                                                <span className="block text-[12px] text-[#1F3D2B]/70">
                                                    {perm.description}
                                                </span>
                                            </td>
                                            <td className="py-2.5 pr-4 font-mono text-[11.5px] text-[#4A551F]">
                                                {perm.groupName}
                                            </td>
                                            {rbacMatrix.roles.map((role) => {
                                                const granted = role.permissionIds.includes(perm.id);
                                                const lockedCore =
                                                    role.name === 'super_admin' &&
                                                    PROTECTED_SUPER_ADMIN_PERMISSIONS.has(perm.name);
                                                const busy = updatingPermissionKey === `${role.id}:${perm.id}`;
                                                return (
                                                    <td key={role.id} className="py-2.5 px-3 text-center">
                                                        <input
                                                            type="checkbox"
                                                            aria-label={`${role.name} - ${perm.name}`}
                                                            checked={granted}
                                                            disabled={busy || lockedCore}
                                                            title={
                                                                lockedCore
                                                                    ? 'Izin inti platform Super Admin tidak dapat dicabut'
                                                                    : `${granted ? 'Cabut' : 'Berikan'} ${perm.name} untuk ${role.name}`
                                                            }
                                                            onChange={() =>
                                                                handleTogglePermission(role.id, perm.id, granted)
                                                            }
                                                            className="w-4 h-4 accent-[#1F3D2B] disabled:opacity-50"
                                                        />
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>
        </AppShell>
    );
}
