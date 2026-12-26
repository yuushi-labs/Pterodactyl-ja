/**
 * "Yuushi-Labs 2026" footer line shown below Pterodactyl's own copyright line.
 *
 * Pterodactyl-ja, discord-auth and self-serve ship this same file. They cooperate through
 * a small shared protocol so that, when several of them are installed, exactly one of
 * them adds the line:
 *
 *   1. window.__yuushiLabsFooterOwner names the extension handling the line.
 *      If it names another extension and the footer element already exists in the
 *      document, this extension does nothing.
 *   2. Otherwise the extension declares itself owner and inserts the line.
 *   3. Right before inserting, the document is checked again for
 *      [data-yuushi-labs-footer="1"] so the line is never inserted twice.
 *
 * The year comes from the server whenever possible: a same-origin HEAD request exposes the
 * server's Date response header. Only when that fails is the device year used.
 *   server year <= 2026  ->  "Yuushi-Labs 2026"
 *   server year >= 2027  ->  "Yuushi-Labs 2026-<year>"
 */

export const FOOTER_OWNER_KEY = '__yuushiLabsFooterOwner';
export const FOOTER_ATTRIBUTE = 'data-yuushi-labs-footer';
export const FOOTER_OWNER_ATTRIBUTE = 'data-owner';
export const FOOTER_START_YEAR = 2026;
export const FOOTER_SELECTOR = `[${FOOTER_ATTRIBUTE}="1"]`;

const COPYRIGHT_PATTERN = /©\s*2015\s*[-–—]\s*\d{4}/;

/**
 * @param {unknown} year
 * @returns {string}
 */
export function footerLabel(year) {
    const numeric = typeof year === 'number' && Number.isFinite(year) ? Math.trunc(year) : FOOTER_START_YEAR;
    return numeric > FOOTER_START_YEAR ? `Yuushi-Labs ${FOOTER_START_YEAR}-${numeric}` : `Yuushi-Labs ${FOOTER_START_YEAR}`;
}

/**
 * Whether a text is Pterodactyl's footer copyright line ("© 2015 - 2026").
 *
 * @param {unknown} text
 * @returns {boolean}
 */
export function isPterodactylCopyrightText(text) {
    return COPYRIGHT_PATTERN.test(String(text ?? '').replace(/\u00a0/g, ' '));
}

/**
 * The class list for the new line: the same font size, muted colour and centring as the
 * copyright paragraph above it, with only a small top margin so it reads as a second line.
 *
 * @param {unknown} baseClassName
 * @returns {string}
 */
export function footerClassName(baseClassName) {
    const base = typeof baseClassName === 'string' ? baseClassName.trim() : '';
    if (base === '') return 'text-center text-muted-foreground text-xs mt-1';
    if (/\bmt-\S+/.test(base)) return base.replace(/\bmt-\S+/g, 'mt-1');
    return `${base} mt-1`;
}

/**
 * Year of the server clock from the Date header of a same-origin HEAD request.
 * Returns null when the header is missing or not a plausible date.
 *
 * @param {typeof fetch | undefined} fetchImpl
 * @param {string} href
 * @returns {Promise<number | null>}
 */
export async function detectServerYear(fetchImpl, href) {
    if (typeof fetchImpl !== 'function' || typeof href !== 'string' || href === '') return null;

    try {
        const response = await fetchImpl(href, {
            method: 'HEAD',
            cache: 'no-store',
            credentials: 'same-origin',
            redirect: 'follow',
        });
        const header = response?.headers?.get?.('date');
        if (typeof header !== 'string' || header === '') return null;

        const time = Date.parse(header);
        if (!Number.isFinite(time)) return null;

        const year = new Date(time).getFullYear();
        return Number.isInteger(year) && year >= 2000 && year <= 9999 ? year : null;
    } catch {
        return null;
    }
}

function elementTag(element) {
    return String(element?.tagName ?? '').toUpperCase();
}

function readAttribute(element, name) {
    if (typeof element?.getAttribute === 'function') return element.getAttribute(name);
    return null;
}

/**
 * Finds the footer line already in the document, if any. In a real DOM the selector does
 * the work; the attribute check also makes this work with minimal DOM stand-ins in tests.
 *
 * @param {any} root
 * @param {any} doc
 * @returns {any}
 */
export function findExistingFooter(root, doc) {
    const fromDocument = typeof doc?.querySelector === 'function' ? doc.querySelector(FOOTER_SELECTOR) : null;
    if (fromDocument) return fromDocument;

    if (typeof root?.querySelectorAll === 'function') {
        for (const element of root.querySelectorAll(FOOTER_SELECTOR) ?? []) {
            if (readAttribute(element, FOOTER_ATTRIBUTE) === '1') return element;
        }
    }

    return null;
}

function findCopyrightLine(root) {
    if (typeof root?.querySelectorAll !== 'function') return null;

    for (const element of root.querySelectorAll('p') ?? []) {
        if (elementTag(element) !== 'P') continue;
        const text = typeof element.textContent === 'string' ? element.textContent : '';
        if (isPterodactylCopyrightText(text)) return element;
    }

    return null;
}

/**
 * Creates a footer controller for one extension.
 *
 * @param {{
 *   extensionId: string,
 *   window?: any,
 *   fetchImpl?: typeof fetch | undefined,
 *   getDeviceYear?: () => number,
 * }} options
 */
export function createFooterBrand({ extensionId, window: explicitWindow, fetchImpl, getDeviceYear = () => new Date().getFullYear() }) {
    let serverYear = null;
    let detectionStarted = false;
    let stopped = false;

    function resolveWindow(doc) {
        return explicitWindow ?? doc?.defaultView ?? (typeof globalThis.window === 'object' ? globalThis.window : null);
    }

    function currentYear() {
        return serverYear ?? getDeviceYear();
    }

    /**
     * Whether another extension owns the footer and its element is already present.
     *
     * @param {any} win
     * @param {any} existing
     */
    function shouldYield(win, existing) {
        const owner = win?.[FOOTER_OWNER_KEY];
        return typeof owner === 'string' && owner !== '' && owner !== extensionId && Boolean(existing);
    }

    /**
     * Inserts the footer line below Pterodactyl's copyright line if nobody else has.
     *
     * @param {any} root
     * @param {any} [doc]
     */
    function apply(root, doc = root?.ownerDocument ?? null) {
        if (stopped || !doc) return null;

        const win = resolveWindow(doc);
        const existing = findExistingFooter(root, doc);
        if (existing) {
            if (readAttribute(existing, FOOTER_OWNER_ATTRIBUTE) === extensionId) {
                const label = footerLabel(currentYear());
                if (existing.textContent !== label) existing.textContent = label;
            }
            return existing;
        }

        if (shouldYield(win, existing)) return null;

        const copyright = findCopyrightLine(root);
        if (!copyright) return null;

        // Declare ownership before touching the DOM (rule 2).
        if (win) win[FOOTER_OWNER_KEY] = extensionId;

        // Re-check right before inserting (rule 3); another extension may have inserted
        // in the meantime.
        const raced = findExistingFooter(root, doc);
        if (raced) return raced;

        if (typeof doc.createElement !== 'function') return null;
        const element = doc.createElement('p');
        element.setAttribute(FOOTER_ATTRIBUTE, '1');
        element.setAttribute(FOOTER_OWNER_ATTRIBUTE, extensionId);
        element.className = footerClassName(copyright.className);
        element.textContent = footerLabel(currentYear());
        if (element.style) element.style.marginTop = '0.25rem';

        const parent = copyright.parentNode;
        if (parent && typeof parent.insertBefore === 'function') {
            parent.insertBefore(element, copyright.nextSibling ?? null);
        } else if (typeof copyright.insertAdjacentElement === 'function') {
            copyright.insertAdjacentElement('afterend', element);
        } else {
            return null;
        }

        return element;
    }

    /**
     * Asks the server for its current year once (same-origin HEAD -> Date header).
     * When it answers, the footer line is refreshed to the server-based label.
     *
     * @param {any} root
     */
    async function startYearDetection(root) {
        if (detectionStarted || stopped) return;
        detectionStarted = true;

        const doc = root?.ownerDocument ?? null;
        const win = resolveWindow(doc);
        const href = doc?.location?.href ?? win?.location?.href;
        const doFetch = fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined);

        const year = await detectServerYear(doFetch, href);
        if (stopped || year === null) return;

        serverYear = year;
        apply(root, doc);
    }

    function stop() {
        stopped = true;
    }

    return {
        get year() {
            return currentYear();
        },
        apply,
        startYearDetection,
        stop,
    };
}
