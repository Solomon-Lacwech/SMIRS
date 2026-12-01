<?php

declare(strict_types=1);

$host = getenv('SMIRS_DB_HOST') ?: '127.0.0.1';
$db = getenv('SMIRS_DB_NAME') ?: 'smirs';
$user = getenv('SMIRS_DB_USER') ?: 'root';
$password = getenv('SMIRS_DB_PASSWORD') ?: '';

$pdo = new PDO("mysql:host={$host};dbname={$db};charset=utf8mb4", $user, $password, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

$name = trim(getenv('SMIRS_ADMIN_NAME') ?: 'School Administrator');
$email = strtolower(trim(getenv('SMIRS_ADMIN_EMAIL') ?: ''));
$adminPassword = getenv('SMIRS_ADMIN_PASSWORD') ?: '';

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($adminPassword) < 12) {
    fwrite(STDERR, "Set SMIRS_ADMIN_EMAIL and SMIRS_ADMIN_PASSWORD (at least 12 characters) before running this setup script.\n");
    exit(1);
}

$statement = $pdo->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), is_active = 1');
$statement->execute([$name, $email, password_hash($adminPassword, PASSWORD_DEFAULT), 'administrator']);

echo "Administrator account provisioned for {$email}.\n";
