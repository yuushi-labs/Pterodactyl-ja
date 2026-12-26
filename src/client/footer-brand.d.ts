export const FOOTER_OWNER_KEY: '__yuushiLabsFooterOwner';
export const FOOTER_ATTRIBUTE: 'data-yuushi-labs-footer';
export const FOOTER_OWNER_ATTRIBUTE: 'data-owner';
export const FOOTER_START_YEAR: 2026;
export const FOOTER_SELECTOR: string;

export function footerLabel(year: unknown): string;
export function isPterodactylCopyrightText(text: unknown): boolean;
export function footerClassName(baseClassName: unknown): string;
export function detectServerYear(fetchImpl: typeof fetch | undefined, href: string): Promise<number | null>;
export function findExistingFooter(root: unknown, doc: unknown): unknown;

export interface FooterBrandOptions {
    extensionId: string;
    window?: unknown;
    fetchImpl?: typeof fetch | undefined;
    getDeviceYear?: () => number;
}

export interface FooterBrandController {
    readonly year: number;
    apply(root: unknown, doc?: unknown): unknown;
    startYearDetection(root: unknown): Promise<void>;
    stop(): void;
}

export function createFooterBrand(options: FooterBrandOptions): FooterBrandController;
