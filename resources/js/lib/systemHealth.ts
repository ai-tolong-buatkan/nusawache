export interface SystemProbeResult {
    online: boolean;
    serverReachable: boolean;
    databaseState: 'ok' | 'error' | 'unknown';
    httpStatus: number | null;
    latencyMs: number | null;
    checkedAt: string;
    healthy: boolean;
}

function nowTimeLabel(): string {
    try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
        return new Date().toISOString();
    }
}

export async function probeSystemStatus(timeoutMs = 3500): Promise<SystemProbeResult> {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!online) {
        return {
            online: false,
            serverReachable: false,
            databaseState: 'unknown',
            httpStatus: null,
            latencyMs: null,
            checkedAt: nowTimeLabel(),
            healthy: false,
        };
    }

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const elapsed = () =>
        Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));

    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch('/api/system-status', {
            method: 'GET',
            cache: 'no-store',
            signal: ctrl.signal,
            headers: { Accept: 'application/json' },
        });
        window.clearTimeout(timer);
        const latencyMs = elapsed();
        const data = (await res.json().catch(() => null)) as { database?: string; server?: string } | null;
        if (data && (data.database === 'ok' || data.database === 'error')) {
            return {
                online: true,
                serverReachable: true,
                databaseState: data.database,
                httpStatus: res.status,
                latencyMs,
                checkedAt: nowTimeLabel(),
                healthy: res.ok && data.database === 'ok',
            };
        }
        return {
            online: true,
            serverReachable: true,
            databaseState: 'unknown',
            httpStatus: res.status,
            latencyMs,
            checkedAt: nowTimeLabel(),
            healthy: res.ok,
        };
    } catch {
        window.clearTimeout(timer);
    }

    const upCtrl = new AbortController();
    const upTimer = window.setTimeout(() => upCtrl.abort(), Math.min(2500, timeoutMs));
    try {
        const res = await fetch('/up', {
            method: 'GET',
            cache: 'no-store',
            signal: upCtrl.signal,
        });
        window.clearTimeout(upTimer);
        return {
            online: true,
            serverReachable: true,
            databaseState: 'unknown',
            httpStatus: res.status,
            latencyMs: elapsed(),
            checkedAt: nowTimeLabel(),
            healthy: res.ok,
        };
    } catch {
        window.clearTimeout(upTimer);
        return {
            online: typeof navigator === 'undefined' ? true : navigator.onLine,
            serverReachable: false,
            databaseState: 'unknown',
            httpStatus: null,
            latencyMs: null,
            checkedAt: nowTimeLabel(),
            healthy: false,
        };
    }
}

export function parseRetryAfterSeconds(rawHeader?: string | null): number | null {
    if (!rawHeader) return null;
    const trimmed = rawHeader.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0) {
        return Math.min(300, Math.ceil(numeric));
    }
    const parsedDate = Date.parse(trimmed);
    if (!Number.isNaN(parsedDate)) {
        const diff = Math.ceil((parsedDate - Date.now()) / 1000);
        if (diff > 0) return Math.min(300, diff);
    }
    return null;
}
