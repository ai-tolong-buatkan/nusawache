import { Link } from '@inertiajs/react';

export type SuperAdminTab = 'index' | 'users' | 'rbac' | 'features' | 'subscriptions' | 'settings' | 'audits';

const TABS: { key: SuperAdminTab; href: string; icon: string; label: string }[] = [
    { key: 'index', href: '/admin', icon: 'admin_panel_settings', label: 'Ringkasan' },
    { key: 'users', href: '/admin/users', icon: 'manage_accounts', label: 'Kelola Akun' },
    { key: 'rbac', href: '/admin/rbac', icon: 'key', label: 'Hak Akses & SaaS' },
    { key: 'features', href: '/admin/features', icon: 'tune', label: 'Atur Fitur User' },
    { key: 'subscriptions', href: '/admin/subscriptions', icon: 'payments', label: 'Transaksi SaaS' },
    { key: 'settings', href: '/admin/settings', icon: 'settings', label: 'Konfigurasi' },
    { key: 'audits', href: '/admin/audits', icon: 'policy', label: 'Log Keamanan' },
];

export function SuperAdminSubnav({ active }: { active: SuperAdminTab }) {
    return (
        <nav
            aria-label="Menu Konsol Super Admin"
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
                        <span>{tab.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
