import { Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { FeatureGate, useFeatureAccess } from '../../components/FeatureGate';
import { FormError } from '../../components/FormError';
import { IconTabs, type IconTabItem } from '../../components/IconTabs';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { PlanTierBadge, StatusBadge, type BadgeTone } from '../../components/StatusBadge';
import { translateBackendText } from '../../i18n/backendMapper';
import { AppShell } from '../../layouts/AppShell';

type AuditTopTab = 'packs' | 'team' | 'logs';
type FilterCategory = 'all' | 'hitl' | 'claim' | 'tax' | 'pricing' | 'ingest';

interface PackProp {
    id: number;
    packType?: string;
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
    { value: 'draft', labelKey: 'backend.statusDraft' },
    { value: 'submitted', labelKey: 'backend.statusSubmitted' },
    { value: 'in_review', labelKey: 'backend.statusInReview' },
    { value: 'recovered', labelKey: 'backend.statusRecovered' },
    { value: 'rejected', labelKey: 'backend.statusRejected' },
] as const;

function claimTone(status: string): BadgeTone {
    if (status === 'recovered') {
        return 'ok';
    }
    if (status === 'rejected') {
        return 'danger';
    }
    if (status === 'in_review' || status === 'submitted') {
        return 'accent';
    }
    return 'warn';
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
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<AuditTopTab>('packs');
    const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
    const [logSearch, setLogSearch] = useState('');
    const [logPage, setLogPage] = useState(1);
    const [sendingAlert, setSendingAlert] = useState(false);

    // Modal states
    const [editingPack, setEditingPack] = useState<PackProp | null>(null);
    const [claimStatusDraft, setClaimStatusDraft] = useState('draft');
    const [ticketDraft, setTicketDraft] = useState('');
    const [recoveredDraft, setRecoveredDraft] = useState(0);
    const [claimNoteDraft, setClaimNoteDraft] = useState('');
    const [savingPack, setSavingPack] = useState(false);

    const [addTeamModalOpen, setAddTeamModalOpen] = useState(false);
    const [memberToRemove, setMemberToRemove] = useState<TeamMemberProp | null>(null);
    const [updatingMemberId, setUpdatingMemberId] = useState<number | null>(null);
    const [teamErrorPulse, setTeamErrorPulse] = useState(0);

    const [selectedLog, setSelectedLog] = useState<AuditLogProp | null>(null);
    const [copiedHash, setCopiedHash] = useState(false);

    const alertsAccess = useFeatureAccess({ permission: 'alerts.dispatch', minTier: 'pro' });
    const gateLowAccess = useFeatureAccess({ permission: 'gate.approve_low', minTier: 'free' });
    const gateBAccess = useFeatureAccess({ permission: 'gate.approve_b', minTier: 'plus' });
    const coretaxAccess = useFeatureAccess({ permission: 'tax.coretax', minTier: 'pro' });
    const teamAccess = useFeatureAccess({ permission: 'team.manage', minTier: 'plus' });
    const exportAccess = useFeatureAccess({ permission: 'tax.export', minTier: 'free' });

    const teamForm = useForm({
        name: '',
        email: '',
        role: 'warehouse_admin',
        password: '',
    });

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="audit" breadcrumb={t('audit.breadcrumb')}>
                <section className="rounded-[24px] bg-white border border-[#1F3D2B]/12 p-6 sm:p-8 flex flex-col gap-4 max-w-[700px]">
                    <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-[14px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                                lock
                            </span>
                        </div>
                        <div>
                            <StatusBadge tone="accent" icon="inventory_2">
                                {t('agent.warehouseBadge')}
                            </StatusBadge>
                            <h1 className="font-display text-[24px] font-bold text-[#1F3D2B] mt-2">
                                {t('audit.restrictedTitle')}
                            </h1>
                            <p className="font-body text-[13.5px] text-[#355240] mt-1">{t('audit.restrictedSub')}</p>
                        </div>
                    </div>
                    <Link href="/ingest" className="credix-btn-solid w-fit">
                        {t('agent.openIngestBtn')}
                    </Link>
                </section>
            </AppShell>
        );
    }

    const openEditPackModal = (pack: PackProp) => {
        setEditingPack(pack);
        setClaimStatusDraft(pack.claimStatus);
        setTicketDraft(pack.ticketNo);
        setRecoveredDraft(pack.recoveredAmountIdr ?? 0);
        setClaimNoteDraft(pack.claimNote ?? '');
    };

    const handleSaveClaimStatus = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editingPack || !canUpdateClaimStatus) {
            return;
        }
        setSavingPack(true);
        router.patch(
            `/audit/packs/${editingPack.id}/status`,
            {
                claim_status: claimStatusDraft,
                marketplace_ticket_no: ticketDraft,
                recovered_amount_idr: recoveredDraft,
                claim_note: claimNoteDraft,
            },
            {
                preserveScroll: true,
                onFinish: () => {
                    setSavingPack(false);
                    setEditingPack(null);
                },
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
            onSuccess: () => {
                teamForm.reset('name', 'email', 'password');
                setAddTeamModalOpen(false);
            },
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

    const confirmRemoveMember = () => {
        if (!memberToRemove || !canManageTeam) {
            return;
        }
        setUpdatingMemberId(memberToRemove.id);
        router.delete(`/audit/team/${memberToRemove.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setUpdatingMemberId(null);
                setMemberToRemove(null);
            },
        });
    };

    const handleTriggerAlerts = () => {
        if (!canDispatchAlerts) {
            return;
        }
        setSendingAlert(true);
        router.post('/audit/alerts/dispatch', {}, { preserveScroll: true, onFinish: () => setSendingAlert(false) });
    };

    const handleCopyFullHash = async (hash: string) => {
        try {
            await navigator.clipboard.writeText(hash);
            setCopiedHash(true);
            window.setTimeout(() => setCopiedHash(false), 2000);
        } catch {
            setCopiedHash(false);
        }
    };

    const searchLower = logSearch.trim().toLowerCase();
    const visibleLogs = logs.filter((row) => {
        if (activeFilter !== 'all' && row.category !== activeFilter) {
            return false;
        }
        if (!searchLower) {
            return true;
        }
        return (
            row.actor.toLowerCase().includes(searchLower) ||
            row.action.toLowerCase().includes(searchLower) ||
            row.hash.toLowerCase().includes(searchLower)
        );
    });

    const topTabs: IconTabItem<AuditTopTab>[] = [
        { key: 'packs', label: t('audit.tabPacks'), icon: 'folder_managed', count: packs.length },
        {
            key: 'team',
            label: t('audit.tabTeam'),
            icon: 'group',
            count: teamMembers.length,
            locked: !teamAccess.canAct,
            tierBadge: teamAccess.requiredTier,
        },
        { key: 'logs', label: t('audit.tabLogs'), icon: 'policy', count: logs.length },
    ];

    const filterTabs: { key: FilterCategory; label: string }[] = [
        { key: 'all', label: t('adminUi.allCount', { count: logs.length }) },
        { key: 'hitl', label: t('audit.filterHitl') },
        { key: 'claim', label: t('audit.filterClaim') },
        { key: 'tax', label: t('audit.filterTax') },
        { key: 'pricing', label: t('audit.filterPricing') },
        { key: 'ingest', label: t('audit.filterIngest') },
    ];

    const packColumns: DataTableColumn<PackProp>[] = [
        {
            key: 'doc',
            header: t('audit.colDoc'),
            render: (pack) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">
                        {translateBackendText(pack.title, t)}
                    </p>
                    <p className="font-mono text-[11.5px] text-[#355240]">{pack.fileName}</p>
                </div>
            ),
        },
        {
            key: 'category',
            header: t('adminUi.colCategory'),
            render: (pack) => <StatusBadge tone="accent">{translateBackendText(pack.category, t)}</StatusBadge>,
        },
        {
            key: 'claimStatus',
            header: t('audit.colClaimStatus'),
            render: (pack) => (
                <StatusBadge tone={claimTone(pack.claimStatus)}>
                    {translateBackendText(pack.claimStatusLabel, t)}
                </StatusBadge>
            ),
        },
        {
            key: 'recovered',
            header: t('audit.colRecovered'),
            align: 'right',
            render: (pack) => (
                <span className="font-mono text-[12.5px] font-semibold text-[#15473E] tabular-nums">
                    {(pack.recoveredAmountIdr ?? 0) > 0 ? formatRp(pack.recoveredAmountIdr ?? 0) : '-'}
                </span>
            ),
        },
        {
            key: 'action',
            header: t('adminUi.colActions'),
            align: 'right',
            render: (pack) => {
                const isCoretaxPack = pack.packType === 'coretax_csv' || pack.packType === 'pmk37_letter_pdf';
                const isGateBPack = pack.packType === 'pricing_snapshot';
                const targetAccess = isCoretaxPack ? coretaxAccess : isGateBPack ? gateBAccess : exportAccess;
                const locked = !targetAccess.canAct;

                return (
                    <div className="inline-flex items-center justify-end gap-2">
                        {(canUpdateClaimStatus || gateLowAccess.isAdminDenied) && (
                            <button
                                type="button"
                                disabled={!canUpdateClaimStatus || !gateLowAccess.canAct}
                                onClick={() => openEditPackModal(pack)}
                                className={`credix-btn h-[34px] px-3 text-[12px] ${
                                    !canUpdateClaimStatus || !gateLowAccess.canAct
                                        ? 'opacity-50 cursor-not-allowed'
                                        : ''
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    {!canUpdateClaimStatus || !gateLowAccess.canAct ? 'lock' : 'edit'}
                                </span>
                                <span>{t('adminUi.colStatus')}</span>
                            </button>
                        )}
                        {locked ? (
                            <>
                                <button
                                    type="button"
                                    disabled
                                    aria-label={`${t('audit.downloadBtn')} ${pack.title} (Nonaktif)`}
                                    className="credix-btn-solid h-[34px] px-3 text-[12px] opacity-50 cursor-not-allowed"
                                >
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                        lock
                                    </span>
                                    <span>{t('audit.downloadBtn')}</span>
                                </button>
                                {targetAccess.lockReason === 'tier_locked' && (
                                    <Link
                                        href={`/billing?plan=${targetAccess.requiredTier === 'free' ? 'plus' : targetAccess.requiredTier}`}
                                        className="min-h-[34px] rounded-full bg-[#E8DCC4] text-[#1F3D2B] hover:bg-[#DFD1B4] px-3 font-label text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors"
                                    >
                                        <PlanTierBadge tier={targetAccess.requiredTier} />
                                        <span>Upgrade</span>
                                    </Link>
                                )}
                            </>
                        ) : (
                            <a href={pack.downloadUrl} className="credix-btn-solid h-[34px] px-3.5 text-[12px]">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    download
                                </span>
                                <span>{t('audit.downloadBtn')}</span>
                            </a>
                        )}
                    </div>
                );
            },
        },
    ];

    const teamColumns: DataTableColumn<TeamMemberProp>[] = [
        {
            key: 'name',
            header: t('audit.colStaff'),
            render: (member) => (
                <div>
                    <p className="font-title text-[13.5px] font-semibold text-[#1F3D2B]">{member.name}</p>
                    <p className="font-mono text-[12px] text-[#355240]">{member.email}</p>
                </div>
            ),
        },
        {
            key: 'role',
            header: t('adminUi.colRole'),
            render: (member) =>
                canManageTeam ? (
                    <select
                        aria-label={t('adminUi.changeRoleAria', { email: member.email })}
                        value={member.role}
                        disabled={updatingMemberId === member.id}
                        onChange={(e) => handleChangeMemberRole(member.id, e.target.value)}
                        className="rounded-[10px] bg-[#FAF8F3] border border-[#1F3D2B]/16 px-2.5 py-1.5 font-label text-[12.5px] text-[#1F3D2B]"
                    >
                        <option value="warehouse_admin">{t('backend.roleWarehouse')}</option>
                        <option value="finance_admin">{t('backend.roleFinance')}</option>
                        <option value="accountant">{t('backend.roleAccountant')}</option>
                    </select>
                ) : (
                    <StatusBadge tone="accent">{translateBackendText(member.roleLabel, t)}</StatusBadge>
                ),
        },
        {
            key: 'created',
            header: t('audit.colRegistered'),
            render: (member) => <span className="font-mono text-[12px] text-[#355240]">{member.createdAt}</span>,
        },
        {
            key: 'action',
            header: t('adminUi.colActions'),
            align: 'right',
            render: (member) =>
                canManageTeam ? (
                    <button
                        type="button"
                        disabled={updatingMemberId === member.id}
                        onClick={() => setMemberToRemove(member)}
                        className="rounded-full border border-[#9B2C26]/30 bg-[#F7E4E2] px-3 h-[34px] font-label text-[12px] font-semibold text-[#7A1F1A] hover:bg-[#F0D3CF]"
                    >
                        {t('audit.revokeBtn')}
                    </button>
                ) : (
                    <span className="text-[12px] text-[#355240]">{t('security.activeBadge')}</span>
                ),
        },
    ];

    const logColumns: DataTableColumn<AuditLogProp>[] = [
        {
            key: 'time',
            header: t('adminUi.colTime'),
            render: (row) => <span className="font-mono text-[12px] text-[#355240] whitespace-nowrap">{row.time}</span>,
        },
        {
            key: 'actor',
            header: t('adminUi.colActor'),
            render: (row) => (
                <div className="inline-flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#4A551F]" aria-hidden="true">
                        {row.actorType === 'agent' || row.actorType === 'system' ? 'smart_toy' : 'person'}
                    </span>
                    <span className="font-title text-[13px] font-semibold text-[#1F3D2B]">{row.actor}</span>
                </div>
            ),
        },
        {
            key: 'action',
            header: t('audit.colAction'),
            render: (row) => {
                const translated = translateBackendText(row.action, t);
                return (
                    <p className="font-body text-[13px] text-[#1F3D2B] max-w-[380px] truncate" title={translated}>
                        {translated}
                    </p>
                );
            },
        },
        {
            key: 'status',
            header: t('adminUi.colStatus'),
            render: (row) => (
                <StatusBadge tone="ok" icon="check_circle">
                    {translateBackendText(row.status, t)}
                </StatusBadge>
            ),
        },
        {
            key: 'detail',
            header: t('adminUi.colDetail'),
            align: 'right',
            render: (row) => (
                <button
                    type="button"
                    aria-label={t('adminUi.logDetailAria', { id: row.id })}
                    onClick={() => {
                        setCopiedHash(false);
                        setSelectedLog(row);
                    }}
                    className="w-8 h-8 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4]"
                >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        visibility
                    </span>
                </button>
            ),
        },
    ];

    return (
        <AppShell activeNav="audit" breadcrumb={t('audit.breadcrumb')}>
            <PageHeader
                icon="history_edu"
                title={t('audit.title')}
                accent={t('audit.accent')}
                subtitle={t('audit.subtitle')}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={!canDispatchAlerts || !alertsAccess.canAct || sendingAlert}
                            onClick={handleTriggerAlerts}
                            className="credix-btn-purple h-[40px] px-4 text-[12.5px] disabled:opacity-50"
                        >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                {alertsAccess.canAct ? 'notifications_active' : 'lock'}
                            </span>
                            <span>{sendingAlert ? t('security.sending') : t('audit.sendAlertBtn')}</span>
                            {!alertsAccess.canAct && <PlanTierBadge tier={alertsAccess.requiredTier} />}
                        </button>
                        {!alertsAccess.canAct && alertsAccess.lockReason === 'tier_locked' && (
                            <Link
                                href={`/billing?plan=${alertsAccess.requiredTier === 'free' ? 'plus' : alertsAccess.requiredTier}`}
                                className="min-h-[40px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    upgrade
                                </span>
                                <span>Upgrade</span>
                            </Link>
                        )}
                    </div>
                }
            />

            <IconTabs
                ariaLabel={t('audit.tabsAria')}
                tabs={topTabs}
                activeKey={activeTab}
                onChange={setActiveTab}
                idPrefix="audit"
            />

            {/* TAB 1: DOKUMEN RESMI */}
            {activeTab === 'packs' && (
                <div role="tabpanel" aria-labelledby="audit-tab-packs">
                    <FeatureGate featureKey="audit.dispute_packs" permission="tax.export" minTier="free">
                        <section className="credix-card rounded-[24px] p-5 sm:p-6">
                            <DataTable
                                caption={t('audit.packsCaption')}
                                columns={packColumns}
                                rows={packs}
                                rowKey={(pack) => pack.id}
                                pageSize={6}
                                itemLabel={t('audit.packItemLabel')}
                                emptyIcon="folder_open"
                                emptyTitle={t('audit.packsEmptyTitle')}
                                emptyDescription={t('audit.packsEmptyDesc')}
                                emptyAction={
                                    <Link href="/approvals" className="credix-btn-solid h-[40px] px-5 text-[13px]">
                                        {t('agent.approvalsBtn')}
                                    </Link>
                                }
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* TAB 2: ANGGOTA TIM */}
            {activeTab === 'team' && (
                <div role="tabpanel" aria-labelledby="audit-tab-team">
                    <FeatureGate
                        featureKey="audit.team_management"
                        permission="team.manage"
                        minTier="plus"
                        title={t('audit.teamGateTitle')}
                    >
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge tone="neutral" icon="inventory_2">
                                        {t('audit.roleBadgeWarehouse')}
                                    </StatusBadge>
                                    <StatusBadge tone="neutral" icon="payments">
                                        {t('audit.roleBadgeFinance')}
                                    </StatusBadge>
                                    <StatusBadge tone="neutral" icon="policy">
                                        {t('audit.roleBadgeAccountant')}
                                    </StatusBadge>
                                </div>

                                {canManageTeam ? (
                                    <button
                                        type="button"
                                        onClick={() => setAddTeamModalOpen(true)}
                                        className="credix-btn-purple h-[38px] px-4 text-[12.5px]"
                                    >
                                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                            person_add
                                        </span>
                                        <span>{t('audit.addStaffBtn')}</span>
                                    </button>
                                ) : (
                                    <StatusBadge tone="warn" icon="lock">
                                        {t('audit.ownerOnlyBadge')}
                                    </StatusBadge>
                                )}
                            </div>

                            <DataTable
                                caption={t('audit.teamCaption')}
                                columns={teamColumns}
                                rows={teamMembers}
                                rowKey={(member) => member.id}
                                pageSize={6}
                                itemLabel={t('audit.staffItemLabel')}
                                emptyIcon="group_add"
                                emptyTitle={t('audit.teamEmptyTitle')}
                                emptyAction={
                                    canManageTeam ? (
                                        <button
                                            type="button"
                                            onClick={() => setAddTeamModalOpen(true)}
                                            className="credix-btn-solid h-[40px] px-5 text-[13px]"
                                        >
                                            {t('audit.addFirstStaffBtn')}
                                        </button>
                                    ) : undefined
                                }
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* TAB 3: JEJAK AUDIT */}
            {activeTab === 'logs' && (
                <div role="tabpanel" aria-labelledby="audit-tab-logs">
                    <FeatureGate featureKey="audit.trail" permission="tax.export" minTier="free">
                        <section className="credix-card rounded-[24px] p-5 sm:p-6 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F3D2B]/12 pb-3">
                                <div
                                    className="flex flex-wrap items-center gap-1.5"
                                    role="group"
                                    aria-label={t('audit.filterAria')}
                                >
                                    {filterTabs.map((tab) => {
                                        const active = tab.key === activeFilter;
                                        return (
                                            <button
                                                key={tab.key}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => {
                                                    setActiveFilter(tab.key);
                                                    setLogPage(1);
                                                }}
                                                className={
                                                    active
                                                        ? 'rounded-full bg-[#1F3D2B] px-3 py-1.5 font-label text-[12px] font-semibold text-[#FAF8F3]'
                                                        : 'rounded-full bg-[#FAF8F3] border border-[#1F3D2B]/14 px-3 py-1.5 font-label text-[12px] text-[#355240] hover:bg-[#E8DCC4]/60'
                                                }
                                            >
                                                {tab.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <input
                                    type="search"
                                    aria-label={t('audit.searchLogsAria')}
                                    value={logSearch}
                                    onChange={(e) => {
                                        setLogSearch(e.target.value);
                                        setLogPage(1);
                                    }}
                                    placeholder={t('audit.searchLogsPlaceholder')}
                                    className="w-full sm:w-60 rounded-full border border-[#1F3D2B]/18 bg-[#FAF8F3] px-4 py-1.5 font-body text-[13px] text-[#1F3D2B]"
                                />
                            </div>

                            <DataTable
                                caption={t('audit.logsCaption')}
                                columns={logColumns}
                                rows={visibleLogs}
                                rowKey={(row) => row.id}
                                page={logPage}
                                pageSize={8}
                                onPageChange={setLogPage}
                                itemLabel={t('audit.logItemLabel')}
                                emptyIcon="policy"
                                emptyTitle={t('adminUi.auditsEmpty')}
                            />
                        </section>
                    </FeatureGate>
                </div>
            )}

            {/* Modal: Update Pack Claim Status */}
            <Modal
                open={Boolean(editingPack)}
                onClose={() => setEditingPack(null)}
                icon="paid"
                title={t('audit.updateClaimTitle')}
                subtitle={editingPack ? translateBackendText(editingPack.title, t) : undefined}
                size="sm"
            >
                {editingPack && (
                    <form onSubmit={handleSaveClaimStatus} className="flex flex-col gap-3.5">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="modal-claim-status" className="font-label text-[12px] text-[#355240]">
                                {t('audit.colClaimStatus')}
                            </label>
                            <select
                                id="modal-claim-status"
                                value={claimStatusDraft}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setClaimStatusDraft(val);
                                    if (val === 'recovered' && recoveredDraft === 0) {
                                        setRecoveredDraft(editingPack.totalAmountIdr ?? 0);
                                    }
                                }}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px] text-[#1F3D2B]"
                            >
                                {CLAIM_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {t(opt.labelKey)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex flex-col gap-1">
                                <label htmlFor="modal-claim-ticket" className="font-label text-[12px] text-[#355240]">
                                    {t('audit.ticketNoLabel')}
                                </label>
                                <input
                                    id="modal-claim-ticket"
                                    type="text"
                                    placeholder="CS-SHP-2026..."
                                    value={ticketDraft}
                                    onChange={(e) => setTicketDraft(e.target.value)}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label
                                    htmlFor="modal-claim-recovered"
                                    className="font-label text-[12px] text-[#355240]"
                                >
                                    {t('audit.recoveredAmountLabel')}
                                </label>
                                <input
                                    id="modal-claim-recovered"
                                    type="number"
                                    min={0}
                                    step={1}
                                    value={recoveredDraft}
                                    onChange={(e) => setRecoveredDraft(Number(e.target.value))}
                                    className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px] tabular-nums"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <label htmlFor="modal-claim-note" className="font-label text-[12px] text-[#355240]">
                                {t('audit.noteLabel')}
                            </label>
                            <input
                                id="modal-claim-note"
                                type="text"
                                placeholder={t('audit.notePlaceholder')}
                                value={claimNoteDraft}
                                onChange={(e) => setClaimNoteDraft(e.target.value)}
                                className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditingPack(null)}
                                className="credix-btn h-[40px] px-4 text-[12.5px]"
                            >
                                {t('security.cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={savingPack}
                                className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                            >
                                {savingPack ? t('security.saving') : t('audit.saveBtn')}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Modal: Add Team Member */}
            <Modal
                open={addTeamModalOpen}
                onClose={() => setAddTeamModalOpen(false)}
                icon="person_add"
                title={t('audit.addTeamTitle')}
                subtitle={t('audit.addTeamSub')}
                size="sm"
            >
                <form onSubmit={handleCreateTeamMember} className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1">
                        <label htmlFor="team-name" className="font-label text-[12px] text-[#355240]">
                            {t('audit.staffNameLabel')}
                        </label>
                        <input
                            id="team-name"
                            type="text"
                            required
                            placeholder="Siti Rahma"
                            value={teamForm.data.name}
                            onChange={(e) => teamForm.setData('name', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-body text-[13px]"
                        />
                        <FormError
                            id="team-name-err"
                            message={teamForm.errors.name}
                            errorKey={teamErrorPulse}
                            tone="on-light"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label htmlFor="team-email" className="font-label text-[12px] text-[#355240]">
                            {t('adminUi.loginEmailLabel')}
                        </label>
                        <input
                            id="team-email"
                            type="email"
                            required
                            placeholder="gudang@tokoanda.id"
                            value={teamForm.data.email}
                            onChange={(e) => teamForm.setData('email', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                        />
                        <FormError
                            id="team-email-err"
                            message={teamForm.errors.email}
                            errorKey={teamErrorPulse}
                            tone="on-light"
                        />
                    </div>
                    <div className="flex flex-col gap-1">
                        <label htmlFor="team-role" className="font-label text-[12px] text-[#355240]">
                            {t('audit.authorityRoleLabel')}
                        </label>
                        <select
                            id="team-role"
                            value={teamForm.data.role}
                            onChange={(e) => teamForm.setData('role', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-label text-[13px]"
                        >
                            <option value="warehouse_admin">{t('backend.roleWarehouse')}</option>
                            <option value="finance_admin">{t('backend.roleFinance')}</option>
                            <option value="accountant">{t('backend.roleAccountant')}</option>
                        </select>
                    </div>
                    <div className="flex flex-col gap-1">
                        <label htmlFor="team-password" className="font-label text-[12px] text-[#355240]">
                            {t('adminUi.initPasswordLabel')}
                        </label>
                        <input
                            id="team-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            placeholder={t('adminUi.min8Placeholder')}
                            value={teamForm.data.password}
                            onChange={(e) => teamForm.setData('password', e.target.value)}
                            className="rounded-[12px] bg-white border border-[#1F3D2B]/16 px-3 min-h-[42px] font-mono text-[12.5px]"
                        />
                        <FormError
                            id="team-pass-err"
                            message={teamForm.errors.password}
                            errorKey={teamErrorPulse}
                            tone="on-light"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setAddTeamModalOpen(false)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={teamForm.processing}
                            className="credix-btn-purple h-[40px] px-5 text-[12.5px]"
                        >
                            {teamForm.processing ? t('audit.addingStaff') : t('audit.addStaffBtn')}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Confirm Remove Team Member */}
            <Modal
                open={Boolean(memberToRemove)}
                onClose={() => setMemberToRemove(null)}
                icon="person_remove"
                title={t('audit.removeStaffTitle')}
                subtitle={memberToRemove ? `${memberToRemove.name} (${memberToRemove.email})` : undefined}
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setMemberToRemove(null)}
                            className="credix-btn h-[40px] px-4 text-[12.5px]"
                        >
                            {t('security.cancel')}
                        </button>
                        <button
                            type="button"
                            disabled={updatingMemberId !== null}
                            onClick={confirmRemoveMember}
                            className="rounded-full bg-[#9B2C26] text-white px-5 h-[40px] font-label text-[12.5px] font-semibold hover:bg-[#7A1F1A]"
                        >
                            {t('audit.confirmRevokeStaffBtn')}
                        </button>
                    </>
                }
            >
                <p className="font-body text-[13.5px] text-[#355240]">
                    {memberToRemove
                        ? t('audit.removeStaffDesc', { name: memberToRemove.name, email: memberToRemove.email })
                        : ''}
                </p>
            </Modal>

            {/* Modal: Audit Log Detail */}
            <Modal
                open={Boolean(selectedLog)}
                onClose={() => setSelectedLog(null)}
                icon="policy"
                title={t('audit.logDetailTitle')}
                subtitle={selectedLog ? `${selectedLog.time} · ${selectedLog.actor}` : undefined}
                size="sm"
            >
                {selectedLog && (
                    <div className="flex flex-col gap-3">
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5">
                            <p className="font-label text-[11px] uppercase text-[#4A551F]">{t('audit.colAction')}</p>
                            <p className="font-body text-[13.5px] text-[#1F3D2B] mt-1">
                                {translateBackendText(selectedLog.action, t)}
                            </p>
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#1F3D2B]/12 p-3.5 flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                                <span className="font-label text-[11px] uppercase text-[#4A551F]">Hash SHA-256</span>
                                <button
                                    type="button"
                                    onClick={() => void handleCopyFullHash(selectedLog.fullHash)}
                                    className="font-label text-[12px] font-semibold text-[#4A551F] underline"
                                >
                                    {copiedHash ? t('security.copied') : t('audit.copyHashBtn')}
                                </button>
                            </div>
                            <code className="font-mono text-[11.5px] text-[#1F3D2B] break-all">
                                {selectedLog.fullHash}
                            </code>
                        </div>
                    </div>
                )}
            </Modal>
        </AppShell>
    );
}
