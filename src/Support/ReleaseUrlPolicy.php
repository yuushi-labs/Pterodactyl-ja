<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Support;

/**
 * The only places the updater may talk to.
 *
 * GitHub is the single source of release metadata and packages. Every URL is checked
 * against this fixed allow-list before it is requested, and each redirect hop of a
 * download is checked again, so a redirect (or a tampered release payload) can never
 * point the panel at another host or port (SSRF).
 */
final class ReleaseUrlPolicy
{
    public const string REPOSITORY = 'yuushi-labs/Pterodactyl-ja';

    public const string REPOSITORY_URL = 'https://github.com/yuushi-labs/Pterodactyl-ja';

    public const string RELEASE_API_URL = 'https://api.github.com/repos/yuushi-labs/Pterodactyl-ja/releases/latest';

    public const string RELEASES_PAGE_URL = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases';

    public const string DOWNLOAD_PREFIX = 'https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/';

    /** Hosts GitHub itself redirects release asset downloads to. */
    public const array REDIRECT_HOSTS = [
        'objects.githubusercontent.com',
        'release-assets.githubusercontent.com',
    ];

    public const int MAX_REDIRECTS = 5;

    public static function isReleaseApiUrl(string $url): bool
    {
        return $url === self::RELEASE_API_URL;
    }

    /** Exact shape of an asset URL: https://github.com/yuushi-labs/Pterodactyl-ja/releases/download/<tag>/<asset> */
    public static function isAllowedDownloadUrl(string $url): bool
    {
        if (preg_match('#\Ahttps://github\.com/yuushi-labs/Pterodactyl-ja/releases/download/([A-Za-z0-9][A-Za-z0-9._-]{0,63})/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\z#', $url, $matches) !== 1) {
            return false;
        }

        return ! str_contains($matches[1], '..') && ! str_contains($matches[2], '..');
    }

    /** A redirect target: the asset URL itself, or one of GitHub's asset storage hosts over https. */
    public static function isAllowedRedirectUrl(string $url): bool
    {
        if (self::isAllowedDownloadUrl($url)) {
            return true;
        }

        if (str_contains($url, '\\') || preg_match('/[\x00-\x1f\x7f]/', $url) === 1) {
            return false;
        }

        $parts = parse_url($url);
        if (! is_array($parts)) {
            return false;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));
        $port = $parts['port'] ?? null;

        if ($scheme !== 'https' || $host === '' || ! in_array($host, self::REDIRECT_HOSTS, true)) {
            return false;
        }

        if ($port !== null && $port !== 443) {
            return false;
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }

        $path = (string) ($parts['path'] ?? '');
        if ($path === '' || $path[0] !== '/') {
            return false;
        }

        foreach (explode('/', $path) as $segment) {
            if ($segment === '..') {
                return false;
            }
        }

        return true;
    }

    /** The link shown as the release page: the repository's releases page or one of its release tags. */
    public static function isAllowedReleasePageUrl(string $url): bool
    {
        return preg_match('#\Ahttps://github\.com/yuushi-labs/Pterodactyl-ja/releases(?:/tag/[A-Za-z0-9][A-Za-z0-9._-]{0,63})?/?\z#', $url) === 1;
    }
}
