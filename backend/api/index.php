<?php

declare(strict_types=1);

require __DIR__ . '/config.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    exit;
}

$action = $_GET['action'] ?? 'health';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($action === 'health') {
        db()->query('SELECT 1');
        jsonResponse(['ok' => true, 'service' => 'SMIRS API']);
    }

    if ($action === 'login') {
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['email', 'password']);
        $statement = db()->prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ? AND is_active = 1 AND role IN ('administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member') LIMIT 1");
        $statement->execute([strtolower(trim((string) $data['email']))]);
        $user = $statement->fetch();
        if (!$user || !password_verify((string) $data['password'], $user['password_hash'])) {
            jsonResponse(['error' => 'Invalid email or password'], 401);
        }
        $token = bin2hex(random_bytes(32));
        $session = db()->prepare('INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))');
        $session->execute([$user['id'], hash('sha256', $token)]);
        unset($user['password_hash']);
        jsonResponse(['token' => $token, 'user' => $user]);
    }

    if ($action === 'me') {
        jsonResponse(['user' => requireAuth()]);
    }

    if ($action === 'profile') {
        $user = requireAuth();
        if ($method === 'GET') {
            jsonResponse(['user' => $user]);
        }
        requireMethod('PUT');
        $data = requestBody();
        validateRequired($data, ['name', 'email']);
        $name = trim((string) $data['name']);
        $email = strtolower(trim((string) $data['email']));
        if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonResponse(['error' => 'Enter a name and a valid email address'], 422);
        }

        $newPassword = (string) ($data['newPassword'] ?? '');
        if ($newPassword !== '') {
            $passwordStatement = db()->prepare('SELECT password_hash FROM users WHERE id = ?');
            $passwordStatement->execute([(int) $user['id']]);
            if (!isset($data['currentPassword']) || !password_verify((string) $data['currentPassword'], (string) $passwordStatement->fetchColumn())) {
                jsonResponse(['error' => 'Current password is incorrect'], 422);
            }
            if (strlen($newPassword) < 12) {
                jsonResponse(['error' => 'New password must be at least 12 characters'], 422);
            }
        }

        try {
            if ($newPassword !== '') {
                $statement = db()->prepare('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?');
                $statement->execute([$name, $email, password_hash($newPassword, PASSWORD_DEFAULT), (int) $user['id']]);
            } else {
                $statement = db()->prepare('UPDATE users SET name = ?, email = ? WHERE id = ?');
                $statement->execute([$name, $email, (int) $user['id']]);
            }
        } catch (PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) === 1062) {
                jsonResponse(['error' => 'Email is already registered'], 409);
            }
            throw $error;
        }

        jsonResponse(['user' => ['id' => (int) $user['id'], 'name' => $name, 'email' => $email, 'role' => $user['role']]]);
    }

    if ($action === 'bootstrap-admin') {
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['name', 'email', 'password']);

        $administratorExists = db()->query("SELECT id FROM users WHERE role = 'administrator' LIMIT 1")->fetchColumn();
        if ($administratorExists) {
            jsonResponse(['error' => 'Administrator setup is already complete. Use the normal Login screen.'], 409);
        }

        $name = trim((string) $data['name']);
        $email = strtolower(trim((string) $data['email']));
        if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonResponse(['error' => 'Enter a name and a valid email address'], 422);
        }
        if (strlen((string) $data['password']) < 12) {
            jsonResponse(['error' => 'Password must be at least 12 characters'], 422);
        }

        $lockAcquired = (int) db()->query("SELECT GET_LOCK('smirs_admin_bootstrap', 10)")->fetchColumn() === 1;
        if (!$lockAcquired) {
            jsonResponse(['error' => 'Administrator setup is busy. Try again shortly.'], 503);
        }

        $failure = null;
        try {
            $administratorExists = db()->query("SELECT id FROM users WHERE role = 'administrator' LIMIT 1")->fetchColumn();
            if ($administratorExists) {
                $failure = ['status' => 409, 'message' => 'An Administrator account already exists'];
            } else {
                $existingUser = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
                $existingUser->execute([$email]);
                if ($existingUser->fetchColumn()) {
                    $failure = ['status' => 409, 'message' => 'An account already exists for this email'];
                } else {
                    $create = db()->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
                    $create->execute([$name, $email, password_hash((string) $data['password'], PASSWORD_DEFAULT), 'administrator']);
                }
            }
        } finally {
            db()->query("SELECT RELEASE_LOCK('smirs_admin_bootstrap')");
        }

        if ($failure) {
            jsonResponse(['error' => $failure['message']], $failure['status']);
        }
        jsonResponse(['ok' => true, 'message' => 'Administrator account created. You can now sign in.'], 201);
    }

    if ($action === 'register') {
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['name', 'email', 'password', 'role']);
        $name = trim((string) $data['name']);
        $email = strtolower(trim((string) $data['email']));
        $role = (string) $data['role'];
        if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonResponse(['error' => 'Enter a name and a valid email address'], 422);
        }
        if (strlen((string) $data['password']) < 12) {
            jsonResponse(['error' => 'Password must be at least 12 characters'], 422);
        }
        if (!in_array($role, ['head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member'], true)) {
            jsonResponse(['error' => 'Administrator accounts must use the protected setup flow'], 422);
        }
        $existingUser = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $existingUser->execute([$email]);
        if ($existingUser->fetchColumn()) {
            jsonResponse(['error' => 'An account already exists for this email'], 409);
        }
        $statement = db()->prepare("INSERT INTO access_requests (name, email, password_hash, requested_role, status) VALUES (?, ?, ?, ?, 'pending') ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), requested_role = VALUES(requested_role), status = 'pending', resolved_by = NULL, created_at = CURRENT_TIMESTAMP, resolved_at = NULL");
        $statement->execute([$name, $email, password_hash((string) $data['password'], PASSWORD_DEFAULT), $role]);
        jsonResponse(['ok' => true, 'message' => 'Request submitted. An administrator must approve it before you can sign in.'], 202);
    }

    if ($action === 'access-requests') {
        $administrator = requireAuth(['administrator']);
        if ($method === 'GET') {
            $requests = db()->query("SELECT id, name, email, requested_role AS role, created_at AS createdAt FROM access_requests WHERE status = 'pending' ORDER BY created_at")->fetchAll();
            jsonResponse(['data' => $requests]);
        }
        requireMethod('PUT');
        $data = requestBody();
        validateRequired($data, ['id', 'decision']);
        if (!in_array($data['decision'], ['approve', 'reject'], true)) {
            jsonResponse(['error' => 'Decision must be approve or reject'], 422);
        }
        db()->beginTransaction();
        try {
            $statement = db()->prepare("SELECT id, name, email, password_hash, requested_role FROM access_requests WHERE id = ? AND status = 'pending' FOR UPDATE");
            $statement->execute([(int) $data['id']]);
            $request = $statement->fetch();
            if (!$request) {
                db()->rollBack();
                jsonResponse(['error' => 'Pending access request not found'], 404);
            }
            if ($data['decision'] === 'approve') {
                $existingUser = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
                $existingUser->execute([$request['email']]);
                if ($existingUser->fetchColumn()) {
                    db()->rollBack();
                    jsonResponse(['error' => 'An account already exists for this email'], 409);
                }
                $create = db()->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
                $create->execute([$request['name'], $request['email'], $request['password_hash'], $request['requested_role']]);
                $status = 'approved';
            } else {
                $status = 'rejected';
            }
            $resolve = db()->prepare('UPDATE access_requests SET status = ?, password_hash = NULL, resolved_by = ?, resolved_at = NOW() WHERE id = ?');
            $resolve->execute([$status, $administrator['id'], $request['id']]);
            db()->commit();
            jsonResponse(['ok' => true, 'status' => $status]);
        } catch (Throwable $error) {
            if (db()->inTransaction()) db()->rollBack();
            throw $error;
        }
    }

    if ($action === 'logout') {
        requireMethod('POST');
        requireAuth();
        $token = bearerToken();
        $statement = db()->prepare('DELETE FROM sessions WHERE token_hash = ?');
        $statement->execute([hash('sha256', (string) $token)]);
        jsonResponse(['ok' => true]);
    }

    if ($action === 'push-token') {
        $user = requireAuth();
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['token']);
        $statement = db()->prepare('INSERT INTO push_tokens (user_id, token, platform) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform)');
        $statement->execute([$user['id'], trim((string) $data['token']), $data['platform'] ?? null]);
        jsonResponse(['ok' => true]);
    }

    if ($action === 'users') {
        requireAuth(['administrator']);
        if ($method === 'GET') {
            $statement = db()->query('SELECT id, name, email, role, is_active AS isActive, created_at AS createdAt FROM users ORDER BY name');
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        if ($method === 'PUT') {
            $data = requestBody();
            validateRequired($data, ['id', 'newPassword']);
            if (strlen((string) $data['newPassword']) < 12) {
                jsonResponse(['error' => 'New password must be at least 12 characters'], 422);
            }
            $userId = (int) $data['id'];
            $statement = db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $statement->execute([password_hash((string) $data['newPassword'], PASSWORD_DEFAULT), $userId]);
            if ($statement->rowCount() === 0) {
                jsonResponse(['error' => 'User account not found'], 404);
            }
            db()->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$userId]);
            jsonResponse(['ok' => true, 'message' => 'Password reset. Existing sessions were signed out.']);
        }
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['name', 'email', 'password', 'role']);
        if (!in_array($data['role'], ['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member'], true)) {
            jsonResponse(['error' => 'Invalid role'], 422);
        }
        if (strlen((string) $data['password']) < 8) {
            jsonResponse(['error' => 'Password must be at least 8 characters'], 422);
        }
        $statement = db()->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
        try {
            $statement->execute([trim((string) $data['name']), strtolower(trim((string) $data['email'])), password_hash((string) $data['password'], PASSWORD_DEFAULT), $data['role']]);
        } catch (PDOException $error) {
            if ((int) $error->errorInfo[1] === 1062) {
                jsonResponse(['error' => 'Email is already registered'], 409);
            }
            throw $error;
        }
        jsonResponse(['id' => (int) db()->lastInsertId()], 201);
    }

    if ($action === 'students') {
        if ($method === 'GET') {
            $user = requireAuth(['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar']);
            $balanceField = $user['role'] === 'administrator' ? 'balance' : '0 AS balance';
            $statement = db()->query("SELECT id, student_code AS code, name, class_name AS className, guardian, status, {$balanceField}, document_url AS documentUrl FROM students ORDER BY name");
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        if ($method === 'POST') {
            requireAuth(['administrator', 'head_teacher']);
            $data = requestBody();
            validateRequired($data, ['name', 'className', 'guardian']);
            $code = trim((string) ($data['code'] ?? ('STD-' . random_int(1000, 9999))));
            $statement = db()->prepare('INSERT INTO students (student_code, name, class_name, guardian, status, balance) VALUES (?, ?, ?, ?, ?, ?)');
            $statement->execute([$code, trim((string) $data['name']), trim((string) $data['className']), trim((string) $data['guardian']), $data['status'] ?? 'Present', (float) ($data['balance'] ?? 0)]);
            jsonResponse(['id' => (int) db()->lastInsertId(), 'code' => $code], 201);
        }
        if ($method === 'PUT') {
            requireAuth(['administrator', 'head_teacher']);
            $data = requestBody();
            validateRequired($data, ['id']);
            $statement = db()->prepare('UPDATE students SET name = COALESCE(?, name), class_name = COALESCE(?, class_name), guardian = COALESCE(?, guardian), status = COALESCE(?, status), balance = COALESCE(?, balance) WHERE id = ?');
            $statement->execute([$data['name'] ?? null, $data['className'] ?? null, $data['guardian'] ?? null, $data['status'] ?? null, isset($data['balance']) ? (float) $data['balance'] : null, (int) $data['id']]);
            jsonResponse(['ok' => true]);
        }
        if ($method === 'DELETE') {
            requireAuth(['administrator']);
            $id = (int) ($_GET['id'] ?? 0);
            if (!$id) jsonResponse(['error' => 'Missing student id'], 422);
            $statement = db()->prepare('DELETE FROM students WHERE id = ?');
            $statement->execute([$id]);
            jsonResponse(['ok' => true]);
        }
    }


    if ($action === 'student-document') {
        requireAuth(['administrator', 'head_teacher']);
        requireMethod('POST');
        $studentId = (int) ($_POST['studentId'] ?? 0);
        if (!$studentId || !isset($_FILES['document'])) {
            jsonResponse(['error' => 'Student and document are required'], 422);
        }
        $file = $_FILES['document'];
        if ($file['error'] !== UPLOAD_ERR_OK || $file['size'] > 5 * 1024 * 1024) {
            jsonResponse(['error' => 'Document upload failed or exceeds 5 MB'], 422);
        }
        $allowed = ['application/pdf', 'image/jpeg', 'image/png'];
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!in_array($mime, $allowed, true)) {
            jsonResponse(['error' => 'Only PDF, JPG, and PNG documents are allowed'], 422);
        }
        $extension = $mime === 'application/pdf' ? 'pdf' : ($mime === 'image/png' ? 'png' : 'jpg');
        $directory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'students';
        if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) {
            jsonResponse(['error' => 'Upload directory is unavailable'], 500);
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $extension;
        $target = $directory . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($file['tmp_name'], $target)) {
            jsonResponse(['error' => 'Could not store document'], 500);
        }
        $url = '/SMIRS/uploads/students/' . $filename;
        $statement = db()->prepare('UPDATE students SET document_url = ? WHERE id = ?');
        $statement->execute([$url, $studentId]);
        jsonResponse(['url' => $url]);
    }
    if ($action === 'attendance') {
        $user = requireAuth(['administrator', 'deputy_head_teacher']);
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['studentId', 'status']);
        if (!in_array($data['status'], ['Present', 'Late', 'Absent'], true)) {
            jsonResponse(['error' => 'Invalid attendance status'], 422);
        }
        $statement = db()->prepare('INSERT INTO attendance (student_id, attendance_date, status, recorded_by) VALUES (?, COALESCE(?, CURDATE()), ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), recorded_by = VALUES(recorded_by)');
        $statement->execute([(int) $data['studentId'], $data['date'] ?? null, $data['status'], $user['id']]);
        $update = db()->prepare('UPDATE students SET status = ? WHERE id = ?');
        $update->execute([$data['status'], (int) $data['studentId']]);
        jsonResponse(['ok' => true]);
    }

    if ($action === 'teachers') {
        requireAuth(['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies']);
        if ($method === 'GET') {
            $statement = db()->query('SELECT id, teacher_code AS code, name, subject, room, status FROM teachers ORDER BY name');
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        requireAuth(['administrator', 'head_teacher']);
        if ($method === 'POST') {
            $data = requestBody();
            validateRequired($data, ['name', 'subject', 'room']);
            $code = trim((string) ($data['code'] ?? ('T-' . random_int(100, 999))));
            $statement = db()->prepare('INSERT INTO teachers (teacher_code, name, subject, room, status) VALUES (?, ?, ?, ?, ?)');
            $statement->execute([$code, $data['name'], $data['subject'], $data['room'], $data['status'] ?? 'Available']);
            jsonResponse(['id' => (int) db()->lastInsertId(), 'code' => $code], 201);
        }
        if ($method === 'PUT') {
            $data = requestBody();
            validateRequired($data, ['id']);
            $statement = db()->prepare('UPDATE teachers SET name = COALESCE(?, name), subject = COALESCE(?, subject), room = COALESCE(?, room), status = COALESCE(?, status) WHERE id = ?');
            $statement->execute([$data['name'] ?? null, $data['subject'] ?? null, $data['room'] ?? null, $data['status'] ?? null, (int) $data['id']]);
            jsonResponse(['ok' => true]);
        }
        if ($method === 'DELETE') {
            $id = (int) ($_GET['id'] ?? 0);
            if (!$id) jsonResponse(['error' => 'Missing teacher id'], 422);
            $statement = db()->prepare('DELETE FROM teachers WHERE id = ?');
            $statement->execute([$id]);
            jsonResponse(['ok' => true]);
        }
    }

    if ($action === 'fees') {
        requireAuth(['administrator', 'bursar']);
        if ($method === 'GET') {
            $statement = db()->query("SELECT f.id, f.title, s.name AS student, f.amount, f.paid, f.status FROM fees f JOIN students s ON s.id = f.student_id ORDER BY f.created_at DESC");
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        requireAuth(['administrator', 'bursar']);
        if ($method === 'POST') {
            $data = requestBody();
            validateRequired($data, ['title', 'studentId', 'amount']);
            if ((float) $data['amount'] <= 0 || (float) ($data['paid'] ?? 0) < 0) {
                jsonResponse(['error' => 'Fee amount must be positive and paid amount cannot be negative'], 422);
            }
            $student = db()->prepare('SELECT id FROM students WHERE id = ?');
            $student->execute([(int) $data['studentId']]);
            if (!$student->fetchColumn()) {
                jsonResponse(['error' => 'Student not found'], 404);
            }
            if (!in_array($data['status'] ?? 'Pending', ['Collected', 'Partial', 'Pending'], true)) {
                jsonResponse(['error' => 'Invalid fee status'], 422);
            }
            $statement = db()->prepare('INSERT INTO fees (title, student_id, amount, paid, status) VALUES (?, ?, ?, ?, ?)');
            $statement->execute([$data['title'], (int) $data['studentId'], (float) $data['amount'], (float) ($data['paid'] ?? 0), $data['status'] ?? 'Pending']);
            jsonResponse(['id' => (int) db()->lastInsertId()], 201);
        }
        if ($method === 'PUT') {
            $data = requestBody();
            validateRequired($data, ['id']);
            $statement = db()->prepare("UPDATE fees SET paid = COALESCE(?, paid), status = COALESCE(?, status) WHERE id = ?");
            $statement->execute([isset($data['paid']) ? (float) $data['paid'] : null, $data['status'] ?? null, (int) $data['id']]);
            jsonResponse(['ok' => true]);
        }
    }

    if ($action === 'results') {
        requireAuth(['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies']);
        if ($method === 'GET') {
            $statement = db()->query('SELECT r.id, r.student_id AS studentId, s.name AS student, r.subject, r.score, r.grade, r.term FROM results r JOIN students s ON s.id = r.student_id ORDER BY r.subject');
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        requireAuth(['administrator', 'director_of_studies']);
        if ($method === 'POST') {
            $data = requestBody();
            validateRequired($data, ['studentId', 'subject', 'score']);
            $student = db()->prepare('SELECT id FROM students WHERE id = ?');
            $student->execute([(int) $data['studentId']]);
            if (!$student->fetchColumn()) {
                jsonResponse(['error' => 'Student not found'], 404);
            }
            $score = max(0, min(100, (float) $data['score']));
            $grade = $score >= 90 ? 'A' : ($score >= 80 ? 'B+' : ($score >= 70 ? 'B' : 'C'));
            $statement = db()->prepare('INSERT INTO results (student_id, subject, score, grade, term) VALUES (?, ?, ?, ?, ?)');
            $statement->execute([(int) $data['studentId'], $data['subject'], $score, $grade, $data['term'] ?? 'Current Term']);
            jsonResponse(['id' => (int) db()->lastInsertId(), 'grade' => $grade], 201);
        }
        if ($method === 'PUT') {
            $data = requestBody();
            validateRequired($data, ['id', 'score']);
            $score = max(0, min(100, (float) $data['score']));
            $grade = $score >= 90 ? 'A' : ($score >= 80 ? 'B+' : ($score >= 70 ? 'B' : 'C'));
            $statement = db()->prepare('UPDATE results SET score = ?, grade = ? WHERE id = ?');
            $statement->execute([$score, $grade, (int) $data['id']]);
            jsonResponse(['ok' => true, 'grade' => $grade]);
        }
    }

    if ($action === 'announcements') {
        $user = requireAuth();
        if ($method === 'GET') {
            $statement = db()->query('SELECT id, message AS text, priority, created_at AS createdAt FROM announcements ORDER BY created_at DESC LIMIT 20');
            jsonResponse(['data' => $statement->fetchAll()]);
        }
        requireAuth(['administrator', 'head_teacher', 'deputy_head_teacher']);
        requireMethod('POST');
        $data = requestBody();
        validateRequired($data, ['text']);
        $statement = db()->prepare('INSERT INTO announcements (message, priority, created_by) VALUES (?, ?, ?)');
        $statement->execute([$data['text'], $data['priority'] ?? 'Medium', $user['id']]);
        jsonResponse(['id' => (int) db()->lastInsertId()], 201);
    }

    if ($action === 'report') {
        $user = requireAuth(['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member']);
        $students = (int) db()->query('SELECT COUNT(*) FROM students')->fetchColumn();
        $present = (int) db()->query("SELECT COUNT(*) FROM students WHERE status = 'Present'")->fetchColumn();
        $data = ['students' => $students, 'attendanceRate' => $students ? round(($present / $students) * 100, 1) : 0];
        if (in_array($user['role'], ['administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'board_member'], true)) {
            $data['averageScore'] = round((float) db()->query('SELECT COALESCE(AVG(score), 0) FROM results')->fetchColumn(), 1);
        }
        if (in_array($user['role'], ['administrator', 'bursar', 'board_member'], true)) {
            $data['feesCollected'] = (float) db()->query('SELECT COALESCE(SUM(paid), 0) FROM fees')->fetchColumn();
        }
        jsonResponse(['data' => $data]);
    }

    if ($action === 'export') {
        requireAuth(['administrator', 'bursar']);
        $rows = db()->query('SELECT student_code, name, class_name, guardian, status, balance FROM students ORDER BY name')->fetchAll();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="smirs-students.csv"');
        $output = fopen('php://output', 'w');
        fputcsv($output, ['Code', 'Name', 'Class', 'Guardian', 'Status', 'Balance']);
        foreach ($rows as $row) fputcsv($output, $row);
        fclose($output);
        exit;
    }

    jsonResponse(['error' => 'Unknown action'], 404);
} catch (Throwable $error) {
    error_log($error->getMessage());
    jsonResponse(['error' => 'Server error'], 500);
}
