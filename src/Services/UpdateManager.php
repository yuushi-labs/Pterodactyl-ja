<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Pterodactyl\Contracts\Extensions\InstallsExtensions;
use Pterodactyl\Facades\Extensions;
use Pterodactyl\Services\Extensions\ExtensionManifest;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Throwable;
use YuushiLabs\PterodactylJa\Exceptions\NothingToUpdateException;
use YuushiLabs\PterodactylJa\Exceptions\UpdateException;
use YuushiLabs\PterodactylJa\Support\ReleasePayload;
use YuushiLabs\PterodactylJa\Support\ReleaseUrlPolicy;
use YuushiLabs\PterodactylJa\Support\SemVer;
use YuushiLabs\PterodactylJa\Support\Sha256Sums;
use ZipArchive;

/**
 * Checks GitHub Releases for a newer Pterodactyl-ja and installs it safely.
 *
 * The install path always runs in this order:
 *   1. fetch and validate the latest release metadata (draft/pre-release ignored, vX.Y.Z only)
 *   2. download SHA256SUMS.txt and the .pteroext asset (allow-listed hosts, 30s timeout, size cap)
 *   3. verify the asset's SHA-256 against SHA256SUMS.txt with hash_equals()
 *   4. verify the archive's extension.json id/version matches the release
 *   5. only then call InstallsExtensions::install($package, enable: true, replace: true)
 *
 * Any failure before step 5 leaves the installed extension untouched. Temporary files are
 * deleted in a finally block, and Cache::lock() keeps two updates from running at once.
 */
final class UpdateManager
{
    public const string EXTENSION_ID = 'pterodactyl-ja';

    private const string LOCK_KEY = 'pterodactyl-ja:update-lock';

    private const string UPDATING_KEY = 'pterodactyl-ja:updating';

    private const int LOCK_SECONDS = 300;

    public function __construct(
        private readonly GitHubReleaseClient $client,
        private readonly UpdateStateStore $state,
        private readonly ExtensionRepository $extensions,
        private readonly InstallsExtensions $installer,
    ) {}

    public function currentVersion(): string
    {
        $manifest = $this->extensions->discovered()->get(self::EXTENSION_ID);
        if ($manifest instanceof ExtensionManifest) {
            return $manifest->version;
        }

        $record = $this->extensions->records()->get(self::EXTENSION_ID);

        return is_object($record) && isset($record->version) && is_string($record->version) ? $record->version : '0.0.0';
    }

    public function autoUpdateEnabled(): bool
    {
        return Extensions::settings(self::EXTENSION_ID)->get('auto_update_enabled', false) === true;
    }

    /**
     * @return array<string, mixed>
     */
    public function status(): array
    {
        $state = $this->state->state();
        $current = $this->currentVersion();
        $latest = is_array($state['latest'] ?? null) ? $state['latest'] : null;
        $available = $latest !== null
            && SemVer::isNewer((string) ($latest['version'] ?? ''), $current);

        return [
            'current_version' => $current,
            'auto_update_enabled' => $this->autoUpdateEnabled(),
            'last_checked_at' => $state['last_checked_at'] ?? null,
            'check_status' => $state['check_status'] ?? null,
            'check_error' => $state['check_error'] ?? null,
            'latest' => $latest === null ? null : [
                'version' => $latest['version'] ?? null,
                'tag' => $latest['tag'] ?? null,
                'html_url' => $latest['html_url'] ?? null,
                'published_at' => $latest['published_at'] ?? null,
                'update_available' => $available,
            ],
            'last_update' => is_array($state['last_update'] ?? null) ? $state['last_update'] : null,
            'update_in_progress' => Cache::has(self::UPDATING_KEY),
            'release_page_url' => ReleaseUrlPolicy::RELEASES_PAGE_URL,
            'repository_url' => ReleaseUrlPolicy::REPOSITORY_URL,
        ];
    }

    /**
     * Fetch the latest release and remember it for the admin screen / banners.
     *
     * @return array<string, mixed>
     *
     * @throws UpdateException
     */
    public function check(): array
    {
        try {
            $release = $this->client->latest();
        } catch (UpdateException $exception) {
            $this->state->merge([
                'last_checked_at' => now()->toIso8601String(),
                'check_status' => 'error',
                'check_error' => $exception->getMessage(),
            ]);

            throw $exception;
        }

        $this->state->merge([
            'last_checked_at' => now()->toIso8601String(),
            'check_status' => 'ok',
            'check_error' => null,
            'latest' => $release,
        ]);

        return $release;
    }

    /**
     * Download, verify and install the latest release (manual or scheduled).
     *
     * @return array{from: string, to: string}
     *
     * @throws UpdateException
     */
    public function update(string $trigger = 'manual'): array
    {
        $lock = Cache::lock(self::LOCK_KEY, self::LOCK_SECONDS);
        if (! $lock->get()) {
            throw new UpdateException('別の更新処理が実行中です。しばらく待ってからもう一度お試しください。');
        }

        Cache::put(self::UPDATING_KEY, now()->toIso8601String(), self::LOCK_SECONDS);

        try {
            return $this->performUpdate($trigger);
        } finally {
            Cache::forget(self::UPDATING_KEY);
            $lock->release();
        }
    }

    /**
     * Daily scheduled task: always checks; installs only when the administrator turned on
     * "自動アップデートを有効にする". Errors are recorded in the updater state instead of
     * being thrown, so a temporary GitHub outage does not mark the extension as failed.
     */
    public function runScheduled(): void
    {
        try {
            $release = $this->check();
        } catch (Throwable) {
            return;
        }

        if (! $this->autoUpdateEnabled()) {
            return;
        }

        if (! SemVer::isNewer((string) $release['version'], $this->currentVersion())) {
            return;
        }

        try {
            $this->update('scheduled');
        } catch (Throwable) {
            // Already recorded in last_update / last_checked_at.
        }
    }

    /**
     * @return array{from: string, to: string}
     */
    private function performUpdate(string $trigger): array
    {
        $current = $this->currentVersion();
        $latestVersion = null;

        try {
            $release = $this->client->latest();
            $latestVersion = $release['version'];

            $this->state->merge([
                'last_checked_at' => now()->toIso8601String(),
                'check_status' => 'ok',
                'check_error' => null,
                'latest' => $release,
            ]);

            if (! SemVer::isNewer($latestVersion, $current)) {
                throw new NothingToUpdateException(sprintf('現在のバージョン（v%s）が最新です。更新はありません。', $current));
            }

            $directory = storage_path('app'.DIRECTORY_SEPARATOR.'pterodactyl-ja-updater');
            if (! is_dir($directory) && ! @mkdir($directory, 0755, true) && ! is_dir($directory)) {
                throw new UpdateException('一時ディレクトリを作成できませんでした。');
            }

            $token = Str::lower(Str::random(20));
            $packagePath = $directory.DIRECTORY_SEPARATOR.'package-'.$token.'.pteroext';
            $sumsPath = $directory.DIRECTORY_SEPARATOR.'SHA256SUMS-'.$token.'.txt';

            try {
                // 1. SHA256SUMS.txt
                $this->client->download($release['checksums_url'], $sumsPath, ReleasePayload::MAX_CHECKSUMS_BYTES);
                $sumsContents = file_get_contents($sumsPath);
                if (! is_string($sumsContents)) {
                    throw new UpdateException('SHA256SUMS.txt を読み込めませんでした。');
                }
                $expected = Sha256Sums::expected(Sha256Sums::parse($sumsContents), $release['asset_name']);
                if ($expected === null) {
                    throw new UpdateException(sprintf('SHA256SUMS.txt に %s のハッシュが見つかりません。', $release['asset_name']));
                }

                // 2. The package itself
                $this->client->download($release['asset_url'], $packagePath, ReleasePayload::MAX_PACKAGE_BYTES);

                // 3. SHA-256 must match exactly before anything is installed
                if (! Sha256Sums::matches($expected, $packagePath)) {
                    throw new UpdateException('ダウンロードしたパッケージの SHA-256 が一致しないため、インストールを中止しました。');
                }

                // 4. Package contents must be this extension at the release version
                $this->verifyArchive($packagePath, $latestVersion);

                // 5. Install (replace the installed copy, keep it enabled)
                $manifest = $this->installer->install($packagePath, true, true);

                $this->state->merge([
                    'last_checked_at' => now()->toIso8601String(),
                    'check_status' => 'ok',
                    'check_error' => null,
                    'latest' => $release,
                    'last_update' => [
                        'at' => now()->toIso8601String(),
                        'from' => $current,
                        'to' => $manifest->version,
                        'status' => 'success',
                        'error' => null,
                        'trigger' => $trigger,
                    ],
                ]);

                return ['from' => $current, 'to' => $manifest->version];
            } finally {
                if (is_file($packagePath)) {
                    @unlink($packagePath);
                }
                if (is_file($sumsPath)) {
                    @unlink($sumsPath);
                }
            }
        } catch (Throwable $exception) {
            $message = $exception instanceof UpdateException
                ? $exception->getMessage()
                : '更新中に予期しないエラーが発生しました。';

            if (! $exception instanceof UpdateException) {
                Log::error('pterodactyl-ja: update failed', ['exception' => $exception]);
            }

            // "Already latest" is not a failed update; leave last_update untouched.
            if (! $exception instanceof NothingToUpdateException) {
                $this->state->merge([
                    'last_update' => [
                        'at' => now()->toIso8601String(),
                        'from' => $current,
                        'to' => $latestVersion ?? $current,
                        'status' => 'failed',
                        'error' => $message,
                        'trigger' => $trigger,
                    ],
                ]);
            }

            throw $exception instanceof UpdateException
                ? $exception
                : new UpdateException($message, 0, $exception);
        }
    }

    private function verifyArchive(string $path, string $expectedVersion): void
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new UpdateException('ダウンロードしたファイルが有効な拡張パッケージ（ZIP）ではありません。');
        }

        try {
            $raw = $zip->getFromName('extension.json');
        } finally {
            $zip->close();
        }

        if (! is_string($raw)) {
            throw new UpdateException('パッケージに extension.json が含まれていません。');
        }

        try {
            $manifest = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new UpdateException('パッケージの extension.json を読み取れませんでした。');
        }

        if (! is_array($manifest) || ($manifest['id'] ?? null) !== self::EXTENSION_ID) {
            throw new UpdateException('パッケージの拡張 ID が pterodactyl-ja ではないため、インストールを中止しました。');
        }

        $version = $manifest['version'] ?? null;
        if (! is_string($version) || $version !== $expectedVersion) {
            throw new UpdateException(sprintf(
                'パッケージのバージョン（%s）がリリースのバージョン（v%s）と一致しないため、インストールを中止しました。',
                is_string($version) ? $version : '不明',
                $expectedVersion,
            ));
        }
    }
}
