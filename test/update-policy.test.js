import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
    RELEASE_API_URL,
    RELEASES_PAGE_URL,
    compareSemVer,
    expectedChecksum,
    isAllowedDownloadUrl,
    isAllowedRedirectUrl,
    isAllowedReleaseApiUrl,
    isAllowedReleasePageUrl,
    isNewerVersion,
    isValidSemVer,
    isValidSha256,
    parseSemVer,
    parseSha256Sums,
    safeReleasePageUrl,
    sha256HexMatches,
    versionFromTag,
} from '../src/client/update-policy.js';

test('SemVer comparison accepts only plain X.Y.Z versions', () => {
    assert.deepEqual(parseSemVer('1.1.0'), [1, 1, 0]);
    assert.equal(isValidSemVer('1.1.0'), true);
    assert.equal(isValidSemVer('01.1.0'), false);
    assert.equal(isValidSemVer('1.2'), false);
    assert.equal(isValidSemVer('1.2.0-beta.1'), false);
    assert.equal(isValidSemVer(110), false);

    assert.equal(isNewerVersion('1.1.0', '1.0.0'), true);
    assert.equal(isNewerVersion('1.10.0', '1.9.9'), true);
    assert.equal(isNewerVersion('2.0.0', '1.99.99'), true);
    assert.equal(isNewerVersion('1.1.0', '1.1.0'), false);
    assert.equal(isNewerVersion('1.0.9', '1.1.0'), false);
    assert.equal(isNewerVersion('latest', '1.0.0'), false);
    assert.equal(isNewerVersion('2.0.0', 'unknown'), false);

    assert.equal(compareSemVer('1.2.3', '1.2.3'), 0);
    assert.equal(compareSemVer('1.2.4', '1.2.3'), 1);
    assert.equal(compareSemVer('1.2.2', '1.2.3'), -1);
    assert.equal(compareSemVer('bad', '1.2.3'), null);
});

test('release tags map to stable versions only', () => {
    assert.equal(versionFromTag('v1.1.0'), '1.1.0');
    assert.equal(versionFromTag('1.1.0'), null);
    assert.equal(versionFromTag('v1.1.0-rc.1'), null);
    assert.equal(versionFromTag(null), null);
});

test('SHA256SUMS parsing and constant-time SHA-256 comparison', () => {
    const payload = Buffer.from('pterodactyl-ja test package');
    const digest = createHash('sha256').update(payload).digest('hex');

    assert.equal(isValidSha256(digest), true);
    assert.equal(isValidSha256('z'.repeat(64)), false);
    assert.equal(isValidSha256(digest.slice(0, 63)), false);

    const sums = parseSha256Sums(
        `${digest}  pterodactyl-ja.pteroext\n${digest.toUpperCase()} *pterodactyl-ja-v1.1.0.pteroext\n# comment\ninvalid line\n${digest}  ../escape.pteroext\n`,
    );
    assert.equal(sums['pterodactyl-ja.pteroext'], digest);
    assert.equal(sums['pterodactyl-ja-v1.1.0.pteroext'], digest);
    assert.equal('../escape.pteroext' in sums, false);
    assert.equal(Object.keys(sums).length, 2);

    assert.equal(expectedChecksum(sums, 'pterodactyl-ja-v1.1.0.pteroext'), digest);
    assert.equal(expectedChecksum(sums, 'missing.pteroext'), null);

    assert.equal(sha256HexMatches(digest, digest), true);
    assert.equal(sha256HexMatches(digest.toUpperCase(), digest), true);
    assert.equal(sha256HexMatches(digest, `${digest.slice(0, 63)}${digest[63] === '0' ? '1' : '0'}`), false);
    assert.equal(sha256HexMatches(digest, 'not-a-hash'), false);
    assert.equal(sha256HexMatches(null, digest), false);
});

test('only yuushi-labs/Pterodactyl-ja GitHub Releases URLs are allowed', () => {
    const asset = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja-v1.1.0.pteroext';

    assert.equal(isAllowedReleaseApiUrl(RELEASE_API_URL), true);
    assert.equal(isAllowedReleaseApiUrl('https://api.github.com/repos/evil/repo/releases/latest'), false);
    assert.equal(isAllowedReleaseApiUrl(`${RELEASE_API_URL}?x=1`), false);

    assert.equal(isAllowedDownloadUrl(asset), true);
    assert.equal(isAllowedDownloadUrl('http://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'), false);
    assert.equal(isAllowedDownloadUrl('https://evil.example/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'), false);
    assert.equal(isAllowedDownloadUrl('https://github.com/evil/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'), false);
    assert.equal(isAllowedDownloadUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/../pterodactyl-ja.pteroext'), false);
    assert.equal(isAllowedDownloadUrl(`${asset}?token=1`), false);

    assert.equal(isAllowedRedirectUrl('https://objects.githubusercontent.com/github-production-release-asset-2e65be/1/2?sig=abc'), true);
    assert.equal(isAllowedRedirectUrl('https://release-assets.githubusercontent.com/github-production-release-asset/1?sig=abc'), true);
    assert.equal(isAllowedRedirectUrl(asset), true);
    assert.equal(isAllowedRedirectUrl('https://evil.example/asset'), false);
    assert.equal(isAllowedRedirectUrl('http://objects.githubusercontent.com/asset'), false);
    assert.equal(isAllowedRedirectUrl('https://objects.githubusercontent.com:8443/asset'), false);
    assert.equal(isAllowedRedirectUrl('https://user:pass@objects.githubusercontent.com/asset'), false);
    assert.equal(isAllowedRedirectUrl('https://objects.githubusercontent.com/a/../b'), false);
    assert.equal(isAllowedRedirectUrl('https://github.com/yuushi-labs/Pterodactyl-ja/raw/main/file'), false);

    assert.equal(isAllowedReleasePageUrl(RELEASES_PAGE_URL), true);
    assert.equal(isAllowedReleasePageUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v1.1.0'), true);
    assert.equal(isAllowedReleasePageUrl('https://github.com/evil/Pterodactyl-ja/releases/tag/v1.1.0'), false);
    assert.equal(isAllowedReleasePageUrl('javascript:alert(1)'), false);
    assert.equal(safeReleasePageUrl('https://evil.example/'), RELEASES_PAGE_URL);
    assert.equal(safeReleasePageUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v1.1.0'), 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v1.1.0');
});
