import { definePterodactylExtension } from '@pterodactyl/sdk';

const translatedViews = [
    'layout.account',
    'layout.app',
    'layout.auth',
    'layout.server',
    'page.account.activity',
    'page.account.api',
    'page.account.overview',
    'page.account.ssh',
    'page.auth.checkpoint',
    'page.auth.login',
    'page.auth.password',
    'page.auth.passwordReset',
    'page.dashboard',
    'page.server.console',
    'page.server.files',
    'page.server.files.editor',
    'server.files.editor.actions',
    'server.files.editor.language',
    'server.files.editor.notice',
    'server.files.manager',
    'server.files.manager.list',
    'server.files.manager.selection',
    'server.files.manager.toolbar',
    'server.terminal',
] as const;

export default definePterodactylExtension({
    setup({ views }) {
        for (const name of translatedViews) {
            views.override(name, { load: () => import('./translation-layer') });
        }
    },
});
