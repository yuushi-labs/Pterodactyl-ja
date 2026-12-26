import { http } from '@pterodactyl/sdk';

const ADMIN_BASE = '/api/admin/extensions/pterodactyl-ja';

export interface LatestRelease {
    version: string;
    tag: string;
    html_url: string;
    published_at: string | null;
    update_available: boolean;
}

export interface LastUpdate {
    at: string;
    from: string;
    to: string;
    status: 'success' | 'failed';
    error: string | null;
    trigger: 'manual' | 'scheduled';
}

export interface UpdaterStatus {
    current_version: string;
    auto_update_enabled: boolean;
    last_checked_at: string | null;
    check_status: 'ok' | 'error' | null;
    check_error: string | null;
    latest: LatestRelease | null;
    last_update: LastUpdate | null;
    update_in_progress: boolean;
    release_page_url: string;
    repository_url: string;
    updated?: { from: string; to: string };
    message?: string;
    error?: string;
}

/** The panel renders the current CSRF token in <meta name="csrf-token">. */
export function csrfHeaders(): Record<string, string> {
    if (typeof document === 'undefined') return {};
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    return token ? { 'X-CSRF-TOKEN': token } : {};
}

export async function fetchUpdaterStatus(): Promise<UpdaterStatus> {
    const response = await http.get<UpdaterStatus>(`${ADMIN_BASE}/status`);
    return response.data;
}

/** Ask GitHub Releases for the latest version now (never installs anything). */
export async function checkForUpdates(): Promise<UpdaterStatus> {
    const response = await http.post<UpdaterStatus>(`${ADMIN_BASE}/check`, null, { headers: csrfHeaders() });
    return response.data;
}

/** Download, verify (SHA-256) and install the latest release. */
export async function runUpdate(): Promise<UpdaterStatus> {
    const response = await http.post<UpdaterStatus>(`${ADMIN_BASE}/update`, null, { headers: csrfHeaders() });
    return response.data;
}

/**
 * Persist the "自動アップデートを有効にする" switch through the panel's own extension
 * settings endpoint (PATCH /api/admin/extensions/pterodactyl-ja/settings).
 */
export async function saveAutoUpdate(enabled: boolean): Promise<void> {
    await http.patch(
        `${ADMIN_BASE}/settings`,
        { settings: { auto_update_enabled: enabled } },
        { headers: csrfHeaders() },
    );
}
