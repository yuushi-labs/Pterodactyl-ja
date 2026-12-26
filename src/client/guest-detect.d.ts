export interface BootstrapExtensionEntry {
    id?: string;
    views?: string[];
}

export interface BootstrapWindow extends Window {
    SiteConfiguration?: {
        extensions?: BootstrapExtensionEntry[];
    };
    PterodactylUser?: unknown;
}

export const EXTENSION_ID: string;
export function shouldTranslateAsGuest(win: BootstrapWindow): boolean;
