USE smirs;

CREATE TABLE IF NOT EXISTS legacy_user_archive (
  archived_id INT UNSIGNED PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL,
  is_active TINYINT(1) NOT NULL,
  created_at TIMESTAMP NOT NULL,
  archived_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO legacy_user_archive (archived_id, name, email, password_hash, role, is_active, created_at)
SELECT id, name, email, password_hash, role, is_active, created_at
FROM users
WHERE role NOT IN ('administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  email = VALUES(email),
  password_hash = VALUES(password_hash),
  role = VALUES(role),
  is_active = VALUES(is_active),
  created_at = VALUES(created_at);

DELETE FROM users
WHERE role NOT IN ('administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member');

ALTER TABLE users MODIFY role ENUM('administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member') NOT NULL DEFAULT 'head_teacher';
