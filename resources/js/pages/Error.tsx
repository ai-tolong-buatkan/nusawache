import { Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    const { t } = useTranslation();

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F3] px-6 text-[#1F3D2B] font-body">
            <main className="flex flex-col items-center gap-5 text-center max-w-[460px]">
                <span className="font-mono text-[42px] font-bold text-[#1F3D2B] leading-none">{error.status}</span>
                <h1 className="font-display text-[24px] font-semibold">
                    {error.status === 404 ? t('common.notFoundTitle') : error.message}
                </h1>
                <p className="text-[15px] text-[#3B5343]">
                    {error.status === 404 ? t('common.notFoundBody') : error.message}
                </p>
                <Link href="/" className="credix-btn mt-1">
                    {t('common.backHome')}
                </Link>
            </main>
        </div>
    );
}
