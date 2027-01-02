import { Link, router } from '@inertiajs/react';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixCtaBanner } from '../../components/CredixCtaBanner';
import { CredixFooter } from '../../components/CredixFooter';
import { CredixNavbar } from '../../components/CredixNavbar';
import type { ArticleItem } from '../Blog';

interface BlogShowProps {
    signedIn: boolean;
    article: ArticleItem;
    related: ArticleItem[];
}

export default function BlogShow({ signedIn, article, related }: BlogShowProps) {
    const { t } = useTranslation();
    const [entering, setEntering] = useState(false);

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const heroWebp = article.webp ?? article.image.replace(/\.jpg$/, '.webp');

    return (
        <div className="min-h-dvh bg-[#FAF8F3] text-[#1F3D2B] font-body overflow-x-clip">
            <CredixNavbar mode="hero-overlay" activeRoute="blog" signedIn={signedIn} />

            <main>
                {/* 1. Forest Canopy Hero (matches / and /blog) */}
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
                        <nav
                            aria-label="Breadcrumb"
                            className="kc-load-1 flex flex-wrap items-center justify-center gap-2 font-mono text-[11.5px] sm:text-[12px] text-[#E8DCC4]/85"
                        >
                            <Link href="/" className="hover:text-[#FAF8F3] underline underline-offset-4">
                                Nusawache
                            </Link>
                            <span aria-hidden="true">/</span>
                            <Link href="/blog" className="hover:text-[#FAF8F3] underline underline-offset-4">
                                {t('nav.blog')}
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="font-semibold text-[#C2D275]">{article.category}</span>
                        </nav>

                        <h1 className="mt-4 sm:mt-5 font-display text-[28px] sm:text-[42px] lg:text-[52px] font-bold tracking-[-0.03em] leading-[1.16] text-[#FAF8F3] max-w-[860px]">
                            <span className="kc-mask-line">
                                <span className="kc-mask-rise kc-mask-rise-1">{article.title}</span>
                            </span>
                        </h1>

                        <p className="kc-load-2 mt-4 sm:mt-5 font-body text-[14.5px] sm:text-[17px] leading-[1.6] text-[#FAF8F3]/90 max-w-[680px]">
                            {article.excerpt}
                        </p>

                        <div className="kc-load-2 mt-5 flex flex-wrap items-center justify-center gap-2.5 font-mono text-[11.5px] sm:text-[12.5px] text-[#E8DCC4]/88">
                            <time dateTime={article.publishedAt}>{article.date}</time>
                            <span aria-hidden="true">·</span>
                            <span>{article.readTime}</span>
                        </div>
                    </div>
                </section>

                {/* 2. Overlapping Clean Article Hero Photo */}
                <article className="credix-container relative z-10 -mt-14 sm:-mt-20 lg:-mt-24 pb-8 sm:pb-14">
                    <figure
                        className="nw-drop-slot max-w-[900px] mx-auto rounded-[20px] sm:rounded-[28px] overflow-hidden border border-[#1F3D2B]/12 bg-[#13261B] credix-shadow"
                        style={{ '--nw-slot-delay': '120ms' } as CSSProperties}
                    >
                        <picture>
                            <source srcSet={heroWebp} type="image/webp" />
                            <img
                                src={article.image}
                                alt={article.imageAlt}
                                width={1200}
                                height={675}
                                fetchPriority="high"
                                className="w-full aspect-[16/9] object-cover"
                            />
                        </picture>
                    </figure>

                    <div className="max-w-[760px] mx-auto mt-9 sm:mt-12">
                        <div className="flex flex-col gap-5">
                            {article.paragraphs.map((paragraph, idx) => (
                                <p
                                    key={idx}
                                    className="font-body text-[15.5px] sm:text-[17.5px] leading-[1.75] text-[#1F3D2B]/88"
                                >
                                    {paragraph}
                                </p>
                            ))}
                        </div>

                        {article.takeaways.length > 0 && (
                            <section
                                aria-labelledby="article-takeaways-heading"
                                className="mt-10 rounded-[20px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-5 sm:p-8"
                            >
                                <h2
                                    id="article-takeaways-heading"
                                    className="font-display text-[19px] sm:text-[22px] font-semibold text-[#1F3D2B]"
                                >
                                    {t('blog.keyPoints')} · Nusawache
                                </h2>
                                <ul className="mt-4 flex flex-col gap-3">
                                    {article.takeaways.map((point) => (
                                        <li
                                            key={point}
                                            className="flex items-start gap-3 font-body text-[14.5px] sm:text-[15.5px] leading-[1.55]"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="w-5 h-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                            >
                                                <span className="material-symbols-outlined text-[13px]!">check</span>
                                            </span>
                                            <span>{point}</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <div className="mt-10 pt-6 border-t border-[#1F3D2B]/14 flex flex-wrap items-center justify-between gap-4">
                            <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-3 sm:gap-5">
                                <Link
                                    href="/blog"
                                    className="font-label text-[13px] sm:text-[14px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F] whitespace-nowrap"
                                >
                                    ← {t('common.back')} ke {t('nav.blog')}
                                </Link>
                                <Link
                                    href="/features"
                                    className="font-label text-[13px] sm:text-[14px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B] whitespace-nowrap"
                                >
                                    <span className="sm:hidden">{t('nav.features')}</span>
                                    <span className="hidden sm:inline">Lihat modul terkait di Fitur Nusawache</span>
                                </Link>
                            </div>

                            <button
                                type="button"
                                disabled={entering}
                                onClick={enterSandbox}
                                className="credix-btn-solid"
                            >
                                {entering ? t('common.loading') : t('about.trySandbox450')}
                            </button>
                        </div>
                    </div>
                </article>

                {/* 3. Related Articles (matches /blog 2-col mobile / 3-col desktop card system) */}
                {related.length > 0 && (
                    <section
                        aria-labelledby="related-articles-heading"
                        className="credix-container pb-16 sm:pb-24 border-t border-[#1F3D2B]/14 pt-8 sm:pt-12"
                    >
                        <div className="flex flex-wrap items-end justify-between gap-3 mb-7 sm:mb-9">
                            <h2
                                id="related-articles-heading"
                                className="font-display text-[24px] sm:text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#1F3D2B]"
                            >
                                Panduan Terkait Lainnya
                            </h2>
                            <Link
                                href="/blog"
                                className="font-label text-[13.5px] sm:text-[14.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B]"
                            >
                                Lihat semua artikel
                            </Link>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-7">
                            {related.map((item) => {
                                const relWebp = item.webp ?? item.image.replace(/\.jpg$/, '.webp');
                                return (
                                    <Link
                                        key={item.slug}
                                        href={`/blog/${item.slug}`}
                                        className="group w-full h-full text-start rounded-[14px] sm:rounded-[24px] bg-white border border-[#1F3D2B]/12 overflow-hidden hover:-translate-y-1.5 hover:border-[#1F3D2B]/32 hover:shadow-[0_18px_40px_-20px_rgba(19,38,27,0.28)] transition-[transform,border-color,box-shadow] duration-300 flex flex-col"
                                    >
                                        <div className="w-full aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-[#13261B]">
                                            <picture>
                                                <source srcSet={relWebp} type="image/webp" />
                                                <img
                                                    src={item.image}
                                                    alt={item.imageAlt}
                                                    width={640}
                                                    height={400}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover object-[50%_22%] group-hover:scale-[1.03] transition-transform duration-500"
                                                />
                                            </picture>
                                        </div>
                                        <div className="p-3 sm:p-6 flex-1 flex flex-col">
                                            <div className="flex flex-wrap items-center gap-1 sm:gap-2 font-mono text-[10px] sm:text-[11.5px] text-[#355240]">
                                                <time dateTime={item.publishedAt} className="truncate">
                                                    {item.date}
                                                </time>
                                                <span aria-hidden="true" className="hidden sm:inline">
                                                    ·
                                                </span>
                                                <span className="hidden sm:inline">{item.readTime}</span>
                                            </div>
                                            <h3 className="mt-1.5 sm:mt-2.5 font-display text-[13px] sm:text-[19px] font-semibold leading-[1.3] tracking-[-0.015em] text-[#1F3D2B] line-clamp-3 sm:line-clamp-none group-hover:text-[#4A551F] transition-colors">
                                                {item.title}
                                            </h3>
                                            <div className="mt-auto pt-2.5 sm:pt-4">
                                                <div className="border-t border-[#1F3D2B]/10 pt-2.5 sm:pt-3.5 flex items-center justify-between gap-1.5 font-label text-[11px] sm:text-[13px] font-semibold text-[#1F3D2B] group-hover:text-[#4A551F] transition-colors">
                                                    <span className="sm:hidden truncate text-[#355240]">
                                                        {item.readTime}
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
                                );
                            })}
                        </div>
                    </section>
                )}

                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
