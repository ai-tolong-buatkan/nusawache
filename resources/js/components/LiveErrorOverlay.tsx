import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { resolveErrorKind, type ErrorKind } from '../i18n/errorCopy';
import { parseRetryAfterSeconds } from '../lib/systemHealth';
import { ErrorView } from './ErrorView';

interface LiveIncident {
    kind: ErrorKind;
    statusCode?: number | null;
    message?: string | null;
    path?: string;
    retryAfterSeconds?: number | null;
}

export function LiveErrorOverlay() {
    const [incident, setIncident] = useState<LiveIncident | null>(null);

    const dismiss = useCallback(() => {
        setIncident(null);
    }, []);

    const retry = useCallback(() => {
        const target = incident?.path;
        setIncident(null);
        if (target && typeof window !== 'undefined' && target !== window.location.pathname) {
            window.location.assign(target);
            return;
        }
        window.location.reload();
    }, [incident?.path]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handleOffline = () => {
            setIncident({
                kind: 'offline',
                path: window.location.pathname,
            });
        };

        const handleOnline = () => {
            setIncident((prev) => (prev && prev.kind === 'offline' ? prev : null));
        };

        let lastAttemptedPath = window.location.pathname + window.location.search;

        const offStart = router.on('start', (event) => {
            try {
                const url = event.detail.visit.url;
                if (url.origin === window.location.origin) {
                    lastAttemptedPath = url.pathname + url.search;
                }
            } catch {
                // Keep existing path fallback.
            }
        });

        const offNetworkError = router.on('networkError', (event) => {
            event.preventDefault();
            const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
            const errMsg = event.detail.error?.message ?? '';
            const isTimeout = /timeout|abort/i.test(errMsg);
            setIncident({
                kind: !isOnline ? 'offline' : isTimeout ? 'timeout' : 'server_down',
                message: errMsg || null,
                path: lastAttemptedPath,
            });
        });

        const offHttpException = router.on('httpException', (event) => {
            const response = event.detail.response;
            const status = response?.status;
            // Let standard Inertia error pages handle normal rendered responses when no overlay is needed.
            if (!status || status < 400) return;

            event.preventDefault();
            const headers = response.headers as Record<string, string | undefined> | undefined;
            const retryHeader = headers?.['retry-after'] ?? headers?.['Retry-After'] ?? null;
            let message: string | null = null;
            if (
                typeof response.data === 'string' &&
                response.data.length < 400 &&
                !response.data.trimStart().startsWith('<')
            ) {
                message = response.data;
            } else if (response.data && typeof response.data === 'object' && 'message' in response.data) {
                const candidate = (response.data as { message?: unknown }).message;
                if (typeof candidate === 'string') {
                    message = candidate;
                }
            }
            setIncident({
                kind: resolveErrorKind(status, '500'),
                statusCode: status,
                message,
                path: window.location.pathname,
                retryAfterSeconds: status === 429 ? parseRetryAfterSeconds(retryHeader) : null,
            });
        });

        // Also show immediately if a user opens an already-offline browser tab.
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            handleOffline();
        }

        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);

        return () => {
            offStart();
            offNetworkError();
            offHttpException();
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
        };
    }, []);

    if (!incident) {
        return null;
    }

    return (
        <ErrorView
            kind={incident.kind}
            statusCode={incident.statusCode}
            detailMessage={incident.message}
            path={incident.path}
            retryAfterSeconds={incident.retryAfterSeconds}
            onDismiss={incident.kind === 'offline' || incident.kind === 'server_down' ? dismiss : undefined}
            onRetry={retry}
            isOverlay
        />
    );
}
