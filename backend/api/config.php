<?php

declare(strict_types=1);

function db(): PDO
{
    static $pdo;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('SMIRS_DB_HOST') ?: '127.0.0.1';
    $name = getenv('SMIRS_DB_NAME') ?: 'smirs';
    $user = getenv('SMIRS_DB_USER') ?: 'root';
    $password = getenv('SMIRS_DB_PASSWORD') ?: '';

    $pdo = new PDO("mysql:host={$host};dbname={$name};charset=utf8mb4", $user, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function jsonResponse(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function requestBody(): array
{
    $raw = file_get_contents('php://input') ?: '';
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function requireMethod(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        jsonResponse(['error' => 'Method not allowed'], 405);
    }
}

function bearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$header && function_exists('getallheaders')) {
        $headers = getallheaders();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+(.+)/i', $header, $matches)) {
        return trim($matches[1]);
    }
    return null;
}

function currentUser(): ?array
{
    $token = bearerToken();
    if (!$token) {
        return null;
    }

    $statement = db()->prepare('SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_active = 1 LIMIT 1');
    $statement->execute([hash('sha256', $token)]);
    return $statement->fetch() ?: null;
}

function requireAuth(array $roles = []): array
{
    $user = currentUser();
    if (!$user) {
        jsonResponse(['error' => 'Authentication required'], 401);
    }
    if ($roles && !in_array($user['role'], $roles, true)) {
        jsonResponse(['error' => 'Insufficient permissions'], 403);
    }
    return $user;
}

function validateRequired(array $data, array $fields): void
{
    foreach ($fields as $field) {
        if (!isset($data[$field]) || trim((string) $data[$field]) === '') {
            jsonResponse(['error' => "Missing field: {$field}"], 422);
        }
    }
}
