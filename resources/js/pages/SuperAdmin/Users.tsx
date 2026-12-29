import { router, useForm, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { ActionMenu, type ActionMenuItem } from '../../components/ActionMenu';
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FormError } from '../../components/FormError';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { PlanTierBadge, StatusBadge, type PlanTierDisplay } from '../../components/StatusBadge';
import { SuperAdminSubnav } from '../../components/SuperAdminSubnav';
import { AppShell, type SaasPlanTier, type SharedPageProps } from '../../layouts/AppShell';

interface UsersSummary {
    total: number;
    active: number;
    suspended: number;
    locked: number;
    production: number;
    sandbox: number;
    free?: number;
    plus?: number;
    pro?: number;
    internal?: number;
}

type AccountRole = 'super_admin' | 'owner' | 'finance_admin' | 'warehouse_admin' | 'accountant';

interface PlatformUserRow {
    id: number;
    name: string;
    email: string;
    role: AccountRole;
    roleLabel: string;
    planTier?: PlanTierDisplay;
    accessTier?: PlanTierDisplay;
    permissionsCount?: number;
    permissions?: string[];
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
type TierFilter = 'all' | PlanTierDisplay;

const ROLE_CHOICES: { value: AccountRole; label: string }[] = [
    { value: 'owner', label: 'Owner · CEO UMKM' },
    { value: 'finance_admin', label: 'Staf Keuangan' },
    { value: 'warehouse_admin', label: 'Staf Gudang' },
    { value: 'accountant', label: 'Akuntan Pajak' },
    { value: 'super_admin', label: 'Super Admin' },
];

const SAAS_PLAN_CHOICES: { value: SaasPlanTier; label: string }[] = [
    { value: 'free', label: 'Free · Paket Dasar' },
    { value: 'plus', label: 'Plus · Paket Menengah' },
    { value: 'pro', label: 'Pro · Paket Lengkap' },
];

const TAX_STATUS_CHOICES = [
    { value: 'under_500m', label: 'UMKM Bebas PPh 22 (< Rp 500 Juta)' },
    { value: 'pkp_over_500m', label: 'Wajib PPh 22 0,5% (> Rp 500 Juta)' },
] as const;

function defaultSaasPlanForRole(_role: AccountRole): SaasPlanTier {
    return 'free';
}

function fallbackTierForRole(role: AccountRole): PlanTierDisplay {
    if (role === 'super_admin') {
        return 'internal';
    }
    if (role === 'owner') {
        return 'pro';
    }
    if (role === 'finance_admin') {
        return 'plus';
    }
    return 'free';
}

function tierOf(account: PlatformUserRow): PlanTierDisplay {
    if (account.role === 'super_admin') {
        return 'internal';
    }
    return account.planTier ?? account.accessTier ?? fallbackTierForRole(account.role);
}

export default function SuperAdminUsers({ summary, users }: SuperAdminUsersProps) {
    const page = usePage<SharedPageProps>();
    const currentUserId = page.props.auth?.user?.id ?? null;

    const [filter, setFilter] = useState<UserFilter>('all');
    const [tierFilter, setTierFilter] = useState<TierFilter>('all');
    const [search, setSearch] = useState('');
    const [tablePage, setTablePage] = useState(1);
    const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);

    // CRUD & Security Modal states
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<PlatformUserRow | null>(null);
    const [resettingPasswordUser, setResettingPasswordUser] = useState<PlatformUserRow | null>(null);
    const [showResetPassword, setShowResetPassword] = useState(false);
    const [copiedResetPassword, setCopiedResetPassword] = useState(false);
    const [selectedUser, setSelectedUser] = useState<PlatformUserRow | null>(null);
    const [suspendingUser, setSuspendingUser] = useState<PlatformUserRow | null>(null);
    const [deletingUser, setDeletingUser] = useState<PlatformUserRow | null>(null);
    const [suspendReason, setSuspendReason] = useState('Dinonaktifkan oleh Super Admin melalui menu Kelola Akun.');
    const [formPulse, setFormPulse] = useState(0);

    const createForm = useForm({
        name: '',
        email: '',
        password: '',
        role: 'owner' as AccountRole,
        plan_tier: 'free' as SaasPlanTier,
        entity_name: '',
        npwp16: '',
        tax_status: 'under_500m',
        is_active: true,
    });

    const editForm = useForm({
        name: '',
        email: '',
        password: '',
        role: 'owner' as AccountRole,
        plan_tier: 'free' as SaasPlanTier,
        entity_name: '',
        npwp16: '',
        tax_status: 'under_500m',
        is_active: true,
    });

    const resetPasswordForm = useForm({
        password: '',
        password_confirmation: '',
        unlock_account: true,
    });

    const openCreateModal = () => {
        createForm.clearErrors();
        createForm.reset();
        setCreateModalOpen(true);
    };

    const openEditModal = (account: PlatformUserRow) => {
        const currentTier = tierOf(account);
        const saasPlan: SaasPlanTier =
            currentTier === 'free' || currentTier === 'plus' || currentTier === 'pro'
                ? currentTier
                : defaultSaasPlanForRole(account.role);

        editForm.clearErrors();
        editForm.setData({
            name: account.name,
            email: account.email,
            password: '',
            role: account.role,
            plan_tier: saasPlan,
            entity_name: account.entityName,
            npwp16: account.npwp16,
            tax_status: account.taxStatus === 'pkp_over_500m' ? 'pkp_over_500m' : 'under_500m',
            is_active: account.isActive,
        });
        setEditingUser(account);
    };

    const openResetPasswordModal = (account: PlatformUserRow) => {
        resetPasswordForm.clearErrors();
        resetPasswordForm.reset();
        setShowResetPassword(false);
        setCopiedResetPassword(false);
        setResettingPasswordUser(account);
    };

    const generateTempPassword = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
        const array = new Uint32Array(10);
        window.crypto.getRandomValues(array);
        let core = '';
        for (let i = 0; i < array.length; i += 1) {
            core += chars[array[i] % chars.length];
        }
        const generated = `Nw#${core}9`;
        resetPasswordForm.setData((prev) => ({
            ...prev,
            password: generated,
            password_confirmation: generated,
        }));
        setShowResetPassword(true);
        setCopiedResetPassword(false);
    };

    const copyGeneratedPassword = async () => {
        if (!resetPasswordForm.data.password) {
            return;
        }
        try {
            await navigator.clipboard.writeText(resetPasswordForm.data.password);
            setCopiedResetPassword(true);
            window.setTimeout(() => setCopiedResetPassword(false), 2000);
        } catch {
            setCopiedResetPassword(false);
        }
    };

    const handleResetPasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!resettingPasswordUser) {
            return;
        }
        resetPasswordForm.patch(`/admin/users/${resettingPasswordUser.id}/password`, {
            preserveScroll: true,
            onError: () => setFormPulse((n) => n + 1),
            onSuccess: () => {
                resetPasswordForm.reset();
                setResettingPasswordUser(null);
            },
        });
    };

    const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        createForm.post('/admin/users', {
            preserveScroll: true,
            onError: () => setFormPulse((n) => n + 1),
            onSuccess: () => {
                createForm.reset();
                setCreateModalOpen(false);
            },
        });
    };

    const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editingUser) {
            return;
        }
        editForm.patch(`/admin/users/${editingUser.id}`, {
            preserveScroll: true,
            onError: () => setFormPulse((n) => n + 1),
            onSuccess: () => setEditingUser(null),
        });
    };

    const handleDeleteConfirm = () => {
        if (!deletingUser) {
            return;
        }
        setUpdatingUserId(deletingUser.id);
        router.delete(`/admin/users/${deletingUser.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setUpdatingUserId(null);
                setDeletingUser(null);
            },
        });
    };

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

    const handleUserPlanUpdate = (userId: number, nextPlan: string) => {
        setUpdatingUserId(userId);
        router.patch(
            `/admin/users/${userId}/plan`,
            { plan_tier: nextPlan },
            {
                preserveScroll: true,
                onFinish: () => setUpdatingUserId(null),
            },
        );
    };

    const handleActivateUser = (account: PlatformUserRow) => {
        setUpdatingUserId(account.id);
        router.post(
            `/admin/users/${account.id}/status`,
            { is_active: true },
            {
                preserveScroll: true,
                onFinish: () => {
                    setUpdatingUserId(null);
                    setSelectedUser(null);
                },
            },
        );
    };

    const handleConfirmSuspend = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!suspendingUser) {
            return;
        }
        setUpdatingUserId(suspendingUser.id);
        router.post(
            `/admin/users/${suspendingUser.id}/status`,
            {
                is_active: false,
                reason: suspendReason,
            },
            {
                preserveScroll: true,
                onFinish: () => {
                    setUpdatingUserId(null);
                    setSuspendingUser(null);
                    setSelectedUser(null);
                },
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
                onFinish: () => {
                    setUpdatingUserId(null);
                    setSelectedUser(null);
                },
            },
        );
    };

    const query = search.trim().toLowerCase();
    const filteredUsers = users.filter((account) => {
        if (filter === 'production' && account.isSandbox) return false;
        if (filter === 'sandbox' && !account.isSandbox) return false;
        if (filter === 'flagged' && account.isActive && !account.isLocked) return false;
        if (tierFilter !== 'all' && tierOf(account) !== tierFilter) return false;

        if (!query) return true;
        return (
            account.name.toLowerCase().includes(query) ||
            account.email.toLowerCase().includes(query) ||
            account.entityName.toLowerCase().includes(query)
        );
    });

    const columns: DataTableColumn<PlatformUserRow>[] = [
        {
            key: 'account',
            header: 'Pengguna',
            render: (account) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{account.name}</p>
                    <p className="font-mono text-[12px] text-[#355240]">{account.email}</p>
                </div>
            ),
        },
        {
            key: 'entity',
            header: 'Usaha',
            render: (account) => (
                <div className="flex flex-col items-start gap-1">
                    <span className="font-body text-[13px] text-[#1F3D2B]">{account.entityName}</span>
                    <StatusBadge
                        tone={account.isSandbox ? 'accent' : 'neutral'}
                        icon={account.isSandbox ? 'science' : 'storefront'}
                    >
                        {account.isSandbox ? 'Sandbox' : `${account.storeCount} toko`}
                    </StatusBadge>
                </div>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            render: (account) => (
                <div className="flex flex-wrap gap-1.5">
                    <StatusBadge
                        tone={account.isActive ? 'ok' : 'danger'}
                        icon={account.isActive ? 'check_circle' : 'block'}
                    >
                        {account.isActive ? 'Aktif' : 'Nonaktif'}
                    </StatusBadge>
                    {account.isLocked && (
                        <StatusBadge tone="warn" icon="lock">
                            Terkunci
                        </StatusBadge>
                    )}
                </div>
            ),
        },
        {
            key: 'tier',
            header: 'Paket SaaS',
            render: (account) => {
                const tier = tierOf(account);
                const busy = updatingUserId === account.id;
                if (account.role === 'super_admin' || tier === 'internal') {
                    return (
                        <div className="flex flex-col items-start gap-1">
                            <PlanTierBadge tier="internal" />
                            {typeof account.permissionsCount === 'number' && (
                                <span className="font-mono text-[11px] text-[#355240] tabular-nums">
                                    {account.permissionsCount} izin aktif
                                </span>
                            )}
                        </div>
                    );
                }

                return (
                    <div className="flex flex-col items-start gap-1">
                        <div className="inline-flex items-center gap-1.5">
                            <PlanTierBadge tier={tier} />
                            <select
                                aria-label={`Ubah paket SaaS untuk ${account.name}`}
                                disabled={busy}
                                value={tier}
                                onChange={(event) => handleUserPlanUpdate(account.id, event.target.value)}
                                className="rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 min-h-[32px] font-label text-[12px] text-[#1F3D2B] disabled:opacity-60"
                            >
                                <option value="free">Free</option>
                                <option value="plus">Plus</option>
                                <option value="pro">Pro</option>
                            </select>
                        </div>
                        {typeof account.permissionsCount === 'number' && (
                            <span className="font-mono text-[11px] text-[#355240] tabular-nums">
                                {account.permissionsCount} izin aktif
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'role',
            header: 'Peran',
            render: (account) => {
                const isSelf = account.id === currentUserId;
                const busy = updatingUserId === account.id;
                return (
                    <select
                        aria-label={`Ubah peran untuk ${account.name}`}
                        disabled={busy || isSelf}
                        value={account.role}
                        onChange={(event) => handleUserRoleUpdate(account.id, event.target.value)}
                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[38px] font-label text-[12.5px] text-[#1F3D2B] disabled:opacity-60"
                    >
                        {ROLE_CHOICES.map((choice) => (
                            <option key={choice.value} value={choice.value}>
                                {choice.label}
                            </option>
                        ))}
                    </select>
                );
            },
        },
        {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (account) => {
                const isSelf = account.id === currentUserId;
                const busy = updatingUserId === account.id;

                const menuItems: ActionMenuItem[] = [
                    {
                        key: 'detail',
                        label: 'Lihat Detail',
                        icon: 'visibility',
                        onSelect: () => setSelectedUser(account),
                    },
                    {
                        key: 'features',
                        label: 'Atur Fitur User',
                        icon: 'tune',
                        onSelect: () => router.visit(`/admin/features?user=${account.id}`),
                    },
                    {
                        key: 'edit',
                        label: 'Edit Akun',
                        icon: 'edit',
                        onSelect: () => openEditModal(account),
                    },
                    {
                        key: 'reset-password',
                        label: 'Reset Password',
                        icon: 'lock_reset',
                        onSelect: () => openResetPasswordModal(account),
                    },
                ];

                if (account.isLocked || account.failedLoginAttempts > 0) {
                    menuItems.push({
                        key: 'unlock',
                        label: 'Buka Kunci Login',
                        icon: 'lock_open',
                        tone: 'warn',
                        disabled: busy,
                        onSelect: () => handleUnlockUser(account.id),
                    });
                }

                if (account.isActive) {
                    menuItems.push({
                        key: 'suspend',
                        label: 'Nonaktifkan Akun',
                        icon: 'person_off',
                        tone: 'warn',
                        disabled: busy || isSelf,
                        onSelect: () => {
                            setSuspendReason(
                                account.suspendedReason ?? 'Dinonaktifkan oleh Super Admin melalui menu Kelola Akun.',
                            );
                            setSuspendingUser(account);
                        },
                    });
                } else {
                    menuItems.push({
                        key: 'activate',
                        label: 'Aktifkan Kembali',
                        icon: 'check_circle',
                        disabled: busy,
                        onSelect: () => handleActivateUser(account),
                    });
                }

                menuItems.push({
                    key: 'delete',
                    label: 'Hapus Akun',
                    icon: 'delete',
                    tone: 'danger',
                    separatorBefore: true,
                    disabled: busy || isSelf,
                    onSelect: () => setDeletingUser(account),
                });

                return <ActionMenu label={`Aksi akun ${account.name}`} items={menuItems} />;
            },
        },
    ];

    const createDisplayedTier: PlanTierDisplay =
        createForm.data.role === 'super_admin' ? 'internal' : createForm.data.plan_tier;
    const editDisplayedTier: PlanTierDisplay =
        editForm.data.role === 'super_admin' ? 'internal' : editForm.data.plan_tier;

    return (
        <AppShell activeNav="admin-users" breadcrumb="Kelola Akun">
            <SuperAdminSubnav active="users" />

            <PageHeader
                icon="manage_accounts"
                title="Kelola"
                accent="Akun Pengguna"
                subtitle="Tambah, ubah, atur paket SaaS (Free, Plus, Pro), bekukan sesi, atau hapus akun."
                badge={
                    <div className="flex flex-wrap gap-1.5">
                        <StatusBadge tone="ok" icon="check_circle">
                            {summary.active} aktif
                        </StatusBadge>
                        {summary.suspended + summary.locked > 0 && (
                            <StatusBadge tone="danger" icon="gpp_maybe">
                                {summary.suspended + summary.locked} bermasalah
                            </StatusBadge>
                        )}
                    </div>
                }
                actions={
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="credix-btn-purple h-[40px] px-4 text-[12.5px]"
                    >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            person_add
                        </span>
                        <span>Tambah Akun</span>
                    </button>
                }
            />

            <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tipe akun">
                        {(
                            [
                                { key: 'all', icon: 'group', label: `Semua (${summary.total})` },
                                { key: 'production', icon: 'storefront', label: `Produksi (${summary.production})` },
                                { key: 'sandbox', icon: 'science', label: `Sandbox (${summary.sandbox})` },
                                {
                                    key: 'flagged',
                                    icon: 'gpp_maybe',
                                    label: `Bermasalah (${summary.suspended + summary.locked})`,
                                },
                            ] as const
                        ).map((item) => {
                            const active = filter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                        setFilter(item.key);
                                        setTablePage(1);
                                    }}
                                    className={
                                        active
                                            ? 'inline-flex items-center gap-1.5 rounded-full bg-[#1F3D2B] px-3.5 py-1.5 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                            : 'inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3.5 py-1.5 font-label text-[12px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                    }
                                >
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                        {item.icon}
                                    </span>
                                    <span>{item.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <label htmlFor="user-tier-filter" className="sr-only">
                            Filter paket akses
                        </label>
                        <select
                            id="user-tier-filter"
                            value={tierFilter}
                            onChange={(event) => {
                                setTierFilter(event.target.value as TierFilter);
                                setTablePage(1);
                            }}
                            className="rounded-full border border-[#1F3D2B]/18 bg-[#FAF8F3] px-3.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]"
                        >
                            <option value="all">Semua Paket</option>
                            <option value="free">Free ({summary.free ?? 0})</option>
                            <option value="plus">Plus ({summary.plus ?? 0})</option>
                            <option value="pro">Pro ({summary.pro ?? 0})</option>
                            <option value="internal">Internal ({summary.internal ?? 0})</option>
                        </select>

                        <input
                            type="search"
                            aria-label="Cari nama, email, atau entitas"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setTablePage(1);
                            }}
                            placeholder="Cari nama, email, usaha..."
                            className="flex-1 sm:w-56 rounded-full border border-[#1F3D2B]/18 bg-[#FAF8F3] px-4 py-1.5 font-body text-[13px] text-[#1F3D2B]"
                        />
                    </div>
                </div>

                <DataTable
                    caption="Daftar akun pengguna platform"
                    columns={columns}
                    rows={filteredUsers}
                    rowKey={(account) => account.id}
                    page={tablePage}
                    pageSize={8}
                    onPageChange={setTablePage}
                    itemLabel="akun"
                    emptyIcon="manage_accounts"
                    emptyTitle="Tidak ada akun cocok dengan filter"
                />
            </section>

            {/* Modal 1: Create Account */}
            <Modal
                open={createModalOpen}
                onClose={() => setCreateModalOpen(false)}
                icon="person_add"
                title="Tambah Akun Baru"
                subtitle="Buat akun pengguna baru beserta peran Spatie RBAC dan paket SaaS."
                size="md"
            >
                <form onSubmit={handleCreateSubmit} className="flex flex-col gap-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-name" className="font-label text-[12px] text-[#355240]">
                                Nama Lengkap
                            </label>
                            <input
                                id="create-user-name"
                                type="text"
                                required
                                placeholder="Budi Santoso"
                                value={createForm.data.name}
                                onChange={(e) => createForm.setData('name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                            <FormError message={createForm.errors.name} errorKey={formPulse} tone="on-light" />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-email" className="font-label text-[12px] text-[#355240]">
                                Email Login
                            </label>
                            <input
                                id="create-user-email"
                                type="email"
                                required
                                placeholder="owner@tokobudi.id"
                                value={createForm.data.email}
                                onChange={(e) => createForm.setData('email', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                            <FormError message={createForm.errors.email} errorKey={formPulse} tone="on-light" />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-role" className="font-label text-[12px] text-[#355240]">
                                Peran RBAC
                            </label>
                            <select
                                id="create-user-role"
                                value={createForm.data.role}
                                onChange={(e) => {
                                    const nextRole = e.target.value as AccountRole;
                                    createForm.setData((prev) => ({
                                        ...prev,
                                        role: nextRole,
                                        plan_tier:
                                            nextRole === 'super_admin'
                                                ? prev.plan_tier
                                                : defaultSaasPlanForRole(nextRole),
                                    }));
                                }}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                            >
                                {ROLE_CHOICES.map((choice) => (
                                    <option key={choice.value} value={choice.value}>
                                        {choice.label}
                                    </option>
                                ))}
                            </select>
                            <FormError message={createForm.errors.role} errorKey={formPulse} tone="on-light" />
                        </div>

                        <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor="create-user-plan" className="font-label text-[12px] text-[#355240]">
                                    Paket SaaS
                                </label>
                                <PlanTierBadge tier={createDisplayedTier} />
                            </div>
                            {createForm.data.role === 'super_admin' ? (
                                <select
                                    id="create-user-plan"
                                    disabled
                                    value="internal"
                                    className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] opacity-75"
                                >
                                    <option value="internal">Internal · Platform Owner</option>
                                </select>
                            ) : (
                                <select
                                    id="create-user-plan"
                                    value={createForm.data.plan_tier}
                                    onChange={(e) => createForm.setData('plan_tier', e.target.value as SaasPlanTier)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                                >
                                    {SAAS_PLAN_CHOICES.map((choice) => (
                                        <option key={choice.value} value={choice.value}>
                                            {choice.label}
                                        </option>
                                    ))}
                                </select>
                            )}
                            <FormError message={createForm.errors.plan_tier} errorKey={formPulse} tone="on-light" />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-password" className="font-label text-[12px] text-[#355240]">
                                Kata Sandi Awal
                            </label>
                            <input
                                id="create-user-password"
                                type="password"
                                autoComplete="new-password"
                                required
                                minLength={8}
                                placeholder="Minimal 8 karakter"
                                value={createForm.data.password}
                                onChange={(e) => createForm.setData('password', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                            <FormError message={createForm.errors.password} errorKey={formPulse} tone="on-light" />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-entity" className="font-label text-[12px] text-[#355240]">
                                Nama Usaha / Entitas
                            </label>
                            <input
                                id="create-user-entity"
                                type="text"
                                placeholder="Toko Berkah Nusantara"
                                value={createForm.data.entity_name}
                                onChange={(e) => createForm.setData('entity_name', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-npwp" className="font-label text-[12px] text-[#355240]">
                                NPWP 16 Digit (Opsional)
                            </label>
                            <input
                                id="create-user-npwp"
                                type="text"
                                maxLength={32}
                                placeholder="3273012345670001"
                                value={createForm.data.npwp16}
                                onChange={(e) => createForm.setData('npwp16', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="create-user-tax" className="font-label text-[12px] text-[#355240]">
                                Status Pajak PMK 37/2025
                            </label>
                            <select
                                id="create-user-tax"
                                value={createForm.data.tax_status}
                                onChange={(e) => createForm.setData('tax_status', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                            >
                                {TAX_STATUS_CHOICES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <label className="inline-flex items-center gap-2.5 font-body text-[13px] text-[#1F3D2B]">
                        <input
                            type="checkbox"
                            checked={createForm.data.is_active}
                            onChange={(e) => createForm.setData('is_active', e.target.checked)}
                        />
                        <span>Langsung aktifkan akun agar dapat login</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#1F3D2B]/10">
                        <button
                            type="button"
                            onClick={() => setCreateModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={createForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {createForm.processing ? 'Menyimpan...' : 'Buat Akun'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal 2: Edit Account */}
            <Modal
                open={Boolean(editingUser)}
                onClose={() => setEditingUser(null)}
                icon="edit"
                title={editingUser ? `Edit Akun · ${editingUser.name}` : 'Edit Akun'}
                subtitle={editingUser?.email}
                size="md"
            >
                {editingUser && (
                    <form onSubmit={handleEditSubmit} className="flex flex-col gap-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-name" className="font-label text-[12px] text-[#355240]">
                                    Nama Lengkap
                                </label>
                                <input
                                    id="edit-user-name"
                                    type="text"
                                    required
                                    value={editForm.data.name}
                                    onChange={(e) => editForm.setData('name', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                                />
                                <FormError message={editForm.errors.name} errorKey={formPulse} tone="on-light" />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-email" className="font-label text-[12px] text-[#355240]">
                                    Email Login
                                </label>
                                <input
                                    id="edit-user-email"
                                    type="email"
                                    required
                                    value={editForm.data.email}
                                    onChange={(e) => editForm.setData('email', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                />
                                <FormError message={editForm.errors.email} errorKey={formPulse} tone="on-light" />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-role" className="font-label text-[12px] text-[#355240]">
                                    Peran RBAC
                                </label>
                                <select
                                    id="edit-user-role"
                                    disabled={editingUser.id === currentUserId}
                                    value={editForm.data.role}
                                    onChange={(e) => editForm.setData('role', e.target.value as AccountRole)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] disabled:opacity-60"
                                >
                                    {ROLE_CHOICES.map((choice) => (
                                        <option key={choice.value} value={choice.value}>
                                            {choice.label}
                                        </option>
                                    ))}
                                </select>
                                <FormError message={editForm.errors.role} errorKey={formPulse} tone="on-light" />
                            </div>

                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="edit-user-plan" className="font-label text-[12px] text-[#355240]">
                                        Paket SaaS
                                    </label>
                                    <PlanTierBadge tier={editDisplayedTier} />
                                </div>
                                {editForm.data.role === 'super_admin' ? (
                                    <select
                                        id="edit-user-plan"
                                        disabled
                                        value="internal"
                                        className="rounded-[12px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] opacity-75"
                                    >
                                        <option value="internal">Internal · Platform Owner</option>
                                    </select>
                                ) : (
                                    <select
                                        id="edit-user-plan"
                                        value={editForm.data.plan_tier}
                                        onChange={(e) => editForm.setData('plan_tier', e.target.value as SaasPlanTier)}
                                        className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                                    >
                                        {SAAS_PLAN_CHOICES.map((choice) => (
                                            <option key={choice.value} value={choice.value}>
                                                {choice.label}
                                            </option>
                                        ))}
                                    </select>
                                )}
                                <FormError message={editForm.errors.plan_tier} errorKey={formPulse} tone="on-light" />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-password" className="font-label text-[12px] text-[#355240]">
                                    Sandi Baru (Opsional)
                                </label>
                                <input
                                    id="edit-user-password"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    placeholder="Kosongkan jika tetap"
                                    value={editForm.data.password}
                                    onChange={(e) => editForm.setData('password', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                />
                                <FormError message={editForm.errors.password} errorKey={formPulse} tone="on-light" />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-entity" className="font-label text-[12px] text-[#355240]">
                                    Nama Usaha / Entitas
                                </label>
                                <input
                                    id="edit-user-entity"
                                    type="text"
                                    value={editForm.data.entity_name}
                                    onChange={(e) => editForm.setData('entity_name', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                                />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-npwp" className="font-label text-[12px] text-[#355240]">
                                    NPWP 16 Digit
                                </label>
                                <input
                                    id="edit-user-npwp"
                                    type="text"
                                    maxLength={32}
                                    value={editForm.data.npwp16}
                                    onChange={(e) => editForm.setData('npwp16', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                />
                            </div>

                            <div className="flex flex-col gap-1">
                                <label htmlFor="edit-user-tax" className="font-label text-[12px] text-[#355240]">
                                    Status Pajak PMK 37/2025
                                </label>
                                <select
                                    id="edit-user-tax"
                                    value={editForm.data.tax_status}
                                    onChange={(e) => editForm.setData('tax_status', e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                                >
                                    {TAX_STATUS_CHOICES.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {editingUser.id !== currentUserId && (
                            <label className="inline-flex items-center gap-2.5 font-body text-[13px] text-[#1F3D2B]">
                                <input
                                    type="checkbox"
                                    checked={editForm.data.is_active}
                                    onChange={(e) => editForm.setData('is_active', e.target.checked)}
                                />
                                <span>Akun berstatus aktif</span>
                            </label>
                        )}

                        <div className="flex justify-end gap-2 pt-2 border-t border-[#1F3D2B]/10">
                            <button
                                type="button"
                                onClick={() => setEditingUser(null)}
                                className="credix-btn h-[40px] px-4 text-[12.5px]"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={editForm.processing}
                                className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                            >
                                {editForm.processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Modal 3: User Detail */}
            <Modal
                open={Boolean(selectedUser)}
                onClose={() => setSelectedUser(null)}
                icon="manage_accounts"
                title={selectedUser?.name ?? ''}
                subtitle={selectedUser?.email}
                size="md"
                footer={
                    selectedUser && (
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    const target = selectedUser;
                                    setSelectedUser(null);
                                    openEditModal(target);
                                }}
                                className="credix-btn-solid h-[38px] px-4 text-[12.5px]"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    edit
                                </span>
                                <span>Edit Data Akun</span>
                            </button>
                        </>
                    )
                }
            >
                {selectedUser && (
                    <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">Entitas Usaha</p>
                                <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B] mt-0.5">
                                    {selectedUser.entityName}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 flex flex-col items-start gap-1">
                                <p className="font-label text-[11px] text-[#355240]">Paket SaaS</p>
                                <PlanTierBadge tier={tierOf(selectedUser)} />
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">Volume Data</p>
                                <p className="font-mono text-[13px] font-semibold text-[#1F3D2B] mt-0.5">
                                    {selectedUser.storeCount} toko · {selectedUser.orderCount} pesanan
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3">
                                <p className="font-label text-[11px] text-[#355240]">NPWP &amp; Pajak</p>
                                <p className="font-mono text-[12px] text-[#1F3D2B] mt-0.5">
                                    {selectedUser.npwp16 || '-'} ·{' '}
                                    {selectedUser.taxStatus === 'pkp_over_500m' ? 'PKP >500Jt' : 'UMKM <500Jt'}
                                </p>
                            </div>
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3 col-span-2">
                                <p className="font-label text-[11px] text-[#355240]">Login &amp; IP Terakhir</p>
                                <p className="font-mono text-[12px] text-[#1F3D2B] mt-0.5">
                                    {selectedUser.lastLoginAt ?? 'Belum pernah'} · IP: {selectedUser.lastLoginIp ?? '-'}
                                </p>
                            </div>
                        </div>

                        {selectedUser.permissions && selectedUser.permissions.length > 0 && (
                            <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex flex-col gap-2">
                                <p className="font-label text-[11.5px] uppercase text-[#4A551F]">
                                    Izin Spatie Aktif ({selectedUser.permissions.length})
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {selectedUser.permissions.map((perm) => (
                                        <StatusBadge key={perm} tone="neutral" icon="key">
                                            {perm}
                                        </StatusBadge>
                                    ))}
                                </div>
                            </div>
                        )}

                        {!selectedUser.isActive && selectedUser.suspendedReason && (
                            <div className="rounded-[14px] bg-[#F7E4E2] border border-[#9B2C26]/25 px-3.5 py-2.5 text-[12.5px] text-[#7A1F1A]">
                                <strong>Alasan nonaktif:</strong> {selectedUser.suspendedReason}
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Modal 4: Reset User Password */}
            <Modal
                open={Boolean(resettingPasswordUser)}
                onClose={() => setResettingPasswordUser(null)}
                icon="lock_reset"
                title="Reset Password Akun"
                subtitle={
                    resettingPasswordUser ? `${resettingPasswordUser.name} (${resettingPasswordUser.email})` : undefined
                }
                size="sm"
            >
                {resettingPasswordUser && (
                    <form onSubmit={handleResetPasswordSubmit} className="flex flex-col gap-3.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-body text-[12.5px] text-[#355240]">
                                Buat sandi baru atau acak otomatis.
                            </span>
                            <div className="inline-flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={generateTempPassword}
                                    className="credix-btn h-[32px] px-3 text-[11.5px]"
                                >
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                        casino
                                    </span>
                                    <span>Acak Sandi</span>
                                </button>
                                {resetPasswordForm.data.password && (
                                    <button
                                        type="button"
                                        onClick={() => void copyGeneratedPassword()}
                                        className="credix-btn h-[32px] px-3 text-[11.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                            content_copy
                                        </span>
                                        <span>{copiedResetPassword ? 'Tersalin' : 'Salin'}</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                                <label htmlFor="reset-user-password" className="font-label text-[12px] text-[#355240]">
                                    Password Baru
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setShowResetPassword((prev) => !prev)}
                                    className="font-label text-[11.5px] font-semibold text-[#4A551F] hover:underline"
                                >
                                    {showResetPassword ? 'Sembunyikan' : 'Tampilkan'}
                                </button>
                            </div>
                            <input
                                id="reset-user-password"
                                type={showResetPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                                minLength={8}
                                placeholder="Minimal 8 karakter"
                                value={resetPasswordForm.data.password}
                                onChange={(e) => resetPasswordForm.setData('password', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                            <FormError
                                message={resetPasswordForm.errors.password}
                                errorKey={formPulse}
                                tone="on-light"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label
                                htmlFor="reset-user-password-confirm"
                                className="font-label text-[12px] text-[#355240]"
                            >
                                Konfirmasi Password Baru
                            </label>
                            <input
                                id="reset-user-password-confirm"
                                type={showResetPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                required
                                minLength={8}
                                placeholder="Ulangi password baru"
                                value={resetPasswordForm.data.password_confirmation}
                                onChange={(e) => resetPasswordForm.setData('password_confirmation', e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                            />
                            <FormError
                                message={resetPasswordForm.errors.password_confirmation}
                                errorKey={formPulse}
                                tone="on-light"
                            />
                        </div>

                        <label className="inline-flex items-center gap-2.5 font-body text-[12.5px] text-[#1F3D2B]">
                            <input
                                type="checkbox"
                                checked={resetPasswordForm.data.unlock_account}
                                onChange={(e) => resetPasswordForm.setData('unlock_account', e.target.checked)}
                            />
                            <span>Sekaligus buka kunci gagal login (jika terkunci)</span>
                        </label>

                        <div className="flex justify-end gap-2 pt-2 border-t border-[#1F3D2B]/10">
                            <button
                                type="button"
                                onClick={() => setResettingPasswordUser(null)}
                                className="credix-btn h-[40px] px-4 text-[12.5px]"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={resetPasswordForm.processing}
                                className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                            >
                                {resetPasswordForm.processing ? 'Menyimpan...' : 'Simpan Password'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Modal 5: Suspend User Confirmation */}
            <Modal
                open={Boolean(suspendingUser)}
                onClose={() => setSuspendingUser(null)}
                icon="person_off"
                title="Nonaktifkan Akun"
                subtitle={suspendingUser ? `${suspendingUser.name} (${suspendingUser.email})` : undefined}
                size="sm"
            >
                {suspendingUser && (
                    <form onSubmit={handleConfirmSuspend} className="flex flex-col gap-3.5">
                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="suspend-reason-input"
                                className="font-label text-[12px] font-semibold text-[#355240]"
                            >
                                Alasan Penonaktifan
                            </label>
                            <input
                                id="suspend-reason-input"
                                type="text"
                                required
                                value={suspendReason}
                                onChange={(e) => setSuspendReason(e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setSuspendingUser(null)}
                                className="credix-btn h-[40px] px-4 text-[12.5px]"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={updatingUserId === suspendingUser.id}
                                className="rounded-full bg-[#9B2C26] text-white px-5 h-[40px] font-label text-[12.5px] font-semibold hover:bg-[#7A1F1A] disabled:opacity-60"
                            >
                                Nonaktifkan
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Modal 6: Delete User Permanently */}
            <Modal
                open={Boolean(deletingUser)}
                onClose={() => setDeletingUser(null)}
                icon="delete_forever"
                title="Hapus Akun Permanen"
                subtitle={deletingUser ? `${deletingUser.name} (${deletingUser.email})` : undefined}
                size="sm"
                footer={
                    deletingUser && (
                        <>
                            <button
                                type="button"
                                onClick={() => setDeletingUser(null)}
                                className="credix-btn h-[40px] px-4 text-[12.5px]"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={updatingUserId === deletingUser.id}
                                onClick={handleDeleteConfirm}
                                className="rounded-full bg-[#9B2C26] text-white px-5 h-[40px] font-label text-[12.5px] font-semibold hover:bg-[#7A1F1A] disabled:opacity-60"
                            >
                                {updatingUserId === deletingUser.id ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                            </button>
                        </>
                    )
                }
            >
                {deletingUser && (
                    <div className="flex flex-col gap-2.5 font-body text-[13.5px] text-[#355240]">
                        <p>
                            Tindakan ini akan menghapus akun <strong>{deletingUser.name}</strong> beserta seluruh data
                            toko ({deletingUser.storeCount} toko, {deletingUser.orderCount} pesanan) secara permanen.
                        </p>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
