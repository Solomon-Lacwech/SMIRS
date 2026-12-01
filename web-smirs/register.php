<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';
start_app_session();

try {
    if ((int) db()->query('SELECT COUNT(*) FROM users')->fetchColumn() === 0) {
        header('Location: install.php');
        exit;
    }
} catch (Throwable $exception) {
    header('Location: install.php');
    exit;
}

if (current_user()) {
    header('Location: index.php');
    exit;
}
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#16273F">
    <title>Register — SMIRS</title>
    <link rel="stylesheet" href="assets/css/app.css">
</head>
<body class="auth-body">
<main class="auth-card">
    <a class="brand" href="index.php"><span class="brand-mark">S</span><span>SMIRS<small>School intelligence</small></span></a>
    <p class="eyebrow">REQUEST AN ACCOUNT</p>
    <h1>Join your school.</h1>
    <p class="muted">Choose your school role and create your own sign-in. For security, the school administrator must approve your account before you can access the system.</p>
    <form id="registration-form" class="auth-form">
        <label>Full name<input name="full_name" autocomplete="name" required maxlength="160"></label>
        <label>Username<input name="username" autocomplete="username" required minlength="3" maxlength="60" pattern="[A-Za-z0-9_.\-]+" aria-describedby="username-help"><span id="username-help" class="field-hint">3–60 letters, numbers, dots, dashes, or underscores.</span></label>
        <label>Your school role<select name="role" required>
            <option value="">Select your role</option>
            <option value="head_teacher">Head Teacher</option>
            <option value="deputy_head_teacher">Deputy Head Teacher</option>
            <option value="director_of_studies">Director of Studies</option>
            <option value="bursar">Bursar</option>
            <option value="board_member">Board Member</option>
        </select></label>
        <label>Password <span class="field-hint">At least 12 characters.</span><span class="password-field"><input type="password" name="password" autocomplete="new-password" minlength="12" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label>
        <label>Confirm password<span class="password-field"><input type="password" name="confirm_password" autocomplete="new-password" minlength="12" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label>
        <button id="register-submit" class="button button-primary button-wide" type="submit">Request account approval <span aria-hidden="true">→</span></button>
        <p id="registration-message" class="flash-error" role="status" hidden></p>
        <p id="registration-signin" class="auth-foot" hidden><a href="index.php">Sign in to your approved account</a></p>
    </form>
    <div class="login-help"><span class="help-icon">i</span><span>Administrator accounts are created by the school administrator. Your selected role stays pending until the administrator activates your account.</span></div>
    <p class="auth-foot"><a href="index.php">Already have an account? Sign in</a></p>
</main>
<script src="assets/js/register.js" defer></script>
<script src="assets/js/password-toggle.js" defer></script>
</body>
</html>
