<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';
start_app_session();
$setupRequired = false;
try {
    $setupRequired = (int) db()->query('SELECT COUNT(*) FROM users')->fetchColumn() === 0;
} catch (Throwable $exception) {
    $setupRequired = true;
}
if ($setupRequired) {
    header('Location: install.php');
    exit;
}
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#16273F">
    <title>SMIRS — School Intelligence</title>
    <link rel="stylesheet" href="assets/css/app.css">
</head>
<body>
<div id="app" class="app-shell" hidden>
    <header class="site-header">
        <a class="brand" href="index.php"><span class="brand-mark">S</span><span>SMIRS<small>School reporting</small></span></a>
        <nav id="navigation" class="navigation" aria-label="School website"></nav>
        <div class="sidebar-bottom"><span class="connection-dot"></span><span>Database connected</span></div>
    </header>
    <div class="main-wrap">
        <header class="topbar">
            <div class="breadcrumb"><a href="index.php?page=dashboard">Home</a><span class="crumb-sep">/</span><strong id="breadcrumb-current">Overview</strong></div>
            <div class="topbar-right">
                <button class="period-chip" id="period-chip" type="button"><span class="period-dot"></span><span id="term-label">Loading term</span><span>⌄</span></button>
                <a class="icon-button top-alert-button" href="index.php?page=alerts" aria-label="View alerts">♧<span class="notification-dot" id="notification-dot" hidden></span></a>
                <div class="top-divider"></div>
                <button class="user-menu" id="user-menu" type="button"><span class="user-avatar" id="user-avatar">U</span><span class="user-details"><strong id="user-name">User</strong><small id="user-role">Role</small></span><span class="switch-chevron">⌄</span></button>
                <button class="button button-small button-quiet" id="logout-button" type="button">Sign out</button>
            </div>
        </header>
        <main id="main-content" class="content"><div class="loading-state">Loading your school overview…</div></main>
        <footer class="app-footer"><span>© <span id="footer-year"></span> SMIRS · School Management Information & Reporting System</span><span>Built for better decisions.</span></footer>
    </div>
</div>
<main id="login-view" class="auth-body" hidden>
    <div class="auth-card">
        <a class="brand" href="#"><span class="brand-mark">S</span><span>SMIRS<small>School intelligence</small></span></a>
        <p class="eyebrow">YOUR SCHOOL, AT A GLANCE</p>
        <h1>Good decisions start here.</h1>
        <p class="muted">Sign in to see the numbers that move your school forward.</p>
        <form id="login-form" class="auth-form">
            <label>Username<input name="username" autocomplete="username" required autofocus></label>
            <label>Password<span class="password-field"><input type="password" name="password" autocomplete="current-password" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label>
            <button class="button button-primary button-wide" type="submit">Sign in to SMIRS <span aria-hidden="true">→</span></button>
            <p id="login-error" class="flash-error" hidden></p>
        </form>
        <a class="button button-secondary button-wide register-link" href="register.php">Create an account</a>
        <div class="login-help"><span class="help-icon">i</span><span>Choose your school role when registering. Your account must be approved by the school administrator before you can sign in.</span></div>
        <p class="auth-foot">School Management Information and Reporting System</p>
    </div>
</main>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<div id="modal-root"></div>
<script src="assets/js/chart.umd.min.js" defer></script>
<script src="assets/js/app.js" defer></script>
<script src="assets/js/password-toggle.js" defer></script>
</body>
</html>
