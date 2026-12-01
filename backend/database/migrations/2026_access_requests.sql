USE smirs;

CREATE TABLE IF NOT EXISTS access_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  requested_role ENUM('administrator', 'head_teacher', 'deputy_head_teacher', 'director_of_studies', 'bursar', 'board_member') NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  resolved_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_access_requests_resolver FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_access_requests_queue (status, created_at)
) ENGINE=InnoDB;

ALTER TABLE access_requests MODIFY password_hash VARCHAR(255) NULL;
