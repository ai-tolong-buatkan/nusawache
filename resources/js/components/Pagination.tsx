interface PaginationProps {
    page: number;
    pageSize: number;
    totalItems: number;
    onPageChange: (page: number) => void;
    itemLabel?: string;
}

function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
    if (total <= 5) {
        return Array.from({ length: total }, (_, idx) => idx + 1);
    }

    const pages: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);

    if (start > 2) {
        pages.push('ellipsis');
    }
    for (let i = start; i <= end; i += 1) {
        pages.push(i);
    }
    if (end < total - 1) {
        pages.push('ellipsis');
    }
    pages.push(total);
    return pages;
}

export function Pagination({ page, pageSize, totalItems, onPageChange, itemLabel = 'data' }: PaginationProps) {
    if (totalItems === 0) {
        return null;
    }

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startItem = (currentPage - 1) * pageSize + 1;
    const endItem = Math.min(totalItems, currentPage * pageSize);

    if (totalPages === 1) {
        return (
            <div className="pt-3 border-t border-[#1F3D2B]/10 flex items-center justify-between gap-2 font-mono text-[12px] text-[#355240] tabular-nums">
                <span>
                    {startItem}–{endItem} dari {totalItems} {itemLabel}
                </span>
            </div>
        );
    }

    const pageNumbers = buildPageNumbers(currentPage, totalPages);

    return (
        <nav
            aria-label="Navigasi halaman tabel"
            className="pt-3 border-t border-[#1F3D2B]/10 flex flex-wrap items-center justify-between gap-3"
        >
            <span className="font-mono text-[12px] text-[#355240] tabular-nums">
                {startItem}–{endItem} dari {totalItems} {itemLabel}
            </span>

            <div className="flex items-center gap-1">
                <button
                    type="button"
                    aria-label="Halaman sebelumnya"
                    disabled={currentPage <= 1}
                    onClick={() => onPageChange(currentPage - 1)}
                    className="min-w-[36px] min-h-[36px] px-2 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        chevron_left
                    </span>
                </button>

                {pageNumbers.map((item, idx) =>
                    item === 'ellipsis' ? (
                        <span
                            key={`dots-${idx}`}
                            aria-hidden="true"
                            className="px-1.5 font-mono text-[12px] text-[#355240]"
                        >
                            …
                        </span>
                    ) : (
                        <button
                            key={item}
                            type="button"
                            aria-label={`Halaman ${item}`}
                            aria-current={item === currentPage ? 'page' : undefined}
                            onClick={() => onPageChange(item)}
                            className={
                                item === currentPage
                                    ? 'min-w-[36px] min-h-[36px] px-2.5 rounded-full bg-[#1F3D2B] text-[#FAF8F3] font-mono text-[12px] font-bold tabular-nums'
                                    : 'min-w-[36px] min-h-[36px] px-2.5 rounded-full border border-[#1F3D2B]/12 bg-[#FAF8F3] text-[#355240] hover:bg-[#E8DCC4] font-mono text-[12px] font-medium tabular-nums transition-colors'
                            }
                        >
                            {item}
                        </button>
                    ),
                )}

                <button
                    type="button"
                    aria-label="Halaman berikutnya"
                    disabled={currentPage >= totalPages}
                    onClick={() => onPageChange(currentPage + 1)}
                    className="min-w-[36px] min-h-[36px] px-2 rounded-full border border-[#1F3D2B]/14 bg-[#FAF8F3] inline-flex items-center justify-center text-[#1F3D2B] hover:bg-[#E8DCC4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        chevron_right
                    </span>
                </button>
            </div>
        </nav>
    );
}
