<?php

declare(strict_types=1);

require __DIR__ . '/config.php';

$tasks = db()->query("SELECT id, task_key FROM scheduled_tasks WHERE status = 'pending' AND run_at <= NOW() ORDER BY run_at")->fetchAll();
foreach ($tasks as $task) {
    try {
        if ($task['task_key'] === 'attendance-reminder') {
            db()->exec("INSERT INTO notifications (user_id, title, body) SELECT id, 'Attendance reminder', 'Please complete today\'s attendance register.' FROM users WHERE role IN ('administrator', 'head_teacher', 'deputy_head_teacher') AND is_active = 1");
        }
        $statement = db()->prepare("UPDATE scheduled_tasks SET status = 'completed' WHERE id = ?");
        $statement->execute([$task['id']]);
    } catch (Throwable $error) {
        $statement = db()->prepare("UPDATE scheduled_tasks SET status = 'failed' WHERE id = ?");
        $statement->execute([$task['id']]);
        error_log($error->getMessage());
    }
}

echo "Processed " . count($tasks) . " scheduled tasks.\n";
