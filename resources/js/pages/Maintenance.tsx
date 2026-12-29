import { Link } from '@inertiajs/react';

import { NusawacheLogo } from '../components/NusawacheLogo';

interface MaintenancePageProps {
    maintenance: {
        enabled: boolean;
        message: string;
        estimated_duration?: string;
        scheduled_start_wib?: string | null;
        scheduled_end_wib?: string | null;
        updated_by?: string | null;
        updated_at?: string | null;
    };
}

export default function Maintenance({ maintenance }: MaintenancePageProps) {
    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col justify-between p-6">
            <header className="credix-container w-full flex items-center justify-between pt-2">
                <NusawacheLogo variant="adaptive" />
                <span className="credix-tag">HTTP 503 · Pemeliharaan</span>
            </header>

            <main className="credix-container w-full flex justify-center py-12">
                <div className="w-full max-w-[640px] rounded-[24px] p-8 sm:p-10 bg-[#1F3D2B] text-[#FAF8F3] relative overflow-hidden credix-shadow">
                    <img
                        src="/images/credix/hero-canopy.jpg"
                        alt=""
                        width={1200}
                        height={720}
                        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40"
                    />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#13261B]/72" />

                    <div className="relative z-10 flex flex-col gap-5">
                        <span className="inline-flex w-fit rounded-full border border-[#E8DCC4]/30 bg-white/10 px-3.5 py-1 font-mono text-[12px] text-[#E8DCC4]">
                            Nusawache · Mode Maintenance Platform
                        </span>

                        <h1 className="font-display text-[30px] sm:text-[38px] font-semibold leading-[1.18]">
                            Sistem Sedang Dalam Pemeliharaan Terjadwal
                        </h1>

                        <p className="font-body text-[15.5px] leading-[1.6] text-[#E8DCC4]">
                            {maintenance?.message ||
                                'Platform Nusawache sedang dalam pemeliharaan terjadwal oleh Super Admin. Data transaksi, bukti gudang, dan arsip pajak tetap aman.'}
                        </p>

                        {(maintenance?.estimated_duration ||
                            maintenance?.scheduled_start_wib ||
                            maintenance?.scheduled_end_wib) && (
                            <div className="flex flex-wrap gap-2">
                                {maintenance.estimated_duration && (
                                    <span className="rounded-full bg-white/12 border border-[#E8DCC4]/25 px-3 py-1 font-mono text-[12px] text-[#ACBD5E]">
                                        Estimasi: {maintenance.estimated_duration}
                                    </span>
                                )}
                                {maintenance.scheduled_end_wib && (
                                    <span className="rounded-full bg-white/12 border border-[#E8DCC4]/25 px-3 py-1 font-mono text-[12px] text-[#E8DCC4]">
                                        Selesai: {maintenance.scheduled_end_wib}
                                    </span>
                                )}
                            </div>
                        )}

                        {(maintenance?.updated_at || maintenance?.updated_by) && (
                            <p className="font-mono text-[12px] text-[#E8DCC4]/80">
                                Diperbarui {maintenance.updated_at ?? ''}
                                {maintenance.updated_by ? ` · ${maintenance.updated_by}` : ''}
                            </p>
                        )}

                        <div className="pt-2 flex flex-wrap items-center gap-3">
                            <Link href="/admin/login" className="credix-btn">
                                Masuk sebagai Super Admin
                            </Link>
                        </div>
                    </div>
                </div>
            </main>

            <footer className="credix-container w-full text-center font-mono text-[12px] text-[#1F3D2B]/65 pb-2">
                Nusawache · Audit Pencairan &amp; Kepatuhan Pajak UMKM PMK 37/2025
            </footer>
        </div>
    );
}
