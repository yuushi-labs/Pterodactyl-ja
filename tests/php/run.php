<?php

declare(strict_types=1);

/**
 * Dependency-free checks for the pure PHP updater helpers (no Laravel, no database).
 *
 * Run:  php tests/php/run.php
 */

require __DIR__.'/../../src/Support/SemVer.php';
require __DIR__.'/../../src/Support/ReleaseUrlPolicy.php';
require __DIR__.'/../../src/Support/Sha256Sums.php';
require __DIR__.'/../../src/Support/ReleasePayload.php';

use YuushiLabs\PterodactylJa\Support\ReleasePayload;
use YuushiLabs\PterodactylJa\Support\ReleaseUrlPolicy;
use YuushiLabs\PterodactylJa\Support\SemVer;
use YuushiLabs\PterodactylJa\Support\Sha256Sums;

$tests = 0;
$failures = [];

function check(string $name, bool $condition): void
{
    global $tests, $failures;
    $tests++;
    if (! $condition) {
        $failures[] = $name;
        fwrite(STDERR, "FAIL: {$name}\n");
    }
}

// --- SemVer ---------------------------------------------------------------
check('semver parses plain version', SemVer::parse('1.1.0') === [1, 1, 0]);
check('semver rejects leading zero', SemVer::parse('01.1.0') === null);
check('semver rejects prerelease suffix', SemVer::parse('1.2.0-beta.1') === null);
check('semver rejects two-part version', SemVer::parse('1.2') === null);
check('semver rejects huge numbers', SemVer::parse('1234567890.0.0') === null);
check('semver from tag', SemVer::fromTag('v1.2.3') === '1.2.3');
check('semver from tag requires v', SemVer::fromTag('1.2.3') === null);
check('semver from prerelease tag refused', SemVer::fromTag('v1.2.3-rc.1') === null);
check('semver newer patch', SemVer::isNewer('1.1.0', '1.0.0'));
check('semver newer minor', SemVer::isNewer('1.10.0', '1.9.9'));
check('semver newer major', SemVer::isNewer('2.0.0', '1.99.99'));
check('semver equal is not newer', ! SemVer::isNewer('1.1.0', '1.1.0'));
check('semver older is not newer', ! SemVer::isNewer('1.0.9', '1.1.0'));
check('semver invalid candidate is not newer', ! SemVer::isNewer('latest', '1.0.0'));
check('semver invalid current is not newer', ! SemVer::isNewer('2.0.0', 'unknown'));

// --- ReleaseUrlPolicy -----------------------------------------------------
check('api url allowed', ReleaseUrlPolicy::isReleaseApiUrl(ReleaseUrlPolicy::RELEASE_API_URL));
check('foreign api url rejected', ! ReleaseUrlPolicy::isReleaseApiUrl('https://api.github.com/repos/evil/repo/releases/latest'));
check('api url with query rejected', ! ReleaseUrlPolicy::isReleaseApiUrl(ReleaseUrlPolicy::RELEASE_API_URL.'?x=1'));

$asset = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja-v1.1.0.pteroext';
check('download url allowed', ReleaseUrlPolicy::isAllowedDownloadUrl($asset));
check('download url other repo rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl('https://github.com/evil/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'));
check('download url http rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl('http://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'));
check('download url other host rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl('https://evil.example/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'));
check('download url traversal rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/../pterodactyl-ja.pteroext'));
check('download url query rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl($asset.'?token=x'));
check('download url credentials rejected', ! ReleaseUrlPolicy::isAllowedDownloadUrl('https://user@github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja.pteroext'));

check('redirect to github asset storage allowed', ReleaseUrlPolicy::isAllowedRedirectUrl('https://objects.githubusercontent.com/github-production-release-asset-2e65be/123/456?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc'));
check('redirect to release assets host allowed', ReleaseUrlPolicy::isAllowedRedirectUrl('https://release-assets.githubusercontent.com/github-production-release-asset/123?sig=abc'));
check('redirect back to asset url allowed', ReleaseUrlPolicy::isAllowedRedirectUrl($asset));
check('redirect to other host rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('https://evil.example/asset'));
check('redirect to http rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('http://objects.githubusercontent.com/asset'));
check('redirect to non-default port rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('https://objects.githubusercontent.com:8443/asset'));
check('redirect with credentials rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('https://user:pass@objects.githubusercontent.com/asset'));
check('redirect with traversal rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('https://objects.githubusercontent.com/a/../b'));
check('redirect to github non-download path rejected', ! ReleaseUrlPolicy::isAllowedRedirectUrl('https://github.com/yuushi-labs/Pterodactyl-ja/raw/main/file'));

check('release page url allowed', ReleaseUrlPolicy::isAllowedReleasePageUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases'));
check('release tag url allowed', ReleaseUrlPolicy::isAllowedReleasePageUrl('https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v1.1.0'));
check('release page other repo rejected', ! ReleaseUrlPolicy::isAllowedReleasePageUrl('https://github.com/evil/Pterodactyl-ja/releases/tag/v1.1.0'));
check('release page javascript rejected', ! ReleaseUrlPolicy::isAllowedReleasePageUrl('javascript:alert(1)'));

// --- Sha256Sums -----------------------------------------------------------
$packageFile = tempnam(sys_get_temp_dir(), 'ptja-test-');
check('temp file created', is_string($packageFile) && is_file($packageFile));
file_put_contents($packageFile, "pterodactyl-ja test package contents\n");
$actualHash = hash_file('sha256', $packageFile);
check('actual hash is 64 hex', is_string($actualHash) && Sha256Sums::isValidHash($actualHash));

$sums = Sha256Sums::parse($actualHash."  pterodactyl-ja.pteroext\n".strtoupper($actualHash)." *pterodactyl-ja-v1.1.0.pteroext\n# comment\nnot a checksum line\n".$actualHash."  ../escape.pteroext\n");
check('sums parsed', ($sums['pterodactyl-ja.pteroext'] ?? null) === $actualHash);
check('sums star prefix parsed and lower-cased', ($sums['pterodactyl-ja-v1.1.0.pteroext'] ?? null) === $actualHash);
check('sums path entry ignored', ! isset($sums['../escape.pteroext']));
check('sums invalid lines ignored', count($sums) === 2);
check('expected hash found', Sha256Sums::expected($sums, 'pterodactyl-ja-v1.1.0.pteroext') === $actualHash);
check('expected hash missing file is null', Sha256Sums::expected($sums, 'other.pteroext') === null);
check('checksum matches file', Sha256Sums::matches($actualHash, $packageFile));
check('checksum is case-insensitive', Sha256Sums::matches(strtoupper($actualHash), $packageFile));
check('tampered checksum does not match', ! Sha256Sums::matches(str_repeat('0', 64), $packageFile));
check('invalid checksum never matches', ! Sha256Sums::matches('not-a-hash', $packageFile));
check('missing file never matches', ! Sha256Sums::matches($actualHash, $packageFile.'.missing'));
@unlink($packageFile);

// --- ReleasePayload -------------------------------------------------------
$release = static function (array $overrides = [], array $assetOverrides = [], array $checksumOverrides = []): array {
    $version = '1.1.0';

    return array_replace_recursive([
        'draft' => false,
        'prerelease' => false,
        'tag_name' => 'v'.$version,
        'html_url' => 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v'.$version,
        'published_at' => '2026-12-26T00:00:00Z',
        'assets' => [
            [
                'name' => 'pterodactyl-ja-v'.$version.'.pteroext',
                'browser_download_url' => 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v'.$version.'/pterodactyl-ja-v'.$version.'.pteroext',
                'size' => 12345,
                ...$assetOverrides,
            ],
            [
                'name' => 'pterodactyl-ja.pteroext',
                'browser_download_url' => 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v'.$version.'/pterodactyl-ja.pteroext',
                'size' => 12345,
            ],
            [
                'name' => 'SHA256SUMS.txt',
                'browser_download_url' => 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v'.$version.'/SHA256SUMS.txt',
                'size' => 187,
                ...$checksumOverrides,
            ],
        ],
    ], $overrides);
};

$parsedRelease = ReleasePayload::parse($release());
check('payload version parsed', $parsedRelease['version'] === '1.1.0');
check('payload prefers versioned asset', $parsedRelease['asset_name'] === 'pterodactyl-ja-v1.1.0.pteroext');
check('payload keeps release page', $parsedRelease['html_url'] === 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/tag/v1.1.0');
check('payload checksums url', str_ends_with($parsedRelease['checksums_url'], '/v1.1.0/SHA256SUMS.txt'));

$throws = static function (callable $callback): bool {
    try {
        $callback();

        return false;
    } catch (InvalidArgumentException) {
        return true;
    }
};

check('draft release refused', $throws(fn () => ReleasePayload::parse($release(['draft' => true]))));
check('prerelease refused', $throws(fn () => ReleasePayload::parse($release(['prerelease' => true]))));
check('non-semver tag refused', $throws(fn () => ReleasePayload::parse($release(['tag_name' => 'v1.2.0-beta.1']))));
check('missing tag refused', $throws(fn () => ReleasePayload::parse($release(['tag_name' => null]))));
check('unsafe asset url refused', $throws(fn () => ReleasePayload::parse($release([], ['browser_download_url' => 'https://evil.example/pterodactyl-ja.pteroext']))));
check('http asset url refused', $throws(fn () => ReleasePayload::parse($release([], ['browser_download_url' => 'http://github.com/yuushi-labs/Pterodactyl-ja/releases/download/v1.1.0/pterodactyl-ja-v1.1.0.pteroext']))));
check('oversized asset refused', $throws(fn () => ReleasePayload::parse($release([], ['size' => ReleasePayload::MAX_PACKAGE_BYTES + 1]))));
check('zero-size asset refused', $throws(fn () => ReleasePayload::parse($release([], ['size' => 0]))));
check('missing checksums refused', $throws(function () use ($release) {
    $data = $release();
    $data['assets'] = array_values(array_filter($data['assets'], fn (array $asset): bool => $asset['name'] !== 'SHA256SUMS.txt'));
    ReleasePayload::parse($data);
}));
check('unsafe checksums url refused', $throws(fn () => ReleasePayload::parse($release([], [], ['browser_download_url' => 'https://evil.example/SHA256SUMS.txt']))));
check('falls back to stable asset name', (static function () use ($release): bool {
    $data = $release();
    $data['assets'] = array_values(array_filter($data['assets'], fn (array $asset): bool => $asset['name'] !== 'pterodactyl-ja-v1.1.0.pteroext'));
    $parsed = ReleasePayload::parse($data);

    return $parsed['asset_name'] === 'pterodactyl-ja.pteroext';
})());
check('unsafe html_url falls back to releases page', (static function () use ($release): bool {
    $parsed = ReleasePayload::parse($release(['html_url' => 'https://evil.example/release']));

    return $parsed['html_url'] === ReleaseUrlPolicy::RELEASES_PAGE_URL;
})());

// --- Schedule chains (regression: withoutOverlapping needs name first) ------
// Laravel's Event::withoutOverlapping() throws
// "A scheduled event name is required to prevent overlapping. Use the 'name' method
// before 'withoutOverlapping'." unless the event has a name (description) first.
// v1.1.0 crashed the panel scheduler this way, so every ->withoutOverlapping( call
// under src/ must be preceded by ->name('...') in the same chained call.
$chainsBeforeWithoutOverlapping = static function (string $source): array {
    $chains = [];
    $offset = 0;
    while (($position = strpos($source, '->withoutOverlapping(', $offset)) !== false) {
        $semicolon = strrpos(substr($source, 0, $position), ';');
        $start = $semicolon === false ? 0 : $semicolon + 1;
        $chains[] = substr($source, $start, $position - $start);
        $offset = $position + 1;
    }

    return $chains;
};

$phpSourceFiles = [];
$iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__.'/../../src', FilesystemIterator::SKIP_DOTS));
foreach ($iterator as $file) {
    if ($file->isFile() && $file->getExtension() === 'php') {
        $phpSourceFiles[] = $file->getPathname();
    }
}
sort($phpSourceFiles);

$withoutOverlappingCalls = 0;
foreach ($phpSourceFiles as $phpSourceFile) {
    $source = (string) file_get_contents($phpSourceFile);
    foreach ($chainsBeforeWithoutOverlapping($source) as $chain) {
        $withoutOverlappingCalls++;
        check(
            basename($phpSourceFile).': ->name(...) is called before ->withoutOverlapping(',
            preg_match('/->name\(\s*([\'"])[^\'"]+\1\s*\)/', $chain) === 1,
        );
    }
}
check('at least one withoutOverlapping schedule exists', $withoutOverlappingCalls >= 1);

$providerSource = (string) file_get_contents(__DIR__.'/../../src/PterodactylJaServiceProvider.php');
$namedAutoUpdate = false;
foreach ($chainsBeforeWithoutOverlapping($providerSource) as $chain) {
    if (preg_match('/->name\(\s*([\'"])pterodactyl-ja:auto-update\1\s*\)/', $chain) === 1) {
        $namedAutoUpdate = true;
    }
}
check('daily auto-update schedule is named pterodactyl-ja:auto-update before withoutOverlapping', $namedAutoUpdate);

echo sprintf("%d checks, %d failures\n", $tests, count($failures));
exit($failures === [] ? 0 : 1);
