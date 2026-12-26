<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Support;

/**
 * Strict Semantic Versioning (MAJOR.MINOR.PATCH) comparison for the updater.
 *
 * Only plain "X.Y.Z" versions (no leading zeros, no pre-release/build suffix) are
 * accepted, so a pre-release tag such as v1.2.0-beta.1 is never installed automatically.
 */
final class SemVer
{
    private const int MAX_DIGITS = 9;

    /**
     * @return array{0: int, 1: int, 2: int}|null
     */
    public static function parse(string $version): ?array
    {
        if (preg_match('/\A(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\z/', $version, $matches) !== 1) {
            return null;
        }

        foreach ([1, 2, 3] as $index) {
            if (strlen($matches[$index]) > self::MAX_DIGITS) {
                return null;
            }
        }

        return [(int) $matches[1], (int) $matches[2], (int) $matches[3]];
    }

    public static function valid(string $version): bool
    {
        return self::parse($version) !== null;
    }

    /** The version of a release tag such as "v1.2.3", or null when the tag is not a stable release. */
    public static function fromTag(string $tag): ?string
    {
        if (preg_match('/\Av(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\z/', $tag, $matches) !== 1) {
            return null;
        }

        $version = $matches[1].'.'.$matches[2].'.'.$matches[3];

        return self::valid($version) ? $version : null;
    }

    /** True only when both versions are valid and $candidate is strictly newer than $current. */
    public static function isNewer(string $candidate, string $current): bool
    {
        $left = self::parse($candidate);
        $right = self::parse($current);

        if ($left === null || $right === null) {
            return false;
        }

        return ($left <=> $right) > 0;
    }

    public static function compare(string $left, string $right): ?int
    {
        $a = self::parse($left);
        $b = self::parse($right);

        if ($a === null || $b === null) {
            return null;
        }

        return $a <=> $b;
    }
}
