import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localesDir = path.join(rootDir, 'resources', 'js', 'i18n', 'locales');
const TARGET_LOCALES = ['en', 'zh', 'hi', 'es', 'fr', 'ar', 'pt'];

function flattenKeys(obj, prefix = '', out = new Map()) {
    for (const [k, v] of Object.entries(obj)) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
            flattenKeys(v, key, out);
        } else {
            out.set(key, v);
        }
    }
    return out;
}

async function loadLocale(code) {
    const file = path.join(localesDir, `${code}.ts`);
    const raw = readFileSync(file, 'utf8');
    const js = stripTypeScriptTypes(raw, { mode: 'strip' });
    const dataUrl = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
    const mod = await import(dataUrl);
    return mod[code];
}

const showAll = process.argv.includes('--all');
const idObj = await loadLocale('id');
const idMap = flattenKeys(idObj);
console.log(`id: ${idMap.size} leaf keys`);

const ALLOWED_EMPTY_KEYS = new Set(['hero.line3Prefix', 'hero.line3Suffix']);

let failed = false;
for (const code of TARGET_LOCALES) {
    const obj = await loadLocale(code);
    const map = flattenKeys(obj);
    const missing = [...idMap.keys()].filter((k) => !map.has(k));
    const extra = [...map.keys()].filter((k) => !idMap.has(k));
    const empty = [...map.entries()]
        .filter(([k, v]) => !ALLOWED_EMPTY_KEYS.has(k) && typeof v === 'string' && v.trim() === '')
        .map(([k]) => k);
    const status = missing.length === 0 && extra.length === 0 && empty.length === 0 ? 'OK' : 'DIFF';
    console.log(
        `${code}: ${map.size} keys [${status}] missing=${missing.length} extra=${extra.length} empty=${empty.length}`,
    );
    if (missing.length > 0) {
        failed = true;
        const list = showAll ? missing : missing.slice(0, 20);
        console.log(`  missing: ${list.join(', ')}${!showAll && missing.length > 20 ? ' ...' : ''}`);
    }
    if (extra.length > 0) {
        failed = true;
        const list = showAll ? extra : extra.slice(0, 20);
        console.log(`  extra: ${list.join(', ')}${!showAll && extra.length > 20 ? ' ...' : ''}`);
    }
    if (empty.length > 0) {
        failed = true;
        const list = showAll ? empty : empty.slice(0, 20);
        console.log(`  empty: ${list.join(', ')}${!showAll && empty.length > 20 ? ' ...' : ''}`);
    }
}

if (failed) {
    process.exit(1);
}
