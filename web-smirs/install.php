<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';
start_app_session();

$error = '';
$complete = false;
try {
    $needsSetup = true;
    try {
        $pdo = db();
        $complete = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'administrator'")->fetchColumn() > 0;
        $needsSetup = !$complete || (current_user() && current_user()['role'] === 'administrator');
    } catch (PDOException) {
        $needsSetup = true;
    }
    if ($needsSetup) {
        try {
            $pdo = db_setup();
        } catch (PDOException) {
            $server = db_setup(true);
            $databaseName = str_replace('`', '``', DB_NAME);
            $server->exec('CREATE DATABASE IF NOT EXISTS `' . $databaseName . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
            $pdo = db_setup();
        }
        $schema = file_get_contents(__DIR__ . '/schema.sql');
        if ($schema === false) {
            throw new RuntimeException('Unable to read schema.sql.');
        }
        foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
            $pdo->exec($statement);
        }
        $userColumns = $pdo->query('SHOW COLUMNS FROM users')->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('must_change_password', $userColumns, true)) {
            $pdo->exec('ALTER TABLE users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active');
        }
        $checks = [
            'chk_indicator_value_nonnegative' => 'ALTER TABLE indicator_values ADD CONSTRAINT chk_indicator_value_nonnegative CHECK (value >= 0)',
            'chk_attendance_rate_range' => 'ALTER TABLE attendance_summaries ADD CONSTRAINT chk_attendance_rate_range CHECK (attendance_rate >= 0 AND attendance_rate <= 100)',
            'chk_financial_values_nonnegative' => 'ALTER TABLE financial_summaries ADD CONSTRAINT chk_financial_values_nonnegative CHECK (total_billed >= 0 AND total_collected >= 0 AND total_expenditure >= 0 AND payroll_cost >= 0 AND budget_amount >= 0)',
            'chk_staffing_values_nonnegative' => 'ALTER TABLE staffing_summaries ADD CONSTRAINT chk_staffing_values_nonnegative CHECK (weekly_teaching_hours >= 0 AND learner_teacher_ratio >= 0)',
            'chk_academic_class_mean_nonnegative' => 'ALTER TABLE academic_summaries ADD CONSTRAINT chk_academic_class_mean_nonnegative CHECK (class_mean >= 0)',
            'chk_academic_pass_rate_range' => 'ALTER TABLE academic_summaries ADD CONSTRAINT chk_academic_pass_rate_range CHECK (pass_rate >= 0 AND pass_rate <= 100)',
        ];
        foreach ($checks as $name => $sql) {
            $check = $pdo->prepare(
                "SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'CHECK'"
            );
            $check->execute([$name]);
            if ((int) $check->fetchColumn() === 0) {
                $pdo->exec($sql);
            }
        }
        $triggers = [
            'trg_audit_logs_no_update' => 'CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW SIGNAL SQLSTATE \'45000\' SET MESSAGE_TEXT = \'Audit logs are append-only\'',
            'trg_audit_logs_no_delete' => 'CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW SIGNAL SQLSTATE \'45000\' SET MESSAGE_TEXT = \'Audit logs are append-only\'',
        ];
        foreach ($triggers as $name => $sql) {
            $trigger = $pdo->prepare(
                'SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = ?'
            );
            $trigger->execute([$name]);
            if ((int) $trigger->fetchColumn() === 0) {
                $pdo->exec($sql);
            }
        }
        $complete = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'administrator'")->fetchColumn() > 0;
    }
} catch (Throwable $exception) {
    error_log('SMIRS installer: ' . $exception->getMessage());
    $error = 'Database setup failed. Verify the database settings and confirm the hosting database user can create tables. On shared hosting, create the database and user in the hosting control panel first.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$error && !$complete) {
    $csrf = $_POST['csrf_token'] ?? '';
    if (!is_string($csrf) || !hash_equals($_SESSION['csrf_token'], $csrf)) {
        $error = 'Your setup session expired. Reload the page and try again.';
    } else {
        $name = trim((string) ($_POST['full_name'] ?? ''));
        $username = trim((string) ($_POST['username'] ?? ''));
        $password = (string) ($_POST['password'] ?? '');
        if ($name === '' || !preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username) || strlen($password) < 12) {
            $error = 'Enter your name, a username (3–60 letters, numbers, dots, dashes, or underscores), and a password of at least 12 characters.';
        } else {
            $lockName = 'smirs_admin_setup_' . substr(hash('sha256', DB_NAME), 0, 40);
            $lockAcquired = false;
            try {
                $lock = $pdo->prepare('SELECT GET_LOCK(?, 10)');
                $lock->execute([$lockName]);
                $lockAcquired = (int) $lock->fetchColumn() === 1;
                if (!$lockAcquired) {
                    throw new RuntimeException('Unable to acquire the administrator setup lock.');
                }
                if ((int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'administrator'")->fetchColumn() > 0) {
                    $releaseLock = $pdo->prepare('SELECT RELEASE_LOCK(?)');
                    $releaseLock->execute([$lockName]);
                    $lockAcquired = false;
                    header('Location: index.php');
                    exit;
                }
                $pdo->beginTransaction();
                $statement = $pdo->prepare('INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, ?, ?, 1, 0)');
                $statement->execute([$username, password_hash($password, PASSWORD_DEFAULT), $name, 'administrator']);
                $userId = (int) $pdo->lastInsertId();
                $bootstrapAccounts = [];
                if (BOOTSTRAP_EXAMPLE_ACCOUNTS) {
                    $examples = [
                        ['head.teacher', 'Example Head Teacher', 'head_teacher', 'Executive overview'],
                        ['deputy.head', 'Example Deputy Head Teacher', 'deputy_head_teacher', 'School operations'],
                        ['director.studies', 'Example Director of Studies', 'director_of_studies', 'Academic performance'],
                        ['school.bursar', 'Example Bursar', 'bursar', 'Finance overview'],
                        ['board.member', 'Example Board Member', 'board_member', 'Governance overview'],
                    ];
                    $createExample = $pdo->prepare('INSERT IGNORE INTO users (username, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, ?, ?, 1, 1)');
                    foreach ($examples as [$exampleUsername, $exampleName, $exampleRole, $dashboard]) {
                        $temporaryPassword = rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '=');
                        $createExample->execute([$exampleUsername, password_hash($temporaryPassword, PASSWORD_DEFAULT), $exampleName, $exampleRole]);
                        if ($createExample->rowCount() !== 1) {
                            continue;
                        }
                        $exampleId = (int) $pdo->lastInsertId();
                        audit($pdo, $userId, 'create', 'users', $exampleId, null, ['username' => $exampleUsername, 'role' => $exampleRole, 'example_account' => true]);
                        $bootstrapAccounts[] = [
                            'username' => $exampleUsername,
                            'full_name' => $exampleName,
                            'role' => $exampleRole,
                            'dashboard' => $dashboard,
                            'temporary_password' => $temporaryPassword,
                        ];
                    }
                }
                $pdo->exec("INSERT IGNORE INTO dashboards (dashboard_name, role) VALUES
                    ('System administration', 'administrator'), ('Executive overview', 'head_teacher'),
                    ('School operations', 'deputy_head_teacher'), ('Academic performance', 'director_of_studies'),
                    ('Finance overview', 'bursar'), ('Governance overview', 'board_member')");
                $term = $pdo->prepare("INSERT IGNORE INTO terms (academic_year, term_name, is_current) VALUES (?, 'Term 1', 1)");
                $term->execute([date('Y') . '/' . (date('Y') + 1)]);
                $sources = $pdo->prepare("INSERT IGNORE INTO data_sources (source_name, domain, sync_frequency) VALUES (?, ?, 'manual')");
                foreach (['Enrolment system' => 'enrolment', 'Attendance system' => 'attendance', 'Academic system' => 'academic', 'Finance system' => 'finance', 'Staffing system' => 'staffing', 'Discipline system' => 'discipline', 'Inventory system' => 'inventory'] as $source => $domain) {
                    $sources->execute([$source, $domain]);
                }
                $reports = $pdo->prepare("INSERT INTO report_definitions (report_name, domain) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM report_definitions WHERE report_name=? AND domain=?)");
                foreach (['Enrolment summary' => 'enrolment', 'Attendance summary' => 'attendance', 'Academic performance' => 'academic', 'Financial position' => 'finance', 'Staffing overview' => 'staffing', 'Discipline summary' => 'discipline', 'Inventory summary' => 'inventory', 'Whole-school overview' => 'combined'] as $report => $domain) {
                    $reports->execute([$report, $domain, $report, $domain]);
                }
                audit($pdo, $userId, 'create', 'users', $userId, null, ['username' => $username, 'role' => 'administrator']);
                $pdo->commit();
                $releaseLock = $pdo->prepare('SELECT RELEASE_LOCK(?)');
                $releaseLock->execute([$lockName]);
                $lockAcquired = false;
                session_regenerate_id(true);
                $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
                $_SESSION['user'] = [
                    'id' => $userId,
                    'username' => $username,
                    'full_name' => $name,
                    'role' => 'administrator',
                    'must_change_password' => false,
                ];
                $_SESSION['bootstrap_credentials'] = $bootstrapAccounts;
                header('Location: index.php');
                exit;
            } catch (Throwable $exception) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                if ($lockAcquired) {
                    $releaseLock = $pdo->prepare('SELECT RELEASE_LOCK(?)');
                    $releaseLock->execute([$lockName]);
                }
                error_log('SMIRS first administrator setup: ' . $exception->getMessage());
                $isDuplicate = $exception instanceof PDOException
                    && isset($exception->errorInfo[1])
                    && (int) $exception->errorInfo[1] === 1062;
                $error = $isDuplicate
                    ? 'That username already belongs to an existing account. Choose a different username and try again.'
                    : 'The administrator account could not be created. Please try again or contact the system administrator.';
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Set up SMIRS</title>
    <link rel="stylesheet" href="assets/css/app.css">
</head>
<body class="auth-body">
<main class="auth-card">
    <a class="brand" href="index.php"><span class="brand-mark">S</span><span>SMIRS<small>School intelligence</small></span></a>
    <p class="eyebrow">FIRST-TIME SETUP</p>
    <h1><?= $complete ? 'System is ready' : 'Create your administrator account' ?></h1>
    <?php if ($error): ?><div class="flash-error"><?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></div><?php endif; ?>
    <?php if ($complete): ?>
        <p class="muted">The database and administrator account are already configured. Sign in to continue.</p>
        <a class="button button-primary button-wide" href="index.php">Go to sign in</a>
    <?php elseif (!$error || $_SERVER['REQUEST_METHOD'] === 'POST'): ?>
        <p class="muted">Create the administrator account once. It is active immediately and does not need approval. Example role accounts are created only when enabled in the server configuration.</p>
        <form method="post" class="auth-form">
            <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($_SESSION['csrf_token'], ENT_QUOTES, 'UTF-8') ?>">
            <label>Full name<input name="full_name" autocomplete="name" required maxlength="160"></label>
            <label>Administrator username<input name="username" autocomplete="username" required minlength="3" maxlength="60" pattern="[A-Za-z0-9_.\-]+"></label>
            <label>Password <span class="field-hint">At least 12 characters</span><span class="password-field"><input type="password" name="password" autocomplete="new-password" required minlength="12"><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label>
            <button class="button button-primary button-wide" type="submit">Set up school system</button>
        </form>
    <?php endif; ?>
    <p class="auth-foot">School Management Information and Reporting System</p>
</main>
<script src="assets/js/password-toggle.js" defer></script>
</body>
</html>
