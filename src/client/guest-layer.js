import { translateWithin } from './dom-translator.js';

const startedBodies = new WeakSet();

/**
 * Translates the whole page on guest routes (sign-in, two-factor checkpoint and password
 * reset), where the Panel sends no view overrides and the layout layers never mount.
 */
export function startGuestTranslation(doc = document) {
    const body = doc?.body;
    if (!body || startedBodies.has(body)) return;
    startedBodies.add(body);
    translateWithin(body);
}
