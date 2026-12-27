interface FormErrorProps {
    message?: string | null;
    errorKey?: number;
    tone?: 'on-dark' | 'on-light';
    id?: string;
}

export function FormError({ message, errorKey = 0, tone = 'on-dark', id }: FormErrorProps) {
    if (!message) {
        return null;
    }

    const colorClass = tone === 'on-dark' ? 'text-[#F6C1BC]' : 'text-[#8C1D18]';

    return (
        <p
            key={`${id ?? 'err'}-${errorKey}-${message}`}
            id={id}
            role="alert"
            data-nw-error-msg="true"
            className={`nw-error-exaggerate flex items-start gap-1.5 font-body text-[13px] font-medium leading-[1.4] ${colorClass}`}
        >
            <span
                className="material-symbols-outlined shrink-0 mt-[1px]"
                style={{ fontSize: '16px' }}
                aria-hidden="true"
            >
                error
            </span>
            <span>{message}</span>
        </p>
    );
}
