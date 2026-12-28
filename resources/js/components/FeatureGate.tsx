import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { SaasPlanTier, SharedPageProps } from '../layouts/AppShell';
import { PlanTierBadge } from './StatusBadge';

const TIER_RANK: Record<SaasPlanTier, number> = {
    free: 0,
    plus: 1,
    pro: 2,
};

export interface FeatureAccessState {
    hasPermission: boolean;
    meetsTier: boolean;
    canAct: boolean;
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
    const planTier: SaasPlanTier = page.props.auth?.planTier ?? 'pro';
    const dynamicTier = permission ? page.props.auth?.permissionTiers?.[permission] : undefined;
    const requiredTier: SaasPlanTier =
        dynamicTier === 'free' || dynamicTier === 'plus' || dynamicTier === 'pro' ? dynamicTier : minTier;

    const isSuperAdmin = user?.role === 'super_admin';
    const hasPermission =
        !permission || isSuperAdmin || !Array.isArray(permissions) || permissions.includes(permission);
    const meetsTier = isSuperAdmin || TIER_RANK[planTier] >= TIER_RANK[requiredTier];

    return {
        hasPermission,
        meetsTier,
        canAct: hasPermission && meetsTier,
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

    if (!access.meetsTier || (enforceLock && !access.hasPermission)) {
        const tierLabel = access.requiredTier === 'pro' ? 'Pro' : access.requiredTier === 'plus' ? 'Plus' : 'Free';
        const showUpgrade = !access.meetsTier || userRole === 'owner';

        return (
            <section
                data-feature-key={featureKey}
                data-spatie-permission={permission}
                data-min-tier={access.requiredTier}
                className={`rounded-[22px] bg-[#FAF8F3] border border-[#1F3D2B]/14 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 ${className}`}
            >
                <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-[12px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                            {!access.meetsTier ? 'workspace_premium' : 'lock'}
                        </span>
                    </div>
                    <div className="min-w-0">
                        <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                            {title ?? t('common.featureTierTitle', { tier: tierLabel })}
                        </p>
                        <p className="font-body text-[13px] text-[#355240] mt-0.5">
                            {!access.meetsTier
                                ? t('common.featureTierDesc', { tier: tierLabel })
                                : t('common.featureRoleDesc')}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <PlanTierBadge tier={access.requiredTier} />
                    {showUpgrade && (
                        <Link
                            href={`/billing?plan=${access.requiredTier === 'free' ? 'plus' : access.requiredTier}`}
                            className="min-h-[38px] rounded-full bg-[#1F3D2B] text-[#FAF8F3] hover:bg-[#13261B] px-4 font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                upgrade
                            </span>
                            <span>{t('common.upgradePlan')}</span>
                        </Link>
                    )}
                </div>
            </section>
        );
    }

    return (
        <div
            data-feature-key={featureKey}
            data-spatie-permission={permission}
            data-min-tier={access.requiredTier}
            className={className}
        >
            {typeof children === 'function' ? children(access) : children}
        </div>
    );
}
