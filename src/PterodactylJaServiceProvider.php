<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa;

use Illuminate\Console\Scheduling\Schedule;
use Pterodactyl\Extensions\ExtensionProvider;
use Pterodactyl\Services\Extensions\ExtensionSettingDefinition;
use Pterodactyl\Services\Extensions\ExtensionSettingsDefinition;
use YuushiLabs\PterodactylJa\Services\GitHubReleaseClient;
use YuushiLabs\PterodactylJa\Services\UpdateManager;
use YuushiLabs\PterodactylJa\Services\UpdateStateStore;

final class PterodactylJaServiceProvider extends ExtensionProvider
{
    public function register(): void
    {
        $this->app->singleton(GitHubReleaseClient::class);
        $this->app->singleton(UpdateStateStore::class);
        $this->app->singleton(UpdateManager::class);
    }

    public function boot(): void
    {
        // /api/admin/extensions/pterodactyl-ja/* (status, check, update).
        $this->registerAdminApiRoutes($this->extensionPath('routes', 'admin.php'));

        // "自動アップデートを有効にする" toggle (default OFF). The screen updates it through
        // the panel's own PATCH /api/admin/extensions/pterodactyl-ja/settings endpoint.
        $this->registerSettings(new ExtensionSettingsDefinition($this->settings(), [
            ExtensionSettingDefinition::make('auto_update_enabled', 'auto_update_enabled', false, ['boolean'])
                ->label('自動アップデートを有効にする')
                ->help('ON にすると、毎日1回の定期チェックで新しいバージョンが見つかったときに自動で取得・検証（SHA-256）・上書き更新します。OFF でも定期チェックは行い、新しいバージョンがあれば管理画面に通知します（既定: OFF）。')
                ->field('toggle')
                ->tab('自動アップデート'),
        ]));

        // Daily check (and auto-update only when the toggle is ON).
        // Laravel requires a name (description) on the event before withoutOverlapping().
        $this->registerSchedule(function (Schedule $schedule): void {
            $schedule->call(static function (): void {
                app(UpdateManager::class)->runScheduled();
            })->name('pterodactyl-ja:auto-update')->daily()->withoutOverlapping();
        });
    }
}
