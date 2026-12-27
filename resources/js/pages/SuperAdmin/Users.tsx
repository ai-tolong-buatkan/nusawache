import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell, type SharedPageProps } from '../../layouts/AppShell';

interface UsersSummary {
    total: number;
    active: number;
    suspended: number;
    locked: number;
    production: number;
    sandbox: number;
}

interface PlatformUserRow {
    id: number;
    name: string;
    email: string;
    role: 'super_admin' | 'owner' | 'finance_admin' | 'warehouse_admin' | 'accountant';
    roleLabel: string;
    entityName: string;
    npwp16: string;
    taxStatus: string;
    isSandbox: boolean;
    isActive: boolean;
    suspendedReason?: string | null;
    isLocked: boolean;
    failedLoginAttempts: number;
    lastLoginAt?: string | null;
    lastLoginIp?: string | null;
    assignedRbacRoles: string[];
    storeCount: number;
    orderCount: number;
}

interface SuperAdminUsersProps {
    summary: UsersSummary;
    users: PlatformUserRow[];
}

type UserFilter = 'all' | 'production' | 'sandbox' | 'flagged';

const ROLE_CHOICES = [
    { value: 'super_admin', label: 'Super Admin · Pemilik Website' },
    { value: 'owner', label: 'Owner · CEO UMKM' },
    { value: 'finance_admin', label: 'Staf Keuangan' },
    { value: 'warehouse_admin', label: 'Staf Gudang' },
    { value: 'accountant', label: 'Akuntan Pajak' },
] as const;

export default function SuperAdminUsers({ summary, users }: SuperAdminUsersProps) {
    const page = usePage<SharedPageProps>();
    const currentUserId = page.props.auth?.user?.id ?? null;

    const [filter, setFilter] = useState<UserFilter>('all');
    const [search, setSearch] = useState('');
    const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);

    const handleUserRoleUpdate = (userId: number, nextRole: string) => {
        setUpdatingUserId(userId);
        router.patch(
            `/admin/users/${userId}/role`,
            { role: nextRole },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingUserId(null),
            },
        );
    };

    const handleToggleUserStatus = (account: PlatformUserRow) => {
        setUpdatingUserId(account.id);
        router.post(
            `/admin/users/${account.id}/status`,
            {
                is_active: !account.isActive,
                reason: account.isActive ? 'Dinonaktifkan oleh Super Admin melalui menu Kelola Akun.' : undefined,
            },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingUserId(null),
            },
        );
    };

    const handleUnlockUser = (userId: number) => {
        setUpdatingUserId(userId);
        router.post(
            `/admin/users/${userId}/unlock`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setUpdatingUserId(null),
            },
        );
    };

    const query = search.trim().toLowerCase();
    const filteredUsers = users.filter((account) => {
        if (filter === 'production' && account.isSandbox) return false;
        if (filter === 'sandbox' && !account.isSandbox) return false;
        if (filter === 'flagged' && account.isActive && !account.isLocked) return false;

        if (!query) return true;
        return (
            account.name.toLowerCase().includes(query) ||
            account.email.toLowerCase().includes(query) ||
            account.entityName.toLowerCase().includes(query)
        );
    });

    return (
        <AppShell activeNav="admin-users" breadcrumb="Kelola Akun & Keamanan">
            <SuperAdminSubnav active="users" />

            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="font-display text-[26px] font-semibold text-[#1F3D2B]">
                            Manajemen Akun &amp; Keamanan Sesi
                        </h1>
                        <p className="mt-1 font-body text-[14px] text-[#1F3D2B]/75 max-w-[680px]">
                            Atur penugasan peran akun, nonaktifkan akun mencurigakan, atau buka kunci lockout akibat
                            gagal login 5 kali. Sesi akun yang dinonaktifkan otomatis dihentikan oleh middleware.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2 font-mono text-[12px]">
                        <span className="optical-well rounded-full px-3 py-1">Total: {summary.total}</span>
                        <span className="tag-healthy rounded-full px-3 py-1">Aktif: {summary.active}</span>
                        <span className="tag-urgent rounded-full px-3 py-1">Nonaktif: {summary.suspended}</span>
                        <span className="tag-warning rounded-full px-3 py-1">Terkunci: {summary.locked}</span>
                    </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                        {(
                            [
                                { key: 'all', label: `Semua (${summary.total})` },
                                { key: 'production', label: `Produksi (${summary.production})` },
                                { key: 'sandbox', label: `Sandbox (${summary.sandbox})` },
                                {
                                    key: 'flagged',
                                    label: `Nonaktif / Terkunci (${summary.suspended + summary.locked})`,
                                },
                            ] as const
                        ).map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => setFilter(item.key)}
                                className={
                                    filter === item.key
                                        ? 'rounded-full bg-[#ACBD5E] px-3.5 py-1.5 font-label text-[12.5px] font-semibold text-[#1F3D2B]'
                                        : 'rounded-full optical-well px-3.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]/75 hover:text-[#1F3D2B]'
                                }
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <input
                        type="search"
                        aria-label="Cari nama, email, atau entitas"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Cari nama, email, atau usaha..."
                        className="w-full sm:w-64 rounded-full border border-[#1F3D2B]/18 bg-white/80 px-4 py-1.5 font-body text-[13.5px] text-[#1F3D2B]"
                    />
                </div>
            </section>

            {/* Users Table */}
            <section className="credix-card rounded-[24px] p-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[12px] uppercase tracking-[0.04em] text-[#1F3D2B]/65">
                                <th className="py-2.5 pr-4">Pengguna &amp; Telemetri</th>
                                <th className="py-2.5 pr-4">Entitas</th>
                                <th className="py-2.5 pr-4">Status Keamanan</th>
                                <th className="py-2.5 pr-4">Peran RBAC</th>
                                <th className="py-2.5">Aksi Keamanan</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1F3D2B]/8 font-body text-[13.5px]">
                            {filteredUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-8 text-center text-[#1F3D2B]/65">
                                        Tidak ada akun yang cocok dengan filter saat ini.
                                    </td>
                                </tr>
                            ) : (
                                filteredUsers.map((account) => {
                                    const isSelf = account.id === currentUserId;
                                    const busy = updatingUserId === account.id;
                                    return (
                                        <tr key={account.id}>
                                            <td className="py-3 pr-4">
                                                <div className="font-semibold text-[#1F3D2B]">{account.name}</div>
                                                <div className="font-mono text-[12px] text-[#1F3D2B]/75">
                                                    {account.email}
                                                </div>
                                                <div className="font-mono text-[11px] text-[#1F3D2B]/60">
                                                    Login: {account.lastLoginAt ?? 'Belum pernah'} · IP:{' '}
                                                    {account.lastLoginIp ?? '-'}
                                                </div>
                                            </td>
                                            <td className="py-3 pr-4">
                                                <div className="text-[#1F3D2B]">{account.entityName}</div>
                                                <div className="font-mono text-[11.5px] text-[#1F3D2B]/65">
                                                    {account.isSandbox ? 'Judge Sandbox' : 'Akun Produksi'} ·{' '}
                                                    {account.storeCount} toko / {account.orderCount} order
                                                </div>
                                            </td>
                                            <td className="py-3 pr-4">
                                                <div className="flex flex-wrap gap-1.5">
                                                    <span
                                                        className={
                                                            account.isActive
                                                                ? 'tag-healthy rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold'
                                                                : 'tag-urgent rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold'
                                                        }
                                                    >
                                                        {account.isActive ? 'Aktif' : 'Dinonaktifkan'}
                                                    </span>
                                                    {account.isLocked && (
                                                        <span className="tag-warning rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                                                            Terkunci ({account.failedLoginAttempts}x gagal)
                                                        </span>
                                                    )}
                                                </div>
                                                {account.suspendedReason && !account.isActive && (
                                                    <div className="mt-1 font-body text-[11.5px] text-[#8E2A23]">
                                                        {account.suspendedReason}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 pr-4">
                                                <select
                                                    aria-label={`Ubah peran untuk ${account.name}`}
                                                    disabled={busy}
                                                    value={account.role}
                                                    onChange={(event) =>
                                                        handleUserRoleUpdate(account.id, event.target.value)
                                                    }
                                                    className="optical-well rounded-full px-3 py-1.5 font-label text-[12.5px] text-[#1F3D2B] disabled:opacity-60"
                                                >
                                                    {ROLE_CHOICES.map((choice) => (
                                                        <option key={choice.value} value={choice.value}>
                                                            {choice.label}
                                                        </option>
                                                    ))}
                                                </select>
                                                {account.assignedRbacRoles.length > 0 && (
                                                    <div className="mt-1 font-mono text-[10.5px] text-[#4A551F]">
                                                        Spatie: {account.assignedRbacRoles.join(', ')}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3">
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={busy || (isSelf && account.isActive)}
                                                        onClick={() => handleToggleUserStatus(account)}
                                                        className="optical-well rounded-full px-3 py-1 font-label text-[12px] font-semibold text-[#1F3D2B] hover:opacity-85 disabled:opacity-45"
                                                    >
                                                        {account.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                                    </button>
                                                    {(account.isLocked || account.failedLoginAttempts > 0) && (
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={() => handleUnlockUser(account.id)}
                                                            className="tag-warning rounded-full px-3 py-1 font-label text-[12px] font-semibold hover:opacity-85 disabled:opacity-45"
                                                        >
                                                            Buka Kunci
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </AppShell>
    );
}
