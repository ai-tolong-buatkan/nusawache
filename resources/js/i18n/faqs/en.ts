import type { FaqStackItem } from '../../components/FaqStackingCards';

export const CONTACT_FAQS_EN: readonly FaqStackItem[] = [
    {
        q: 'Can I try Nusawache without uploading my own store data?',
        a: 'Yes. Press Open Sandbox to explore 450 sample orders from Shopee, TikTok Shop, and Tokopedia along with the 3-gate approval flow without registering an account or preparing any files.',
    },
    {
        q: 'What is the difference between a personal account and Sandbox mode?',
        a: 'A personal account (via email or Google) starts empty so it only displays your own store data. Sandbox mode is strictly isolated and uses 450 sample orders for safe practice.',
    },
    {
        q: 'Can I sign in using my Google account?',
        a: 'Yes. Both the Sign In and Register pages offer Google sign-in alongside standard email and password registration.',
    },
    {
        q: 'Which marketplace data formats does Nusawache support?',
        a: 'Nusawache currently supports settlement CSV reports from Shopee, TikTok Shop, and Tokopedia, plus monthly PPh 22 e-Bupot summaries and SKU product cost (COGS) lists.',
    },
    {
        q: 'What if the column order or names in my store CSV are different?',
        a: 'You do not need to edit the spreadsheet cell by cell in Excel. The Data Import page includes manual column mapping so you can match your order code, price, deduction, and date columns directly.',
    },
    {
        q: 'Are sample CSV files available as a guide before uploading?',
        a: 'Yes. In the Data Import page you can download sample CSV templates to inspect the recommended column layout before uploading live store reports.',
    },
    {
        q: 'What happens if I accidentally upload the same report twice?',
        a: 'The system recognizes order codes that are already saved, so duplicate rows are skipped and never double-counted in turnover or payout discrepancies.',
    },
    {
        q: 'What appears on the dashboard before a new account uploads data?',
        a: 'The dashboard shows a clear empty state with a first-step link to Data Import, without placeholder sales numbers or fictional store names.',
    },
    {
        q: 'Do I need to enter the cost of goods (COGS) for each product?',
        a: 'It is strongly recommended so net profit per SKU is accurate. You can add or update SKU costs anytime from the product master tab on the Data Import page.',
    },
    {
        q: 'How does the Evidence Vault work for warehouse staff?',
        a: 'Warehouse staff pick an order number and upload a package scale photo or shipping label. Photos are stored with an automatic integrity hash ready to attach when filing disputes.',
    },
    {
        q: 'Which types of fees or payout gaps are checked?',
        a: 'Nusawache checks admin fees above your store tier, double promo charges, courier volumetric weight gaps, duplicated COD return shipping fees, and lost parcels without compensation.',
    },
    {
        q: 'What is the minimum discrepancy amount flagged for a claim?',
        a: 'Orders with a discrepancy above IDR 500 are automatically flagged so you can focus on deductions that materially affect store cash flow.',
    },
    {
        q: 'How does Nusawache help prioritize which claims to submit first?',
        a: 'Flagged orders are sorted by remaining claim deadline and dispute amount, placing the most urgent deadlines at the top.',
    },
    {
        q: 'How are duplicated COD return shipping charges detected?',
        a: 'The system compares return status history against deductions on the settlement report. Whenever double return freight appears, the order is flagged for review inside Gate A.',
    },
    {
        q: 'What is the provincial COD return map used for?',
        a: 'It summarizes failed deliveries and estimated return packaging losses by province from your orders, helping you restrict COD only in high-risk areas without turning it off nationwide.',
    },
    {
        q: 'What do Loss, Thin, and Healthy mean on product reports?',
        a: 'Loss means net margin is below 0% after all fees and return reserves. Thin means margin between 0% and 8% that deserves close monitoring during promos. Healthy means margin above 8%.',
    },
    {
        q: 'How do I use the price simulator before changing live marketplace prices?',
        a: 'Margin & COD Lab provides 5 interactive sliders: seller voucher discount, admin fee, creator affiliate commission, estimated COD return rate, and shipping subsidy. Break-even price and profit update immediately.',
    },
    {
        q: 'Does the simulator warn me when promo discounts go too deep?',
        a: 'Yes. When combined discounts, affiliate cuts, and fees push net margin below 5%, the simulator shows a warning so you can adjust pricing before launching a campaign.',
    },
    {
        q: 'Can Nusawache detect month-to-month marketplace fee hikes?',
        a: 'Yes. When you upload monthly reports regularly, the tariff monitor compares average service deductions between the prior and latest months so rate increases stand out quickly.',
    },
    {
        q: 'What is inside the dispute PDF generated after approving Gate A?',
        a: 'The PDF includes disputed order codes, expected payout calculations, total claim value, and references to the warehouse scale and label photos attached to each order.',
    },
    {
        q: 'If I run multiple stores under different names, how is the IDR 500M tax limit calculated?',
        a: 'Nusawache aggregates turnover across every store owned by the same individual (same 16-digit NIK or NPWP) for the tax year instead of tracking the IDR 500M limit separately per shop.',
    },
    {
        q: 'How do seller vouchers differ from platform-subsidized vouchers in tax math?',
        a: 'Seller-funded vouchers reduce the tax base (DPP), whereas marketplace-subsidized vouchers do not. Nusawache separates both automatically when reading reports.',
    },
    {
        q: 'When do PMK 37/2025 turnover threshold alerts trigger?',
        a: 'Early warnings start when combined turnover reaches 85% of the IDR 500M cap and escalate to urgent above 95%, giving the owner time to prepare documentation.',
    },
    {
        q: 'How does the system check PPh 22 on returned orders?',
        a: 'Nusawache cross-checks returned order statuses against monthly e-Bupot summaries so you can spot unreversed tax withholdings before annual filing.',
    },
    {
        q: 'What is inside the Coretax CSV exported from Nusawache?',
        a: 'It contains combined gross turnover across stores, seller voucher adjustments, return corrections, and the 0.5% PPh 22 summary locked by the owner at Gate C for easier matching in the DJP Coretax portal.',
    },
    {
        q: 'What do the 3 approval gates (Gate A, B, and C) control?',
        a: 'Gate A pauses dispute PDF creation until you select the orders to claim. Gate B pauses SKU price updates or regional COD limits. Gate C pauses locking the PMK 37/2025 tax worksheet.',
    },
    {
        q: 'Can I edit proposed numbers or reject a plan before approving?',
        a: 'Yes. You can include or exclude individual orders in Gate A, edit suggested prices in Gate B, or reject a proposal with notes so the system recalculates an alternative plan.',
    },
    {
        q: 'How are permissions divided among the 4 store team roles?',
        a: 'Store Owner has full access including locking Gate C taxes. Finance Admin handles CSV imports plus Gates A and B (price increases capped at 10%). Warehouse Admin uploads packing and return evidence without viewing revenue. External Accountant has read-only access and downloads locked tax documents.',
    },
    {
        q: 'How can I receive claim deadline alerts outside the app?',
        a: 'From Audit & Archive, the Store Owner or Finance Admin can send claim deadline alerts (under 24 hours) and tax quota updates through connected Telegram, email, or Webhook channels.',
    },
    {
        q: 'Does Nusawache replace a licensed tax consultant?',
        a: 'No. Nusawache organizes records, audits PPh 22 deductions, and prepares Coretax CSV drafts to speed up review. Official tax decisions and filings should still be reviewed with a licensed accountant or tax advisor.',
    },
];
