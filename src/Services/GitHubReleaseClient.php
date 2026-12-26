<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Services;

use Illuminate\Support\Facades\Http;
use JsonException;
use Throwable;
use YuushiLabs\PterodactylJa\Exceptions\UpdateException;
use YuushiLabs\PterodactylJa\Support\ReleasePayload;
use YuushiLabs\PterodactylJa\Support\ReleaseUrlPolicy;

/**
 * Talks to GitHub Releases for yuushi-labs/Pterodactyl-ja only.
 *
 * - The release metadata comes from one fixed api.github.com URL and is validated by
 *   ReleasePayload (draft/pre-release refused, plain vX.Y.Z only, known assets only).
 * - Downloads never follow a redirect automatically: each hop is re-checked against
 *   ReleaseUrlPolicy (https, github.com asset URL or GitHub's asset storage hosts),
 *   with a timeout and a hard size limit.
 */
final class GitHubReleaseClient
{
    public const string USER_AGENT = 'Pterodactyl-ja-Updater';

    private const int CONNECT_TIMEOUT = 10;

    private const int REQUEST_TIMEOUT = 30;

    /**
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
     * @throws UpdateException
     */
    public function latest(): array
    {
        if (! ReleaseUrlPolicy::isReleaseApiUrl(ReleaseUrlPolicy::RELEASE_API_URL)) {
            throw new UpdateException('リリース情報の取得先が許可されていません。');
        }

        try {
            $response = Http::withHeaders([
                'Accept' => 'application/vnd.github+json',
                'User-Agent' => self::USER_AGENT,
                'X-GitHub-Api-Version' => '2022-11-28',
            ])
                ->connectTimeout(self::CONNECT_TIMEOUT)
                ->timeout(self::REQUEST_TIMEOUT)
                ->withoutRedirecting()
                ->get(ReleaseUrlPolicy::RELEASE_API_URL);
        } catch (Throwable $throwable) {
            throw new UpdateException('GitHub Releases に接続できませんでした。ネットワーク接続を確認して、もう一度お試しください。', 0, $throwable);
        }

        $status = $response->status();
        if ($status !== 200) {
            throw new UpdateException(sprintf('GitHub Releases の取得に失敗しました（HTTP %d）。', $status));
        }

        $body = $response->body();
        if (strlen($body) > ReleasePayload::MAX_RELEASE_JSON_BYTES) {
            throw new UpdateException('GitHub Releases の応答が大きすぎます。');
        }

        try {
            $data = json_decode($body, true, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new UpdateException('GitHub Releases の応答を読み取れませんでした。');
        }

        if (! is_array($data)) {
            throw new UpdateException('GitHub Releases の応答が想定と異なります。');
        }

        try {
            return ReleasePayload::parse($data);
        } catch (\InvalidArgumentException $exception) {
            throw new UpdateException($exception->getMessage(), 0, $exception);
        }
    }

    /**
     * Download a validated release asset to $destination, refusing any redirect outside GitHub.
     *
     * @throws UpdateException
     */
    public function download(string $url, string $destination, int $maxBytes): void
    {
        $current = $url;
        $first = true;

        for ($hop = 0; $hop <= ReleaseUrlPolicy::MAX_REDIRECTS; $hop++) {
            $allowed = $first
                ? ReleaseUrlPolicy::isAllowedDownloadUrl($current)
                : ReleaseUrlPolicy::isAllowedRedirectUrl($current);

            if (! $allowed) {
                throw new UpdateException('許可された GitHub Releases 以外の URL へ移動しようとしたため、ダウンロードを中止しました。');
            }

            if (is_file($destination)) {
                @unlink($destination);
            }

            try {
                $response = Http::withHeaders([
                    'User-Agent' => self::USER_AGENT,
                    'Accept' => 'application/octet-stream',
                ])
                    ->connectTimeout(self::CONNECT_TIMEOUT)
                    ->timeout(self::REQUEST_TIMEOUT)
                    ->withoutRedirecting()
                    ->withOptions([
                        'on_headers' => static function ($psrResponse) use ($maxBytes): void {
                            $length = $psrResponse->getHeaderLine('Content-Length');
                            if ($length !== '' && (! ctype_digit($length) || (int) $length > $maxBytes)) {
                                throw new UpdateException('ダウンロードするファイルのサイズが上限を超えています。');
                            }
                        },
                    ])
                    ->sink($destination)
                    ->get($current);
            } catch (Throwable $throwable) {
                // Guzzle may wrap an exception thrown from on_headers inside a RequestException.
                $refusal = $throwable;
                while ($refusal instanceof Throwable && ! $refusal instanceof UpdateException) {
                    $refusal = $refusal->getPrevious();
                }

                if ($refusal instanceof UpdateException) {
                    throw $refusal;
                }

                throw new UpdateException('ファイルのダウンロードに失敗しました。ネットワーク接続を確認して、もう一度お試しください。', 0, $throwable);
            }

            $status = $response->status();
            if ($status >= 300 && $status < 400) {
                $location = $response->header('Location');
                if (! is_string($location) || $location === '') {
                    throw new UpdateException('リダイレクト先が不明なため、ダウンロードを中止しました。');
                }

                $current = $location;
                $first = false;

                continue;
            }

            if ($status !== 200) {
                throw new UpdateException(sprintf('ファイルのダウンロードに失敗しました（HTTP %d）。', $status));
            }

            clearstatcache(true, $destination);
            $size = is_file($destination) ? filesize($destination) : false;
            if ($size === false || $size <= 0) {
                throw new UpdateException('ダウンロードしたファイルが空です。');
            }
            if ($size > $maxBytes) {
                throw new UpdateException('ダウンロードするファイルのサイズが上限を超えています。');
            }

            return;
        }

        throw new UpdateException('リダイレクトが多すぎるため、ダウンロードを中止しました。');
    }
}
