import { router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { CredixCtaBanner } from '../components/CredixCtaBanner';
import { CredixFooter } from '../components/CredixFooter';
import { CredixNavbar } from '../components/CredixNavbar';
import { FaqStackingCards } from '../components/FaqStackingCards';
import { FormError } from '../components/FormError';

interface ContactProps {
    signedIn: boolean;
}

const FAQS_PER_PAGE = 10;

const CONTACT_FAQS = [
    {
        q: 'Apakah saya bisa mencoba Nusawache tanpa mengunggah data toko sendiri?',
        a: 'Bisa. Tekan tombol Buka Sandbox untuk langsung menjelajahi 450 contoh pesanan dari Shopee, TikTok Shop, dan Tokopedia beserta alur 3 gerbang persetujuan tanpa perlu mendaftar akun atau menyiapkan file terlebih dahulu.',
    },
    {
        q: 'Apa bedanya akun pribadi dengan mode Sandbox?',
        a: 'Akun pribadi (melalui email atau akun Google) dimulai dalam kondisi kosong supaya hanya menampilkan data toko Anda sendiri. Mode Sandbox selalu terpisah dan memakai 450 pesanan contoh agar aman dipakai untuk latihan.',
    },
    {
        q: 'Apakah saya bisa masuk menggunakan akun Google?',
        a: 'Bisa. Di halaman Masuk dan Daftar tersedia pilihan masuk dengan akun Google maupun pendaftaran biasa memakai email dan kata sandi.',
    },
    {
        q: 'Data marketplace apa saja yang didukung Nusawache?',
        a: 'Saat ini Nusawache mendukung laporan pencairan (CSV) dari Shopee, TikTok Shop, dan Tokopedia, ditambah rekap e-Bupot PPh 22 bulanan serta daftar modal produk (HPP).',
    },
    {
        q: 'Bagaimana jika urutan atau nama kolom file CSV toko saya berbeda?',
        a: 'Anda tidak perlu mengubah isi file satu per satu di Excel. Pada halaman Impor Data tersedia pencocokan kolom manual sehingga Anda tinggal memilih kolom nomor pesanan, harga, potongan, dan tanggal yang sesuai.',
    },
    {
        q: 'Apakah tersedia contoh file CSV sebagai panduan sebelum mengunggah?',
        a: 'Ya. Di ruang Impor Data terdapat contoh file CSV yang bisa diunduh agar Anda bisa melihat format kolom yang direkomendasikan sebelum memasukkan laporan toko asli.',
    },
    {
        q: 'Bagaimana jika saya tidak sengaja mengunggah file laporan yang sama dua kali?',
        a: 'Sistem mengenali nomor pesanan yang sudah tersimpan sehingga data yang sama tidak akan dihitung ganda ke dalam omzet maupun daftar selisih pencairan.',
    },
    {
        q: 'Apa yang tampil di dashboard saat akun baru belum mengunggah data?',
        a: 'Dashboard menampilkan status kosong yang jelas dengan arahan langkah pertama untuk menuju halaman Impor Data, tanpa diisi angka penjualan atau nama toko palsu.',
    },
    {
        q: 'Apakah saya perlu memasukkan harga modal (HPP) tiap produk?',
        a: 'Sangat disarankan supaya perhitungan laba bersih per produk akurat. Anda dapat mengisi atau memperbarui harga modal SKU kapan saja lewat tab daftar produk di halaman Impor Data.',
    },
    {
        q: 'Bagaimana cara kerja ruang Brankas Bukti untuk staf gudang?',
        a: 'Staf gudang cukup memilih nomor pesanan lalu mengunggah foto timbangan paket atau label resi. Foto tersebut tersimpan rapi beserta penanda keaslian file otomatis sehingga siap dilampirkan saat mengajukan banding.',
    },
    {
        q: 'Jenis potongan atau selisih pencairan apa saja yang diperiksa?',
        a: 'Nusawache memeriksa biaya admin yang melebihi tarif toko, potongan program promo ganda, selisih berat volumetrik kurir, ongkir retur COD yang terpotong dua kali, hingga paket hilang yang belum mendapat penggantian.',
    },
    {
        q: 'Berapa batas nominal selisih agar sebuah pesanan ditandai untuk klaim?',
        a: 'Pesanan dengan selisih di atas Rp 500 otomatis masuk daftar perhatian supaya Anda bisa berfokus pada potongan yang paling berarti bagi arus kas toko.',
    },
    {
        q: 'Bagaimana sistem membantu menentukan klaim mana yang harus didahulukan?',
        a: 'Daftar pesanan bermasalah diurutkan berdasarkan sisa waktu batas pengajuan klaim dan besar nominalnya, sehingga pesanan yang paling mendekati tenggat selalu berada di posisi atas.',
    },
    {
        q: 'Bagaimana ongkir retur COD yang terpotong dua kali terdeteksi?',
        a: 'Sistem membandingkan riwayat status paket kembali dan nilai potongan pada laporan pencairan. Jika terdeteksi beban ongkir retur ganda, pesanan langsung diberi penanda khusus untuk ikut diperiksa di Gerbang A.',
    },
    {
        q: 'Apa fungsi peta wilayah retur COD per provinsi?',
        a: 'Peta ini merangkum jumlah paket gagal kirim serta perkiraan biaya kemasan retur di setiap provinsi dari transaksi toko Anda, sehingga Anda tahu wilayah mana yang perlu pembatasan COD tanpa menutup COD di daerah sehat.',
    },
    {
        q: 'Apa arti status Rugi, Tipis, dan Sehat pada laporan produk?',
        a: 'Rugi berarti margin bersih di bawah 0% setelah semua potongan dan cadangan retur. Tipis berarti margin antara 0% sampai 8% yang perlu dipantau saat ada promo. Sehat berarti margin di atas 8%.',
    },
    {
        q: 'Bagaimana cara memakai simulator harga sebelum mengubah harga di marketplace?',
        a: 'Di halaman Margin & COD Lab tersedia 5 penggeser interaktif: diskon voucher toko, biaya admin, komisi kreator afiliasi, perkiraan rasio retur COD, dan subsidi ongkir toko. Angka titik impas dan laba langsung berubah setiap kali Anda menggeser nilainya.',
    },
    {
        q: 'Apakah simulator memberi peringatan kalau diskon promo terlalu besar?',
        a: 'Ya. Bila kombinasi diskon, komisi afiliasi, dan potongan membuat margin bersih turun di bawah 5%, simulator langsung menampilkan peringatan agar Anda bisa menyesuaikan harga sebelum kampanye dimulai.',
    },
    {
        q: 'Bisakah Nusawache mendeteksi kenaikan biaya layanan marketplace antar bulan?',
        a: 'Bisa. Jika Anda rutin mengunggah laporan bulanan, fitur pemantau tarif membandingkan rata-rata potongan layanan bulan sebelumnya dan bulan terbaru agar perubahan tarif cepat terlihat.',
    },
    {
        q: 'Apa isi berkas PDF banding yang dihasilkan setelah Gerbang A disetujui?',
        a: 'Berkas PDF berisi rincian nomor pesanan berselisih, hitungan nominal yang seharusnya diterima, total nilai klaim, serta daftar referensi foto timbangan dan resi yang sudah diunggah tim gudang.',
    },
    {
        q: 'Kalau saya punya beberapa toko dengan nama berbeda, bagaimana batas pajak Rp 500 juta dihitung?',
        a: 'Nusawache menggabungkan omzet seluruh toko di bawah satu pemilik (NIK atau NPWP 16 digit yang sama) sepanjang tahun pajak berjalan, bukan menghitung batas Rp 500 juta secara terpisah per akun toko.',
    },
    {
        q: 'Apa bedanya voucher toko dan voucher subsidi platform pada hitungan pajak?',
        a: 'Diskon voucher yang ditanggung penjual sendiri mengurangi Dasar Pengenaan Pajak (DPP), sedangkan voucher subsidi dari marketplace tidak mengurangi DPP. Nusawache memisahkan keduanya secara otomatis saat membaca laporan.',
    },
    {
        q: 'Kapan peringatan batas omzet PMK 37/2025 muncul?',
        a: 'Peringatan dini mulai muncul saat gabungan omzet lintas toko menyentuh 85% dari batas Rp 500 juta dan meningkat menjadi status mendesak saat melewati 95%, supaya pemilik punya waktu menyiapkan dokumen.',
    },
    {
        q: 'Bagaimana sistem mengecek PPh 22 dari pesanan yang diretur?',
        a: 'Nusawache mencocokkan status pesanan retur terhadap rekap e-Bupot bulanan agar Anda bisa melihat potongan pajak yang belum terkoreksi sebelum menyusun laporan tahunan.',
    },
    {
        q: 'Apa isi file CSV Coretax yang diunduh dari Nusawache?',
        a: 'File tersebut memuat rekap peredaran bruto lintas toko, penyesuaian voucher toko, koreksi retur, dan ringkasan PPh Pasal 22 sebesar 0,5% yang sudah dikunci pemilik toko di Gerbang C untuk memudahkan pencocokan dengan portal Coretax DJP.',
    },
    {
        q: 'Apa fungsi 3 gerbang persetujuan (Gerbang A, B, dan C)?',
        a: 'Gerbang A menahan penerbitan berkas PDF banding hingga Anda memilih pesanan yang disetujui. Gerbang B menahan perubahan harga produk atau jeda COD wilayah. Gerbang C menahan penguncian kertas kerja pajak PMK 37/2025.',
    },
    {
        q: 'Bisakah saya mengubah angka usulan atau menolak rencana sebelum menyetujuinya?',
        a: 'Bisa. Anda dapat memilih sebagian pesanan di Gerbang A, menyunting nominal harga di Gerbang B, atau menolak usulan disertai catatan supaya sistem menyusun ulang alternatif perhitungan.',
    },
    {
        q: 'Bagaimana pembagian akses untuk 4 peran dalam tim toko?',
        a: 'Pemilik Toko memiliki akses penuh termasuk mengunci Gerbang C pajak. Admin Keuangan mengelola laporan CSV dan memproses Gerbang A maupun B (penyesuaian harga maksimal naik 10%). Admin Gudang hanya mengunggah foto paket tanpa melihat data omzet. Akuntan Eksternal membaca riwayat pemeriksaan dan mengunduh dokumen pajak yang sudah terkunci.',
    },
    {
        q: 'Bagaimana cara menerima peringatan batas waktu klaim di luar aplikasi?',
        a: 'Dari halaman Audit & Arsip, Pemilik Toko atau Admin Keuangan dapat mengirim peringatan batas klaim (kurang dari 24 jam) dan status kuota pajak melalui Telegram, email, atau Webhook yang terhubung.',
    },
    {
        q: 'Apakah Nusawache menggantikan peran konsultan pajak resmi?',
        a: 'Tidak. Nusawache membantu merapikan pencatatan, memeriksa potongan PPh 22, dan menyiapkan berkas CSV Coretax agar lebih cepat diperiksa. Keputusan dan pelaporan pajak resmi tetap sebaiknya ditinjau bersama akuntan atau konsultan pajak berlisensi.',
    },
] as const;

export default function Contact({ signedIn }: ContactProps) {
    const { t } = useTranslation();
    const page = usePage();
    const contactSent = typeof page.flash?.contact_sent === 'string' ? page.flash.contact_sent : null;

    const [entering, setEntering] = useState(false);
    const [faqPage, setFaqPage] = useState(0);
    const [errorPulse, setErrorPulse] = useState(0);
    const faqSectionRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (typeof window !== 'undefined' && window.location.hash === '#faq') {
            window.requestAnimationFrame(() => {
                faqSectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
            });
        }
    }, []);

    const totalFaqPages = Math.ceil(CONTACT_FAQS.length / FAQS_PER_PAGE);
    const faqStartIdx = faqPage * FAQS_PER_PAGE;
    const currentFaqs = CONTACT_FAQS.slice(faqStartIdx, faqStartIdx + FAQS_PER_PAGE);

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
                <section className="credix-container pt-[134px] sm:pt-[152px] pb-12">
                    <div className="max-w-[680px] mx-auto text-center">
                        <span className="kc-load-1 font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                            {t('contact.eyebrow')}
                        </span>
                        <h1 className="kc-load-2 mt-3 font-display text-[38px] sm:text-[48px] font-medium leading-[1.15] tracking-[-0.025em]">
                            {t('contact.title')}
                        </h1>
                        <p className="kc-load-3 mt-4 font-body text-[16px] sm:text-[17px] leading-[1.6] text-[#1F3D2B]/78">
                            {t('contact.subtitle')}
                        </p>
                    </div>

                    {/* 2. Centered 850px Photo-Backed Dark Form Card (exact Credix /contact .contact-form-wrapper) */}
                    <div className="kc-load-4 mt-10 max-w-[850px] mx-auto rounded-[20px] overflow-hidden relative credix-shadow border border-[#1F3D2B]/20 p-[10px] sm:p-[29px]">
                        <img
                            src="/images/credix/hero-canopy.jpg"
                            alt=""
                            aria-hidden="true"
                            width={1400}
                            height={900}
                            fetchPriority="high"
                            className="absolute inset-0 w-full h-full object-cover object-center"
                        />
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
                                            placeholder="Nama depan Anda"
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
                                            placeholder="Nama belakang Anda"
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
                                        placeholder="nama@usahaanda.id"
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
                                        placeholder="Tuliskan pertanyaan mengenai fitur forensik, PMK 37/2025, atau demo Judge Sandbox..."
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
                            </form>
                        </div>
                    </div>
                </section>

                {/* 3. FAQ Stacking Cards (max-w-850px, 30 FAQs, 10 per page) */}
                <section id="faq" ref={faqSectionRef} className="credix-container py-16 sm:py-24 scroll-mt-20">
                    <div className="max-w-[850px] mx-auto">
                        <div className="text-center mb-10">
                            <span className="font-label text-[13px] font-semibold tracking-[0.06em] uppercase text-[#4A551F]">
                                FAQ
                            </span>
                            <h2 className="mt-3 font-display text-[30px] sm:text-[42px] font-medium leading-[1.2] tracking-[-0.02em]">
                                {t('contact.faqTitle')}
                            </h2>
                            <p className="mt-3 font-body text-[15.5px] leading-[1.55] text-[#1F3D2B]/78 tabular-nums">
                                {t('contact.showingRange', {
                                    from: faqStartIdx + 1,
                                    to: faqStartIdx + currentFaqs.length,
                                    total: CONTACT_FAQS.length,
                                    page: faqPage + 1,
                                    pages: totalFaqPages,
                                })}
                            </p>
                        </div>

                        <FaqStackingCards
                            key={faqPage}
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
                                    <button
                                        type="button"
                                        disabled={faqPage === 0}
                                        onClick={() => changeFaqPage(faqPage - 1)}
                                        className="order-2 sm:order-1 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 hover:bg-[#E8DCC4] disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                    >
                                        <span
                                            className="material-symbols-outlined text-[18px]"
                                            style={{ fontSize: '18px' }}
                                            aria-hidden="true"
                                        >
                                            arrow_back
                                        </span>
                                        <span>{t('common.previous')}</span>
                                    </button>

                                    <div className="order-1 sm:order-2 w-full sm:w-auto flex items-center justify-center gap-2">
                                        {Array.from({ length: totalFaqPages }, (_, pageIdx) => {
                                            const active = pageIdx === faqPage;
                                            return (
                                                <button
                                                    key={pageIdx}
                                                    type="button"
                                                    aria-label={`${pageIdx + 1}`}
                                                    aria-current={active ? 'page' : undefined}
                                                    onClick={() => changeFaqPage(pageIdx)}
                                                    className={
                                                        active
                                                            ? 'min-w-[44px] min-h-[44px] px-3 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[14px] font-bold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B]'
                                                            : 'min-w-[44px] min-h-[44px] px-3 rounded-full border border-[#1F3D2B]/20 text-[#1F3D2B] font-mono text-[14px] font-semibold tabular-nums hover:bg-[#E8DCC4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors'
                                                    }
                                                >
                                                    {pageIdx + 1}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={faqPage === totalFaqPages - 1}
                                        onClick={() => changeFaqPage(faqPage + 1)}
                                        className="order-3 min-h-[44px] px-5 rounded-full border border-[#1F3D2B]/25 font-label text-[13.5px] font-semibold text-[#1F3D2B] inline-flex items-center gap-2 hover:bg-[#E8DCC4] disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3D2B] transition-colors"
                                    >
                                        <span>{t('common.next')}</span>
                                        <span
                                            className="material-symbols-outlined text-[18px]"
                                            style={{ fontSize: '18px' }}
                                            aria-hidden="true"
                                        >
                                            arrow_forward
                                        </span>
                                    </button>
                                </nav>
                            }
                        />
                    </div>
                </section>

                {/* 4. Overlapping Dark CTA Banner */}
                <CredixCtaBanner onEnterSandbox={enterSandbox} enteringSandbox={entering} />
            </main>

            <CredixFooter withOverlapOffset onEnterSandbox={enterSandbox} />
        </div>
    );
}
