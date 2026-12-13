<?php

declare(strict_types=1);

namespace Arowin;

final class PortalAuthorization
{
    private const PORTAL_ROLES = [
        'https://subeditor.arowinglobal.com' => 'sub_editor',
        'https://teamlead.arowinglobal.com' => 'team_leader',
        'https://telecaller.arowinglobal.com' => 'telecaller',
    ];

    public static function expectedRole(string $origin): ?string
    {
        return self::PORTAL_ROLES[$origin] ?? null;
    }

    public static function ensurePortalRole(string $origin, string $role): ?string
    {
        $expectedRole = self::PORTAL_ROLES[$origin] ?? null;

        if ($expectedRole === null) {
            return 'Access denied: unrecognized portal.';
        }

        if (!hash_equals($expectedRole, $role)) {
            return 'Access denied: your account cannot access this portal.';
        }

        return null;
    }
}
