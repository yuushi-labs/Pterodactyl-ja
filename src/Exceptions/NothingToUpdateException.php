<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Exceptions;

/**
 * The installed version is already the latest release; nothing was downloaded or changed.
 */
final class NothingToUpdateException extends UpdateException {}
