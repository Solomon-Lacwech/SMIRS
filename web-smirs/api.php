<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';
start_app_session();

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input)) {
    $input = [];
}
$action = $_GET['action'] ?? '';
$writeActions = ['register', 'login', 'logout', 'change_password', 'save_summary', 'save_value', 'create_user', 'update_user', 'reset_user_password', 'toggle_user', 'save_indicator', 'save_term', 'save_class', 'acknowledge_alert', 'create_return', 'update_return', 'record_sync', 'generate_report'];
if (in_array($action, $writeActions, true)) {
    require_csrf();
}
$domains = [
    'enrolment' => ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member', 'administrator'],
    'attendance' => ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'board_member', 'administrator'],
    'academic' => ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'board_member', 'administrator'],
    'finance' => ['head_teacher', 'bursar', 'board_member', 'administrator'],
    'staffing' => ['head_teacher', 'deputy_head_teacher', 'bursar', 'board_member', 'administrator'],
    'discipline' => ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'board_member', 'administrator'],
    'inventory' => ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member', 'administrator'],
    'combined' => ['head_teacher', 'board_member', 'administrator'],
];
$alertWriterDomains = [
    'head_teacher' => ['enrolment', 'staffing'],
    'deputy_head_teacher' => ['attendance', 'discipline'],
    'director_of_studies' => ['academic'],
    'bursar' => ['finance'],
];
$summaryFields = [
    'enrolment' => ['male_count', 'female_count', 'new_admissions', 'transfers_out'],
    'attendance' => ['school_days', 'attendance_rate', 'chronic_absentees'],
    'academic' => ['class_mean', 'pass_rate', 'best_subject', 'weakest_subject'],
    'finance' => ['total_billed', 'total_collected', 'total_expenditure', 'payroll_cost', 'budget_amount'],
    'staffing' => ['teaching_staff', 'support_staff', 'weekly_teaching_hours', 'learner_teacher_ratio'],
    'discipline' => ['incident_count', 'suspensions', 'counselling_sessions'],
];
$summaryTables = [
    'enrolment' => 'enrolment_summaries',
    'attendance' => 'attendance_summaries',
    'academic' => 'academic_summaries',
    'finance' => 'financial_summaries',
    'staffing' => 'staffing_summaries',
    'discipline' => 'discipline_summaries',
];

function pending_registration_count(PDO $pdo): int
{
    $count = $pdo->query("SELECT COUNT(*) FROM users u
        WHERE u.is_active = 0
        AND EXISTS (
            SELECT 1 FROM audit_logs registration
            WHERE registration.table_name = 'users'
              AND registration.record_id = u.id
              AND registration.action = 'register_pending'
              AND NOT EXISTS (
                  SELECT 1 FROM audit_logs status_change
                  WHERE status_change.table_name = 'users'
                    AND status_change.record_id = u.id
                    AND status_change.action IN ('activate', 'deactivate')
                    AND status_change.id > registration.id
              )
        )")->fetchColumn();
    return (int) $count;
}

function report_summary_rows(PDO $pdo, string $domain, string $table, int $termId): array
{
    $hasClass = in_array($domain, ['enrolment', 'attendance', 'academic', 'discipline'], true);
    $classJoin = $hasClass ? 'LEFT JOIN classes c ON c.id = s.class_id' : '';
    $className = $hasClass ? ', c.class_name' : '';
    $orderBy = $hasClass ? 'c.class_name, s.id' : 's.created_at, s.id';
    $statement = $pdo->prepare("SELECT s.*, t.term_name, t.academic_year{$className}, u.full_name AS entered_by_name
        FROM {$table} s
        JOIN terms t ON t.id = s.term_id
        {$classJoin}
        LEFT JOIN users u ON u.id = s.entered_by
        WHERE s.term_id = ?
        ORDER BY {$orderBy}");
    $statement->execute([$termId]);
    return $statement->fetchAll();
}

function combined_report_rows(PDO $pdo, int $termId): array
{
    $statement = $pdo->prepare("SELECT 'Enrolment' AS domain, 'Learners' AS metric, CASE WHEN COUNT(*) = 0 THEN NULL ELSE SUM(male_count + female_count) END AS value, NULL AS unit FROM enrolment_summaries WHERE term_id = ?
        UNION ALL SELECT 'Attendance', 'Attendance rate (%)', CASE WHEN COUNT(*) = 0 THEN NULL ELSE ROUND(AVG(attendance_rate), 1) END, '%' FROM attendance_summaries WHERE term_id = ?
        UNION ALL SELECT 'Academic', 'Pass rate (%)', CASE WHEN COUNT(*) = 0 THEN NULL ELSE ROUND(AVG(pass_rate), 1) END, '%' FROM academic_summaries WHERE term_id = ?
        UNION ALL SELECT 'Finance', 'Fees collected', CASE WHEN COUNT(*) = 0 THEN NULL ELSE SUM(total_collected) END, NULL FROM financial_summaries WHERE term_id = ?
        UNION ALL SELECT 'Staffing', 'Total staff', CASE WHEN COUNT(*) = 0 THEN NULL ELSE SUM(teaching_staff + support_staff) END, NULL FROM staffing_summaries WHERE term_id = ?
        UNION ALL SELECT 'Discipline', 'Incidents', CASE WHEN COUNT(*) = 0 THEN NULL ELSE SUM(incident_count) END, NULL FROM discipline_summaries WHERE term_id = ?
        UNION ALL SELECT 'Inventory', i.indicator_name, v.value, i.unit FROM indicator_values v JOIN indicators i ON i.id = v.indicator_id WHERE i.domain = 'inventory' AND v.term_id = ?");
    $statement->execute(array_fill(0, 7, $termId));
    return $statement->fetchAll();
}

function csv_safe_value(mixed $value): mixed
{
    if (is_string($value) && preg_match('/^[\t\r\n ]*[=+\-@]/', $value)) {
        return "'" . $value;
    }
    return $value;
}

try {
    $pdo = db();
    $sessionUser = current_user();
    if ($sessionUser) {
        $stmt = $pdo->prepare('SELECT id, username, full_name, role, is_active, must_change_password FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$sessionUser['id']]);
        $freshUser = $stmt->fetch();
        if (!$freshUser || !(bool) $freshUser['is_active']) {
            $csrfToken = $_SESSION['csrf_token'] ?? bin2hex(random_bytes(32));
            $_SESSION = ['csrf_token' => $csrfToken];
        } else {
            $_SESSION['user'] = [
                'id' => (int) $freshUser['id'],
                'username' => $freshUser['username'],
                'full_name' => $freshUser['full_name'],
                'role' => $freshUser['role'],
                'must_change_password' => (bool) $freshUser['must_change_password'],
            ];
        }
    }
    if ($action !== 'login' && $action !== 'session' && $action !== 'change_password' && current_user() && !empty(current_user()['must_change_password'])) {
        json_response(['error' => 'Set a new password before using your account.', 'must_change_password' => true], 428);
    }
    switch ($action) {
        case 'session':
            $setupCredentials = null;
            if (current_user() && current_user()['role'] === 'administrator' && isset($_SESSION['bootstrap_credentials'])) {
                $setupCredentials = $_SESSION['bootstrap_credentials'];
                unset($_SESSION['bootstrap_credentials']);
            }
            json_response([
                'user' => current_user(),
                'csrf' => $_SESSION['csrf_token'],
                'setup_credentials' => $setupCredentials,
                'registration_pending' => isset($_SESSION['registration_user_id']),
            ]);

        case 'register':
            if (current_user()) {
                json_response(['error' => 'Sign out before registering a different account.'], 409);
            }
            $name = trim((string) ($input['full_name'] ?? ''));
            $username = trim((string) ($input['username'] ?? ''));
            $password = (string) ($input['password'] ?? '');
            $confirmation = (string) ($input['confirm_password'] ?? '');
            $role = (string) ($input['role'] ?? '');
            $openRoles = ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member'];
            if ($name === '' || mb_strlen($name) > 160 || !preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username)
                || strlen($password) < 12 || $password !== $confirmation || !in_array($role, $openRoles, true)) {
                json_response(['error' => 'Enter your full name, a valid username, matching passwords of at least 12 characters, and an available role.'], 422);
            }
            try {
                $stmt = $pdo->prepare('INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, ?, ?, 0, 0)');
                $stmt->execute([$username, password_hash($password, PASSWORD_DEFAULT), $name, $role]);
            } catch (PDOException $exception) {
                if ((string) $exception->getCode() === '23000') {
                    json_response(['error' => 'This username is already in use. Please choose a different username.'], 409);
                }
                throw $exception;
            }
            $userId = (int) $pdo->lastInsertId();
            audit($pdo, null, 'register_pending', 'users', $userId, null, ['username' => $username, 'role' => $role]);
            $_SESSION['registration_user_id'] = $userId;
            json_response([
                'ok' => true,
                'message' => 'Your registration has been submitted. We will notify you here when the administrator approves your account.',
            ], 201);

        case 'registration_status':
            $userId = filter_var($_SESSION['registration_user_id'] ?? null, FILTER_VALIDATE_INT);
            if (!$userId) {
                json_response(['error' => 'No registration is waiting for approval in this browser.'], 404);
            }
            $stmt = $pdo->prepare('SELECT is_active FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $registration = $stmt->fetch();
            if (!$registration) {
                unset($_SESSION['registration_user_id']);
                json_response(['error' => 'The registration could not be found. Please contact your school administrator.'], 404);
            }
            json_response(['approved' => (bool) $registration['is_active']]);

        case 'login':
            if (current_user()) {
                json_response(['user' => current_user()]);
            }
            $username = trim((string) ($input['username'] ?? ''));
            $password = (string) ($input['password'] ?? '');
            $stmt = $pdo->prepare('SELECT id, username, password_hash, full_name, role, is_active, must_change_password FROM users WHERE username = ? LIMIT 1');
            $stmt->execute([$username]);
            $account = $stmt->fetch();
            if (!$account || !$account['is_active'] || !password_verify($password, $account['password_hash'])) {
                audit($pdo, $account ? (int) $account['id'] : null, 'login_failed', 'users', $account ? (int) $account['id'] : null);
                json_response(['error' => 'The username or password is incorrect, or this account is inactive.'], 401);
            }
            if (password_needs_rehash($account['password_hash'], PASSWORD_DEFAULT)) {
                $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                    ->execute([password_hash($password, PASSWORD_DEFAULT), $account['id']]);
            }
            session_regenerate_id(true);
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            $_SESSION['user'] = [
                'id' => (int) $account['id'],
                'username' => $account['username'],
                'full_name' => $account['full_name'],
                'role' => $account['role'],
                'must_change_password' => (bool) $account['must_change_password'],
            ];
            $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = ?')->execute([$account['id']]);
            audit($pdo, (int) $account['id'], 'login', 'users', (int) $account['id']);
            $setupCredentials = null;
            if ($_SESSION['user']['role'] === 'administrator' && isset($_SESSION['bootstrap_credentials'])) {
                $setupCredentials = $_SESSION['bootstrap_credentials'];
                unset($_SESSION['bootstrap_credentials']);
            }
            json_response(['user' => $_SESSION['user'], 'csrf' => $_SESSION['csrf_token'], 'setup_credentials' => $setupCredentials]);

        case 'change_password':
            $user = require_user();
            $password = (string) ($input['password'] ?? '');
            if (strlen($password) < 12) {
                json_response(['error' => 'Choose a password that is at least 12 characters long.'], 422);
            }
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $pdo->prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')
                ->execute([$hash, $user['id']]);
            $_SESSION['user']['must_change_password'] = false;
            audit($pdo, (int) $user['id'], 'change_password', 'users', (int) $user['id']);
            json_response(['ok' => true, 'message' => 'Your password has been updated.']);

        case 'logout':
            $user = current_user();
            if ($user) {
                audit($pdo, (int) $user['id'], 'logout', 'users', (int) $user['id']);
            }
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                $cookie = session_get_cookie_params();
                setcookie(session_name(), '', [
                    'expires' => time() - 42000,
                    'path' => $cookie['path'],
                    'domain' => $cookie['domain'],
                    'secure' => $cookie['secure'],
                    'httponly' => $cookie['httponly'],
                    'samesite' => $cookie['samesite'] ?? 'Lax',
                ]);
            }
            session_destroy();
            json_response(['ok' => true]);

        case 'dashboard':
            $user = require_user();
            $roleNames = [
                'administrator' => 'System administration',
                'head_teacher' => 'Executive overview',
                'deputy_head_teacher' => 'School operations',
                'director_of_studies' => 'Academic performance',
                'bursar' => 'Finance overview',
                'board_member' => 'Governance overview',
            ];
            $role = $user['role'];
            $term = $pdo->query('SELECT id, academic_year, term_name FROM terms WHERE is_current = 1 ORDER BY id DESC LIMIT 1')->fetch();
            if (!$term) {
                $term = $pdo->query('SELECT id, academic_year, term_name FROM terms ORDER BY id DESC LIMIT 1')->fetch();
            }
            $domainAccess = array_keys(array_filter($domains, static fn(array $roles): bool => in_array($role, $roles, true)));
            $cards = [];
            $addCard = static function (string $label, string $value, string $change, string $tone = 'blue') use (&$cards): void {
                $cards[] = ['label' => $label, 'value' => $value, 'change' => $change, 'tone' => $tone];
            };
            if ($term && in_array('enrolment', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), COALESCE(SUM(male_count + female_count), 0) FROM enrolment_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $learners] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Learner enrolment', (int) $records ? number_format((float) $learners) : '—', (int) $records ? 'Current period' : 'No figures entered', 'blue');
            }
            if ($term && in_array('attendance', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), ROUND(AVG(attendance_rate), 1) FROM attendance_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $rate] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Attendance rate', (int) $records ? number_format((float) $rate, 1) . '%' : '—', (int) $records ? 'Current period' : 'No figures entered', 'green');
            }
            if ($term && in_array('academic', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), ROUND(AVG(pass_rate), 1) FROM academic_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $passRate] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Academic pass rate', (int) $records ? number_format((float) $passRate, 1) . '%' : '—', (int) $records ? 'Current period' : 'No figures entered', 'blue');
            }
            if ($term && in_array('finance', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), COALESCE(SUM(total_collected), 0), COALESCE(SUM(total_billed), 0) FROM financial_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $collected, $billed] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Fees collected', (int) $records ? number_format((float) $collected, 2) : '—', (int) $records && (float) $billed > 0 ? number_format(((float) $collected / (float) $billed) * 100, 1) . '% of billed' : ((int) $records ? 'Current period' : 'No figures entered'), 'green');
            }
            if ($term && in_array('staffing', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), COALESCE(SUM(teaching_staff + support_staff), 0) FROM staffing_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $staff] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Reported school staff', (int) $records ? number_format((float) $staff) : '—', (int) $records ? 'Teaching and support staff' : 'No figures entered', 'blue');
            }
            if ($term && in_array('discipline', $domainAccess, true)) {
                $stmt = $pdo->prepare('SELECT COUNT(*), COALESCE(SUM(incident_count), 0) FROM discipline_summaries WHERE term_id = ?');
                $stmt->execute([$term['id']]);
                [$records, $incidents] = $stmt->fetch(PDO::FETCH_NUM);
                $addCard('Behaviour incidents', (int) $records ? number_format((float) $incidents) : '—', (int) $records ? 'Current period' : 'No figures entered', (int) $incidents ? 'orange' : 'green');
            }
            if ($role === 'administrator') {
                $addCard('Active accounts', (string) $pdo->query('SELECT COUNT(*) FROM users WHERE is_active = 1')->fetchColumn(), 'System users', 'blue');
                $addCard('Healthy data sources', (string) $pdo->query("SELECT COUNT(*) FROM data_sources WHERE sync_status = 'healthy' AND is_active = 1")->fetchColumn(), 'Operator-reported status', 'green');
            }
            $stmt = $pdo->prepare('SELECT a.id, a.message, a.severity, a.created_at, i.indicator_name, t.term_name, t.academic_year FROM alerts a JOIN indicators i ON i.id = a.indicator_id JOIN terms t ON t.id = a.term_id WHERE a.is_acknowledged = 0 ORDER BY FIELD(a.severity, "critical", "warning", "information"), a.created_at DESC LIMIT 6');
            $stmt->execute();
            $alerts = $stmt->fetchAll();
            $unreadAlerts = (int) $pdo->query('SELECT COUNT(*) FROM alerts WHERE is_acknowledged = 0')->fetchColumn();
            $stmt = $pdo->query('SELECT t.term_name, t.academic_year,
                (SELECT SUM(e.male_count + e.female_count) FROM enrolment_summaries e WHERE e.term_id = t.id) AS learners,
                (SELECT ROUND(AVG(a.attendance_rate), 1) FROM attendance_summaries a WHERE a.term_id = t.id) AS attendance_rate,
                (SELECT ROUND(AVG(s.pass_rate), 1) FROM academic_summaries s WHERE s.term_id = t.id) AS pass_rate
                FROM terms t ORDER BY t.id DESC LIMIT 6');
            $trend = $stmt->fetchAll();
            foreach ($trend as &$period) {
                if (!in_array('enrolment', $domainAccess, true)) {
                    unset($period['learners']);
                }
                if (!in_array('attendance', $domainAccess, true)) {
                    unset($period['attendance_rate']);
                }
                if (!in_array('academic', $domainAccess, true)) {
                    unset($period['pass_rate']);
                }
            }
            unset($period);
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM statutory_returns WHERE status IN ("pending","prepared","late")');
            $stmt->execute();
            $pendingReturns = (int) $stmt->fetchColumn();
            $pendingRegistrations = $role === 'administrator'
                ? pending_registration_count($pdo)
                : 0;
            json_response([
                'title' => $roleNames[$role],
                'term' => $term,
                'cards' => $cards,
                'alerts' => $alerts,
                'trend' => $trend,
                'pending_returns' => $pendingReturns,
                'pending_registrations' => $pendingRegistrations,
                'unread_alerts' => $unreadAlerts,
            ]);

        case 'pending_registrations':
            require_role(['administrator']);
            $pendingRegistrations = pending_registration_count($pdo);
            json_response(['count' => $pendingRegistrations]);

        case 'records':
            $user = require_user();
            $domain = (string) ($_GET['domain'] ?? '');
            if (!isset($domains[$domain]) || !in_array($user['role'], $domains[$domain], true)) {
                json_response(['error' => 'Your account does not have access to this section.'], 403);
            }
            if (!isset($summaryTables[$domain])) {
                json_response(['error' => 'There are no summary records for this domain yet.'], 404);
            }
            $table = $summaryTables[$domain];
            $classJoin = in_array($domain, ['enrolment', 'attendance', 'academic', 'discipline'], true)
                ? 'LEFT JOIN classes c ON c.id = s.class_id'
                : '';
            $className = $classJoin === '' ? '' : ', c.class_name';
            $stmt = $pdo->prepare("SELECT s.*, t.term_name, t.academic_year{$className}, u.full_name AS entered_by_name FROM {$table} s JOIN terms t ON t.id = s.term_id {$classJoin} LEFT JOIN users u ON u.id = s.entered_by ORDER BY s.created_at DESC, s.id DESC LIMIT 200");
            $stmt->execute();
            json_response(['records' => $stmt->fetchAll(), 'terms' => $pdo->query('SELECT id, academic_year, term_name FROM terms ORDER BY id DESC')->fetchAll(), 'classes' => $pdo->query('SELECT id, class_name FROM classes WHERE is_active=1 ORDER BY class_name')->fetchAll()]);

        case 'inventory':
            require_user();
            $stmt = $pdo->prepare('SELECT v.*, i.indicator_name, i.unit, t.term_name, t.academic_year, c.class_name, u.full_name AS entered_by_name FROM indicator_values v JOIN indicators i ON i.id=v.indicator_id JOIN terms t ON t.id=v.term_id LEFT JOIN classes c ON c.id=v.class_id LEFT JOIN users u ON u.id=v.entered_by WHERE i.domain="inventory" ORDER BY v.updated_at DESC LIMIT 200');
            $stmt->execute();
            json_response([
                'values' => $stmt->fetchAll(),
                'indicators' => $pdo->query('SELECT id, indicator_name, unit, target_value, is_active FROM indicators WHERE domain="inventory" ORDER BY indicator_name')->fetchAll(),
                'terms' => $pdo->query('SELECT id, academic_year, term_name FROM terms ORDER BY id DESC')->fetchAll(),
                'classes' => $pdo->query('SELECT id, class_name FROM classes WHERE is_active=1 ORDER BY class_name')->fetchAll(),
                'can_write' => false,
            ]);

        case 'save_summary':
            $user = require_role(['administrator']);
            $domain = (string) ($input['domain'] ?? '');
            if (!isset($summaryTables[$domain], $summaryFields[$domain])) {
                json_response(['error' => 'Choose a valid summary domain.'], 422);
            }
            $termId = filter_var($input['term_id'] ?? null, FILTER_VALIDATE_INT);
            $classId = !empty($input['class_id']) ? filter_var($input['class_id'], FILTER_VALIDATE_INT) : null;
            if (!$termId || !in_array($domain, ['finance', 'staffing'], true) && !$classId) {
                json_response(['error' => 'Choose a reporting term and class.'], 422);
            }
            $values = [];
            foreach ($summaryFields[$domain] as $field) {
                $value = $input[$field] ?? null;
                if ($value === null || $value === '') {
                    json_response(['error' => 'Complete all required summary fields.'], 422);
                }
                if (in_array($field, ['best_subject', 'weakest_subject'], true)) {
                    $values[$field] = mb_substr(trim((string) $value), 0, 100);
                } else {
                    if (!is_numeric($value) || !is_finite((float) $value) || (float) $value < 0 || (in_array($field, ['attendance_rate', 'pass_rate'], true) && (float) $value > 100)) {
                        json_response(['error' => 'Enter valid non-negative figures. Rates must not exceed 100%.'], 422);
                    }
                    $values[$field] = $value;
                }
            }
            if (isset($input['notes'])) {
                $values['notes'] = mb_substr(trim((string) $input['notes']), 0, 3000);
            }
            $table = $summaryTables[$domain];
            $stmt = $pdo->prepare("INSERT INTO {$table} (term_id, class_id, entered_by, " . implode(', ', array_keys($values)) . ") VALUES (?, ?, ?, " . implode(', ', array_fill(0, count($values), '?')) . ')');
            $pdo->beginTransaction();
            $termCheck = $pdo->prepare('SELECT id FROM terms WHERE id = ? FOR UPDATE');
            $termCheck->execute([$termId]);
            if (!$termCheck->fetch()) {
                $pdo->rollBack();
                json_response(['error' => 'The selected reporting period no longer exists.'], 404);
            }
            $existingCheck = $pdo->prepare("SELECT id, " . implode(', ', array_keys($values)) . " FROM {$table} WHERE term_id = ? AND class_id <=> ? ORDER BY id DESC LIMIT 1 FOR UPDATE");
            $existingCheck->execute([$termId, $classId]);
            $existing = $existingCheck->fetch();
            if ($existing) {
                $recordId = (int) $existing['id'];
                $oldValues = array_intersect_key($existing, $values);
                $updates = implode(', ', array_map(static fn(string $field): string => "{$field} = ?", array_keys($values)));
                $pdo->prepare("UPDATE {$table} SET {$updates}, entered_by = ? WHERE id = ?")->execute([...array_values($values), $user['id'], $recordId]);
                audit($pdo, (int) $user['id'], 'update', $table, $recordId, $oldValues, $values);
            } else {
                $stmt->execute([$termId, $classId, $user['id'], ...array_values($values)]);
                $recordId = (int) $pdo->lastInsertId();
                audit($pdo, (int) $user['id'], 'create', $table, $recordId, null, array_merge(['term_id' => $termId, 'class_id' => $classId], $values));
            }
            $pdo->commit();
            json_response(['ok' => true, 'message' => $existing ? 'Summary updated.' : 'Summary saved.']);

        case 'users':
            require_role(['administrator']);
            $stmt = $pdo->query("SELECT u.id, u.username, u.full_name, u.role, u.linked_id, u.is_active, u.last_login_at, u.created_at,
                (u.is_active = 0 AND EXISTS (
                    SELECT 1 FROM audit_logs registration
                    WHERE registration.table_name = 'users'
                      AND registration.record_id = u.id
                      AND registration.action = 'register_pending'
                      AND NOT EXISTS (
                          SELECT 1 FROM audit_logs status_change
                          WHERE status_change.table_name = 'users'
                            AND status_change.record_id = u.id
                            AND status_change.action IN ('activate', 'deactivate')
                            AND status_change.id > registration.id
                      )
                )) AS is_pending_registration
                FROM users u ORDER BY u.full_name");
            json_response(['users' => $stmt->fetchAll()]);

        case 'create_user':
            $admin = require_role(['administrator']);
            $username = trim((string) ($input['username'] ?? ''));
            $name = trim((string) ($input['full_name'] ?? ''));
            $password = (string) ($input['password'] ?? '');
            $role = (string) ($input['role'] ?? '');
            $validRoles = ['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member'];
            if (!preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username) || $name === '' || strlen($password) < 12 || !in_array($role, $validRoles, true)) {
                json_response(['error' => 'Enter a valid username, full name, one of the six roles, and a password of at least 12 characters.'], 422);
            }
            $stmt = $pdo->prepare('INSERT INTO users (username, password_hash, full_name, role, linked_id) VALUES (?, ?, ?, ?, ?)');
            try {
                $stmt->execute([$username, password_hash($password, PASSWORD_DEFAULT), $name, $role, trim((string) ($input['linked_id'] ?? '')) ?: null]);
            } catch (PDOException $exception) {
                if ((string) $exception->getCode() === '23000') {
                    json_response(['error' => 'That username is already in use.'], 409);
                }
                throw $exception;
            }
            $id = (int) $pdo->lastInsertId();
            audit($pdo, (int) $admin['id'], 'create', 'users', $id, null, ['username' => $username, 'full_name' => $name, 'role' => $role]);
            json_response(['ok' => true]);

        case 'update_user':
            $admin = require_role(['administrator']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            $username = trim((string) ($input['username'] ?? ''));
            $name = trim((string) ($input['full_name'] ?? ''));
            $role = (string) ($input['role'] ?? '');
            $linkedId = trim((string) ($input['linked_id'] ?? '')) ?: null;
            $validRoles = ['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member'];
            if (!$id || !preg_match('/^[A-Za-z0-9_.-]{3,60}$/', $username) || $name === '' || !in_array($role, $validRoles, true)) {
                json_response(['error' => 'Enter a valid username, full name, and role.'], 422);
            }
            if ($id === (int) $admin['id'] && $role !== 'administrator') {
                json_response(['error' => 'You cannot change the role of your own administrator account.'], 422);
            }
            $lookup = $pdo->prepare('SELECT id, username, full_name, role, linked_id, is_active FROM users WHERE id = ?');
            $lookup->execute([$id]);
            $old = $lookup->fetch();
            if (!$old) {
                json_response(['error' => 'Account not found.'], 404);
            }
            if ($old['role'] === 'administrator' && $role !== 'administrator' && (int) $old['is_active'] === 1) {
                $remainingAdmins = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role='administrator' AND is_active=1")->fetchColumn();
                if ($remainingAdmins <= 1) {
                    json_response(['error' => 'You cannot remove the last active administrator. Create another administrator first.'], 422);
                }
            }
            try {
                $pdo->prepare('UPDATE users SET username=?, full_name=?, role=?, linked_id=? WHERE id=?')
                    ->execute([$username, $name, $role, $linkedId, $id]);
            } catch (PDOException $exception) {
                if ((string) $exception->getCode() === '23000') {
                    json_response(['error' => 'That username is already in use.'], 409);
                }
                throw $exception;
            }
            audit($pdo, (int) $admin['id'], 'update', 'users', $id, $old, ['username' => $username, 'full_name' => $name, 'role' => $role, 'linked_id' => $linkedId]);
            json_response(['ok' => true]);

        case 'reset_user_password':
            $admin = require_role(['administrator']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            if (!$id) {
                json_response(['error' => 'Choose a valid account.'], 422);
            }
            $lookup = $pdo->prepare('SELECT id, username, full_name, role FROM users WHERE id = ?');
            $lookup->execute([$id]);
            $target = $lookup->fetch();
            if (!$target) {
                json_response(['error' => 'Account not found.'], 404);
            }
            $temporaryPassword = rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '=');
            $pdo->prepare('UPDATE users SET password_hash=?, must_change_password=1 WHERE id=?')
                ->execute([password_hash($temporaryPassword, PASSWORD_DEFAULT), $id]);
            audit($pdo, (int) $admin['id'], 'reset_password', 'users', $id);
            json_response([
                'ok' => true,
                'credential' => [
                    'username' => $target['username'],
                    'full_name' => $target['full_name'],
                    'role' => $target['role'],
                    'temporary_password' => $temporaryPassword,
                ],
            ]);

        case 'toggle_user':
            $admin = require_role(['administrator']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            if (!$id || $id === (int) $admin['id']) {
                json_response(['error' => 'You cannot deactivate your own account.'], 422);
            }
            $stmt = $pdo->prepare('SELECT id, is_active FROM users WHERE id = ?');
            $stmt->execute([$id]);
            $target = $stmt->fetch();
            if (!$target) {
                json_response(['error' => 'Account not found.'], 404);
            }
            $active = !(bool) $target['is_active'];
            $pdo->prepare('UPDATE users SET is_active = ? WHERE id = ?')->execute([(int) $active, $id]);
            audit($pdo, (int) $admin['id'], $active ? 'activate' : 'deactivate', 'users', $id, $target, ['is_active' => $active]);
            json_response(['ok' => true]);

        case 'indicators':
            require_user();
            $domain = (string) ($_GET['domain'] ?? '');
            if ($domain !== '' && !isset($domains[$domain])) {
                json_response(['error' => 'Your account does not have access to this section.'], 403);
            }
            $sql = 'SELECT i.*, (SELECT COUNT(*) FROM indicator_values v WHERE v.indicator_id = i.id) AS value_count FROM indicators i';
            $params = [];
            if ($domain !== '') {
                $sql .= ' WHERE i.domain = ?';
                $params[] = $domain;
            }
            $sql .= ' ORDER BY i.domain, i.indicator_name';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            json_response(['indicators' => $stmt->fetchAll()]);

        case 'save_indicator':
            $user = require_role(['administrator']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            $name = trim((string) ($input['indicator_name'] ?? ''));
            $domain = (string) ($input['domain'] ?? '');
            $unit = trim((string) ($input['unit'] ?? 'count'));
            $target = $input['target_value'] ?? null;
            if ($name === '' || !isset($domains[$domain]) || !is_numeric($target) || !in_array($unit, ['count', '%', 'currency', 'ratio', 'score', 'days'], true)) {
                json_response(['error' => 'Enter a name, valid domain, supported unit, and numeric target.'], 422);
            }
            $condition = $input['alert_condition'] ?? '';
            if (!in_array($condition, ['', 'above', 'below', 'equal'], true)) {
                json_response(['error' => 'Choose a valid alert threshold condition.'], 422);
            }
            $threshold = $input['alert_threshold'] ?? null;
            if ($condition !== '' && !is_numeric($threshold)) {
                json_response(['error' => 'Enter a numeric threshold when setting an alert condition.'], 422);
            }
            $severity = (string) ($input['alert_severity'] ?? 'warning');
            if (!in_array($severity, ['information', 'warning', 'critical'], true)) {
                json_response(['error' => 'Choose a valid alert severity.'], 422);
            }
            $params = [$name, $domain, $unit, $target, $condition ?: null, is_numeric($threshold) ? $threshold : null, $severity];
            if ($id) {
                $stmt = $pdo->prepare('SELECT * FROM indicators WHERE id = ?');
                $stmt->execute([$id]);
                $old = $stmt->fetch();
                if (!$old) {
                    json_response(['error' => 'Indicator not found.'], 404);
                }
                $pdo->prepare('UPDATE indicators SET indicator_name=?, domain=?, unit=?, target_value=?, alert_condition=?, alert_threshold=?, alert_severity=? WHERE id=?')->execute([...$params, $id]);
            } else {
                try {
                    $pdo->prepare('INSERT INTO indicators (indicator_name, domain, unit, target_value, alert_condition, alert_threshold, alert_severity) VALUES (?, ?, ?, ?, ?, ?, ?)')->execute($params);
                } catch (PDOException $exception) {
                    if ((string) $exception->getCode() === '23000') {
                        json_response(['error' => 'An indicator with this name already exists in that domain.'], 409);
                    }
                    throw $exception;
                }
                $id = (int) $pdo->lastInsertId();
                $old = null;
            }
            audit($pdo, (int) $user['id'], $old ? 'update' : 'create', 'indicators', $id, $old, ['indicator_name' => $name, 'domain' => $domain, 'target_value' => $target]);
            json_response(['ok' => true]);

        case 'values':
            require_user();
            $domain = (string) ($_GET['domain'] ?? '');
            if (!isset($domains[$domain])) {
                json_response(['error' => 'Your account does not have access to this section.'], 403);
            }
            $stmt = $pdo->prepare('SELECT v.*, i.indicator_name, i.unit, t.term_name, t.academic_year, c.class_name, u.full_name AS entered_by_name FROM indicator_values v JOIN indicators i ON i.id=v.indicator_id JOIN terms t ON t.id=v.term_id LEFT JOIN classes c ON c.id=v.class_id LEFT JOIN users u ON u.id=v.entered_by WHERE i.domain = ? ORDER BY v.updated_at DESC LIMIT 200');
            $stmt->execute([$domain]);
            json_response(['values' => $stmt->fetchAll()]);

        case 'save_value':
            require_user();
            json_response(['error' => 'Indicator values are read-only and are generated by the system.'], 403);

        case 'terms':
            require_user();
            json_response(['terms' => $pdo->query('SELECT * FROM terms ORDER BY id DESC')->fetchAll()]);

        case 'save_term':
            $user = require_role(['administrator']);
            $year = trim((string) ($input['academic_year'] ?? ''));
            $name = trim((string) ($input['term_name'] ?? ''));
            if (!preg_match('/^\d{4}(\/\d{4})?$/', $year) || !in_array($name, ['Term 1', 'Term 2', 'Term 3'], true)) {
                json_response(['error' => 'Enter a valid academic year and select Term 1, 2, or 3.'], 422);
            }
            $pdo->beginTransaction();
            if (!empty($input['is_current'])) {
                $pdo->exec('UPDATE terms SET is_current=0');
            }
            $stmt = $pdo->prepare('INSERT INTO terms (academic_year, term_name, start_date, end_date, is_current) VALUES (?, ?, ?, ?, ?)');
            try {
                $stmt->execute([$year, $name, $input['start_date'] ?: null, $input['end_date'] ?: null, !empty($input['is_current']) ? 1 : 0]);
            } catch (PDOException $exception) {
                $pdo->rollBack();
                if ((string) $exception->getCode() === '23000') {
                    json_response(['error' => 'That term already exists for this academic year.'], 409);
                }
                throw $exception;
            }
            $id = (int) $pdo->lastInsertId();
            audit($pdo, (int) $user['id'], 'create', 'terms', $id, null, $input);
            $pdo->commit();
            json_response(['ok' => true]);

        case 'classes':
            require_user();
            json_response(['classes' => $pdo->query('SELECT * FROM classes ORDER BY class_name')->fetchAll()]);

        case 'save_class':
            $user = require_role(['administrator']);
            $name = trim((string) ($input['class_name'] ?? ''));
            $level = (string) ($input['school_level'] ?? '');
            if ($name === '' || !in_array($level, ['nursery', 'primary', 'secondary'], true)) {
                json_response(['error' => 'Enter a class name and select a valid school level.'], 422);
            }
            try {
                $stmt = $pdo->prepare('INSERT INTO classes (class_name, school_level, stream) VALUES (?, ?, ?)');
                $stmt->execute([$name, $level, trim((string) ($input['stream'] ?? '')) ?: null]);
            } catch (PDOException $exception) {
                if ((string) $exception->getCode() === '23000') {
                    json_response(['error' => 'That class already exists.'], 409);
                }
                throw $exception;
            }
            $id = (int) $pdo->lastInsertId();
            audit($pdo, (int) $user['id'], 'create', 'classes', $id, null, $input);
            json_response(['ok' => true]);

        case 'alerts':
            $user = require_user();
            $stmt = $pdo->query('SELECT a.*, i.indicator_name, i.domain, t.term_name, t.academic_year, u.full_name AS acknowledged_name FROM alerts a JOIN indicators i ON i.id=a.indicator_id JOIN terms t ON t.id=a.term_id LEFT JOIN users u ON u.id=a.acknowledged_by ORDER BY a.is_acknowledged, FIELD(a.severity, "critical", "warning", "information"), a.created_at DESC LIMIT 200');
            json_response(['alerts' => $stmt->fetchAll(), 'can_acknowledge' => isset($alertWriterDomains[$user['role']])]);

        case 'acknowledge_alert':
            $user = require_role(array_keys($alertWriterDomains));
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            if (!$id) {
                json_response(['error' => 'Choose a valid alert.'], 422);
            }
            $lookup = $pdo->prepare('SELECT i.domain FROM alerts a JOIN indicators i ON i.id=a.indicator_id WHERE a.id=? AND a.is_acknowledged=0');
            $lookup->execute([$id]);
            $domain = $lookup->fetchColumn();
            if ($domain === false) {
                json_response(['error' => 'Alert is already acknowledged or no longer exists.'], 409);
            }
            if (!in_array($domain, $alertWriterDomains[$user['role']], true)) {
                json_response(['error' => 'Your role can acknowledge alerts only for its assigned data areas.'], 403);
            }
            $stmt = $pdo->prepare('UPDATE alerts SET is_acknowledged=1, acknowledged_by=?, acknowledged_at=NOW() WHERE id=? AND is_acknowledged=0');
            $stmt->execute([$user['id'], $id]);
            if (!$stmt->rowCount()) {
                json_response(['error' => 'Alert is already acknowledged or no longer exists.'], 409);
            }
            audit($pdo, (int) $user['id'], 'acknowledge', 'alerts', $id);
            json_response(['ok' => true]);

        case 'returns':
            $user = require_user();
            $pdo->exec("UPDATE statutory_returns SET status='late' WHERE status IN ('pending','prepared') AND due_date < CURDATE()");
            $stmt = $pdo->query('SELECT r.*, t.term_name, t.academic_year, u.full_name AS updated_by_name FROM statutory_returns r JOIN terms t ON t.id=r.term_id LEFT JOIN users u ON u.id=r.updated_by ORDER BY r.due_date ASC');
            json_response(['returns' => $stmt->fetchAll(), 'can_manage' => $user['role'] === 'head_teacher', 'terms' => $pdo->query('SELECT id, term_name, academic_year FROM terms ORDER BY id DESC')->fetchAll()]);

        case 'create_return':
            $user = require_role(['head_teacher']);
            $name = trim((string) ($input['return_name'] ?? ''));
            $authority = trim((string) ($input['authority'] ?? ''));
            $term = filter_var($input['term_id'] ?? null, FILTER_VALIDATE_INT);
            $due = (string) ($input['due_date'] ?? '');
            if ($name === '' || $authority === '' || !$term || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) {
                json_response(['error' => 'Complete the return name, authority, reporting term, and due date.'], 422);
            }
            $stmt = $pdo->prepare('INSERT INTO statutory_returns (return_name, authority, term_id, due_date, updated_by) VALUES (?, ?, ?, ?, ?)');
            $stmt->execute([$name, $authority, $term, $due, $user['id']]);
            $id = (int) $pdo->lastInsertId();
            audit($pdo, (int) $user['id'], 'create', 'statutory_returns', $id, null, $input);
            json_response(['ok' => true]);

        case 'update_return':
            $user = require_role(['head_teacher']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            $status = (string) ($input['status'] ?? '');
            if (!$id || !in_array($status, ['prepared', 'submitted', 'acknowledged'], true)) {
                json_response(['error' => 'Choose a valid return status.'], 422);
            }
            $stmt = $pdo->prepare('SELECT * FROM statutory_returns WHERE id=?');
            $stmt->execute([$id]);
            $old = $stmt->fetch();
            if (!$old) {
                json_response(['error' => 'Return not found.'], 404);
            }
            if ($old['status'] === 'acknowledged' || ($status === 'prepared' && $old['status'] !== 'pending') || ($status === 'submitted' && !in_array($old['status'], ['prepared', 'late'], true)) || ($status === 'acknowledged' && $old['status'] !== 'submitted')) {
                json_response(['error' => 'A return must follow the pending → prepared → submitted → acknowledged workflow.'], 422);
            }
            $submittedAt = $status === 'submitted' ? date('Y-m-d') : $old['submission_date'];
            $pdo->prepare('UPDATE statutory_returns SET status=?, submission_date=?, updated_by=? WHERE id=?')->execute([$status, $submittedAt, $user['id'], $id]);
            audit($pdo, (int) $user['id'], 'update', 'statutory_returns', $id, ['status' => $old['status']], ['status' => $status]);
            json_response(['ok' => true]);

        case 'sources':
            require_role(['administrator']);
            json_response(['sources' => $pdo->query('SELECT * FROM data_sources ORDER BY domain, source_name')->fetchAll()]);

        case 'record_sync':
            $admin = require_role(['administrator']);
            $id = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
            $status = (string) ($input['status'] ?? '');
            if (!$id || !in_array($status, ['healthy', 'delayed', 'failed'], true)) {
                json_response(['error' => 'Select a data source and provide a valid sync status.'], 422);
            }
            $stmt = $pdo->prepare('SELECT * FROM data_sources WHERE id=?');
            $stmt->execute([$id]);
            $old = $stmt->fetch();
            if (!$old) {
                json_response(['error' => 'Data source not found.'], 404);
            }
            $pdo->prepare('UPDATE data_sources SET sync_status=?, last_sync_at=NOW(), last_error=? WHERE id=?')->execute([$status, trim((string) ($input['last_error'] ?? '')) ?: null, $id]);
            audit($pdo, (int) $admin['id'], 'record_sync', 'data_sources', $id, ['sync_status' => $old['sync_status']], ['sync_status' => $status]);
            json_response(['ok' => true, 'message' => 'Sync status recorded. This does not import data from an external system.']);

        case 'reports':
            $user = require_user();
            $allowed = array_keys(array_filter($domains, static fn(array $roles): bool => in_array($user['role'], $roles, true)));
            $placeholders = implode(',', array_fill(0, count($allowed), '?'));
            $stmt = $pdo->prepare("SELECT r.* FROM report_definitions r JOIN (SELECT MAX(id) AS id FROM report_definitions WHERE is_active=1 GROUP BY domain, report_name) latest ON latest.id=r.id WHERE r.domain IN ({$placeholders}) ORDER BY r.domain, r.report_name");
            $stmt->execute($allowed);
            $definitions = $stmt->fetchAll();
            $stmt = $pdo->prepare('SELECT g.*, t.term_name, t.academic_year, u.full_name AS generated_by_name FROM generated_reports g LEFT JOIN terms t ON t.id=g.term_id LEFT JOIN users u ON u.id=g.generated_by WHERE g.domain IN (' . $placeholders . ') ORDER BY g.generated_at DESC LIMIT 100');
            $stmt->execute($allowed);
            json_response(['definitions' => $definitions, 'generated' => $stmt->fetchAll()]);

        case 'generate_report':
            $user = require_user();
            $id = filter_var($input['definition_id'] ?? null, FILTER_VALIDATE_INT);
            $termId = filter_var($input['term_id'] ?? null, FILTER_VALIDATE_INT);
            $format = (string) ($input['format'] ?? 'screen');
            if (!$id || !$termId || !in_array($format, ['screen', 'csv'], true)) {
                json_response(['error' => 'Choose a report, term, and supported format.'], 422);
            }
            $stmt = $pdo->prepare('SELECT * FROM report_definitions WHERE id=? AND is_active=1');
            $stmt->execute([$id]);
            $definition = $stmt->fetch();
            if (!$definition || !in_array($user['role'], $domains[$definition['domain']] ?? [], true)) {
                json_response(['error' => 'Your account cannot generate this report.'], 403);
            }
            $stmt = $pdo->prepare('SELECT academic_year, term_name FROM terms WHERE id=?');
            $stmt->execute([$termId]);
            $term = $stmt->fetch();
            if (!$term) {
                json_response(['error' => 'Reporting term not found.'], 404);
            }
            $stmt = $pdo->prepare('INSERT INTO generated_reports (definition_id, term_id, generated_by, report_name, domain, format) VALUES (?, ?, ?, ?, ?, ?)');
            $stmt->execute([$id, $termId, $user['id'], $definition['report_name'], $definition['domain'], $format]);
            $reportId = (int) $pdo->lastInsertId();
            audit($pdo, (int) $user['id'], 'generate', 'generated_reports', $reportId, null, ['report' => $definition['report_name'], 'term' => $term]);
            if ($format === 'csv') {
                $domain = $definition['domain'];
                $table = $summaryTables[$domain] ?? null;
                if ($table) {
                    $rows = report_summary_rows($pdo, $domain, $table, (int) $termId);
                } elseif ($domain === 'combined') {
                    $rows = combined_report_rows($pdo, (int) $termId);
                } else {
                    $stmt = $pdo->prepare('SELECT i.indicator_name, i.unit, v.value, v.variance, c.class_name FROM indicator_values v JOIN indicators i ON i.id=v.indicator_id LEFT JOIN classes c ON c.id=v.class_id WHERE i.domain=? AND v.term_id=? ORDER BY i.indicator_name');
                    $stmt->execute([$domain, $termId]);
                    $rows = $stmt->fetchAll();
                }
                $filename = preg_replace('/[^A-Za-z0-9_-]/', '_', $definition['report_name']) . '.csv';
                header('Content-Type: text/csv; charset=utf-8');
                header('Content-Disposition: attachment; filename="' . $filename . '"');
                $output = fopen('php://output', 'w');
                if (!$output) {
                    throw new RuntimeException('Unable to create report output.');
                }
                fwrite($output, "\xEF\xBB\xBF");
                if ($rows) {
                    fputcsv($output, array_keys($rows[0]));
                    foreach ($rows as $row) {
                        fputcsv($output, array_map('csv_safe_value', array_values($row)));
                    }
                } else {
                    fputcsv($output, ['No summary data for this term']);
                }
                fclose($output);
                exit;
            }
            $data = [];
            if (isset($summaryTables[$definition['domain']])) {
                $table = $summaryTables[$definition['domain']];
                $data = report_summary_rows($pdo, $definition['domain'], $table, (int) $termId);
            } elseif ($definition['domain'] === 'combined') {
                $data = combined_report_rows($pdo, (int) $termId);
            } else {
                $stmt = $pdo->prepare('SELECT i.indicator_name, i.unit, v.value, v.variance, c.class_name FROM indicator_values v JOIN indicators i ON i.id=v.indicator_id LEFT JOIN classes c ON c.id=v.class_id WHERE i.domain=? AND v.term_id=? ORDER BY i.indicator_name');
                $stmt->execute([$definition['domain'], $termId]);
                $data = $stmt->fetchAll();
            }
            json_response(['report' => $definition['report_name'], 'term' => $term, 'rows' => $data]);

        case 'audit':
            require_role(['administrator', 'board_member']);
            json_response(['entries' => $pdo->query('SELECT a.*, u.username, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 250')->fetchAll()]);

        default:
            json_response(['error' => 'Unknown request.'], 404);
    }
} catch (Throwable $exception) {
    error_log('SMIRS API [' . $action . ']: ' . $exception->getMessage());
    json_response(['error' => 'The request could not be completed. Please try again or contact the system administrator.'], 500);
}
