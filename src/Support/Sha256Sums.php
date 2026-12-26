<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Support;

/**
 * Parser and verifier for the SHA256SUMS.txt attached to every GitHub Release.
 *
 * Lines are the output of `sha256sum`: "<64 hex digits><whitespace>[*]<filename>".
 * Only bare file names are accepted, so a checksum line cannot name a path.
 */
final class Sha256Sums
{
    public const string CHECKSUM_FILE = 'SHA256SUMS.txt';

    /**
     * @return array<string, string> file name => lower-case SHA-256 hex
     */
    public static function parse(string $contents): array
    {
        $map = [];

        foreach (preg_split('/\r\n|\n|\r/', $contents) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }

            if (preg_match('/\A([0-9a-fA-F]{64})[ \t]+\*?(.+)\z/', $line, $matches) !== 1) {
                continue;
            }

            $name = trim($matches[2]);
            if ($name === '' || str_contains($name, '/') || str_contains($name, '\\')) {
                continue;
            }

            $map[$name] = strtolower($matches[1]);
        }

        return $map;
    }

    /**
     * @param  array<string, string>  $sums
     */
    public static function expected(array $sums, string $fileName): ?string
    {
        $hash = $sums[$fileName] ?? null;

        return is_string($hash) && self::isValidHash($hash) ? strtolower($hash) : null;
    }

    public static function isValidHash(string $value): bool
    {
        return preg_match('/\A[0-9a-fA-F]{64}\z/', $value) === 1;
    }

    /** Constant-time comparison of the expected checksum with the file's actual SHA-256. */
    public static function matches(string $expectedHex, string $filePath): bool
    {
        if (! self::isValidHash($expectedHex) || ! is_file($filePath)) {
            return false;
        }

        $actual = hash_file('sha256', $filePath);

        return is_string($actual) && hash_equals(strtolower($expectedHex), strtolower($actual));
    }
}
