<?php

declare(strict_types=1);

namespace YuushiLabs\PterodactylJa\Exceptions;

use RuntimeException;

/**
 * A failure that is safe to show to the administrator as-is (Japanese message).
 */
class UpdateException extends RuntimeException {}
