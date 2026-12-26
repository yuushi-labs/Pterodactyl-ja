<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use YuushiLabs\PterodactylJa\Exceptions\UpdateException;
use YuushiLabs\PterodactylJa\Services\UpdateManager;

/**
 * Admin API for /panel/pterodactyl-ja (root administrators only).
 *
 *   GET  /api/admin/extensions/pterodactyl-ja/status   current status, last check, last update
 *   POST /api/admin/extensions/pterodactyl-ja/check    check GitHub Releases now
 *   POST /api/admin/extensions/pterodactyl-ja/update   download + verify + install now
 *
 * The paths /settings, /icon, /enable, /disable and /forms under the extension prefix are
 * reserved by the panel itself, so none of them is used here. Settings (auto_update_enabled)
 * are saved through the panel's PATCH /api/admin/extensions/pterodactyl-ja/settings.
 */
final class UpdaterAdminController
{
    public function __construct(private readonly UpdateManager $updates) {}

    public function status(Request $request): JsonResponse
    {
        $this->assertRootAdmin($request);

        return response()->json($this->updates->status());
    }

    public function check(Request $request): JsonResponse
    {
        $this->assertRootAdmin($request);

        try {
            $this->updates->check();

            return response()->json($this->updates->status());
        } catch (UpdateException $exception) {
            return response()->json([
                ...$this->updates->status(),
                'error' => $exception->getMessage(),
            ]);
        }
    }

    public function update(Request $request): JsonResponse
    {
        $this->assertRootAdmin($request);

        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        try {
            $result = $this->updates->update('manual');

            return response()->json([
                ...$this->updates->status(),
                'updated' => $result,
                'message' => sprintf('v%s に更新しました。', $result['to']),
            ]);
        } catch (UpdateException $exception) {
            return response()->json([
                ...$this->updates->status(),
                'message' => $exception->getMessage(),
                'error' => $exception->getMessage(),
            ], 422);
        }
    }

    private function assertRootAdmin(Request $request): void
    {
        abort_unless($request->user()?->root_admin === true, 403);
    }
}
