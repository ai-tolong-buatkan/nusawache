import { router } from '@inertiajs/react';
import { Fragment, useState } from 'react';

import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { FaqStackingCards } from '../components/FaqStackingCards';
import { SaasPricingSection } from '../components/SaasPricingSection';
import { usePricingContent, type MatrixCellValue } from '../i18n/pricingContent';
import type { MidtransClientProp, SaasPlanProp } from '../lib/midtransSnap';

interface PricingPageProps {
    signedIn: boolean;
    currentPlan?: string | null;
    canPurchase?: boolean;
    plans: SaasPlanProp[];
    midtrans: MidtransClientProp;
}

const ASSURANCE_ICONS = ['payments', 'groups', 'history_edu'] as const;

function MatrixCell({
    value,
    includedLabel,
    notIncludedLabel,
    highlight = false,
}: {
    value: MatrixCellValue;
    includedLabel: string;
    notIncludedLabel: string;
    highlight?: boolean;
}) {
    if (typeof value === 'string') {
        return (
            <span className={`font-label text-[13px] font-semibold ${highlight ? 'text-[#1F3D2B]' : 'text-[#355240]'}`}>
                {value}
            </span>
        );
    }

    if (value) {
        return (
            <span className="inline-flex items-center justify-center" title={includedLabel}>
                <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
                        highlight ? 'bg-[#1F3D2B] text-[#C2D275]' : 'bg-[#EDF1DC] text-[#1F3D2B]'
                    }`}
                >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        check
                    </span>
                </span>
                <span className="sr-only">{includedLabel}</span>
            </span>
        );
    }

    return (
        <span className="inline-flex items-center justify-center text-[#1F3D2B]/35" title={notIncludedLabel}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                horizontal_rule
            </span>
            <span className="sr-only">{notIncludedLabel}</span>
        </span>
    );
}

export default function Pricing({
    signedIn,
    currentPlan = null,
    canPurchase = false,
    plans,
    midtrans,
}: PricingPageProps) {
    const { page: copy } = usePricingContent();
    const [enteringSandbox, setEnteringSandbox] = useState(false);

    const enterSandbox = () => {
        setEnteringSandbox(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEnteringSandbox(false) });
    };

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body flex flex-col overflow-x-clip">
            <CredixNavbar mode="solid" activeRoute="pricing" signedIn={signedIn} />

            <main className="flex-1 pt-[110px] sm:pt-[128px]">
                <section className="credix-container flex flex-col gap-10 pb-[64px]">
                    <div className="flex flex-col items-center text-center gap-3 max-w-[700px] mx-auto">
                        <span className="font-label text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                            {copy.eyebrow}
                        </span>
                        <h1 className="font-display text-[34px] sm:text-[50px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1F3D2B]">
                            {copy.title}
                        </h1>
                        <p className="font-body text-[16px] leading-[1.55] text-[#355240]">{copy.subtitle}</p>
                    </div>

                    <SaasPricingSection
                        plans={plans}
                        signedIn={signedIn}
                        currentPlan={currentPlan}
                        canPurchase={canPurchase}
                        midtrans={midtrans}
                        variant="public"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
                        {copy.assurances.map((item, idx) => (
                            <div
                                key={item.title}
                                className="rounded-[16px] bg-white border border-[#1F3D2B]/14 p-5 flex flex-col gap-2.5"
                            >
                                <div className="w-10 h-10 rounded-[10px] bg-[#1F3D2B] text-[#C2D275] inline-flex items-center justify-center">
                                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                        {ASSURANCE_ICONS[idx]}
                                    </span>
                                </div>
                                <h2 className="font-title text-[16px] font-semibold text-[#1F3D2B]">{item.title}</h2>
                                <p className="font-body text-[13.5px] leading-[1.55] text-[#355240]">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Detailed Plan Comparison Matrix (sourced from src/models/rbac.rs) */}
                <section
                    id="perbandingan"
                    className="py-[68px] sm:py-[80px] border-y border-[#1F3D2B]/12 bg-[#F4EFE4]/55 scroll-mt-20"
                >
                    <div className="credix-container flex flex-col gap-8">
                        <div className="flex flex-col gap-2.5 max-w-[660px]">
                            <span className="font-label text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                {copy.matrixEyebrow}
                            </span>
                            <h2 className="font-display text-[28px] sm:text-[40px] font-semibold leading-[1.18] tracking-[-0.02em] text-[#1F3D2B]">
                                {copy.matrixTitle}
                            </h2>
                            <p className="font-body text-[15px] leading-[1.6] text-[#355240]">{copy.matrixDesc}</p>
                        </div>

                        {/* Desktop comparison table */}
                        <div className="hidden md:block w-full rounded-[16px] border border-[#1F3D2B]/16 bg-white overflow-x-auto">
                            <table className="w-full min-w-[680px] border-collapse text-start">
                                <caption className="sr-only">{copy.matrixCaption}</caption>
                                <thead>
                                    <tr className="border-b border-[#1F3D2B]/14">
                                        <th
                                            scope="col"
                                            className="w-[46%] px-5 py-4 text-start font-display text-[15px] font-semibold text-[#1F3D2B]"
                                        >
                                            {copy.matrixFeatureCol}
                                        </th>
                                        <th
                                            scope="col"
                                            className="w-[18%] px-4 py-4 text-center font-display text-[15px] font-semibold text-[#1F3D2B]"
                                        >
                                            Free
                                            <span className="mt-0.5 block font-mono text-[12px] font-normal text-[#355240] tabular-nums">
                                                Rp 0
                                            </span>
                                        </th>
                                        <th
                                            scope="col"
                                            className="w-[18%] bg-[#F2EBDC]/75 px-4 py-4 text-center font-display text-[15px] font-semibold text-[#1F3D2B]"
                                        >
                                            Plus
                                            <span className="mt-0.5 block font-mono text-[12px] font-normal text-[#355240] tabular-nums">
                                                Rp 149.000{copy.matrixPerMonth}
                                            </span>
                                        </th>
                                        <th
                                            scope="col"
                                            className="w-[18%] bg-[#1F3D2B] px-4 py-4 text-center font-display text-[15px] font-semibold text-[#FAF8F3]"
                                        >
                                            Pro
                                            <span className="mt-0.5 block font-mono text-[12px] font-normal text-[#C2D275] tabular-nums">
                                                Rp 349.000{copy.matrixPerMonth}
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {copy.groups.map((section) => (
                                        <Fragment key={section.group}>
                                            <tr className="border-t border-[#1F3D2B]/12 bg-[#FAF8F3]">
                                                <th
                                                    colSpan={4}
                                                    scope="colgroup"
                                                    className="px-5 py-2.5 text-start font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]"
                                                >
                                                    {section.group}
                                                </th>
                                            </tr>
                                            {section.rows.map((row) => (
                                                <tr
                                                    key={row.feature}
                                                    className="border-t border-[#1F3D2B]/10 align-middle"
                                                >
                                                    <th scope="row" className="px-5 py-3.5 text-start font-normal">
                                                        <div className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                                            {row.feature}
                                                        </div>
                                                        <div className="mt-0.5 font-body text-[12.5px] leading-[1.45] text-[#355240]">
                                                            {row.detail}
                                                        </div>
                                                    </th>
                                                    <td className="px-4 py-3.5 text-center">
                                                        <MatrixCell
                                                            value={row.free}
                                                            includedLabel={copy.included}
                                                            notIncludedLabel={copy.notIncluded}
                                                        />
                                                    </td>
                                                    <td className="bg-[#F2EBDC]/40 px-4 py-3.5 text-center">
                                                        <MatrixCell
                                                            value={row.plus}
                                                            includedLabel={copy.included}
                                                            notIncludedLabel={copy.notIncluded}
                                                        />
                                                    </td>
                                                    <td className="bg-[#1F3D2B]/[0.04] px-4 py-3.5 text-center">
                                                        <MatrixCell
                                                            value={row.pro}
                                                            includedLabel={copy.included}
                                                            notIncludedLabel={copy.notIncluded}
                                                            highlight
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile stacked comparison list (no horizontal scroll or clipped text) */}
                        <div className="flex flex-col gap-5 md:hidden">
                            {copy.groups.map((section) => (
                                <div
                                    key={section.group}
                                    className="rounded-[16px] border border-[#1F3D2B]/16 bg-white overflow-hidden"
                                >
                                    <div className="border-b border-[#1F3D2B]/12 bg-[#FAF8F3] px-4 py-2.5 font-label text-[12px] font-semibold uppercase tracking-[0.05em] text-[#4A551F]">
                                        {section.group}
                                    </div>
                                    <ul className="divide-y divide-[#1F3D2B]/10">
                                        {section.rows.map((row) => (
                                            <li key={row.feature} className="px-4 py-3.5 flex flex-col gap-2.5">
                                                <div>
                                                    <div className="font-title text-[14px] font-semibold text-[#1F3D2B]">
                                                        {row.feature}
                                                    </div>
                                                    <div className="mt-0.5 font-body text-[12.5px] leading-[1.45] text-[#355240]">
                                                        {row.detail}
                                                    </div>
                                                </div>
                                                <dl className="grid grid-cols-3 gap-2 pt-1">
                                                    <div className="rounded-[8px] border border-[#1F3D2B]/10 bg-[#FAF8F3] px-2 py-1.5 text-center">
                                                        <dt className="font-label text-[11px] font-medium text-[#355240]">
                                                            Free
                                                        </dt>
                                                        <dd className="mt-1 flex justify-center">
                                                            <MatrixCell
                                                                value={row.free}
                                                                includedLabel={copy.included}
                                                                notIncludedLabel={copy.notIncluded}
                                                            />
                                                        </dd>
                                                    </div>
                                                    <div className="rounded-[8px] border border-[#1F3D2B]/12 bg-[#F2EBDC]/60 px-2 py-1.5 text-center">
                                                        <dt className="font-label text-[11px] font-semibold text-[#1F3D2B]">
                                                            Plus
                                                        </dt>
                                                        <dd className="mt-1 flex justify-center">
                                                            <MatrixCell
                                                                value={row.plus}
                                                                includedLabel={copy.included}
                                                                notIncludedLabel={copy.notIncluded}
                                                            />
                                                        </dd>
                                                    </div>
                                                    <div className="rounded-[8px] border border-[#1F3D2B]/20 bg-[#EDF1DC]/70 px-2 py-1.5 text-center">
                                                        <dt className="font-label text-[11px] font-semibold text-[#1F3D2B]">
                                                            Pro
                                                        </dt>
                                                        <dd className="mt-1 flex justify-center">
                                                            <MatrixCell
                                                                value={row.pro}
                                                                includedLabel={copy.included}
                                                                notIncludedLabel={copy.notIncluded}
                                                                highlight
                                                            />
                                                        </dd>
                                                    </div>
                                                </dl>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Billing & Subscription FAQ */}
                <section id="faq-paket" className="py-[68px] sm:py-[84px] scroll-mt-20">
                    <div className="credix-container flex flex-col gap-10">
                        <div className="flex flex-col items-center text-center gap-2.5 max-w-[640px] mx-auto">
                            <span className="font-label text-[13px] font-semibold uppercase tracking-[0.06em] text-[#4A551F]">
                                {copy.faqEyebrow}
                            </span>
                            <h2 className="font-display text-[28px] sm:text-[40px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]">
                                {copy.faqTitle}
                            </h2>
                            <p className="font-body text-[15px] leading-[1.6] text-[#355240]">{copy.faqDesc}</p>
                        </div>

                        <FaqStackingCards
                            items={copy.faqs}
                            ctaTitle={copy.ctaTitle}
                            ctaSubtitle={copy.ctaSubtitle}
                            ctaLabel={copy.ctaLabel}
                            ctaBusy={enteringSandbox}
                            ctaBusyLabel={copy.ctaBusyLabel}
                            onCtaClick={enterSandbox}
                            secondaryCtaLabel={copy.secondaryCtaLabel}
                            secondaryCtaHref="/contact"
                            defaultOpenIndex={null}
                        />
                    </div>
                </section>

                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={enteringSandbox} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
