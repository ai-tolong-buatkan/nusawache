import { router } from '@inertiajs/react';

const FIELD_CLASS = 'nw-field-exaggerate';
const ERROR_CLASS = 'nw-error-exaggerate';
const BTN_CLASS = 'nw-btn-recoil';

let installed = false;

function isMotionDisabled(): boolean {
    if (typeof window === 'undefined') {
        return true;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
    }
    return document.documentElement.getAttribute('data-a11y-motion') === 'paused';
}

export function pulseElement(el: HTMLElement | null | undefined, className: string, cleanupMs = 680): void {
    if (!el || isMotionDisabled()) {
        return;
    }
    el.classList.remove(className);
    // Force a reflow so submitting the same invalid value repeatedly restarts the animation.
    el.getBoundingClientRect();
    el.classList.add(className);

    const handleEnd = () => {
        el.classList.remove(className);
        el.removeEventListener('animationend', handleEnd);
    };
    el.addEventListener('animationend', handleEnd);
    window.setTimeout(() => {
        el.classList.remove(className);
        el.removeEventListener('animationend', handleEnd);
    }, cleanupMs);
}

function resolveShakeTarget(field: HTMLElement): HTMLElement {
    const parent = field.parentElement;
    if (
        parent &&
        parent.classList.contains('relative') &&
        parent.tagName !== 'FORM' &&
        parent.querySelector('button, [data-nw-field-addon="true"]')
    ) {
        return parent;
    }
    return field;
}

export function exaggerateFields(fields: Iterable<HTMLElement>, form?: HTMLFormElement | null): void {
    let firstInvalid: HTMLElement | null = null;
    const targets = new Set<HTMLElement>();

    for (const field of fields) {
        if (!firstInvalid) {
            firstInvalid = field;
        }
        targets.add(resolveShakeTarget(field));
    }

    for (const target of targets) {
        pulseElement(target, FIELD_CLASS, 520);
    }

    if (form) {
        const submitBtn = form.querySelector<HTMLElement>('button[type="submit"], input[type="submit"]');
        pulseElement(submitBtn, BTN_CLASS, 460);
    }

    if (firstInvalid && typeof firstInvalid.focus === 'function' && document.activeElement !== firstInvalid) {
        firstInvalid.focus({ preventScroll: false });
    }
}

export function installGlobalFormExaggeration(): void {
    if (installed || typeof window === 'undefined' || typeof document === 'undefined') {
        return;
    }
    installed = true;

    let invalidBatchTimer: number | null = null;
    const pendingInvalidFields = new Set<HTMLElement>();

    // Native HTML5 validation errors (required, type="email", minLength, pattern, etc.) on every form.
    document.addEventListener(
        'invalid',
        (event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) {
                return;
            }
            target.setAttribute('data-nw-invalid', 'true');
            pendingInvalidFields.add(target);

            const clearInvalid = () => {
                target.removeAttribute('data-nw-invalid');
                target.removeEventListener('input', clearInvalid);
                target.removeEventListener('change', clearInvalid);
            };
            target.addEventListener('input', clearInvalid);
            target.addEventListener('change', clearInvalid);

            if (invalidBatchTimer === null) {
                invalidBatchTimer = window.setTimeout(() => {
                    invalidBatchTimer = null;
                    const batch = Array.from(pendingInvalidFields);
                    pendingInvalidFields.clear();
                    const firstForm = batch[0]?.closest('form') ?? null;
                    exaggerateFields(batch, firstForm);
                }, 0);
            }
        },
        true,
    );

    // Server-side Inertia validation errors across every form (even when re-submitting identical wrong input).
    router.on('error', (event) => {
        const errors = event.detail.errors;
        if (!errors || typeof errors !== 'object') {
            return;
        }
        const errorKeys = Object.keys(errors);
        if (errorKeys.length === 0) {
            return;
        }

        window.requestAnimationFrame(() => {
            const targets = new Set<HTMLElement>();
            let matchedForm: HTMLFormElement | null = null;

            for (const key of errorKeys) {
                const escaped = CSS.escape(key);
                const byName = document.querySelectorAll<HTMLElement>(`#app [name="${escaped}"]`);
                byName.forEach((el) => {
                    targets.add(el);
                    if (!matchedForm) {
                        matchedForm = el.closest('form');
                    }
                });
            }

            // On credential-mismatch errors, also shake the password input right below the email input.
            if (errorKeys.includes('email') && matchedForm) {
                const pwField = (matchedForm as HTMLFormElement).querySelector<HTMLElement>('input[name="password"]');
                if (pwField) {
                    targets.add(pwField);
                }
            }

            // Fallback: animate any [aria-invalid="true"] fields currently visible inside #app.
            if (targets.size === 0) {
                document.querySelectorAll<HTMLElement>('#app [aria-invalid="true"]').forEach((el) => {
                    targets.add(el);
                    if (!matchedForm) {
                        matchedForm = el.closest('form');
                    }
                });
            }

            exaggerateFields(targets, matchedForm);

            document.querySelectorAll<HTMLElement>('#app [data-nw-error-msg="true"]').forEach((msgEl) => {
                pulseElement(msgEl, ERROR_CLASS, 600);
            });
        });
    });
}
