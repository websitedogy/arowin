<?php

declare(strict_types=1);

namespace Arowin\Modules\Ppt;

use Arowin\Shared\AppTime;
use InvalidArgumentException;
use RuntimeException;

final class PptController
{
    private const MAX_BYTES = 26_214_400; // 25 MB
    private const ALLOWED_EXTENSIONS = ['pdf', 'ppt', 'pptx'];
    private const MIME_BY_EXTENSION = [
        'pdf' => 'application/pdf',
        'ppt' => 'application/vnd.ms-powerpoint',
        'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];

    private readonly string $storageRoot;

    public function __construct(?string $storageRoot = null)
    {
        $this->storageRoot = $storageRoot
            ?? dirname(__DIR__, 4) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'ppt';
    }

    public function overview(bool $includeHistory = false): array
    {
        $current = $this->current();
        $result = ['ppt' => $current];
        if ($includeHistory) {
            $result['history'] = $this->readHistory();
        }
        return $result;
    }

    public function current(): ?array
    {
        $metaFile = $this->storageRoot . DIRECTORY_SEPARATOR . 'current.json';
        if (!is_file($metaFile)) {
            return null;
        }

        $meta = json_decode((string) file_get_contents($metaFile), true);
        if (!is_array($meta) || empty($meta['stored_name'])) {
            return null;
        }

        $storedName = basename((string) $meta['stored_name']);
        if (!$this->isSafeStoredName($storedName)) {
            return null;
        }

        $storedPath = $this->storageRoot . DIRECTORY_SEPARATOR . $storedName;
        if (!is_file($storedPath) || !is_readable($storedPath)) {
            return null;
        }

        $extension = strtolower(pathinfo($storedName, PATHINFO_EXTENSION));
        return [
            'originalName' => (string) ($meta['original_name'] ?? 'Presentation'),
            'storedName' => $storedName,
            'uploadedBy' => (string) ($meta['uploaded_by'] ?? ''),
            'uploadedAt' => (string) ($meta['uploaded_at'] ?? ''),
            'size' => (int) ($meta['size'] ?? filesize($storedPath)),
            'extension' => $extension,
            'mimeType' => self::MIME_BY_EXTENSION[$extension] ?? 'application/octet-stream',
            'canPreviewInline' => $extension === 'pdf',
        ];
    }

    public function file(): ?array
    {
        $current = $this->current();
        if ($current === null) {
            return null;
        }

        return [
            'path' => $this->storageRoot . DIRECTORY_SEPARATOR . $current['storedName'],
            'name' => $current['originalName'],
            'mimeType' => $current['mimeType'],
            'extension' => $current['extension'],
        ];
    }

    public function upload(mixed $upload, string $uploadedBy): array
    {
        $file = $this->validateUpload($upload);
        if (!is_dir($this->storageRoot) && !mkdir($this->storageRoot, 0755, true) && !is_dir($this->storageRoot)) {
            throw new RuntimeException('Presentation storage directory could not be created.');
        }

        $now = AppTime::now();
        $storedName = 'arowin-ppt-' . $now->format('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.' . $file['extension'];
        $destination = $this->storageRoot . DIRECTORY_SEPARATOR . $storedName;
        if (!move_uploaded_file($file['tmpName'], $destination)) {
            throw new RuntimeException('The presentation file could not be saved. Try again.');
        }

        $previous = $this->current();
        $uploadedAt = $now->format('Y-m-d H:i:s');
        $meta = [
            'original_name' => $file['originalName'],
            'stored_name' => $storedName,
            'uploaded_by' => trim($uploadedBy) !== '' ? trim($uploadedBy) : 'sub_editor',
            'uploaded_at' => $uploadedAt,
            'size' => $file['size'],
        ];

        $metaFile = $this->storageRoot . DIRECTORY_SEPARATOR . 'current.json';
        if (file_put_contents($metaFile, json_encode($meta, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) === false) {
            throw new RuntimeException('Presentation metadata could not be saved.');
        }

        $history = $this->readHistory();
        array_unshift($history, [
            'id' => uniqid('ppt_', true),
            'action' => $previous !== null ? 'replaced' : 'uploaded',
            'original_name' => $meta['original_name'],
            'stored_name' => $meta['stored_name'],
            'uploaded_by' => $meta['uploaded_by'],
            'uploaded_at' => $meta['uploaded_at'],
            'size' => $meta['size'],
            'replaced' => $previous !== null ? $previous['originalName'] : '',
        ]);
        if (count($history) > 200) {
            $history = array_slice($history, 0, 200);
        }

        file_put_contents(
            $this->storageRoot . DIRECTORY_SEPARATOR . 'history.json',
            json_encode(array_values($history), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
        );

        return $this->overview(true);
    }

    private function readHistory(): array
    {
        $historyFile = $this->storageRoot . DIRECTORY_SEPARATOR . 'history.json';
        if (!is_file($historyFile)) {
            return [];
        }

        $rows = json_decode((string) file_get_contents($historyFile), true);
        if (!is_array($rows)) {
            return [];
        }

        $out = [];
        foreach ($rows as $row) {
            if (is_array($row)) {
                $out[] = [
                    'id' => (string) ($row['id'] ?? ''),
                    'action' => (string) ($row['action'] ?? 'uploaded'),
                    'originalName' => (string) ($row['original_name'] ?? 'Presentation'),
                    'uploadedBy' => (string) ($row['uploaded_by'] ?? ''),
                    'uploadedAt' => (string) ($row['uploaded_at'] ?? ''),
                    'size' => (int) ($row['size'] ?? 0),
                ];
            }
        }
        return $out;
    }

    private function isSafeStoredName(string $storedName): bool
    {
        return preg_match('/^[A-Za-z0-9._-]+\.(?:pdf|ppt|pptx)$/i', $storedName) === 1;
    }

    private function validateUpload(mixed $upload): array
    {
        if (!is_array($upload) || !isset($upload['error'])) {
            throw new InvalidArgumentException('Choose a PDF, PPT, or PPTX presentation file to upload.');
        }
        if ((int) $upload['error'] !== UPLOAD_ERR_OK) {
            throw new InvalidArgumentException(match ((int) $upload['error']) {
                UPLOAD_ERR_NO_FILE => 'Choose a PDF, PPT, or PPTX presentation file to upload.',
                UPLOAD_ERR_PARTIAL => 'The presentation upload was interrupted. Try again.',
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'The presentation file exceeds the server upload limit.',
                default => 'The presentation file could not be uploaded. Try again.',
            });
        }

        $tmpName = $upload['tmp_name'] ?? null;
        if (!is_string($tmpName) || !is_uploaded_file($tmpName)) {
            throw new InvalidArgumentException('Choose a valid presentation file.');
        }

        $size = filesize($tmpName);
        if (!is_int($size) || $size < 1) {
            throw new InvalidArgumentException('Choose a non-empty presentation file.');
        }
        if ($size > self::MAX_BYTES) {
            throw new InvalidArgumentException('Presentation files must be 25 MB or smaller.');
        }

        $originalName = preg_replace(
            '/[\x00-\x1F\x7F]/u',
            '',
            basename(str_replace('\\', '/', (string) ($upload['name'] ?? 'presentation.pdf')))
        ) ?? '';
        $originalName = mb_substr(trim($originalName) ?: 'presentation.pdf', 0, 180);
        $extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        if (!in_array($extension, self::ALLOWED_EXTENSIONS, true)) {
            throw new InvalidArgumentException('Presentation files must be PDF, PPT, or PPTX.');
        }

        $handle = fopen($tmpName, 'rb');
        $signature = $handle === false ? '' : (string) fread($handle, 8);
        if (is_resource($handle)) {
            fclose($handle);
        }

        $mime = strtolower((string) (new \finfo(FILEINFO_MIME_TYPE))->file($tmpName));
        if ($extension === 'pdf') {
            if ($mime !== 'application/pdf' || !str_starts_with($signature, '%PDF-')) {
                throw new InvalidArgumentException('The uploaded PDF presentation is invalid.');
            }
        } elseif ($extension === 'ppt') {
            $allowedPptMimes = ['application/vnd.ms-powerpoint', 'application/x-ole-storage', 'application/cdfv2', 'application/msword', 'application/octet-stream'];
            if (!in_array($mime, $allowedPptMimes, true) || !str_starts_with($signature, "\xD0\xCF\x11\xE0")) {
                throw new InvalidArgumentException('The uploaded PPT presentation is invalid.');
            }
        } else {
            $allowedPptxMimes = [
                'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'application/zip',
                'application/octet-stream',
            ];
            if (!in_array($mime, $allowedPptxMimes, true) || !str_starts_with($signature, 'PK')) {
                throw new InvalidArgumentException('The uploaded PPTX presentation is invalid.');
            }
        }

        return [
            'tmpName' => $tmpName,
            'extension' => $extension,
            'originalName' => $originalName,
            'size' => $size,
        ];
    }
}
