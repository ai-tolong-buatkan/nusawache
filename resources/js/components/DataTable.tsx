import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Pagination } from './Pagination';

export interface DataTableColumn<T> {
    key: string;
    header: ReactNode;
    align?: 'left' | 'right' | 'center';
    className?: string;
    headerClassName?: string;
    render: (row: T, index: number) => ReactNode;
}

interface DataTableProps<T> {
    caption: string;
    columns: DataTableColumn<T>[];
    rows: T[];
    rowKey: (row: T, index: number) => string | number;
    page?: number;
    pageSize?: number;
    onPageChange?: (page: number) => void;
    itemLabel?: string;
    rowClassName?: (row: T) => string;
    emptyIcon?: string;
    emptyTitle?: string;
    emptyDescription?: string;
    emptyAction?: ReactNode;
}

function alignClass(align?: 'left' | 'right' | 'center'): string {
    if (align === 'right') {
        return 'text-right';
    }
    if (align === 'center') {
        return 'text-center';
    }
    return 'text-left';
}

export function DataTable<T>({
    caption,
    columns,
    rows,
    rowKey,
    page,
    pageSize,
    onPageChange,
    itemLabel,
    rowClassName,
    emptyIcon = 'inbox',
    emptyTitle,
    emptyDescription,
    emptyAction,
}: DataTableProps<T>) {
    const { t } = useTranslation();
    const resolvedItemLabel = itemLabel ?? t('common.dataLabel');
    const resolvedEmptyTitle = emptyTitle ?? t('common.emptyData');
    const captionId = useId();
    const [internalPage, setInternalPage] = useState(1);

    if (rows.length === 0) {
        return (
            <div className="rounded-[18px] bg-[#FAF8F3] border border-[#1F3D2B]/10 px-6 py-8 text-center flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-[14px] bg-[#E8DCC4]/80 text-[#1F3D2B] inline-flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        {emptyIcon}
                    </span>
                </div>
                <p className="font-title text-[15px] font-semibold text-[#1F3D2B]">{resolvedEmptyTitle}</p>
                {emptyDescription && (
                    <p className="font-body text-[13px] text-[#355240] max-w-[46ch]">{emptyDescription}</p>
                )}
                {emptyAction && <div className="pt-2">{emptyAction}</div>}
            </div>
        );
    }

    const isControlled = typeof page === 'number' && typeof onPageChange === 'function';
    const activeSize = pageSize && pageSize > 0 ? pageSize : null;
    const totalPages = activeSize ? Math.max(1, Math.ceil(rows.length / activeSize)) : 1;
    const requestedPage = isControlled ? page : internalPage;
    const safePage = Math.min(Math.max(1, requestedPage), totalPages);
    const startIndex = activeSize ? (safePage - 1) * activeSize : 0;
    const visibleRows = activeSize ? rows.slice(startIndex, startIndex + activeSize) : rows;

    const handlePageChange = (nextPage: number) => {
        if (isControlled && onPageChange) {
            onPageChange(nextPage);
        } else {
            setInternalPage(nextPage);
        }
    };

    return (
        <div className="flex flex-col gap-3">
            <div tabIndex={0} role="region" aria-labelledby={captionId} className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <caption id={captionId} className="sr-only">
                        {caption}
                    </caption>
                    <thead>
                        <tr className="border-b border-[#1F3D2B]/12 bg-white font-label text-[11.5px] uppercase tracking-wider text-[#355240]">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    scope="col"
                                    className={`py-2.5 px-3 first:pl-0 last:pr-0 whitespace-nowrap ${alignClass(col.align)} ${col.headerClassName ?? ''}`}
                                >
                                    {col.header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1F3D2B]/10 font-body text-[13px] text-[#1F3D2B]">
                        {visibleRows.map((row, idx) => (
                            <tr
                                key={rowKey(row, startIndex + idx)}
                                className={`hover:bg-[#FAF8F3]/80 transition-colors ${rowClassName ? rowClassName(row) : ''}`}
                            >
                                {columns.map((col) => (
                                    <td
                                        key={col.key}
                                        className={`py-3 px-3 first:pl-0 last:pr-0 align-middle ${alignClass(col.align)} ${col.className ?? ''}`}
                                    >
                                        {col.render(row, startIndex + idx)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {activeSize && (
                <Pagination
                    page={safePage}
                    pageSize={activeSize}
                    totalItems={rows.length}
                    onPageChange={handlePageChange}
                    itemLabel={resolvedItemLabel}
                />
            )}
        </div>
    );
}
