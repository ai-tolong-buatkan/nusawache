import { Link } from '@inertiajs/react';

export type SuperAdminTab = 'index' | 'users' | 'rbac' | 'audits';

const TABS: { key: SuperAdminTab; href: string; icon: string; label: string }[] = [
    { key: 'index', href: '/admin', icon: 'admin_panel_settings', label: 'Ringkasan & Maintenance' },
    { key: 'users', href: '/admin/users', icon: 'manage_accounts', label: 'Kelola Akun' },
    { key: 'rbac', href: '/admin/rbac', icon: 'key', label: 'Atur Hak Akses (RBAC)' },
    { key: 'audits', href: '/admin/audits', icon: 'policy', label: 'Log Keamanan & Audit' },
];

export function SuperAdminSubnav({ active }: { active: SuperAdminTab }) {
    return (
        <nav aria-label="Menu Konsol Super Admin" className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
                const isActive = tab.key === active;
                return (
                    <Link
                        key={tab.key}
                        href={tab.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={
                            isActive
                                ? 'inline-flex items-center gap-2 rounded-full bg-[#1F3D2B] px-4 py-2 font-label text-[13px] font-semibold text-[#FAF8F3]'
                                : 'inline-flex items-center gap-2 rounded-full optical-well px-4 py-2 font-label text-[13px] font-medium text-[#1F3D2B]/80 hover:text-[#1F3D2B]'
                        }
                    >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            {tab.icon}
                        </span>
                        <span>{tab.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
