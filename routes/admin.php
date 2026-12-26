<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Pterodactyl\Http\Middleware\Api\Admin\RequireSessionAuthentication;
use YuushiLabs\PterodactylJa\Http\Controllers\UpdaterAdminController;

/*
|--------------------------------------------------------------------------
| Pterodactyl-ja admin API routes (prefix: /api/admin/extensions/pterodactyl-ja)
|--------------------------------------------------------------------------
|
| Mounted in the admin API stack (root administrators only) with an authenticated
| panel session (API keys are refused by RequireSessionAuthentication); the
| controller repeats the root_admin check.
|
| Paths under /api/admin/extensions/<id>/ that the panel reserves for itself:
| /settings, /icon, /enable, /disable and /forms. This extension uses
| /status, /check and /update instead.
|
*/

Route::middleware(RequireSessionAuthentication::class)->group(function (): void {
    Route::get('/status', [UpdaterAdminController::class, 'status'])->name('status');
    Route::post('/check', [UpdaterAdminController::class, 'check'])->name('check');
    Route::post('/update', [UpdaterAdminController::class, 'update'])->name('update');
});
