import { translateWithin } from './dom-translator.js';

const guestStops = new WeakMap();

/**
 * Translates the whole page on guest routes (sign-in, two-factor checkpoint and password
 * reset), where the Panel sends no view overrides and the layout layers never mount.
 */
export function startGuestTranslation(doc = document) {
    const body = doc?.body;
    if (!body || guestStops.has(body)) return;
    guestStops.set(body, translateWithin(body));
}

/**
 * Tears the guest layer down if a layout layer mounts on the same document (for example a
 * client-side move to a signed-in page without a full reload).
 */
export function stopGuestTranslation(doc = document) {
    const body = doc?.body;
    const stop = body && guestStops.get(body);
    if (!stop) return;
    guestStops.delete(body);
    stop();
}
