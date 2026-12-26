export const EXTENSION_ID = 'pterodactyl-ja';

/**
 * Panel v2.0.0 only includes `views` in the bootstrap payload for signed-in users, so
 * `views.override()` is a no-op on guest pages even though this bundle still loads and runs
 * `setup()` there. When this extension's entry has no (non-empty) views and there is no
 * signed-in user, the guest layer translates the whole document instead.
 */
export function shouldTranslateAsGuest(win) {
    const entry = win?.SiteConfiguration?.extensions?.find((candidate) => candidate?.id === EXTENSION_ID);
    if (entry && Array.isArray(entry.views) && entry.views.length > 0) return false;
    return !win?.PterodactylUser;
}
