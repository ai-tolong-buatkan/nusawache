import { Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

export type SuperAdminTab = 'index' | 'users' | 'rbac' | 'audits';

const TABS: { key: SuperAdminTab; href: string; icon: string; labelKey: string }[] = [
    { key: 'index', href: '/admin', icon: 'admin_panel_settings', labelKey: 'adminUi.tabSummary' },
    { key: 'users', href: '/admin/users', icon: 'manage_accounts', labelKey: 'adminUi.tabUsers' },
    { key: 'rbac', href: '/admin/rbac', icon: 'key', labelKey: 'adminUi.tabRbac' },
    { key: 'audits', href: '/admin/audits', icon: 'policy', labelKey: 'adminUi.tabAudits' },
];

export function SuperAdminSubnav({ active }: { active: SuperAdminTab }) {
    const { t } = useTranslation();
    return (
        <nav
            aria-label={t('adminUi.subnavAria')}
            className="rounded-full bg-white border border-[#1F3D2B]/12 p-1.5 inline-flex items-center gap-1 overflow-x-auto max-w-full"
        >
            {TABS.map((tab) => {
                const isActive = tab.key === active;
                return (
                    <Link
                        key={tab.key}
                        href={tab.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={
                            isActive
                                ? 'inline-flex items-center gap-2 rounded-full bg-[#1F3D2B] px-4 py-2 font-label text-[12.5px] font-semibold text-[#FAF8F3] whitespace-nowrap shrink-0'
                                : 'inline-flex items-center gap-2 rounded-full px-4 py-2 font-label text-[12.5px] font-medium text-[#355240] hover:bg-[#FAF8F3] hover:text-[#1F3D2B] whitespace-nowrap shrink-0 transition-colors'
                        }
                    >
                        <span
                            className={`material-symbols-outlined text-[16px] ${
                                isActive ? 'text-[#ACBD5E]' : 'text-[#4A551F]'
                            }`}
                            aria-hidden="true"
                        >
                            {tab.icon}
                        </span>
                        <span>{t(tab.labelKey)}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
