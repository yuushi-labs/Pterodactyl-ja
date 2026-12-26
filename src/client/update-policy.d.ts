export const RELEASE_REPOSITORY: 'yuushi-labs/Pterodactyl-ja';
export const RELEASE_API_URL: string;
export const RELEASES_PAGE_URL: string;
export const RELEASE_DOWNLOAD_PREFIX: string;

export function parseSemVer(version: unknown): [number, number, number] | null;
export function isValidSemVer(version: unknown): boolean;
export function versionFromTag(tag: unknown): string | null;
export function compareSemVer(left: unknown, right: unknown): number | null;
export function isNewerVersion(candidate: unknown, current: unknown): boolean;
export function isValidSha256(value: unknown): boolean;
export function parseSha256Sums(contents: unknown): Record<string, string>;
export function expectedChecksum(sums: Record<string, string>, fileName: string): string | null;
export function sha256HexMatches(expectedHex: unknown, actualHex: unknown): boolean;
export function isAllowedReleaseApiUrl(url: unknown): boolean;
export function isAllowedDownloadUrl(url: unknown): boolean;
export function isAllowedRedirectUrl(url: unknown): boolean;
export function isAllowedReleasePageUrl(url: unknown): boolean;
export function safeReleasePageUrl(url: unknown): string;
