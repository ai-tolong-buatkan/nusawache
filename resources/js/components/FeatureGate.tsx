import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { SaasPlanTier, SharedPageProps } from '../layouts/AppShell';
import { PlanTierBadge, StatusBadge } from './StatusBadge';

const TIER_RANK: Record<SaasPlanTier, number> = {
    free: 0,
    plus: 1,
    pro: 2,
};

export type FeatureLockReason = 'tier_locked' | 'admin_denied' | 'role_missing' | null;

export interface FeatureAccessState {
    hasPermission: boolean;
    hasRoleCapability: boolean;
    meetsTier: boolean;
    isAdminAllowed: boolean;
    isAdminDenied: boolean;
    canAct: boolean;
    lockReason: FeatureLockReason;
    planTier: SaasPlanTier;
    requiredTier: SaasPlanTier;
}

export function useFeatureAccess({
    permission,
    minTier = 'free',
}: {
    permission?: string;
    minTier?: SaasPlanTier;
}): FeatureAccessState {
    const page = usePage<SharedPageProps>();
    const user = page.props.auth?.user ?? null;
    const permissions = page.props.auth?.permissions;
    const rolePermissions = page.props.auth?.rolePermissions;
    const userAllowed = page.props.auth?.userAllowedPermissions ?? [];
    const userDenied = page.props.auth?.userDeniedPermissions ?? [];
    const planTier: SaasPlanTier = page.props.auth?.planTier ?? 'pro';
    const dynamicTier = permission ? page.props.auth?.permissionTiers?.[permission] : undefined;
    const requiredTier: SaasPlanTier =
        dynamicTier === 'free' || dynamicTier === 'plus' || dynamicTier === 'pro' ? dynamicTier : minTier;

    const isSuperAdmin = user?.role === 'super_admin';
    const isAdminDenied = Boolean(permission && !isSuperAdmin && userDenied.includes(permission));
    const isAdminAllowed = Boolean(permission && userAllowed.includes(permission));
    const hasPermission =
        !permission || isSuperAdmin || !Array.isArray(permissions) || permissions.includes(permission);
    const hasRoleCapability =
        !permission ||
        isSuperAdmin ||
        isAdminAllowed ||
        !Array.isArray(rolePermissions) ||
        rolePermissions.includes(permission);
    const meetsTier = isSuperAdmin || isAdminAllowed || TIER_RANK[planTier] >= TIER_RANK[requiredTier];
    const canAct = !isAdminDenied && hasPermission && meetsTier;

    let lockReason: FeatureLockReason = null;
    if (!canAct) {
        if (isAdminDenied) {
            lockReason = 'admin_denied';
        } else if (!hasRoleCapability) {
            lockReason = 'role_missing';
        } else if (!meetsTier) {
            lockReason = 'tier_locked';
        } else {
            lockReason = 'role_missing';
        }
    }

    return {
        hasPermission,
        hasRoleCapability,
        meetsTier,
        isAdminAllowed,
        isAdminDenied,
        canAct,
        lockReason,
        planTier,
        requiredTier,
    };
}

interface FeatureGateProps {
    featureKey: string;
    permission?: string;
    minTier?: SaasPlanTier;
    enforceLock?: boolean;
    title?: string;
    className?: string;
    children: ReactNode | ((access: FeatureAccessState) => ReactNode);
}

export function FeatureGate({
    featureKey,
    permission,
    minTier = 'free',
    enforceLock = true,
    title,
    className = '',
    children,
}: FeatureGateProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const userRole = page.props.auth?.user?.role;
    const access = useFeatureAccess({ permission, minTier });

    const isLocked = enforceLock && !access.canAct;

    if (isLocked) {
        const tierLabel = access.requiredTier === 'pro' ? 'Pro' : access.requiredTier === 'plus' ? 'Plus' : 'Free';
        const showUpgrade =
            access.lockReason !== 'admin_denied' &&
            (access.lockReason === 'tier_locked' || (!access.meetsTier && userRole === 'owner'));
        const upgradeTier = access.requiredTier === 'free' ? 'plus' : access.requiredTier;

        const lockIcon =
            access.lockReason === 'admin_denied'
                ? 'block'
                : access.lockReason === 'tier_locked'
                  ? 'workspace_premium'
                  : 'lock';

        const lockHeadline =
            access.lockReason === 'admin_denied'
                ? (title ?? 'Fitur Dibatasi Admin')
                : (title ?? `Fitur Paket ${tierLabel}`);

        const lockDescription =
            access.lockReason === 'admin_denied'
                ? `Dinonaktifkan oleh Super Admin untuk akun Anda${permission ? ` (${permission})` : ''}.`
                : access.lockReason === 'tier_locked'
                  ? `Pratinjau nonaktif. Upgrade ke paket ${tierLabel} untuk mengaktifkan fitur ini.`
                  : `Izin Spatie${permission ? ` (${permission})` : ''} belum aktif untuk peran akun Anda.`;

        return (
            <div
                data-feature-key={featureKey}
                data-spatie-permission={permission}
                data-min-tier={access.requiredTier}
                data-feature-locked="true"
                className={`flex flex-col gap-3 ${className}`}
            >
                <div className="rounded-[20px] bg-[#F7EEDB]/85 border border-[#855718]/25 px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-[11px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                {lockIcon}
                            </span>
                        </div>
                        <div className="min-w-0">
                            <p className="font-title text-[14px] font-semibold text-[#1F3D2B]">{lockHeadline}</p>
                            <p className="font-body text-[12.5px] text-[#355240]">{lockDescription}</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <StatusBadge tone={access.lockReason === 'admin_denied' ? 'danger' : 'warn'} icon="lock">
                            Nonaktif
                        </StatusBadge>
                        <PlanTierBadge tier={access.requiredTier} />
                        {showUpgrade && (
                            <Link
                                href={`/billing?plan=${upgradeTier}`}
                                className="min-h-[36px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-4 font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    upgrade
                                </span>
                                <span>{t('common.upgradePlan')}</span>
                            </Link>
                        )}
                    </div>
                </div>

                {/* Full feature preview rendered in disabled + inert state */}
                <div
                    aria-disabled="true"
                    inert
                    className="pointer-events-none select-none opacity-60 saturate-[0.65] transition-opacity"
                >
                    {typeof children === 'function' ? children(access) : children}
                </div>
            </div>
        );
    }

    return (
        <div
            data-feature-key={featureKey}
            data-spatie-permission={permission}
            data-min-tier={access.requiredTier}
            data-feature-locked="false"
            className={className}
        >
            {typeof children === 'function' ? children(access) : children}
        </div>
    );
}
