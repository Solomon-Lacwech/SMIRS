<?php
declare(strict_types=1);

function smirs_config_value(string $name, string $default): string
{
    $value = getenv($name);
    if ($value === false && isset($_SERVER[$name]) && is_string($_SERVER[$name])) {
        $value = $_SERVER[$name];
    }
    return $value === false ? $default : (string) $value;
}

define('DB_HOST', smirs_config_value('SMIRS_DB_HOST', '127.0.0.1'));
define('DB_PORT', smirs_config_value('SMIRS_DB_PORT', '3306'));
define('DB_NAME', smirs_config_value('SMIRS_DB_NAME', 'school_mis_reporting_db'));
define('DB_USER', smirs_config_value('SMIRS_DB_USER', 'root'));
define('DB_PASS', smirs_config_value('SMIRS_DB_PASS', ''));
define(
    'BOOTSTRAP_EXAMPLE_ACCOUNTS',
    in_array(strtolower(smirs_config_value('SMIRS_BOOTSTRAP_EXAMPLE_ACCOUNTS', '1')), ['1', 'true', 'yes', 'on'], true)
);

function db(bool $withoutDatabase = false): PDO
{
    static $connection;
    if (!$withoutDatabase && $connection instanceof PDO) {
        return $connection;
    }

    $pdo = smirs_connect(DB_USER, DB_PASS, $withoutDatabase);
    if ($withoutDatabase) {
        return $pdo;
    }

    $connection = $pdo;
    return $connection;
}

function db_setup(bool $withoutDatabase = false): PDO
{
    $user = smirs_config_value('SMIRS_DB_SETUP_USER', DB_USER);
    $password = smirs_config_value('SMIRS_DB_SETUP_PASS', DB_PASS);
    return smirs_connect($user, $password, $withoutDatabase);
}

function smirs_connect(string $user, string $password, bool $withoutDatabase): PDO
{
    $database = $withoutDatabase ? '' : ';dbname=' . DB_NAME;
    return new PDO(
        'mysql:host=' . DB_HOST . ';port=' . DB_PORT . $database . ';charset=utf8mb4',
        $user,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
}

function start_app_session(): void
{
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('X-Frame-Options: DENY');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        header('Strict-Transport-Security: max-age=31536000');
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_trans_sid', '0');
    session_set_cookie_params([
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
    ]);
    session_start();
    if (!isset($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}

function json_response(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function current_user(): ?array
{
    return $_SESSION['user'] ?? null;
}

function require_user(): array
{
    $user = current_user();
    if (!$user) {
        json_response(['error' => 'Please sign in to continue.'], 401);
    }
    return $user;
}

function require_role(array $allowed): array
{
    $user = require_user();
    if (!in_array($user['role'], $allowed, true)) {
        json_response(['error' => 'Your account does not have permission to do that.'], 403);
    }
    return $user;
}

function require_csrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $expected = $_SESSION['csrf_token'] ?? '';
    if (!is_string($token) || !is_string($expected) || $expected === '' || !hash_equals($expected, $token)) {
        json_response(['error' => 'Your session token expired. Refresh the page and try again.'], 419);
    }
}

function audit(PDO $pdo, ?int $userId, string $action, string $table, ?int $recordId, mixed $oldValue = null, mixed $newValue = null): void
{
    $statement = $pdo->prepare(
        'INSERT INTO audit_logs (user_id, action, table_name, record_id, old_value, new_value, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $statement->execute([
        $userId,
        $action,
        $table,
        $recordId,
        $oldValue === null ? null : json_encode($oldValue, JSON_UNESCAPED_SLASHES),
        $newValue === null ? null : json_encode($newValue, JSON_UNESCAPED_SLASHES),
        substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45) ?: null,
    ]);
}
