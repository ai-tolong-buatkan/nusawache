import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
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
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="blog" signedIn={signedIn} />

            <main>
                <article className="credix-container pt-[124px] sm:pt-[144px] pb-16 sm:pb-24">
                    <div className="max-w-[820px] mx-auto">
                        <nav
                            aria-label="Breadcrumb"
                            className="kc-load-1 flex flex-wrap items-center gap-2 font-mono text-[12px] text-[#355240]"
                        >
                            <Link href="/" className="hover:text-[#1F3D2B] underline underline-offset-4">
                                Nusawache.web.id
                            </Link>
                            <span aria-hidden="true">/</span>
                            <Link href="/blog" className="hover:text-[#1F3D2B] underline underline-offset-4">
                                {t('nav.blog')}
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="font-semibold text-[#4A551F]">{article.category}</span>
                        </nav>

                        <header className="mt-5">
                            <div className="kc-load-1 flex flex-wrap items-center gap-3 font-mono text-[12.5px] text-[#355240]">
                                <span className="font-semibold text-[#4A551F]">{article.category}</span>
                                <span aria-hidden="true">·</span>
                                <time dateTime={article.publishedAt}>{article.date}</time>
                                <span aria-hidden="true">·</span>
                                <span>{article.readTime}</span>
                            </div>

                            <h1 className="kc-load-2 mt-4 font-display text-[32px] sm:text-[44px] lg:text-[52px] font-medium leading-[1.15] tracking-[-0.025em] text-[#1F3D2B]">
                                {article.title}
                            </h1>

                            <p className="kc-load-3 mt-5 font-body text-[17px] sm:text-[18.5px] leading-[1.65] text-[#1F3D2B]/82">
                                {article.excerpt}
                            </p>
                        </header>

                        <figure className="kc-load-4 mt-8 sm:mt-10 rounded-[22px] overflow-hidden border border-[#1F3D2B]/14 bg-[#13261B] credix-shadow">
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

                        <div className="mt-9 sm:mt-11 flex flex-col gap-5">
                            {article.paragraphs.map((paragraph, idx) => (
                                <p
                                    key={idx}
                                    className="font-body text-[16.5px] sm:text-[17.5px] leading-[1.75] text-[#1F3D2B]/88"
                                >
                                    {paragraph}
                                </p>
                            ))}
                        </div>

                        {article.takeaways.length > 0 && (
                            <section
                                aria-labelledby="article-takeaways-heading"
                                className="mt-10 rounded-[20px] bg-[#E8DCC4] border border-[#1F3D2B]/14 p-6 sm:p-8"
                            >
                                <h2
                                    id="article-takeaways-heading"
                                    className="font-display text-[20px] sm:text-[22px] font-semibold text-[#1F3D2B]"
                                >
                                    {t('blog.keyPoints')} · Nusawache.web.id
                                </h2>
                                <ul className="mt-4 flex flex-col gap-3">
                                    {article.takeaways.map((point) => (
                                        <li key={point} className="flex items-start gap-3 font-body text-[15.5px]">
                                            <span
                                                aria-hidden="true"
                                                className="w-5 h-5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] inline-flex items-center justify-center shrink-0 mt-0.5"
                                            >
                                                <span className="material-symbols-outlined text-[13px]">check</span>
                                            </span>
                                            <span>{point}</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <div className="mt-10 pt-6 border-t border-[#1F3D2B]/16 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex flex-wrap items-center gap-5">
                                <Link
                                    href="/blog"
                                    className="font-label text-[14.5px] font-semibold text-[#1F3D2B] underline underline-offset-4 hover:text-[#4A551F]"
                                >
                                    ← {t('common.back')} ke {t('nav.blog')}
                                </Link>
                                <Link
                                    href="/features"
                                    className="font-label text-[14.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B]"
                                >
                                    Lihat modul terkait di Fitur Nusawache.web.id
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

                {related.length > 0 && (
                    <section
                        aria-labelledby="related-articles-heading"
                        className="credix-container pb-20 sm:pb-28 border-t border-[#1F3D2B]/14 pt-14"
                    >
                        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
                            <h2
                                id="related-articles-heading"
                                className="font-display text-[26px] sm:text-[34px] font-medium leading-[1.2] tracking-[-0.02em]"
                            >
                                Panduan Terkait Lainnya di Nusawache.web.id
                            </h2>
                            <Link
                                href="/blog"
                                className="font-label text-[14.5px] font-semibold text-[#4A551F] underline underline-offset-4 hover:text-[#1F3D2B]"
                            >
                                Lihat semua artikel
                            </Link>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {related.map((item) => {
                                const relWebp = item.webp ?? item.image.replace(/\.jpg$/, '.webp');
                                return (
                                    <Link
                                        key={item.slug}
                                        href={`/blog/${item.slug}`}
                                        className="group rounded-[16px] p-[4px] bg-[#E8DCC4] border border-[#1F3D2B]/14 hover:border-[#1F3D2B] transition-colors flex flex-col"
                                    >
                                        <div className="w-full aspect-[16/10] rounded-[12px] overflow-hidden bg-[#13261B]">
                                            <picture>
                                                <source srcSet={relWebp} type="image/webp" />
                                                <img
                                                    src={item.image}
                                                    alt={item.imageAlt}
                                                    width={640}
                                                    height={400}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover"
                                                />
                                            </picture>
                                        </div>
                                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                            <div>
                                                <span className="font-mono text-[11px] font-semibold text-[#4A551F]">
                                                    {item.category} · {item.date}
                                                </span>
                                                <h3 className="mt-2 font-display text-[18px] font-medium leading-[1.3] group-hover:text-[#4A551F] transition-colors">
                                                    {item.title}
                                                </h3>
                                            </div>
                                            <span className="font-label text-[13px] font-semibold text-[#1F3D2B]">
                                                {t('blog.readMore')} · {item.readTime}
                                            </span>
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
