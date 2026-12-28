import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { SaasPricingSection } from '../components/SaasPricingSection';
import type { MidtransClientProp, SaasPlanProp } from '../lib/midtransSnap';

interface PricingPageProps {
    signedIn: boolean;
    currentPlan?: string | null;
    canPurchase?: boolean;
    plans: SaasPlanProp[];
    midtrans: MidtransClientProp;
}

const ASSURANCES = [
    {
        icon: 'payments',
        title: 'Aktivasi Otomatis via Midtrans',
        desc: 'Begitu pembayaran QRIS, Virtual Account, e-Wallet, atau Kartu Kredit terverifikasi, kapasitas paket langsung aktif tanpa tunggu manual.',
    },
    {
        icon: 'groups',
        title: 'Satu Paket untuk Seluruh Tim',
        desc: 'Upgrade dari akun Owner UMKM langsung berlaku bagi Staf Keuangan, Staf Gudang, dan Akuntan Pajak dalam workspace yang sama.',
    },
    {
        icon: 'history_edu',
        title: 'Tercatat di Jejak Audit SHA-256',
        desc: 'Setiap transaksi dan perubahan paket tersimpan permanen di menu Paket & Tagihan serta Audit Trail untuk kebutuhan pembukuan toko.',
    },
] as const;

export default function Pricing({
    signedIn,
    currentPlan = null,
    canPurchase = false,
    plans,
    midtrans,
}: PricingPageProps) {
    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col">
            <CredixNavbar mode="solid" activeRoute="pricing" signedIn={signedIn} />

            <main className="flex-1 pt-[110px] sm:pt-[128px] pb-[84px]">
                <section className="credix-container flex flex-col gap-10">
                    <div className="flex flex-col items-center text-center gap-3 max-w-[700px] mx-auto">
                        <span className="font-label text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            Paket SaaS Nusawache
                        </span>
                        <h1 className="font-display text-[34px] sm:text-[50px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1F3D2B]">
                            Paket Transparan untuk Setiap Skala Toko UMKM
                        </h1>
                        <p className="font-body text-[16px] leading-[1.55] text-[#355240]">
                            Mulai gratis untuk audit pencairan dasar, lalu tingkatkan ke Plus atau Pro saat toko butuh
                            kontrol margin tim dan kepatuhan PPh 22 PMK 37/2025.
                        </p>
                    </div>

                    <SaasPricingSection
                        plans={plans}
                        signedIn={signedIn}
                        currentPlan={currentPlan}
                        canPurchase={canPurchase}
                        midtrans={midtrans}
                        variant="public"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4">
                        {ASSURANCES.map((item) => (
                            <div
                                key={item.title}
                                className="rounded-[20px] bg-white border border-[#1F3D2B]/12 p-5 flex flex-col gap-2.5"
                            >
                                <div className="w-10 h-10 rounded-[12px] bg-[#1F3D2B] text-[#ACBD5E] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        {item.icon}
                                    </span>
                                </div>
                                <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">{item.title}</h2>
                                <p className="font-body text-[13.5px] leading-[1.55] text-[#355240]">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </section>
            </main>

            <CredixFooter />
        </div>
    );
}
