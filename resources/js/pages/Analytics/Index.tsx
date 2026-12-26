import { Link } from '@inertiajs/react';
import { useState } from 'react';

import { SpringSlider, useSpringValue } from '../../components/SpringSlider';
import { usePrefersReducedMotion } from '../../hooks/useScrollMotion';
import { AppShell } from '../../layouts/AppShell';

interface SkuProp {
    sku_id: number;
    sku_code: string;
    sku_name: string;
    current_price_idr: number;
    hpp_per_unit_idr: number;
    channel_fee_per_unit_idr: number;
    cod_reserve_per_unit_idr: number;
    net_profit_per_unit_idr: number;
    net_margin_pct: number;
    classification: string;
}

interface CodRegionProp {
    province: string;
    total_cod_orders: number;
    returned_orders: number;
    rts_rate_pct: number;
    loss_idr: number;
    tone: 'urgent' | 'warning' | 'healthy';
    recommendation: string;
}

interface TariffAlertProp {
    platform: string;
    diff_bps: number;
    affected_skus: number;
    message: string;
}

interface AnalyticsProps {
    skus: SkuProp[];
    codHeatmap: CodRegionProp[];
    tariffAlerts: TariffAlertProp[];
    isTaxExempt: boolean;
    canViewFinancials: boolean;
}

function formatRp(val: number): string {
    const neg = val < 0;
    const formatted = Math.abs(Math.round(val)).toLocaleString('id-ID');
    return neg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function provinceCardClass(tone: 'urgent' | 'warning' | 'healthy'): string {
    if (tone === 'urgent') {
        return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#F7E4E2]/70 border border-[#9B2C26]/22';
    }
    if (tone === 'warning') {
        return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#F7EEDB]/75 border border-[#855718]/22';
    }
    return 'rounded-[18px] p-4 flex flex-col gap-2 bg-[#FAF8F3] border border-[#1F3D2B]/12';
}

function provinceRateClass(tone: 'urgent' | 'warning' | 'healthy'): string {
    if (tone === 'urgent') {
        return 'font-mono text-[13px] font-bold text-[#7A1F1A] tabular-nums';
    }
    if (tone === 'warning') {
        return 'font-mono text-[13px] font-bold text-[#613E0E] tabular-nums';
    }
    return 'font-mono text-[13px] font-bold text-[#15473E] tabular-nums';
}

function skuZoneLabel(classification: string): { text: string; color: string } {
    if (classification === 'bleeding') {
        return { text: 'Rugi', color: 'text-[#7A1F1A]' };
    }
    if (classification === 'thin') {
        return { text: 'Tipis', color: 'text-[#613E0E]' };
    }
    return { text: 'Sehat', color: 'text-[#15473E]' };
}

export default function AnalyticsIndex({
    skus,
    codHeatmap,
    tariffAlerts,
    isTaxExempt,
    canViewFinancials,
}: AnalyticsProps) {
    const [selectedSkuCode, setSelectedSkuCode] = useState(skus[0]?.sku_code ?? '');
    const [promo, setPromo] = useState(5);
    const [admin, setAdmin] = useState(8.5);
    const [affiliate, setAffiliate] = useState(6);
    const [codReturnPct, setCodReturnPct] = useState(6);
    const [ongkir, setOngkir] = useState(4000);
    const reducedMotion = usePrefersReducedMotion();

    const activeSku = skus.find((s) => s.sku_code === selectedSkuCode) ?? skus[0];
    const price = activeSku?.current_price_idr ?? 149_000;
    const hpp = activeSku?.hpp_per_unit_idr ?? 96_000;
    const pph22Pct = isTaxExempt ? 0 : 0.5;
    const totalFeePct = promo + admin + affiliate + pph22Pct;
    const codLossPerUnit = Math.round((codReturnPct / 100) * 22_000);
    const net = Math.round(price * (1 - totalFeePct / 100) - hpp - ongkir - codLossPerUnit);
    const marginNum = price > 0 ? (net / price) * 100 : 0;
    const breakEven = Math.round((hpp + ongkir + codLossPerUnit) / Math.max(0.15, 1 - totalFeePct / 100));

    const animatedNet = useSpringValue(net, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const animatedMargin = useSpringValue(marginNum, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const animatedBreakEven = useSpringValue(breakEven, { stiffness: 280, damping: 24, disabled: reducedMotion });
    const pct = animatedMargin.toFixed(1).replace('.', ',');
    const urgentZones = codHeatmap.filter((c) => c.tone === 'urgent').length;

    if (!canViewFinancials) {
        return (
            <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
                <section className="rounded-[24px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 p-7 sm:p-10 flex flex-col gap-4 max-w-[760px]">
                    <span className="font-label text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                        Akses Terbatas · Admin Gudang
                    </span>
                    <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.2] text-[#1F3D2B]">
                        Rincian HPP &amp; Margin Produk Disembunyikan
                    </h1>
                    <p className="font-body text-[15.5px] leading-[1.6] text-[#1F3D2B]/82">
                        Data harga pokok penjualan (HPP), simulasi komisi promo, dan margin bersih per SKU hanya dapat
                        dibuka oleh Pemilik Toko, Admin Keuangan, atau Akuntan Eksternal.
                    </p>
                    <div className="pt-2">
                        <Link href="/ingest" className="credix-btn-solid">
                            Buka Brankas Bukti Packing
                        </Link>
                    </div>
                </section>
            </AppShell>
        );
    }

    return (
        <AppShell activeNav="analytics" breadcrumb="Margin & COD Lab">
            <div>
                <h1 className="font-display text-display-lg-mobile xl:text-display-lg text-[#1F3D2B] leading-tight">
                    Simulasi <span className="text-[#4A551F]">Margin &amp; Wilayah COD</span>
                </h1>
                <p className="font-body text-[14.5px] text-[#1F3D2B]/78 mt-1">
                    Uji dampak program promo beserta PPh 22 PMK 37/2025 sebelum tayang, pantau wilayah retur COD tinggi,
                    dan cek perubahan biaya layanan marketplace.
                </p>
            </div>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* T2 What-If Promo & COD Margin Simulator */}
                <div className="lg:col-span-5 credix-card rounded-[24px] p-6 flex flex-col justify-between gap-4">
                    <div className="border-b border-[#1F3D2B]/12 pb-3 flex flex-col gap-2">
                        <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                            Simulasi Promo &amp; Titik Impas Harga
                        </h2>
                        <label htmlFor="sim-sku-select" className="sr-only">
                            Pilih SKU yang disimulasikan
                        </label>
                        <select
                            id="sim-sku-select"
                            value={selectedSkuCode}
                            onChange={(e) => setSelectedSkuCode(e.target.value)}
                            className="rounded-[12px] bg-[#E8DCC4]/55 border border-[#1F3D2B]/14 px-3 py-2 font-label text-[13px] text-[#1F3D2B]"
                        >
                            {skus.map((sku) => (
                                <option key={sku.sku_code} value={sku.sku_code}>
                                    {sku.sku_code} ({formatRp(sku.current_price_idr)})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-3">
                        <SpringSlider
                            id="sim-promo"
                            label="Diskon Voucher Toko"
                            value={promo}
                            min={0}
                            max={25}
                            displayValue={`${promo}%`}
                            onChange={setPromo}
                        />
                        <SpringSlider
                            id="sim-admin"
                            label="Biaya Admin & Program Promo"
                            value={admin}
                            min={4}
                            max={16}
                            step={0.5}
                            displayValue={`${String(admin).replace('.', ',')}%`}
                            onChange={setAdmin}
                        />
                        <SpringSlider
                            id="sim-affiliate"
                            label="Komisi Kreator Afiliasi"
                            value={affiliate}
                            min={0}
                            max={20}
                            displayValue={`${affiliate}%`}
                            onChange={setAffiliate}
                        />
                        <SpringSlider
                            id="sim-cod"
                            label="Estimasi Rasio Retur COD"
                            value={codReturnPct}
                            min={0}
                            max={30}
                            displayValue={`${codReturnPct}%`}
                            onChange={setCodReturnPct}
                        />
                        <SpringSlider
                            id="sim-ongkir"
                            label="Subsidi Ongkir Toko"
                            value={ongkir}
                            min={0}
                            max={15000}
                            step={1000}
                            displayValue={formatRp(ongkir)}
                            onChange={setOngkir}
                        />
                    </div>

                    <div className="rounded-[20px] bg-[#1F3D2B] p-5 text-[#FAF8F3] border border-[#E8DCC4]/15 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <p className="font-label text-[11.5px] uppercase tracking-wider text-[#ACBD5E]">
                                    Laba Bersih per Unit (PPh 22: {pph22Pct}%)
                                </p>
                                <p className="font-mono text-[24px] font-bold text-white tabular-nums mt-0.5">
                                    {formatRp(animatedNet)} / pcs
                                </p>
                            </div>
                            <span
                                className={
                                    marginNum < 0
                                        ? 'font-mono text-[18px] font-bold text-[#F2B8B3] tabular-nums'
                                        : marginNum < 5
                                          ? 'font-mono text-[18px] font-bold text-[#E8DCC4] tabular-nums'
                                          : 'font-mono text-[18px] font-bold text-[#ACBD5E] tabular-nums'
                                }
                            >
                                {pct}%
                            </span>
                        </div>
                        <p className="font-mono text-[12px] text-[#E8DCC4]/90 border-t border-[#E8DCC4]/15 pt-2 tabular-nums">
                            Harga impas minimum (break-even): {formatRp(animatedBreakEven)}
                        </p>
                        {marginNum < 5 && (
                            <p className="font-body text-[12px] text-[#F2B8B3] leading-snug">
                                Peringatan margin tipis/rugi (&lt;5%): kombinasi promo dan retur COD ini berisiko
                                menggerus kas. Kurangi diskon atau naikkan harga jual mendekati {formatRp(breakEven)}.
                            </p>
                        )}
                    </div>
                </div>

                {/* T1 COD High-Return Region Heatmap */}
                <div className="lg:col-span-7 credix-card rounded-[24px] p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F3D2B]/12 pb-3">
                        <div>
                            <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                                Peta Wilayah Retur COD &amp; Kerugian Ongkir + Kemasan
                            </h2>
                            <p className="font-body text-[13px] text-[#355240]">
                                Dihitung dari transaksi COD gagal kirim pada basis data toko Anda
                            </p>
                        </div>
                        <span className="font-mono text-[12.5px] font-semibold text-[#7A1F1A] tabular-nums">
                            {urgentZones} provinsi zona merah
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {codHeatmap.map((item) => (
                            <div key={item.province} className={provinceCardClass(item.tone)}>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-title text-[15px] font-semibold text-[#1F3D2B]">
                                        {item.province}
                                    </span>
                                    <span className={provinceRateClass(item.tone)}>
                                        {item.rts_rate_pct.toFixed(1).replace('.', ',')}%
                                    </span>
                                </div>
                                <p className="font-mono text-[11.5px] text-[#4A551F] font-medium tabular-nums">
                                    {item.returned_orders}/{item.total_cod_orders} paket retur · Rugi{' '}
                                    {formatRp(item.loss_idr)}
                                </p>
                                <p className="font-body text-[12.5px] text-[#355240] leading-snug">
                                    {item.recommendation}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* F4 Unit Economics Ledger */}
            <section className="credix-card rounded-[24px] p-6 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-[#1F3D2B]/12 pb-3">
                    <h2 className="font-title text-headline-md font-semibold text-[#1F3D2B]">
                        Rincian Ekonomi Unit per SKU
                    </h2>
                    <span className="font-mono text-[12.5px] font-semibold text-[#4A551F] tabular-nums">
                        {skus.length} SKU terdata
                    </span>
                </div>

                <div tabIndex={0} role="region" aria-label="Tabel ekonomi unit per SKU" className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-[#1F3D2B]/12 font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                                <th className="py-2.5 pr-4">SKU &amp; Produk</th>
                                <th className="py-2.5 pr-4 text-right">Harga Jual</th>
                                <th className="py-2.5 pr-4 text-right">HPP + Kemas</th>
                                <th className="py-2.5 pr-4 text-right">Potongan Kanal</th>
                                <th className="py-2.5 pr-4 text-right">Cadangan Retur COD</th>
                                <th className="py-2.5 pr-4 text-right">Laba Bersih / Unit</th>
                                <th className="py-2.5 text-right">Kondisi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1F3D2B]/10 font-mono text-[12.5px] tabular-nums">
                            {skus.map((row) => {
                                const positive = row.net_margin_pct >= 0;
                                const zone = skuZoneLabel(row.classification);
                                return (
                                    <tr key={row.sku_code}>
                                        <td className="py-3 pr-4">
                                            <p className="font-semibold text-[#1F3D2B]">{row.sku_code}</p>
                                            <p className="font-body text-[11.5px] text-[#355240]">{row.sku_name}</p>
                                        </td>
                                        <td className="py-3 pr-4 text-right">{formatRp(row.current_price_idr)}</td>
                                        <td className="py-3 pr-4 text-right">{formatRp(row.hpp_per_unit_idr)}</td>
                                        <td className="py-3 pr-4 text-right">
                                            {formatRp(row.channel_fee_per_unit_idr)}
                                        </td>
                                        <td className="py-3 pr-4 text-right">
                                            {formatRp(row.cod_reserve_per_unit_idr)}
                                        </td>
                                        <td
                                            className={
                                                positive
                                                    ? 'py-3 pr-4 text-right text-[#15473E] font-semibold'
                                                    : 'py-3 pr-4 text-right text-[#7A1F1A] font-semibold'
                                            }
                                        >
                                            {formatRp(row.net_profit_per_unit_idr)} (
                                            {row.net_margin_pct.toFixed(1).replace('.', ',')}%)
                                        </td>
                                        <td
                                            className={`py-3 text-right font-body text-[12px] font-semibold ${zone.color}`}
                                        >
                                            {zone.text}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* T6 Tariff Drift Watcher */}
            {tariffAlerts.map((alert) => (
                <section
                    key={alert.platform}
                    className="rounded-[20px] bg-[#E8DCC4]/75 border border-[#1F3D2B]/14 px-6 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                    <p className="font-body text-[13.5px] font-semibold text-[#613E0E]">{alert.message}</p>
                    <Link
                        href="/approvals"
                        className="font-label text-[12.5px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                    >
                        {alert.affected_skus} SKU terdampak · Tinjau di Gerbang B
                    </Link>
                </section>
            ))}
        </AppShell>
    );
}
