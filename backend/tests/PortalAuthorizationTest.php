<?php

declare(strict_types=1);

use Arowin\PortalAuthorization;
use PHPUnit\Framework\TestCase;

final class PortalAuthorizationTest extends TestCase
{
    public function testEachPortalAllowsOnlyItsOwnRole(): void
    {
        $this->assertNull(PortalAuthorization::ensurePortalRole(
            'https://subeditor.arowinglobal.com',
            'sub_editor'
        ));

        $this->assertNull(PortalAuthorization::ensurePortalRole(
            'https://teamlead.arowinglobal.com',
            'team_leader'
        ));

        $this->assertNull(PortalAuthorization::ensurePortalRole(
            'https://telecaller.arowinglobal.com',
            'telecaller'
        ));
    }

    public function testWrongRoleIsRejected(): void
    {
        $this->assertNotNull(PortalAuthorization::ensurePortalRole(
            'https://subeditor.arowinglobal.com',
            'team_leader'
        ));

        $this->assertNotNull(PortalAuthorization::ensurePortalRole(
            'https://teamlead.arowinglobal.com',
            'telecaller'
        ));

        $this->assertNotNull(PortalAuthorization::ensurePortalRole(
            'https://telecaller.arowinglobal.com',
            'sub_editor'
        ));
    }

    public function testUnknownOrMissingOriginIsRejected(): void
    {
        $this->assertNotNull(PortalAuthorization::ensurePortalRole(
            'https://unknown.arowinglobal.com',
            'sub_editor'
        ));

        $this->assertNotNull(PortalAuthorization::ensurePortalRole(
            '',
            'sub_editor'
        ));
    }
}
