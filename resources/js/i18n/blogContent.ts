import type { SupportedLocale } from './index';
import { BLOG_CONTENT_ID } from './blog/id';

export interface ArticleItem {
    slug: string;
    date: string;
    category: string;
    readTime: string;
    title: string;
    excerpt: string;
    image: string;
    imageAlt: string;
    paragraphs: readonly string[];
    takeaways: readonly string[];
}

export interface BlogContent {
    closeArticleAria: string;
    relatedModuleLink: string;
    trySandboxCta: string;
    featuredArticle: ArticleItem;
    articles: readonly ArticleItem[];
}

const BLOG_LOADERS: Record<Exclude<SupportedLocale, 'id'>, () => Promise<BlogContent>> = {
    en: () => import('./blog/en').then((m) => m.BLOG_CONTENT_EN),
    zh: () => import('./blog/zh').then((m) => m.BLOG_CONTENT_ZH),
    hi: () => import('./blog/hi').then((m) => m.BLOG_CONTENT_HI),
    es: () => import('./blog/es').then((m) => m.BLOG_CONTENT_ES),
    fr: () => import('./blog/fr').then((m) => m.BLOG_CONTENT_FR),
    ar: () => import('./blog/ar').then((m) => m.BLOG_CONTENT_AR),
    pt: () => import('./blog/pt').then((m) => m.BLOG_CONTENT_PT),
};

const BLOG_CACHE = new Map<SupportedLocale, BlogContent>([['id', BLOG_CONTENT_ID]]);

export function getCachedBlogContent(locale: SupportedLocale): BlogContent {
    return BLOG_CACHE.get(locale) ?? BLOG_CONTENT_ID;
}

export async function loadBlogContent(locale: SupportedLocale): Promise<BlogContent> {
    const cached = BLOG_CACHE.get(locale);
    if (cached) {
        return cached;
    }
    if (locale === 'id') {
        return BLOG_CONTENT_ID;
    }
    const loaded = await BLOG_LOADERS[locale]();
    BLOG_CACHE.set(locale, loaded);
    return loaded;
}

export { BLOG_CONTENT_ID };
