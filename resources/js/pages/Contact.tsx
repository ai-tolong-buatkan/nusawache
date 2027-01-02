import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { FaqStackingCards, type FaqStackItem } from '../components/FaqStackingCards';
import { FormError } from '../components/FormError';
import { getCachedContactFaqs, loadContactFaqs } from '../i18n/contactFaqs';
import { normalizeLocale } from '../i18n';

interface ContactProps {
    signedIn: boolean;
    initialFaqPage?: number;
}

const FAQS_PER_PAGE = 10;

function faqPageHref(pageIdx: number): string {
    return pageIdx <= 0 ? '/contact#faq' : `/contact?page=${pageIdx + 1}#faq`;
}

export default function Contact({ signedIn, initialFaqPage = 0 }: ContactProps) {
    const { t, i18n } = useTranslation();
    const page = usePage();
    const activeLocale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
    const contactSentName = typeof page.flash?.contact_sent_name === 'string' ? page.flash.contact_sent_name : null;
    const contactSentRaw = typeof page.flash?.contact_sent === 'string' ? page.flash.contact_sent : null;
    const contactSent = contactSentName ? t('contact.sentConfirm', { name: contactSentName }) : contactSentRaw;

    const [faqs, setFaqs] = useState<readonly FaqStackItem[]>(() => getCachedContactFaqs(activeLocale));
    const [entering, setEntering] = useState(false);
    const [faqPage, setFaqPage] = useState(() => Math.max(0, Math.min(2, initialFaqPage)));
    const [errorPulse, setErrorPulse] = useState(0);
    const faqSectionRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        setFaqPage(Math.max(0, Math.min(2, initialFaqPage)));
    }, [initialFaqPage]);

    useEffect(() => {
        let cancelled = false;
        const cached = getCachedContactFaqs(activeLocale);
        if (activeLocale === 'id' || cached !== getCachedContactFaqs('id')) {
            setFaqs(cached);
        }
        void loadContactFaqs(activeLocale).then((loaded) => {
            if (!cancelled) {
                setFaqs(loaded);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [activeLocale]);

    useEffect(() => {
        if (typeof window !== 'undefined' && window.location.hash === '#faq') {
            window.requestAnimationFrame(() => {
                faqSectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
            });
        }
    }, []);

    const totalFaqPages = Math.ceil(faqs.length / FAQS_PER_PAGE);
    const faqStartIdx = faqPage * FAQS_PER_PAGE;
    const currentFaqs = faqs.slice(faqStartIdx, faqStartIdx + FAQS_PER_PAGE);

    const changeFaqPage = (nextPage: number) => {
        const clamped = Math.max(0, Math.min(totalFaqPages - 1, nextPage));
        if (clamped === faqPage) {
            return;
        }
        setFaqPage(clamped);
        faqSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const form = useForm({
        first_name: '',
        last_name: '',
        email: '',
        message: '',
        agreed: true,
    });

    const enterSandbox = () => {
        setEntering(true);
        router.post('/sandbox/enter', { role: 'owner' }, { onFinish: () => setEntering(false) });
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        form.post('/contact', {
            preserveScroll: true,
            onError: () => setErrorPulse((n) => n + 1),
            onSuccess: () => {
                form.reset('first_name', 'last_name', 'email', 'message');
            },
        });
    };

    return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1F3D2B]">
            <CredixNavbar mode="solid" activeRoute="contact" signedIn={signedIn} />

            <main>
                {/* 1. Credix /contact Centered Header */}
                <section className="credix-container pt-[92px] sm:pt-[100px] md:pt-[152px] pb-0 md:pb-12">
                    <div className="max-w-[680px] mx-auto text-center">
                        <h1 className="kc-load-1 font-display text-[38px] sm:text-[48px] font-extrabold leading-[1.15] md:leading-tight tracking-tight text-[#1F3D2B]">
                            {t('contact.title')}
                        </h1>
                        <p className="kc-load-3 mt-2.5 md:mt-4 font-body text-[16px] sm:text-[17px] leading-[1.6] text-[#1F3D2B]/78">
                            {t('contact.subtitle')}
                        </p>
                    </div>

                    {/* 2. Centered 850px Photo-Backed Dark Form Card */}
                    <div className="kc-load-4 mt-6 md:mt-10 max-w-[850px] mx-auto rounded-[20px] overflow-hidden relative credix-shadow border border-[#1F3D2B]/20 p-[10px] sm:p-[29px]">
                        <picture>
                            <source srcSet="/images/credix/hero-canopy.webp" type="image/webp" />
                            <img
                                src="/images/credix/hero-canopy.jpg"
                                alt=""
                                aria-hidden="true"
                                width={1400}
                                height={900}
                                fetchPriority="high"
                                className="absolute inset-0 w-full h-full object-cover object-center"
                            />
                        </picture>
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-br from-[#13261B]/88 via-[#1F3D2B]/84 to-[#13261B]/90"
                        />

                        <div className="relative z-10 p-5 sm:p-7">
                            {contactSent && (
                                <div
                                    role="status"
                                    aria-live="polite"
                                    className="mb-6 rounded-[14px] bg-[#E8DCC4] text-[#1F3D2B] px-5 py-4 flex items-start gap-3 border border-[#1F3D2B]/20"
                                >
                                    <span
                                        className="material-symbols-outlined text-[22px] text-[#1F3D2B] shrink-0 mt-0.5"
                                        aria-hidden="true"
                                    >
                                        check_circle
                                    </span>
                                    <p className="font-body text-[15px] font-medium leading-[1.5]">{contactSent}</p>
                                </div>
                            )}

                            <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="flex flex-col gap-2">
                                        <label
                                            htmlFor="contact-first-name"
                                            className="font-label text-[13.5px] font-semibold text-[#FAF8F3]"
                                        >
                                            {t('contact.firstName')}
                                        </label>
                                        <input
                                            id="contact-first-name"
                                            name="first_name"
                                            type="text"
                                            required
                                            autoComplete="given-name"
                                            value={form.data.first_name}
                                            onChange={(e) => form.setData('first_name', e.target.value)}
                                            placeholder={t('contact.firstNamePlaceholder')}
                                            aria-invalid={Boolean(form.errors.first_name)}
                                            className="credix-input-glass w-full"
                                        />
                                        <FormError
                                            id="contact-first-name-error"
                                            message={form.errors.first_name}
                                            errorKey={errorPulse}
                                            tone="on-dark"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-2">
                                        <label
                                            htmlFor="contact-last-name"
                                            className="font-label text-[13.5px] font-semibold text-[#FAF8F3]"
                                        >
                                            {t('contact.lastName')}
                                        </label>
                                        <input
                                            id="contact-last-name"
                                            name="last_name"
                                            type="text"
                                            required
                                            autoComplete="family-name"
                                            value={form.data.last_name}
                                            onChange={(e) => form.setData('last_name', e.target.value)}
                                            placeholder={t('contact.lastNamePlaceholder')}
                                            aria-invalid={Boolean(form.errors.last_name)}
                                            className="credix-input-glass w-full"
                                        />
                                        <FormError
                                            id="contact-last-name-error"
                                            message={form.errors.last_name}
                                            errorKey={errorPulse}
                                            tone="on-dark"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <label
                                        htmlFor="contact-email"
                                        className="font-label text-[13.5px] font-semibold text-[#FAF8F3]"
                                    >
                                        {t('contact.email')}
                                    </label>
                                    <input
                                        id="contact-email"
                                        name="email"
                                        type="email"
                                        required
                                        autoComplete="email"
                                        value={form.data.email}
                                        onChange={(e) => form.setData('email', e.target.value)}
                                        placeholder={t('common.emailPlaceholder')}
                                        aria-invalid={Boolean(form.errors.email)}
                                        className="credix-input-glass w-full"
                                    />
                                    <FormError
                                        id="contact-email-error"
                                        message={form.errors.email}
                                        errorKey={errorPulse}
                                        tone="on-dark"
                                    />
                                </div>

                                <div className="flex flex-col gap-2">
                                    <label
                                        htmlFor="contact-message"
                                        className="font-label text-[13.5px] font-semibold text-[#FAF8F3]"
                                    >
                                        {t('contact.message')}
                                    </label>
                                    <textarea
                                        id="contact-message"
                                        name="message"
                                        required
                                        rows={6}
                                        value={form.data.message}
                                        onChange={(e) => form.setData('message', e.target.value)}
                                        placeholder={t('contact.messagePlaceholder')}
                                        aria-invalid={Boolean(form.errors.message)}
                                        className="credix-textarea-glass w-full min-h-[190px] resize-y"
                                    />
                                    <FormError
                                        id="contact-message-error"
                                        message={form.errors.message}
                                        errorKey={errorPulse}
                                        tone="on-dark"
                                    />
                                </div>

                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                                    <label
                                        htmlFor="contact-agreed"
                                        className="inline-flex items-start sm:items-center gap-3 font-body text-[14px] text-[#E8DCC4] select-none"
                                    >
                                        <input
                                            id="contact-agreed"
                                            name="agreed"
                                            type="checkbox"
                                            checked={form.data.agreed}
                                            onChange={(e) => form.setData('agreed', e.target.checked)}
                                            className="mt-0.5 sm:mt-0 shrink-0"
                                        />
                                        <span>{t('contact.agreeLabel')}</span>
                                    </label>

                                    <button type="submit" disabled={form.processing} className="credix-btn shrink-0">
                                        {form.processing ? t('contact.sending') : t('contact.sendMessage')}
                                    </button>
                                </div>
                                <FormError
                                    id="contact-agreed-error"
                                    message={form.errors.agreed}
                                    errorKey={errorPulse}
                                    tone="on-dark"
                                />
                            </form>
                        </div>
                    </div>
                </section>

                {/* 3. FAQ Stacking Cards (max-w-850px, 30 FAQs, 10 per page) */}
                <section
                    id="faq"
                    ref={faqSectionRef}
                    className="bg-white/60 md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 mt-6 pt-6 pb-10 md:mt-0 md:py-24 scroll-mt-20"
                >
                    <div className="credix-container">
                        <div className="max-w-[850px] mx-auto">
                        <div className="text-center mb-10">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                {t('contact.faqEyebrow')}
                            </span>
                            <h2 className="mt-3 font-display text-[30px] sm:text-[42px] font-medium leading-[1.2] tracking-[-0.02em]">
                                {t('contact.faqTitle')}
                            </h2>
                            <p className="mt-3 font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/78 tabular-nums">
                                {t('contact.showingRange', {
                                    from: faqStartIdx + 1,
                                    to: faqStartIdx + currentFaqs.length,
                                    total: faqs.length,
                                    page: faqPage + 1,
                                    pages: totalFaqPages,
                                })}
                            </p>
                        </div>

                        <FaqStackingCards
                            key={`${activeLocale}-${faqPage}`}
                            items={currentFaqs}
                            startNumber={faqStartIdx + 1}
                            ctaTitle={t('landing.faqCtaTitle')}
                            ctaLabel={t('landing.faqCtaLabel')}
                            ctaBusy={entering}
                            ctaBusyLabel={t('common.loading')}
                            onCtaClick={enterSandbox}
                            defaultOpenIndex={null}
                            afterItemsSlot={
                                <nav
                                    aria-label={t('contact.faqTitle')}
                                    className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 py-4 border-t border-b border-[#1F3D2B]/14"
                                >
                                    {faqPage === 0 ? (
                                        <span
                                            aria-disabled="true"
                                            className="order-2 sm:order-1 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 opacity-40 select-none"
                                        >
                                            <span
                                                className="material-symbols-outlined text-[18px] rtl:rotate-180"
                                                style={{ fontSize: '18px' }}
                                                aria-hidden="true"
                                            >
                                                arrow_back
                                            </span>
                                            <span>{t('common.previous')}</span>
                                        </span>
                                    ) : (
                                        <Link
                                            href={faqPageHref(faqPage - 1)}
                                            preserveScroll
                                            onClick={() => changeFaqPage(faqPage - 1)}
                                            className="order-2 sm:order-1 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 hover:bg-[#E8DCC4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                        >
                                            <span
                                                className="material-symbols-outlined text-[18px] rtl:rotate-180"
                                                style={{ fontSize: '18px' }}
                                                aria-hidden="true"
                                            >
                                                arrow_back
                                            </span>
                                            <span>{t('common.previous')}</span>
                                        </Link>
                                    )}

                                    <div className="order-1 sm:order-2 w-full sm:w-auto flex items-center justify-center gap-2">
                                        {Array.from({ length: totalFaqPages }, (_, pageIdx) => {
                                            const active = pageIdx === faqPage;
                                            return (
                                                <Link
                                                    key={pageIdx}
                                                    href={faqPageHref(pageIdx)}
                                                    preserveScroll
                                                    aria-label={t('contact.faqPageAria', { page: pageIdx + 1 })}
                                                    aria-current={active ? 'page' : undefined}
                                                    onClick={() => changeFaqPage(pageIdx)}
                                                    className={
                                                        active
                                                            ? 'min-w-[44px] min-h-[44px] px-3 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[14px] font-bold tabular-nums inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                                            : 'min-w-[44px] min-h-[44px] px-3 rounded-full border border-[#1F3D2B]/20 text-[#1F3D2B] font-mono text-[14px] font-semibold tabular-nums inline-flex items-center justify-center hover:bg-[#E8DCC4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors'
                                                    }
                                                >
                                                    {pageIdx + 1}
                                                </Link>
                                            );
                                        })}
                                    </div>

                                    {faqPage === totalFaqPages - 1 ? (
                                        <span
                                            aria-disabled="true"
                                            className="order-3 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 opacity-40 select-none"
                                        >
                                            <span>{t('common.next')}</span>
                                            <span
                                                className="material-symbols-outlined text-[18px] rtl:rotate-180"
                                                style={{ fontSize: '18px' }}
                                                aria-hidden="true"
                                            >
                                                arrow_forward
                                            </span>
                                        </span>
                                    ) : (
                                        <Link
                                            href={faqPageHref(faqPage + 1)}
                                            preserveScroll
                                            onClick={() => changeFaqPage(faqPage + 1)}
                                            className="order-3 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 hover:bg-[#E8DCC4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                        >
                                            <span>{t('common.next')}</span>
                                            <span
                                                className="material-symbols-outlined text-[18px] rtl:rotate-180"
                                                style={{ fontSize: '18px' }}
                                                aria-hidden="true"
                                            >
                                                arrow_forward
                                            </span>
                                        </Link>
                                    )}
                                </nav>
                            }
                        />
                        </div>
                    </div>
                </section>

                {/* 4. Overlapping Dark CTA Banner */}
                <div className="bg-[#f6f4ee] md:bg-transparent border-t border-[#1F3D2B]/10 md:border-t-0 max-md:[&>section]:pt-8! max-md:[&>section]:pb-0! max-md:[&>section]:px-4! max-md:[&>section>div>div:first-child]:p-5! sm:max-md:[&>section>div>div:first-child]:p-6! max-md:[&>section>div>div:first-child]:gap-3! max-md:[&>section>div>div:first-child>div]:gap-3! max-sm:[&_h2]:text-2xl! sm:max-md:[&_h2]:text-3xl! max-md:[&_h2]:font-bold! max-md:[&_h2]:leading-tight! max-md:[&_h2]:tracking-tight! max-md:[&>section>div>div:first-child_p]:text-[13px]! max-md:[&>section>div>div:first-child_p]:leading-relaxed! max-md:[&_.credix-btn]:h-auto! max-md:[&_.credix-btn]:py-2.5! max-md:[&_.credix-btn]:px-4! max-md:[&_.credix-btn]:text-sm! max-md:[&_.credix-btn-purple]:h-auto! max-md:[&_.credix-btn-purple]:py-2.5! max-md:[&_.credix-btn-purple]:px-4! max-md:[&_.credix-btn-purple]:text-sm! max-md:[&>section>div>div:last-child]:px-4! max-md:[&>section>div>div:last-child]:h-[170px]! max-md:[&>section>div>div:last-child_.font-mono]:text-lg!">
                    <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
                </div>
            </main>

            <div className="bg-[#E8DCC4] pb-20 md:pb-12 max-md:[&_footer]:pt-[232px]! sm:max-md:[&_footer]:pt-[238px]! max-md:[&_footer]:pb-5! max-md:[&_footer>div]:gap-4! max-md:[&_footer>div]:px-4! sm:max-md:[&_footer>div]:px-5! max-md:[&_footer>div>div:first-child]:gap-2.5! max-sm:[&_footer_h2]:text-lg! sm:max-md:[&_footer_h2]:text-xl! max-md:[&_footer_h2]:leading-snug! max-md:[&_footer_input]:h-10! max-md:[&_footer_input]:py-2! max-sm:[&_footer_input]:text-xs! sm:max-md:[&_footer_input]:text-sm! max-md:[&_footer_form_button]:h-auto! max-md:[&_footer_form_button]:py-2! max-md:[&_footer_form_button]:px-3.5! max-sm:[&_footer_form_button]:text-xs! sm:max-md:[&_footer_form_button]:text-sm!">
                <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
            </div>
        </div>
    );
}
