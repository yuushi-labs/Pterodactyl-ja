/**
 * Pure helpers for the GitHub Releases updater screen (mirrors the PHP policy in
 * src/Support: SemVer comparison, SHA256SUMS parsing, download host allow-list).
 */

export const RELEASE_REPOSITORY = 'yuushi-labs/Pterodactyl-ja';
export const RELEASE_API_URL = 'https://api.github.com/repos/yuushi-labs/Pterodactyl-ja/releases/latest';
export const RELEASES_PAGE_URL = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases';
export const RELEASE_DOWNLOAD_PREFIX = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/';

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const TAG_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SHA256_PATTERN = /^[0-9a-fA-F]{64}$/;
const DOWNLOAD_PATTERN = /^https:\/\/github\.com\/yuushi-labs\/Pterodactyl-ja\/releases\/download\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})$/;
const RELEASE_PAGE_PATTERN = /^https:\/\/github\.com\/yuushi-labs\/Pterodactyl-ja\/releases(?:\/tag\/[A-Za-z0-9][A-Za-z0-9._-]{0,63})?\/?$/;
const REDIRECT_HOSTS = new Set(['objects.githubusercontent.com', 'release-assets.githubusercontent.com']);

/**
 * @param {unknown} version
 * @returns {[number, number, number] | null}
 */
export function parseSemVer(version) {
    if (typeof version !== 'string') return null;
    const match = SEMVER_PATTERN.exec(version);
    if (!match) return null;
    if ([match[1], match[2], match[3]].some((part) => part.length > 9)) return null;
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** @param {unknown} version */
export function isValidSemVer(version) {
    return parseSemVer(version) !== null;
}

/** @param {unknown} tag */
export function versionFromTag(tag) {
    if (typeof tag !== 'string') return null;
    const match = TAG_PATTERN.exec(tag);
    if (!match) return null;
    const version = `${match[1]}.${match[2]}.${match[3]}`;
    return isValidSemVer(version) ? version : null;
}

/**
 * @param {unknown} left
 * @param {unknown} right
 * @returns {number | null} -1, 0, 1, or null when either is not a SemVer version
 */
export function compareSemVer(left, right) {
    const a = parseSemVer(left);
    const b = parseSemVer(right);
    if (!a || !b) return null;
    for (let index = 0; index < 3; index++) {
        if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
    }
    return 0;
}

/** @param {unknown} candidate @param {unknown} current */
export function isNewerVersion(candidate, current) {
    const result = compareSemVer(candidate, current);
    return result !== null && result > 0;
}

/** @param {unknown} value */
export function isValidSha256(value) {
    return typeof value === 'string' && SHA256_PATTERN.test(value);
}

/**
 * Parses SHA256SUMS.txt ("<64 hex><whitespace>[*]<name>") into file name -> hex,
 * keeping only bare file names.
 *
 * @param {unknown} contents
 * @returns {Record<string, string>}
 */
export function parseSha256Sums(contents) {
    /** @type {Record<string, string>} */
    const map = {};
    for (const rawLine of String(contents ?? '').split(/\r\n|\n|\r/)) {
        const line = rawLine.trim();
        if (line === '' || line.startsWith('#')) continue;
        const match = /^([0-9a-fA-F]{64})[ \t]+\*?(.+)$/.exec(line);
        if (!match) continue;
        const name = match[2].trim();
        if (name === '' || name.includes('/') || name.includes('\\')) continue;
        map[name] = match[1].toLowerCase();
    }
    return map;
}

/** @param {Record<string, string>} sums @param {string} fileName */
export function expectedChecksum(sums, fileName) {
    if (!sums || typeof sums !== 'object') return null;
    const hash = sums[fileName];
    return isValidSha256(hash) ? hash.toLowerCase() : null;
}

/**
 * Compares a SHA-256 hex digest with the checksum from SHA256SUMS.txt without an
 * early exit on the first differing character.
 *
 * @param {unknown} expectedHex
 * @param {unknown} actualHex
 */
export function sha256HexMatches(expectedHex, actualHex) {
    if (!isValidSha256(expectedHex) || !isValidSha256(actualHex)) return false;
    const expected = expectedHex.toLowerCase();
    const actual = actualHex.toLowerCase();
    let difference = 0;
    for (let index = 0; index < 64; index++) {
        difference |= expected.charCodeAt(index) ^ actual.charCodeAt(index);
    }
    return difference === 0;
}

/** @param {unknown} url */
export function isAllowedReleaseApiUrl(url) {
    return url === RELEASE_API_URL;
}

/** @param {unknown} url */
export function isAllowedDownloadUrl(url) {
    if (typeof url !== 'string') return false;
    const match = DOWNLOAD_PATTERN.exec(url);
    if (!match) return false;
    return !match[1].includes('..') && !match[2].includes('..');
}

/** @param {unknown} url */
export function isAllowedRedirectUrl(url) {
    if (isAllowedDownloadUrl(url)) return true;
    if (typeof url !== 'string' || url.includes('\\') || /[\x00-\x1f\x7f]/.test(url)) return false;
    // URL() normalises ".." away, so check the raw path before parsing.
    const rawPath = url.replace(/^https:\/\/[^/?#]*/i, '').split(/[?#]/)[0];
    if (rawPath.split('/').includes('..')) return false;
    let parsed;
    try {
        parsed = new URL(url);
    } catch {
        return false;
    }
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username !== '' || parsed.password !== '') return false;
    if (!REDIRECT_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    if (parsed.port !== '' && parsed.port !== '443') return false;
    if (parsed.pathname === '' || !parsed.pathname.startsWith('/')) return false;
    return !parsed.pathname.split('/').includes('..');
}

/** @param {unknown} url */
export function isAllowedReleasePageUrl(url) {
    return typeof url === 'string' && RELEASE_PAGE_PATTERN.test(url);
}

/**
 * Returns a release page URL only when it points at this repository's releases page.
 *
 * @param {unknown} url
 */
export function safeReleasePageUrl(url) {
    return isAllowedReleasePageUrl(url) ? url : RELEASES_PAGE_URL;
}
