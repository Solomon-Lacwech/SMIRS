USE smirs;

ALTER TABLE users MODIFY role VARCHAR(32) NOT NULL DEFAULT 'head_teacher';

UPDATE users
SET role = 'administrator'
WHERE role = 'admin';

UPDATE users
SET is_active = 0
WHERE role IN ('teacher', 'finance', 'parent');

DELETE sessions
FROM sessions
JOIN users ON users.id = sessions.user_id
WHERE users.is_active = 0;