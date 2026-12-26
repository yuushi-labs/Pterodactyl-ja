<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Support;

use InvalidArgumentException;

/**
 * Validates the JSON payload of GET /repos/yuushi-labs/Pterodactyl-ja/releases/latest.
 *
 * Drafts, pre-releases and tags that are not a plain vX.Y.Z are refused, and only the
 * expected package and SHA256SUMS.txt assets on github.com are accepted.
 */
final class ReleasePayload
{
    public const int MAX_RELEASE_JSON_BYTES = 512 * 1024;

    public const int MAX_PACKAGE_BYTES = 20 * 1024 * 1024;

    public const int MAX_CHECKSUMS_BYTES = 64 * 1024;

    public const string PACKAGE_FILE = 'pterodactyl-ja.pteroext';

    /**
     * @param  array<mixed>  $release  decoded GitHub release JSON
     * @return array{
     *     version: string,
     *     tag: string,
     *     html_url: string,
     *     published_at: string|null,
     *     asset_name: string,
     *     asset_url: string,
     *     asset_size: int,
     *     checksums_url: string,
     *     checksums_size: int
     * }
     *
     * @throws InvalidArgumentException when the payload is not a publishable release of this extension
     */
    public static function parse(array $release): array
    {
        if (($release['draft'] ?? false) === true || ($release['prerelease'] ?? false) === true) {
            throw new InvalidArgumentException('下書きまたはプレリリースのため、このリリースは更新に使用できません。');
        }

        $tag = $release['tag_name'] ?? null;
        if (! is_string($tag)) {
            throw new InvalidArgumentException('リリースのタグ名を読み取れませんでした。');
        }

        $version = SemVer::fromTag($tag);
        if ($version === null) {
            throw new InvalidArgumentException(sprintf('リリースのタグ「%s」は vX.Y.Z 形式ではないため、更新に使用できません。', $tag));
        }

        $htmlUrl = $release['html_url'] ?? null;
        if (! is_string($htmlUrl) || ! ReleaseUrlPolicy::isAllowedReleasePageUrl($htmlUrl)) {
            $htmlUrl = ReleaseUrlPolicy::RELEASES_PAGE_URL;
        }

        $publishedAt = $release['published_at'] ?? null;
        $publishedAt = is_string($publishedAt) ? $publishedAt : null;

        $assets = $release['assets'] ?? null;
        if (! is_array($assets)) {
            throw new InvalidArgumentException('リリースに添付ファイルがありません。');
        }

        $byName = [];
        foreach ($assets as $asset) {
            if (! is_array($asset) || ! is_string($asset['name'] ?? null)) {
                continue;
            }
            $byName[$asset['name']] = $asset;
        }

        $versionedName = sprintf('pterodactyl-ja-v%s.pteroext', $version);
        $package = $byName[$versionedName] ?? $byName[self::PACKAGE_FILE] ?? null;
        if (! is_array($package)) {
            throw new InvalidArgumentException(sprintf('リリース %s にパッケージ（%s または %s）が見つかりません。', $tag, $versionedName, self::PACKAGE_FILE));
        }

        $packageName = (string) $package['name'];
        $packageUrl = $package['browser_download_url'] ?? null;
        if (! is_string($packageUrl) || ! ReleaseUrlPolicy::isAllowedDownloadUrl($packageUrl)) {
            throw new InvalidArgumentException('パッケージのダウンロード URL が許可された GitHub Releases の URL ではありません。');
        }

        $packageSize = $package['size'] ?? null;
        if (! is_int($packageSize) || $packageSize <= 0 || $packageSize > self::MAX_PACKAGE_BYTES) {
            throw new InvalidArgumentException('パッケージのサイズが不正、または上限を超えています。');
        }

        $checksums = $byName[Sha256Sums::CHECKSUM_FILE] ?? null;
        if (! is_array($checksums)) {
            throw new InvalidArgumentException(sprintf('リリース %s に %s が添付されていません。', $tag, Sha256Sums::CHECKSUM_FILE));
        }

        $checksumsUrl = $checksums['browser_download_url'] ?? null;
        if (! is_string($checksumsUrl) || ! ReleaseUrlPolicy::isAllowedDownloadUrl($checksumsUrl)) {
            throw new InvalidArgumentException('チェックサムのダウンロード URL が許可された GitHub Releases の URL ではありません。');
        }

        $checksumsSize = $checksums['size'] ?? null;
        if (! is_int($checksumsSize) || $checksumsSize <= 0 || $checksumsSize > self::MAX_CHECKSUMS_BYTES) {
            throw new InvalidArgumentException('チェックサムファイルのサイズが不正、または上限を超えています。');
        }

        return [
            'version' => $version,
            'tag' => $tag,
            'html_url' => $htmlUrl,
            'published_at' => $publishedAt,
            'asset_name' => $packageName,
            'asset_url' => $packageUrl,
            'asset_size' => $packageSize,
            'checksums_url' => $checksumsUrl,
            'checksums_size' => $checksumsSize,
        ];
    }
}
