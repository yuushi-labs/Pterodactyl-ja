import { definePterodactylExtension } from '@pterodactyl/sdk';
import { shouldTranslateAsGuest, type BootstrapWindow } from './guest-detect.js';

const translatedViews = [
    'layout.app',
    'layout.auth',
] as const;

export default definePterodactylExtension({
    setup({ views }) {
        for (const name of translatedViews) {
            views.override(name, { load: () => import('./translation-layer') });
        }
        if (typeof window !== 'undefined' && shouldTranslateAsGuest(window as BootstrapWindow)) {
            void import('./guest-layer').then(({ startGuestTranslation }) => startGuestTranslation());
        }
    },
});
