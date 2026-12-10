<?php

declare(strict_types=1);

use Arowin\Modules\Ppt\PptController;
use PHPUnit\Framework\TestCase;

final class PptControllerTest extends TestCase
{
    public function testCurrentAndFileReadValidPresentationMetadata(): void
    {
        $storageRoot = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'arowin-ppt-' . bin2hex(random_bytes(6));
        self::assertTrue(mkdir($storageRoot, 0755, true));
        $storedName = 'arowin-ppt-sample.pdf';
        $pdfPath = $storageRoot . DIRECTORY_SEPARATOR . $storedName;
        self::assertSame(5, file_put_contents($pdfPath, '%PDF-'));
        file_put_contents($storageRoot . DIRECTORY_SEPARATOR . 'current.json', json_encode([
            'original_name' => 'Arowin Deck.pdf',
            'stored_name' => $storedName,
            'uploaded_by' => 'sub_editor',
            'uploaded_at' => '2026-12-10 10:00:00',
            'size' => 5,
        ]));

        try {
            $controller = new PptController($storageRoot);
            $overview = $controller->overview(true);
            self::assertSame('Arowin Deck.pdf', $overview['ppt']['originalName']);
            self::assertTrue($overview['ppt']['canPreviewInline']);
            self::assertSame($pdfPath, $controller->file()['path']);
        } finally {
            @unlink($pdfPath);
            @unlink($storageRoot . DIRECTORY_SEPARATOR . 'current.json');
            @rmdir($storageRoot);
        }
    }

    public function testRejectsUnsafeStoredFilename(): void
    {
        $storageRoot = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'arowin-ppt-bad-' . bin2hex(random_bytes(6));
        self::assertTrue(mkdir($storageRoot, 0755, true));
        file_put_contents($storageRoot . DIRECTORY_SEPARATOR . 'current.json', json_encode([
            'original_name' => 'Bad.php',
            'stored_name' => '../secret.php',
        ]));

        try {
            $controller = new PptController($storageRoot);
            self::assertNull($controller->current());
            self::assertNull($controller->file());
        } finally {
            @unlink($storageRoot . DIRECTORY_SEPARATOR . 'current.json');
            @rmdir($storageRoot);
        }
    }
}
