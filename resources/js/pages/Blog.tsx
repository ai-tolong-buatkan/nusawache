import { Link, router } from '@inertiajs/react';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { useInViewReveal } from '../hooks/useScrollMotion';

export interface ArticleItem {
    slug: string;
    publishedAt?: string;
    date: string;
    category: string;
    readTime: string;
    title: string;
    excerpt: string;
    image: string;
    webp?: string;
    imageAlt: string;
    paragraphs: string[];
    takeaways: string[];
}

interface BlogProps {
    signedIn: boolean;
    featured?: ArticleItem;
    articles?: ArticleItem[];
}

interface RevealProps {
    delayMs?: number;
    className?: string;
    children: ReactNode;
}

function Reveal({ delayMs = 0, className = '', children }: RevealProps) {
    const { ref, visible } = useInViewReveal<HTMLDivElement>();
    return (
        <div
            ref={ref}
            data-visible={visible ? 'true' : 'false'}
            style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
            className={`kc-reveal kc-reveal-up ${className}`}
        >
            {children}
        </div>
    );
}

const DEFAULT_FEATURED_ARTICLE: ArticleItem = {
    slug: 'panduan-pmk-37-2025-umkm-multi-toko',
    publishedAt: '2026-12-18T08:00:00+07:00',
    date: '18 Desember 2026',
    category: 'Regulasi Pajak',
    readTime: '6 menit baca',
    title: 'Cara UMKM Multi-Toko Memantau Batas Omzet Rp 500 Juta pada PMK 37/2025',
    excerpt:
        'Pemungutan PPh Pasal 22 sebesar 0,5% oleh marketplace menuntut penjual menghitung omzet gabungan lintas toko, memisahkan voucher toko dari subsidi platform, dan mencocokkan bukti potong Coretax DJP di Nusawache.',
    image: '/images/credix/team-reconcile.jpg',
    webp: '/images/credix/team-reconcile.webp',
    imageAlt: 'Dua pelaku usaha mencocokkan laporan pencairan dan catatan pajak PMK 37/2025 di Nusawache',
    paragraphs: [],
    takeaways: [],
};

const DEFAULT_ARTICLES: ArticleItem[] = [
    {
        slug: 'anatomi-selisih-pencairan-shopee-tiktok',
        publishedAt: '2026-12-14T08:00:00+07:00',
        date: '14 Desember 2026',
        category: 'Audit Pencairan',
        readTime: '5 menit baca',
        title: 'Lima Jenis Potongan Marketplace yang Sering Luput dari Pengecekan',
        excerpt:
            'Mulai dari biaya layanan program promo yang bertumpuk sampai ongkir retur COD ganda, kenali pola selisih pencairan yang sering menggerus kas toko UMKM bersama Nusawache.',
        image: '/images/credix/umkm-packing.jpg',
        webp: '/images/credix/umkm-packing.webp',
        imageAlt: 'Staf toko daring memeriksa daftar kirim dan resi pada paket kardus untuk audit Nusawache',
        paragraphs: [],
        takeaways: [],
    },
    {
        slug: 'membongkar-bleeding-sku-perang-voucher',
        publishedAt: '2026-12-10T08:00:00+07:00',
        date: '10 Desember 2026',
        category: 'Margin Produk',
        readTime: '5 menit baca',
        title: 'Mengapa Produk Terlaris Bisa Merugi Saat Promo dan Komisi Afiliasi Bertumpuk',
        excerpt:
            'Jumlah pesanan ramai belum tentu menghasilkan kas sehat. Hitung margin bersih sesungguhnya sesudah HPP, komisi kreator afiliasi, iklan, dan retur COD di Nusawache.',
        image: '/images/credix/calc-desk.jpg',
        webp: '/images/credix/calc-desk.webp',
        imageAlt: 'Tangan menggunakan kalkulator di meja kerja untuk menghitung margin bersih per produk di Nusawache',
        paragraphs: [],
        takeaways: [],
    },
    {
        slug: 'strategi-zona-merah-cod',
        publishedAt: '2026-12-06T08:00:00+07:00',
        date: '6 Desember 2026',
        category: 'Operasional COD',
        readTime: '4 menit baca',
        title: 'Menekan Kerugian Retur COD Tanpa Mematikan Penjualan di Wilayah Aman',
        excerpt:
            'Tingkat gagal kirim COD berbeda cukup jauh di tiap daerah. Pemetaan retur per wilayah di Nusawache membantu toko membatasi area berisiko tanpa menutup COD seluruhnya.',
        image: '/images/credix/courier-van-cod.jpg',
        webp: '/images/credix/courier-van-cod.webp',
        imageAlt: 'Petugas ekspedisi memuat paket kardus ke mobil kurir sambil mengecek daftar pengiriman COD',
        paragraphs: [],
        takeaways: [],
    },
    {
        slug: 'arsitektur-tiga-gerbang-hitl',
        publishedAt: '2026-12-02T08:00:00+07:00',
        date: '2 Desember 2026',
        category: 'Tata Kelola Agen',
        readTime: '6 menit baca',
        title: 'Mengapa Agen AI Tidak Boleh Mengubah Harga dan Dokumen Pajak Tanpa Izin',
        excerpt:
            'Tugas agen AI di Nusawache adalah mempercepat pengecekan data dan merapikan bukti, sementara keputusan uang dan pajak tetap dipegang pemilik usaha.',
        image: '/images/credix/umkm-ledger.jpg',
        webp: '/images/credix/umkm-ledger.webp',
        imageAlt: 'Pemilik usaha memeriksa dokumen persetujuan tiga gerbang HITL Nusawache',
        paragraphs: [],
        takeaways: [],
    },
    {
        slug: 'mode-ganda-gemini-dan-fallback-deterministik',
        publishedAt: '2026-11-28T08:00:00+07:00',
        date: '28 November 2026',
        category: 'Rekayasa Sistem',
        readTime: '5 menit baca',
        title: 'Menggabungkan Google Gemini dan Mesin Hitung Rust agar Aplikasi Tetap Jalan Tanpa API Key',
        excerpt:
            'Cara Nusawache memadukan perencana bahasa alami Google Gemini dengan alur cadangan deterministik di backend Laravel Rust.',
        image: '/images/credix/warehouse-aisle.jpg',
        webp: '/images/credix/warehouse-aisle.webp',
        imageAlt: 'Rak gudang penyimpanan stok paket e-commerce berskala besar yang diaudit dengan Nusawache',
        paragraphs: [],
        takeaways: [],
    },
    {
        slug: 'evidence-vault-sha256-banding-marketplace',
        publishedAt: '2026-11-24T08:00:00+07:00',
        date: '24 November 2026',
        category: 'Bukti Gudang',
        readTime: '4 menit baca',
        title: 'Menyusun Berkas Banding PDF dengan Lampiran Foto Timbangan Ber-Hash SHA-256',
        excerpt:
            'Pengajuan klaim selisih berat dan paket hilang lebih mudah diverifikasi tim marketplace ketika foto resi, waktu unggah, dan rincian selisih tersusun rapi di Nusawache.',
        image: '/images/credix/seller-tablet-shelf.jpg',
        webp: '/images/credix/seller-tablet-shelf.webp',
        imageAlt: 'Staf gudang mencatat dan memverifikasi paket di rak pengiriman menggunakan tablet di Nusawache',
        paragraphs: [],
        takeaways: [],
    },
];

const ALL_CATEGORY = '__all__';

export default function Blog({
    signedIn,
    featured = DEFAULT_FEATURED_ARTICLE,
    articles = DEFAULT_ARTICLES,
}: BlogProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);
    const [activeCategory, setActiveCategory] = useState<string>(ALL_CATEGORY);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const allArticles = useMemo(() => {
        const seen = new Set<string>([featured.slug]);
        return [featured, ...articles.filter((item) => !seen.has(item.slug))];
    }, [featured, articles]);

    const categoryCounts = useMemo(() => {
        const map = new Map<string, number>();
        for (const item of allArticles) {
            map.set(item.category, (map.get(item.category) ?? 0) + 1);
        }
        return Array.from(map.entries());
    }, [allArticles]);

    const visibleGridArticles = useMemo(() => {
        if (activeCategory === ALL_CATEGORY) {
            return articles;
        }
        return allArticles.filter((item) => item.category === activeCategory);
    }, [activeCategory, allArticles, articles]);

    const featuredWebp = featured.webp ?? featured.image.replace(/\.jpg$/, '.webp');

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body overflow-x-clip">
            <CredixNavbar mode="hero-overlay" activeRoute="blog" signedIn={signedIn} />

            <main>
                {/* 1. Forest Canopy Hero (mirrors homepage hero palette & atmosphere) */}
                <section className="relative bg-[#152B1E] pt-[124px] sm:pt-[144px] pb-24 sm:pb-32 lg:pb-36 overflow-x-clip">
                    <picture>
                        <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                        <img
                            src="/images/credix/hero-canopy.jpg"
                            alt=""
                            aria-hidden="true"
                            width={1600}
                            height={960}
                            fetchPriority="high"
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-70"
                        />
                    </picture>
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                'linear-gradient(180deg, rgba(19, 38, 27, 0.78) 0%, rgba(31, 61, 43, 0.62) 52%, rgba(21, 43, 30, 0.88) 100%)',
                        }}
                    />

                    <div className="credix-container relative z-10 flex flex-col items-center text-center">
                        <h1 className="font-display text-[32px] sm:text-[48px] lg:text-[60px] font-bold tracking-[-0.03em] leading-[1.15] text-[#FAF8F3] max-w-[820px]">
                            <span className="kc-mask-line">
                                <span className="kc-mask-rise kc-mask-rise-1">{t('blog.title')}</span>
                            </span>
                        </h1>
                        <p className="kc-load-2 mt-4 sm:mt-5 font-body text-[14.5px] sm:text-[16.5px] leading-[1.6] tracking-[0.015em] text-[#FAF8F3]/90 max-w-[640px]">
                            {t('blog.subtitle')}
                        </p>
                    </div>
                </section>

                {/* 2. Featured Article Overlapping Split Card */}
                <section className="credix-container relative z-10 -mt-14 sm:-mt-20 lg:-mt-24 pb-12 sm:pb-16">
                    <article
                        className="nw-drop-slot rounded-[24px] sm:rounded-[32px] bg-white border border-[#1F3D2B]/12 overflow-hidden grid grid-cols-1 lg:grid-cols-2 items-stretch credix-shadow hover:border-[#1F3D2B]/28 transition-colors"
                        style={{ '--nw-slot-delay': '120ms' } as CSSProperties}
                    >
                        <Link
                            href={`/blog/${featured.slug}`}
                            className="group relative aspect-[16/10] lg:aspect-auto lg:min-h-[410px] overflow-hidden bg-[#13261B] block"
                        >
                            <picture>
                                <source srcSet={featuredWebp} type="image/webp" />
                                <img
                                    src={featured.image}
                                    alt={featured.imageAlt}
                                    width={1200}
                                    height={800}
                                    fetchPriority="high"
                                    className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500"
                                />
                            </picture>
                        </Link>

                        <div className="p-5 sm:p-8 lg:p-11 flex flex-col justify-between gap-5 sm:gap-6">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px] sm:text-[12px] text-[#355240]">
                                    <time dateTime={featured.publishedAt}>{featured.date}</time>
                                    <span aria-hidden="true">·</span>
                                    <span>{featured.readTime}</span>
                                </div>
                                <h2 className="mt-3 sm:mt-4 font-display text-[22px] sm:text-[28px] lg:text-[32px] font-semibold leading-[1.22] tracking-[-0.02em] text-[#1F3D2B]">
                                    <Link
                                        href={`/blog/${featured.slug}`}
                                        className="hover:text-[#4A551F] transition-colors"
                                    >
                                        {featured.title}
                                    </Link>
                                </h2>
                                <p className="mt-3 sm:mt-4 font-body text-[14px] sm:text-[15.5px] leading-[1.6] text-[#1F3D2B]/80">
                                    {featured.excerpt}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 pt-1">
                                <Link
                                    href={`/blog/${featured.slug}`}
                                    className="credix-btn-solid max-sm:h-[42px]! max-sm:px-5! max-sm:text-[13.5px]!"
                                >
                                    {t('blog.readFeatured')}
                                </Link>
                            </div>
                        </div>
                    </article>
                </section>

                {/* 3. Filterable Articles Grid */}
                <section className="credix-container pt-2 sm:pt-4 pb-20 sm:pb-28">
                    {/* Interactive Category Filter Strip */}
                    <div
                        role="group"
                        aria-label="Filter kategori artikel"
                        className="-mx-4 px-4 sm:mx-0 sm:px-0 flex sm:flex-wrap items-center sm:justify-center gap-2 overflow-x-auto sm:overflow-visible nw-snap-strip pb-1 max-sm:[mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-20px),transparent)] max-sm:[-webkit-mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-20px),transparent)]"
                    >
                        <button
                            type="button"
                            aria-pressed={activeCategory === ALL_CATEGORY}
                            onClick={() => setActiveCategory(ALL_CATEGORY)}
                            className={
                                activeCategory === ALL_CATEGORY
                                    ? 'shrink-0 h-9 px-4 rounded-full bg-[#1F3D2B] text-[#FAF8F3] border border-[#1F3D2B] font-label text-[12.5px] sm:text-[13px] font-semibold whitespace-nowrap transition-colors'
                                    : 'shrink-0 h-9 px-4 rounded-full bg-[#E8DCC4]/65 text-[#1F3D2B] border border-[#1F3D2B]/14 hover:bg-[#E8DCC4] font-label text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap transition-colors'
                            }
                        >
                            {t('audit.filterAll', { count: allArticles.length })}
                        </button>
                        {categoryCounts.map(([category, count]) => {
                            const active = activeCategory === category;
                            return (
                                <button
                                    key={category}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setActiveCategory(category)}
                                    className={
                                        active
                                            ? 'shrink-0 h-9 px-4 rounded-full bg-[#1F3D2B] text-[#FAF8F3] border border-[#1F3D2B] font-label text-[12.5px] sm:text-[13px] font-semibold whitespace-nowrap transition-colors'
                                            : 'shrink-0 h-9 px-4 rounded-full bg-[#E8DCC4]/65 text-[#1F3D2B] border border-[#1F3D2B]/14 hover:bg-[#E8DCC4] font-label text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap transition-colors'
                                    }
                                >
                                    {category} ({count})
                                </button>
                            );
                        })}
                    </div>

                    <div className="mt-7 sm:mt-10 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-7">
                        {visibleGridArticles.map((article, idx) => {
                            const articleWebp = article.webp ?? article.image.replace(/\.jpg$/, '.webp');
                            return (
                                <Reveal key={article.slug} delayMs={(idx % 3) * 60}>
                                    <article className="h-full">
                                        <Link
                                            href={`/blog/${article.slug}`}
                                            className="group w-full h-full text-start rounded-[14px] sm:rounded-[24px] bg-white border border-[#1F3D2B]/12 overflow-hidden hover:-translate-y-1.5 hover:border-[#1F3D2B]/32 hover:shadow-[0_18px_40px_-20px_rgba(19,38,27,0.28)] transition-[transform,border-color,box-shadow] duration-300 flex flex-col"
                                        >
                                            <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-[#13261B]">
                                                <picture>
                                                    <source srcSet={articleWebp} type="image/webp" />
                                                    <img
                                                        src={article.image}
                                                        alt={article.imageAlt}
                                                        width={1280}
                                                        height={853}
                                                        loading="lazy"
                                                        className="w-full h-full object-cover object-[50%_22%] group-hover:scale-[1.03] transition-transform duration-500"
                                                    />
                                                </picture>
                                            </div>

                                            <div className="p-3 sm:p-6 flex-1 flex flex-col">
                                                <div className="flex flex-wrap items-center gap-1 sm:gap-2 font-mono text-[10px] sm:text-[11.5px] text-[#355240]">
                                                    <time dateTime={article.publishedAt} className="truncate">
                                                        {article.date}
                                                    </time>
                                                    <span aria-hidden="true" className="hidden sm:inline">
                                                        ·
                                                    </span>
                                                    <span className="hidden sm:inline">{article.readTime}</span>
                                                </div>
                                                <h3 className="mt-1.5 sm:mt-2.5 font-display text-[13px] sm:text-[19px] lg:text-[20px] font-semibold leading-[1.3] tracking-[-0.015em] text-[#1F3D2B] line-clamp-3 sm:line-clamp-none group-hover:text-[#4A551F] transition-colors">
                                                    {article.title}
                                                </h3>
                                                <p className="hidden sm:block mt-2 font-body text-[14.5px] leading-[1.58] text-[#1F3D2B]/78">
                                                    {article.excerpt}
                                                </p>

                                                <div className="mt-auto pt-2.5 sm:pt-4">
                                                    <div className="border-t border-[#1F3D2B]/10 pt-2.5 sm:pt-3.5 flex items-center justify-between gap-1.5 font-label text-[11px] sm:text-[13px] font-semibold text-[#1F3D2B] group-hover:text-[#4A551F] transition-colors">
                                                        <span className="sm:hidden truncate text-[#355240]">
                                                            {article.readTime}
                                                        </span>
                                                        <span className="hidden sm:inline">{t('blog.readMore')}</span>
                                                        <svg
                                                            width="18"
                                                            height="10"
                                                            viewBox="0 0 18 10"
                                                            fill="none"
                                                            aria-hidden="true"
                                                            className="w-3.5 sm:w-[18px] shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180"
                                                        >
                                                            <path
                                                                d="M1 5H16M16 5L12 1M16 5L12 9"
                                                                stroke="currentColor"
                                                                strokeWidth="1.6"
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                            />
                                                        </svg>
                                                    </div>
                                                </div>
                                            </div>
                                        </Link>
                                    </article>
                                </Reveal>
                            );
                        })}
                    </div>
                </section>

                {/* 4. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
