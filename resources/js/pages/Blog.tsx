import { Link, router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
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
        'Pemungutan PPh Pasal 22 sebesar 0,5% oleh marketplace menuntut penjual menghitung omzet gabungan lintas toko, memisahkan voucher toko dari subsidi platform, dan mencocokkan bukti potong Coretax DJP di Nusawache.web.id.',
    image: '/images/credix/team-reconcile.jpg',
    webp: '/images/credix/team-reconcile.webp',
    imageAlt: 'Dua pelaku usaha mencocokkan laporan pencairan dan catatan pajak PMK 37/2025 di Nusawache.web.id',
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
            'Mulai dari biaya layanan program promo yang bertumpuk sampai ongkir retur COD ganda, kenali pola selisih pencairan yang sering menggerus kas toko UMKM bersama Nusawache.web.id.',
        image: '/images/credix/umkm-packing.jpg',
        webp: '/images/credix/umkm-packing.webp',
        imageAlt: 'Staf toko daring memeriksa daftar kirim dan resi pada paket kardus untuk audit Nusawache.web.id',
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
            'Jumlah pesanan ramai belum tentu menghasilkan kas sehat. Hitung margin bersih sesungguhnya sesudah HPP, komisi kreator afiliasi, iklan, dan retur COD di Nusawache.web.id.',
        image: '/images/credix/calc-desk.jpg',
        webp: '/images/credix/calc-desk.webp',
        imageAlt:
            'Tangan menggunakan kalkulator di meja kerja untuk menghitung margin bersih per produk di Nusawache.web.id',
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
            'Tingkat gagal kirim COD berbeda cukup jauh di tiap daerah. Pemetaan retur per wilayah di Nusawache.web.id membantu toko membatasi area berisiko tanpa menutup COD seluruhnya.',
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
            'Tugas agen AI di Nusawache.web.id adalah mempercepat pengecekan data dan merapikan bukti, sementara keputusan uang dan pajak tetap dipegang pemilik usaha.',
        image: '/images/credix/umkm-ledger.jpg',
        webp: '/images/credix/umkm-ledger.webp',
        imageAlt: 'Pemilik usaha memeriksa dokumen persetujuan tiga gerbang HITL Nusawache.web.id',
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
            'Cara Nusawache.web.id memadukan perencana bahasa alami Google Gemini dengan alur cadangan deterministik di backend Laravel Rust.',
        image: '/images/credix/warehouse-aisle.jpg',
        webp: '/images/credix/warehouse-aisle.webp',
        imageAlt: 'Rak gudang penyimpanan stok paket e-commerce berskala besar yang diaudit dengan Nusawache.web.id',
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
            'Pengajuan klaim selisih berat dan paket hilang lebih mudah diverifikasi tim marketplace ketika foto resi, waktu unggah, dan rincian selisih tersusun rapi di Nusawache.web.id.',
        image: '/images/credix/seller-tablet-shelf.jpg',
        webp: '/images/credix/seller-tablet-shelf.webp',
        imageAlt:
            'Staf gudang mencatat dan memverifikasi paket di rak pengiriman menggunakan tablet di Nusawache.web.id',
        paragraphs: [],
        takeaways: [],
    },
];

export default function Blog({
    signedIn,
    featured = DEFAULT_FEATURED_ARTICLE,
    articles = DEFAULT_ARTICLES,
}: BlogProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const featuredWebp = featured.webp ?? featured.image.replace(/\.jpg$/, '.webp');

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="blog" signedIn={signedIn} />

            <main>
                {/* 1. Credix /blog Asymmetric 1.5fr 1fr Header */}
                <section className="credix-container pt-[130px] sm:pt-[150px] pb-12 sm:pb-16">
                    <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-6 lg:gap-[90px] items-end">
                        <h1 className="kc-load-1 flex flex-col gap-2.5 font-display text-[40px] sm:text-[52px] lg:text-[60px] font-medium leading-[1.12] tracking-[-0.025em]">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                Nusawache.web.id · Wawasan &amp; Panduan
                            </span>
                            <span>{t('blog.title')}</span>
                        </h1>
                        <p className="kc-load-2 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/78">
                            {t('blog.subtitle')}
                        </p>
                    </div>
                </section>

                {/* 2. Credix /blog Featured 50/50 Horizontal Split Card */}
                <section className="credix-container pb-12">
                    <article className="kc-load-3 rounded-[16px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-[6px] grid grid-cols-1 lg:grid-cols-2 items-stretch hover:border-[#1F3D2B]/45 transition-colors credix-shadow">
                        <Link
                            href={`/blog/${featured.slug}`}
                            className="rounded-[12px] overflow-hidden bg-[#13261B] block"
                        >
                            <picture>
                                <source srcSet={featuredWebp} type="image/webp" />
                                <img
                                    src={featured.image}
                                    alt={featured.imageAlt}
                                    width={1200}
                                    height={800}
                                    fetchPriority="high"
                                    className="w-full h-full min-h-[260px] lg:min-h-[400px] object-cover"
                                />
                            </picture>
                        </Link>

                        <div className="p-6 sm:p-[42px] flex flex-col justify-between gap-6">
                            <div>
                                <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] text-[#355240]">
                                    <time dateTime={featured.publishedAt}>{featured.date}</time>
                                    <span>·</span>
                                    <span className="font-semibold text-[#4A551F]">{featured.category}</span>
                                    <span>·</span>
                                    <span>{featured.readTime}</span>
                                </div>
                                <h2 className="mt-4 font-display text-[26px] sm:text-[32px] font-medium leading-[1.22] tracking-[-0.02em]">
                                    <Link
                                        href={`/blog/${featured.slug}`}
                                        className="hover:text-[#4A551F] transition-colors"
                                    >
                                        {featured.title}
                                    </Link>
                                </h2>
                                <p className="mt-4 font-body text-[16px] leading-[1.6] text-[#1F3D2B]/80">
                                    {featured.excerpt}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-4 pt-2">
                                <Link href={`/blog/${featured.slug}`} className="credix-btn-solid">
                                    {t('blog.readFeatured')}
                                </Link>
                            </div>
                        </div>
                    </article>
                </section>

                {/* 3. Credix /blog 3-Column Boxed Post Grid */}
                <section className="credix-container pt-6 pb-20 sm:pb-28">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-[30px] gap-y-[42px]">
                        {articles.map((article, idx) => {
                            const articleWebp = article.webp ?? article.image.replace(/\.jpg$/, '.webp');
                            return (
                                <Reveal key={article.slug} delayMs={(idx % 3) * 60}>
                                    <article className="h-full">
                                        <Link
                                            href={`/blog/${article.slug}`}
                                            className="group w-full h-full text-left rounded-[16px] p-[4px] bg-[#E8DCC4] border border-[#1F3D2B]/14 hover:-translate-y-[10px] hover:border-[#1F3D2B] transition-[transform,border-color] duration-300 flex flex-col"
                                        >
                                            <div className="w-full aspect-[16/11] rounded-[12px] overflow-hidden bg-[#13261B]">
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

                                            <div className="px-[14px] pt-[22px] pb-[16px] flex-1 flex flex-col justify-between gap-4">
                                                <div>
                                                    <div className="flex items-center justify-between gap-2 font-mono text-[11.5px] text-[#355240]">
                                                        <time dateTime={article.publishedAt}>{article.date}</time>
                                                        <span className="font-semibold text-[#4A551F]">
                                                            {article.category}
                                                        </span>
                                                    </div>
                                                    <h3 className="mt-3 font-display text-[20px] font-medium leading-[1.3] tracking-[-0.015em]">
                                                        {article.title}
                                                    </h3>
                                                    <p className="mt-2.5 font-body text-[14.5px] leading-[1.58] text-[#1F3D2B]/78">
                                                        {article.excerpt}
                                                    </p>
                                                </div>

                                                <span className="inline-flex items-center gap-1.5 font-label text-[13.5px] font-semibold text-[#1F3D2B] group-hover:text-[#4A551F] transition-colors">
                                                    {t('blog.readMore')} · {article.readTime}
                                                </span>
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
