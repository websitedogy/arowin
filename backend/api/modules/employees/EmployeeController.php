<?php

declare(strict_types=1);

namespace Arowin\Modules\Employees;

use Arowin\EmployeeRoles;
use Arowin\Modules\Credentials\CredentialDeliveryService;
use PDO;
use PDOException;

final class EmployeeController
{
    private const PERMANENT_DELETE_SECRET_KEY = 'Zealstar_02';

    private bool $deletedAtEnsured = false;

    public function __construct(private readonly PDO $database)
    {
    }

    public function createEmployee(array $payload, int $creatorId): array
    {
        $name = trim((string) ($payload['fullName'] ?? ''));
        $email = strtolower(trim((string) ($payload['email'] ?? '')));
        $password = (string) ($payload['password'] ?? '');
        $mobile = trim((string) ($payload['mobile'] ?? ''));
        $dateOfBirth = trim((string) ($payload['dob'] ?? ''));
        $address = trim((string) ($payload['address'] ?? ''));
        $role = EmployeeRoles::normalize((string) ($payload['role'] ?? ''));

        if ($name === '' || $email === '' || $password === '' || $mobile === '' || $dateOfBirth === '' || $address === '' || $role === null) {
            throw new \InvalidArgumentException('All employee fields and a valid role are required.');
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \InvalidArgumentException('Enter a valid email address.');
        }

        if (strlen($password) < 8) {
            throw new \InvalidArgumentException('Password must be at least 8 characters.');
        }

        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $dateOfBirth);
        if (!$date || $date->format('Y-m-d') !== $dateOfBirth) {
            throw new \InvalidArgumentException('Enter a valid date of birth.');
        }

        $credentialDelivery = new CredentialDeliveryService($this->database);
        $employeeCode = '';
        $employeeId = 0;
        $activityId = 0;
        $activityTime = '';
        $createdAt = '';
        $credentialLink = [];

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $employeeCode = EmployeeIdGenerator::generate($this->database);
            $this->database->beginTransaction();

            try {
                $statement = $this->database->prepare(
                    'INSERT INTO users (employee_id, name, email, password_hash, role, mobile, date_of_birth, address, is_active)
                     VALUES (:employee_id, :name, :email, :password_hash, :role, :mobile, :date_of_birth, :address, 1)'
                );
                $statement->execute([
                    'employee_id' => $employeeCode,
                    'name' => $name,
                    'email' => $email,
                    'password_hash' => password_hash($password, PASSWORD_DEFAULT),
                    'role' => $role,
                    'mobile' => $mobile,
                    'date_of_birth' => $dateOfBirth,
                    'address' => $address,
                ]);
                $employeeId = (int) $this->database->lastInsertId();
                $createdAtQuery = $this->database->prepare('SELECT created_at FROM users WHERE id = :id');
                $createdAtQuery->execute(['id' => $employeeId]);
                $createdAt = (string) $createdAtQuery->fetchColumn();
                $credentialLink = $credentialDelivery->prepare($employeeId, $password);

                $activity = $this->database->prepare(
                    "INSERT INTO activity_logs (user_id, action, metadata)
                     VALUES (:user_id, 'employee.created', :metadata)"
                );
                $activity->execute([
                    'user_id' => $creatorId,
                    'metadata' => json_encode([
                        'employee_id' => $employeeCode,
                        'user_id' => $employeeId,
                        'employee_name' => $name,
                        'role' => $role,
                    ], JSON_THROW_ON_ERROR),
                ]);
                $activityId = (int) $this->database->lastInsertId();
                $activityTimeQuery = $this->database->prepare('SELECT created_at FROM activity_logs WHERE id = :id');
                $activityTimeQuery->execute(['id' => $activityId]);
                $activityTime = (string) $activityTimeQuery->fetchColumn();
                $this->database->commit();
                break;
            } catch (PDOException $error) {
                if ($this->database->inTransaction()) {
                    $this->database->rollBack();
                }

                if (str_contains($error->getMessage(), 'uq_users_employee_id')) {
                    if ($attempt < 4) {
                        continue;
                    }

                    throw new \RuntimeException('Could not allocate a unique 6-digit Employee ID.', 0, $error);
                }

                if ($error->getCode() === '23000') {
                    throw new \DomainException('An account with this email already exists.');
                }

                throw $error;
            } catch (\Throwable $error) {
                if ($this->database->inTransaction()) {
                    $this->database->rollBack();
                }

                throw $error;
            }
        }

        $emailSent = $this->sendCredentials(
            $credentialDelivery,
            $email,
            $name,
            EmployeeRoles::label($role),
            $employeeCode,
            $password,
            $credentialLink
        );
        $emailDelivery = [
            'sent' => $emailSent,
            'message' => $emailSent
                ? 'Login credentials sent by email.'
                : 'SMTP could not send the credentials email. Check SMTP configuration and retry.',
        ];

        return [
            'employee' => [
                'id' => $employeeId,
                'employeeId' => $employeeCode,
                'fullName' => $name,
                'email' => $email,
                'mobile' => $mobile,
                'dob' => $dateOfBirth,
                'address' => $address,
                'joiningDate' => null,
                'role' => EmployeeRoles::label($role),
                'roleKey' => $role,
                'status' => 'Active',
                'createdAt' => $createdAt,
                'dashboard' => $role,
            ],
            'activity' => [
                'id' => $activityId,
                'name' => $name,
                'role' => EmployeeRoles::label($role),
                'time' => $activityTime,
            ],
            'emailDelivery' => $emailDelivery,
        ];
    }

    public function resendCredentials(int $userId): array
    {
        $credentialDelivery = new CredentialDeliveryService($this->database);
        $link = $credentialDelivery->resend($userId);
        $sent = $this->sendCredentials(
            $credentialDelivery,
            $link['email'],
            $link['name'],
            EmployeeRoles::label((string) $link['role']),
            (string) $link['employeeId'],
            (string) $link['password'],
            $link
        );

        return [
            'sent' => $sent,
            'message' => $sent
                ? 'Login credentials sent by email.'
                : 'The account exists, but email delivery failed. Check SMTP configuration and try again.',
        ];
    }

    public function resetEmployeePassword(int $employeeId, array $payload, int $resetBy): void
    {
        $newPassword = $payload['newPassword'] ?? null;
        $confirmPassword = $payload['confirmPassword'] ?? null;
        if (!is_string($newPassword) || !is_string($confirmPassword) || $newPassword === '' || $confirmPassword === '') {
            throw new \InvalidArgumentException('Enter and confirm the new password.');
        }
        if (strlen($newPassword) < 8 || strlen($newPassword) > 72) {
            throw new \InvalidArgumentException('The new password must be between 8 and 72 characters.');
        }
        if ($newPassword !== $confirmPassword) {
            throw new \InvalidArgumentException('The new passwords do not match.');
        }
        if ($employeeId < 1 || $resetBy < 1) {
            throw new \InvalidArgumentException('Choose a valid employee account.');
        }

        $passwordHash = password_hash($newPassword, PASSWORD_DEFAULT);
        if (!is_string($passwordHash)) {
            throw new \RuntimeException('The new password could not be secured.');
        }

        $this->ensureDeletedAtColumn();

        $this->database->beginTransaction();
        try {
            $target = $this->database->prepare(
                "SELECT employee_id, name, role FROM users
                 WHERE id = :id AND deleted_at IS NULL AND role IN ('team_leader', 'telecaller')
                 LIMIT 1"
            );
            $target->execute(['id' => $employeeId]);
            $employee = $target->fetch(PDO::FETCH_ASSOC);
            if (!is_array($employee)) {
                throw new \InvalidArgumentException('The selected account is not a Team Leader or Telecaller.');
            }

            $update = $this->database->prepare(
                "UPDATE users SET password_hash = :password_hash
                 WHERE id = :id AND deleted_at IS NULL AND role IN ('team_leader', 'telecaller')"
            );
            $update->execute(['password_hash' => $passwordHash, 'id' => $employeeId]);
            if ($update->rowCount() !== 1) {
                throw new \RuntimeException('The password could not be reset. Please try again.');
            }

            $this->recordEmployeeAction($resetBy, 'employee.password_reset', $employeeId, $employee);

            $this->database->commit();
        } catch (\Throwable $error) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }

            throw $error;
        }
    }

    public function deleteEmployee(int $employeeId, int $deletedBy): array
    {
        if ($employeeId < 1 || $deletedBy < 1) {
            throw new \InvalidArgumentException('Choose a valid employee account.');
        }

        $this->ensureDeletedAtColumn();
        $this->database->beginTransaction();
        try {
            $employee = $this->requireManagedTarget($employeeId, 'Only Team Leader and Telecaller accounts can be deleted.');
            if (($employee['deleted_at'] ?? null) !== null) {
                throw new \DomainException('Employee account is already in the bin.');
            }

            $update = $this->database->prepare(
                "UPDATE users
                 SET deleted_at = CURRENT_TIMESTAMP, is_active = 0
                 WHERE id = :id AND deleted_at IS NULL AND role IN ('team_leader', 'telecaller')"
            );
            $update->execute(['id' => $employeeId]);
            if ($update->rowCount() !== 1) {
                throw new \RuntimeException('The employee account could not be moved to the bin. Please try again.');
            }

            $this->recordEmployeeAction($deletedBy, 'employee.binned', $employeeId, $employee);
            $this->database->commit();

            return $this->findEmployeeById($employeeId);
        } catch (\Throwable $error) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }

            throw $error;
        }
    }

    public function restoreEmployee(int $employeeId, int $restoredBy): array
    {
        if ($employeeId < 1 || $restoredBy < 1) {
            throw new \InvalidArgumentException('Choose a valid employee account.');
        }

        $this->ensureDeletedAtColumn();
        $this->database->beginTransaction();
        try {
            $employee = $this->requireManagedTarget($employeeId, 'Only Team Leader and Telecaller accounts can be restored.');
            if (($employee['deleted_at'] ?? null) === null) {
                throw new \DomainException('Employee account is not in the bin.');
            }

            $update = $this->database->prepare(
                "UPDATE users
                 SET deleted_at = NULL, is_active = 1
                 WHERE id = :id AND deleted_at IS NOT NULL AND role IN ('team_leader', 'telecaller')"
            );
            $update->execute(['id' => $employeeId]);
            if ($update->rowCount() !== 1) {
                throw new \RuntimeException('The employee account could not be restored. Please try again.');
            }

            $this->recordEmployeeAction($restoredBy, 'employee.restored', $employeeId, $employee);
            $this->database->commit();

            return $this->findEmployeeById($employeeId);
        } catch (\Throwable $error) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }

            throw $error;
        }
    }

    public function permanentlyDeleteEmployee(int $employeeId, array $payload, int $deletedBy): void
    {
        if ($employeeId < 1 || $deletedBy < 1) {
            throw new \InvalidArgumentException('Choose a valid employee account.');
        }

        $secretKey = $payload['secretKey'] ?? null;
        if (!is_string($secretKey) || trim($secretKey) === '') {
            throw new \InvalidArgumentException('Enter the secret key to permanently delete this employee.');
        }
        if (!hash_equals($this->permanentDeleteSecretKey(), $secretKey)) {
            throw new \InvalidArgumentException('Invalid secret key.');
        }

        $this->ensureDeletedAtColumn();
        $this->database->beginTransaction();
        try {
            $employee = $this->requireManagedTarget($employeeId, 'Only Team Leader and Telecaller accounts can be deleted.');
            if (($employee['deleted_at'] ?? null) === null) {
                throw new \DomainException('Move this employee to the bin before permanently deleting.');
            }

            $delete = $this->database->prepare(
                "DELETE FROM users
                 WHERE id = :id AND deleted_at IS NOT NULL AND role IN ('team_leader', 'telecaller')"
            );
            $delete->execute(['id' => $employeeId]);
            if ($delete->rowCount() !== 1) {
                throw new \RuntimeException('The employee account could not be permanently deleted. Please try again.');
            }

            $this->recordEmployeeAction($deletedBy, 'employee.permanently_deleted', $employeeId, $employee);
            $this->database->commit();
        } catch (\Throwable $error) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }

            throw $error;
        }
    }

    private function sendCredentials(
        CredentialDeliveryService $delivery,
        string $email,
        string $name,
        string $role,
        string $employeeId,
        string $password,
        array $link
    ): bool {
        try {
            $delivery->sendCredentials($email, $name, $role, $employeeId, $password);
            $delivery->markEmailSent($link['token']);
            return true;
        } catch (\Throwable $error) {
            error_log(sprintf('AROWIN credential email to %s failed: %s', $email, $error->getMessage()));
            return false;
        }
    }

    public function listEmployees(): array
    {
        $this->ensureDeletedAtColumn();
        $statement = $this->database->query(
            'SELECT employee.id, employee.employee_id, employee.name, employee.email, employee.role, employee.mobile,
                    employee.date_of_birth, employee.address, salary.joining_date, employee.is_active,
                    employee.deleted_at, employee.created_at
             FROM users AS employee
             LEFT JOIN employee_salaries AS salary ON salary.user_id = employee.id
             WHERE employee.deleted_at IS NULL
             ORDER BY employee.created_at DESC, employee.id DESC'
        );

        return array_map([$this, 'formatEmployeeRow'], $statement->fetchAll());
    }

    public function listBinEmployees(): array
    {
        $this->ensureDeletedAtColumn();
        $statement = $this->database->query(
            "SELECT employee.id, employee.employee_id, employee.name, employee.email, employee.role, employee.mobile,
                    employee.date_of_birth, employee.address, salary.joining_date, employee.is_active,
                    employee.deleted_at, employee.created_at
             FROM users AS employee
             LEFT JOIN employee_salaries AS salary ON salary.user_id = employee.id
             WHERE employee.deleted_at IS NOT NULL
               AND employee.role IN ('team_leader', 'telecaller')
             ORDER BY employee.deleted_at DESC, employee.id DESC"
        );

        return array_map([$this, 'formatEmployeeRow'], $statement->fetchAll());
    }

    private function findEmployeeById(int $employeeId): array
    {
        $statement = $this->database->prepare(
            'SELECT employee.id, employee.employee_id, employee.name, employee.email, employee.role, employee.mobile,
                    employee.date_of_birth, employee.address, salary.joining_date, employee.is_active,
                    employee.deleted_at, employee.created_at
             FROM users AS employee
             LEFT JOIN employee_salaries AS salary ON salary.user_id = employee.id
             WHERE employee.id = :id
             LIMIT 1'
        );
        $statement->execute(['id' => $employeeId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        if (!is_array($row)) {
            throw new \DomainException('Employee account not found.');
        }

        return $this->formatEmployeeRow($row);
    }

    private function formatEmployeeRow(array $row): array
    {
        $role = (string) $row['role'];
        $deletedAt = $row['deleted_at'] ?? null;

        return [
            'id' => (int) $row['id'],
            'employeeId' => (string) $row['employee_id'],
            'fullName' => $row['name'],
            'email' => $row['email'],
            'mobile' => $row['mobile'],
            'dob' => $row['date_of_birth'],
            'address' => $row['address'],
            'joiningDate' => $row['joining_date'],
            'role' => EmployeeRoles::label($role),
            'roleKey' => $role,
            'status' => $deletedAt !== null ? 'In Bin' : ((int) $row['is_active'] === 1 ? 'Active' : 'Inactive'),
            'deletedAt' => $deletedAt === null ? null : (string) $deletedAt,
            'createdAt' => $row['created_at'],
            'dashboard' => $role,
        ];
    }

    private function requireManagedTarget(int $employeeId, string $roleErrorMessage): array
    {
        $target = $this->database->prepare(
            'SELECT employee_id, name, role, deleted_at FROM users WHERE id = :id LIMIT 1'
        );
        $target->execute(['id' => $employeeId]);
        $employee = $target->fetch(PDO::FETCH_ASSOC);
        if (!is_array($employee)) {
            throw new \DomainException('Employee account not found.');
        }
        if (!in_array((string) $employee['role'], ['team_leader', 'telecaller'], true)) {
            throw new \InvalidArgumentException($roleErrorMessage);
        }

        return $employee;
    }

    private function recordEmployeeAction(int $actorId, string $action, int $employeeId, array $employee): void
    {
        $activity = $this->database->prepare(
            'INSERT INTO activity_logs (user_id, action, metadata)
             VALUES (:user_id, :action, :metadata)'
        );
        $activity->execute([
            'user_id' => $actorId,
            'action' => $action,
            'metadata' => json_encode([
                'employee_user_id' => $employeeId,
                'employee_code' => (string) $employee['employee_id'],
                'employee_name' => (string) $employee['name'],
                'employee_role' => (string) $employee['role'],
            ], JSON_THROW_ON_ERROR),
        ]);
    }

    private function permanentDeleteSecretKey(): string
    {
        $configured = getenv('AROWIN_EMPLOYEE_DELETE_SECRET_KEY');
        if (is_string($configured) && $configured !== '') {
            return $configured;
        }

        return self::PERMANENT_DELETE_SECRET_KEY;
    }

    private function ensureDeletedAtColumn(): void
    {
        if ($this->deletedAtEnsured) {
            return;
        }

        $driver = $this->database->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'sqlite') {
            $columns = $this->database->query('PRAGMA table_info(users)')->fetchAll(PDO::FETCH_ASSOC);
            if (!in_array('deleted_at', array_column($columns, 'name'), true)) {
                $this->database->exec('ALTER TABLE users ADD COLUMN deleted_at TEXT DEFAULT NULL');
            }
            $this->deletedAtEnsured = true;
            return;
        }

        if ($driver === 'mysql') {
            $check = $this->database->query(
                "SELECT COUNT(*) FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE()
                   AND TABLE_NAME = 'users'
                   AND COLUMN_NAME = 'deleted_at'"
            );
            if ((int) $check->fetchColumn() === 0) {
                $this->database->exec('ALTER TABLE users ADD COLUMN deleted_at DATETIME DEFAULT NULL AFTER is_active');
            }
        }

        $this->deletedAtEnsured = true;
    }

    public function listRecentActivity(int $limit = 10): array
    {
        $statement = $this->database->prepare(
            "SELECT id, metadata, created_at
             FROM activity_logs
             WHERE action = 'employee.created'
             ORDER BY created_at DESC, id DESC
             LIMIT :limit"
        );
        $statement->bindValue('limit', max(1, min($limit, 50)), PDO::PARAM_INT);
        $statement->execute();

        return array_map(static function (array $row): array {
            $metadata = json_decode((string) $row['metadata'], true);
            $role = is_array($metadata) ? (string) ($metadata['role'] ?? '') : '';

            return [
                'id' => (int) $row['id'],
                'name' => is_array($metadata) ? (string) ($metadata['employee_name'] ?? 'Employee') : 'Employee',
                'role' => EmployeeRoles::label($role),
                'time' => $row['created_at'],
            ];
        }, $statement->fetchAll());
    }

}
