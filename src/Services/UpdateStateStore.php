<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Services;

use Pterodactyl\Facades\Extensions;

/**
 * Persists the updater's last check / last update result in the panel's extension_settings
 * table under an internal key (not part of the extension's public settings form).
 */
final class UpdateStateStore
{
    private const string SETTINGS_KEY = 'updater_state';

    /**
     * @return array<string, mixed>
     */
    public function state(): array
    {
        $state = Extensions::settings(UpdateManager::EXTENSION_ID)->get(self::SETTINGS_KEY, []);

        return is_array($state) ? $state : [];
    }

    /**
     * @param  array<string, mixed>  $changes
     * @return array<string, mixed>
     */
    public function merge(array $changes): array
    {
        $state = array_merge($this->state(), $changes);
        Extensions::settings(UpdateManager::EXTENSION_ID)->set(self::SETTINGS_KEY, $state);

        return $state;
    }
}
