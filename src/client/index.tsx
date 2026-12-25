import { definePterodactylExtension } from '@pterodactyl/sdk';

const translatedViews = [
    'layout.app',
    'layout.auth',
] as const;

export default definePterodactylExtension({
    setup({ views }) {
        for (const name of translatedViews) {
            views.override(name, { load: () => import('./translation-layer') });
        }
    },
});
