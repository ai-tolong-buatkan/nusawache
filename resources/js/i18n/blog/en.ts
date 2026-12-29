import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_EN: BlogContent = {
    closeArticleAria: 'Close article',
    relatedModuleLink: 'See the related module on the Features page',
    trySandboxCta: 'Try It Live in Sandbox',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: 'December 18, 2026',
        category: 'Tax Regulation',
        readTime: '6 min read',
        title: 'How Multi-Store Sellers Track the Rp 500 Million Threshold Under PMK 37/2025',
        excerpt:
            'Marketplace withholding of 0.5% Article 22 Income Tax (PPh 22) requires sellers to combine revenue across stores, separate seller vouchers from platform subsidies, and reconcile Coretax DJP slips.',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: 'Two business operators reconciling payout reports and tax records at a desk',
        paragraphs: [
            'Many SME sellers assume the annual Rp 500 million PPh 22 tax-free gross revenue threshold is tracked separately for each Shopee, TikTok Shop, and Tokopedia store account. In reality, the limit applies cumulatively to a single 16-digit NIK or NPWP tax ID within a tax year.',
            'Another frequent mistake is subtracting platform-funded subsidy vouchers from the taxable base (DPP). Under the rules, only discounts funded by the seller reduce the taxable base, while promotional subsidies from the marketplace remain part of gross revenue.',
            'In Nusawache, the tax verification module aggregates cross-store revenue on the Rust server, separates seller vouchers from platform subsidies, alerts you once utilization passes 85%, and prepares the Coretax CSV for the store owner to lock at Gate C.',
        ],
        takeaways: [
            'The Rp 500 million annual cap is aggregated across all stores under one 16-digit NIK or NPWP.',
            'Seller-funded vouchers reduce the taxable base, while marketplace subsidies do not.',
            'Reconcile monthly e-Bupot statements against order settlements before filing on Coretax DJP.',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: 'December 14, 2026',
            category: 'Payout Audit',
            readTime: '5 min read',
            title: 'Five Marketplace Deductions That Frequently Slip Past Manual Checks',
            excerpt:
                'From overlapping promo service fees to double COD return shipping charges, recognize the payout discrepancy patterns that steadily drain store cash.',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: 'Online store staff inspecting dispatch lists and shipping labels on cardboard boxes',
            paragraphs: [
                'When dozens or hundreds of orders settle at once, the balance summary on a seller center homepage rarely explains why the net payout arriving in your bank account is smaller than expected.',
                'Order-by-order verification typically uncovers five patterns: category commission hikes, duplicated free-shipping program fees, courier volumetric weight mismatches, double-charged COD return postage, and lost parcels whose claim windows expired.',
                'Nusawache ranks flagged orders by remaining claim hours and discrepancy amount so store owners can prioritize the most urgent cases first.',
            ],
            takeaways: [
                'Audit net payout per order number instead of relying only on weekly balance totals.',
                'Prioritize claims with less than 48 hours left before reimbursement rights expire.',
                'Bundle scale photos and airway bills into one PDF before submitting a dispute.',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: 'December 10, 2026',
            category: 'Product Margin',
            readTime: '5 min read',
            title: 'Why Best-Selling Products Can Lose Money When Promos and Affiliate Fees Stack',
            excerpt:
                'High order volume does not guarantee healthy cash flow. Calculate true net margin after COGS, affiliate creator commissions, ad spend, and COD returns.',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: 'Hands using a calculator at a desk to compute net profit margin per product',
            paragraphs: [
                'Selling on marketplaces now carries multiple fee layers beyond basic admin fees: free-shipping programs, double-date campaign vouchers, affiliate creator commissions, paid ads, and wasted packaging whenever buyers reject COD parcels.',
                'When a product already has a slim markup and gets combined with a store discount plus a 10% affiliate commission, every additional order actually reduces your cash balance.',
                'Nusawache’s unit economics module and pricing simulator calculate true net profit per SKU from real payout data, letting you test price adjustments or COD limits before approving them at Gate B.',
            ],
            takeaways: [
                'Include ad spend, affiliate fees, and COD return reserves when computing net margin per SKU.',
                'Simulate price and promotion changes before publishing new selling prices.',
                'Rely on Gate B limits so price increases above 10% always require owner visibility.',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: 'December 6, 2026',
            category: 'COD Operations',
            readTime: '4 min read',
            title: 'Cutting COD Return Losses Without Turning Off Sales in Safe Regions',
            excerpt:
                'COD delivery failure rates vary sharply by region. Regional return mapping helps stores restrict high-risk areas without disabling COD nationwide.',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: 'Courier staff loading cardboard parcels into a delivery van while checking a tablet list',
            paragraphs: [
                'Disabling Cash on Delivery (COD) everywhere often slashes order volume in fashion and daily essentials. Conversely, leaving COD open without guardrails in high-rejection areas lets return postage and damaged packaging spiral out of control.',
                'A balanced approach is to group return rates by province from your shipping history, then limit COD or require quick order confirmation only in high-failure regions.',
                'Nusawache’s COD return map summarizes returned parcel counts alongside total return postage and packaging loss per province to inform Gate B decisions.',
            ],
            takeaways: [
                'Separate healthy delivery regions from high-return zones using your own order history.',
                'Apply order confirmation or maximum COD cart caps in elevated-risk provinces.',
                'Archive parcel photos before courier handover as evidence if goods return damaged.',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: 'December 2, 2026',
            category: 'Agent Governance',
            readTime: '6 min read',
            title: 'Why an AI Agent Must Never Edit Prices or Tax Filings Without Permission',
            excerpt:
                'An AI agent exists to accelerate data checks and organize evidence, while financial and tax decisions always remain in the hands of the business owner.',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: 'Hands signing and reviewing an official approval document with a pen',
            paragraphs: [
                'In SME operations, an accidental price hike or prematurely locked tax reconciliation can immediately disrupt sales and annual tax filings. That is why actions with lasting impact always require human review.',
                'In Nusawache, the agent autonomously reads and computes data to summarize payout discrepancies, dispute drafts, and margin simulations, then strictly stops at Gate A, Gate B, and Gate C.',
                'Every gate is enforced server-side with role checks (HTTP 403 when unauthorized), signed approval tokens, and duplicate-execution locks (HTTP 409).',
            ],
            takeaways: [
                'Separate automated calculations from document execution with explicit approval gates.',
                'Enforce team role restrictions directly inside the backend server.',
                'Provide a rejection-note input so the system can calculate a revised plan automatically.',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: 'November 28, 2026',
            category: 'Systems Engineering',
            readTime: '5 min read',
            title: 'Pairing Google Gemini with a Rust Engine So the App Still Runs Without an API Key',
            excerpt:
                'How Nusawache combines Google Gemini natural-language planning with a deterministic fallback flow in the Laravel Rust backend.',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: 'High-capacity e-commerce warehouse aisle lined with shipping parcel racks',
            paragraphs: [
                'Relying on an external language model for everything introduces two risks: network outages or API quota exhaustion, and arithmetic errors if currency sums are left to token prediction.',
                'In Nusawache, Google Gemini decomposes user instructions and summarizes findings, while all currency sums and tax percentages are executed by Rust functions over MySQL.',
                'When GEMINI_API_KEY is missing or rate-limited, the system seamlessly switches to deterministic simulation mode, calling the exact same Rust functions and issuing all three approval gates intact.',
            ],
            takeaways: [
                'Keep financial and tax arithmetic inside deterministic code, never free-form text generation.',
                'Maintain a fallback flow honoring the exact same function contracts during external outages.',
                'Clearly display the active engine mode inside the workspace interface.',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: 'November 24, 2026',
            category: 'Warehouse Proof',
            readTime: '4 min read',
            title: 'Building PDF Dispute Packs with SHA-256 Hashed Scale Photos',
            excerpt:
                'Weight-discrepancy and lost-parcel claims are far easier for marketplace teams to verify when label photos, timestamps, and variance tables are neatly bundled.',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: 'Warehouse staff logging and verifying parcels on dispatch shelves with a tablet',
            paragraphs: [
                'Many seller claims stall because scale photos, tracking numbers, and variance calculations sit scattered across warehouse staff phones until the claim window closes.',
                'Nusawache’s Evidence Vault gives Warehouse Admins a dedicated space to store scale photos by order ID without seeing store revenue figures, complete with a SHA-256 integrity hash.',
                'As soon as the owner approves Gate A, the Rust server generates a dispute PDF containing the variance table and the list of SHA-256 evidence references linked to each order.',
            ],
            takeaways: [
                'Capture scale photos keyed by order ID right before handing parcels to the courier.',
                'Use SHA-256 hashes to prove evidence files have not been altered since upload.',
                'Consolidate the discrepancy timeline and evidence references into one review-ready PDF.',
            ],
        },
    ],
};
