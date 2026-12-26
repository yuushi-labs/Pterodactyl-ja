import { lazy } from 'react';
import { definePterodactylExtension } from '@pterodactyl/sdk';
import { shouldTranslateAsGuest, type BootstrapWindow } from './guest-detect.js';

const translatedViews = [
    'layout.app',
    'layout.auth',
] as const;

// Admin pages only: shows a banner when a newer GitHub Release is available.
const UpdateNotice = lazy(() => import('./components/UpdateNotice'));

export default definePterodactylExtension({
    setup({ views, screens, slots }) {
        for (const name of translatedViews) {
            views.override(name, { load: () => import('./translation-layer') });
        }

        // /panel/pterodactyl-ja — GitHub Releases auto-update screen (root admins).
        screens.register('pterodactyl-ja-updater', () => import('./admin/UpdaterScreen'));
        slots.register('panel.overview.before', UpdateNotice);
        slots.register('panel.extensions.before', UpdateNotice);

        if (typeof window !== 'undefined' && shouldTranslateAsGuest(window as BootstrapWindow)) {
            void import('./guest-layer').then(({ startGuestTranslation }) => startGuestTranslation());
        }
    },
});
