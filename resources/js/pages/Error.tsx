import { usePage } from '@inertiajs/react';

import { ErrorView } from '../components/ErrorView';
import { resolveErrorKind } from '../i18n/errorCopy';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

interface SharedAuthProps {
    [key: string]: unknown;
    auth?: { user?: { id: number } | null };
}

export default function Error({ error }: Props) {
    const page = usePage<SharedAuthProps>();
    const status = Number(error?.status) || 500;
    const signedIn = Boolean(page.props?.auth?.user);

    return (
        <ErrorView
            kind={resolveErrorKind(status, '500')}
            statusCode={status}
            detailMessage={error?.message ?? null}
            signedIn={signedIn}
        />
    );
}
