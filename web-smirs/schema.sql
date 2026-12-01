CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(60) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    role ENUM('administrator','head_teacher','deputy_head_teacher','director_of_studies','bursar','board_member') NOT NULL,
    linked_id VARCHAR(100) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    must_change_password TINYINT(1) NOT NULL DEFAULT 0,
    last_login_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_users_active_role (is_active, role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS terms (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    academic_year VARCHAR(20) NOT NULL,
    term_name VARCHAR(40) NOT NULL,
    start_date DATE NULL,
    end_date DATE NULL,
    is_current TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_terms_year_name (academic_year, term_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS classes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    class_name VARCHAR(80) NOT NULL UNIQUE,
    school_level ENUM('nursery','primary','secondary') NOT NULL,
    stream VARCHAR(60) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS indicators (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    indicator_name VARCHAR(140) NOT NULL,
    domain ENUM('enrolment','attendance','academic','finance','staffing','discipline','inventory','combined') NOT NULL,
    unit VARCHAR(40) NOT NULL DEFAULT 'count',
    target_value DECIMAL(14,2) NULL,
    alert_condition ENUM('above','below','equal') NULL,
    alert_threshold DECIMAL(14,2) NULL,
    alert_severity ENUM('information','warning','critical') NOT NULL DEFAULT 'warning',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_indicators_name_domain (indicator_name, domain),
    INDEX idx_indicators_domain (domain, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS indicator_values (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    indicator_id BIGINT UNSIGNED NOT NULL,
    term_id BIGINT UNSIGNED NOT NULL,
    class_id BIGINT UNSIGNED NULL,
    class_key BIGINT UNSIGNED AS (IFNULL(class_id, 0)) STORED,
    value DECIMAL(14,2) NOT NULL,
    variance DECIMAL(14,2) NULL,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_indicator_period_class (indicator_id, term_id, class_key),
    CONSTRAINT fk_values_indicator FOREIGN KEY (indicator_id) REFERENCES indicators(id),
    CONSTRAINT fk_values_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_values_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_values_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_indicator_value_nonnegative CHECK (value >= 0),
    INDEX idx_values_term_indicator (term_id, indicator_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrolment_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    class_id BIGINT UNSIGNED NULL,
    male_count INT UNSIGNED NOT NULL DEFAULT 0,
    female_count INT UNSIGNED NOT NULL DEFAULT 0,
    new_admissions INT UNSIGNED NOT NULL DEFAULT 0,
    transfers_out INT UNSIGNED NOT NULL DEFAULT 0,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_enrolment_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_enrolment_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_enrolment_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_enrolment_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    class_id BIGINT UNSIGNED NULL,
    school_days INT UNSIGNED NOT NULL DEFAULT 0,
    attendance_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
    chronic_absentees INT UNSIGNED NOT NULL DEFAULT 0,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_attendance_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_attendance_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_attendance_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_attendance_rate_range CHECK (attendance_rate >= 0 AND attendance_rate <= 100),
    INDEX idx_attendance_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS academic_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    class_id BIGINT UNSIGNED NULL,
    class_mean DECIMAL(6,2) NOT NULL DEFAULT 0,
    pass_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
    best_subject VARCHAR(100) NULL,
    weakest_subject VARCHAR(100) NULL,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_academic_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_academic_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_academic_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_academic_class_mean_nonnegative CHECK (class_mean >= 0),
    CONSTRAINT chk_academic_pass_rate_range CHECK (pass_rate >= 0 AND pass_rate <= 100),
    INDEX idx_academic_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS financial_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    total_billed DECIMAL(14,2) NOT NULL DEFAULT 0,
    total_collected DECIMAL(14,2) NOT NULL DEFAULT 0,
    total_expenditure DECIMAL(14,2) NOT NULL DEFAULT 0,
    payroll_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    budget_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_financial_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_financial_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_financial_values_nonnegative CHECK (
        total_billed >= 0 AND total_collected >= 0 AND total_expenditure >= 0
        AND payroll_cost >= 0 AND budget_amount >= 0
    ),
    INDEX idx_financial_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staffing_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    teaching_staff INT UNSIGNED NOT NULL DEFAULT 0,
    support_staff INT UNSIGNED NOT NULL DEFAULT 0,
    weekly_teaching_hours DECIMAL(7,2) NOT NULL DEFAULT 0,
    learner_teacher_ratio DECIMAL(7,2) NOT NULL DEFAULT 0,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_staffing_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_staffing_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_staffing_values_nonnegative CHECK (weekly_teaching_hours >= 0 AND learner_teacher_ratio >= 0),
    INDEX idx_staffing_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS discipline_summaries (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    term_id BIGINT UNSIGNED NOT NULL,
    class_id BIGINT UNSIGNED NULL,
    incident_count INT UNSIGNED NOT NULL DEFAULT 0,
    suspensions INT UNSIGNED NOT NULL DEFAULT 0,
    counselling_sessions INT UNSIGNED NOT NULL DEFAULT 0,
    notes TEXT NULL,
    entered_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_discipline_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_discipline_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_discipline_user FOREIGN KEY (entered_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_discipline_term (term_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dashboards (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    dashboard_name VARCHAR(120) NOT NULL,
    role ENUM('administrator','head_teacher','deputy_head_teacher','director_of_studies','bursar','board_member') NOT NULL,
    is_default TINYINT(1) NOT NULL DEFAULT 1,
    UNIQUE KEY uq_dashboard_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dashboard_widgets (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    dashboard_id BIGINT UNSIGNED NOT NULL,
    indicator_id BIGINT UNSIGNED NULL,
    widget_type ENUM('number','line','bar','pie','table','gauge') NOT NULL DEFAULT 'number',
    title VARCHAR(140) NOT NULL,
    position SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    CONSTRAINT fk_widgets_dashboard FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE,
    CONSTRAINT fk_widgets_indicator FOREIGN KEY (indicator_id) REFERENCES indicators(id) ON DELETE SET NULL,
    INDEX idx_widgets_position (dashboard_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_definitions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    report_name VARCHAR(140) NOT NULL,
    domain ENUM('enrolment','attendance','academic','finance','staffing','discipline','inventory','combined') NOT NULL,
    description TEXT NULL,
    allowed_roles JSON NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    INDEX idx_report_domain_active (domain, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS generated_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    definition_id BIGINT UNSIGNED NULL,
    term_id BIGINT UNSIGNED NULL,
    generated_by BIGINT UNSIGNED NULL,
    report_name VARCHAR(140) NOT NULL,
    domain VARCHAR(40) NOT NULL,
    format ENUM('screen','csv') NOT NULL DEFAULT 'screen',
    generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_generated_definition FOREIGN KEY (definition_id) REFERENCES report_definitions(id) ON DELETE SET NULL,
    CONSTRAINT fk_generated_term FOREIGN KEY (term_id) REFERENCES terms(id) ON DELETE SET NULL,
    CONSTRAINT fk_generated_user FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_generated_date (generated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS scheduled_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    definition_id BIGINT UNSIGNED NOT NULL,
    frequency ENUM('daily','weekly','monthly','termly') NOT NULL,
    recipients TEXT NOT NULL,
    next_run_at DATETIME NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_by BIGINT UNSIGNED NULL,
    CONSTRAINT fk_scheduled_definition FOREIGN KEY (definition_id) REFERENCES report_definitions(id),
    CONSTRAINT fk_scheduled_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_scheduled_due (is_active, next_run_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS alerts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    indicator_id BIGINT UNSIGNED NOT NULL,
    term_id BIGINT UNSIGNED NOT NULL,
    severity ENUM('information','warning','critical') NOT NULL DEFAULT 'warning',
    message VARCHAR(500) NOT NULL,
    is_acknowledged TINYINT(1) NOT NULL DEFAULT 0,
    acknowledged_by BIGINT UNSIGNED NULL,
    acknowledged_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_alert_indicator_term (indicator_id, term_id),
    CONSTRAINT fk_alert_indicator FOREIGN KEY (indicator_id) REFERENCES indicators(id),
    CONSTRAINT fk_alert_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_alert_user FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_alert_active (is_acknowledged, severity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS data_sources (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    source_name VARCHAR(140) NOT NULL UNIQUE,
    domain ENUM('enrolment','attendance','academic','finance','staffing','discipline','inventory') NOT NULL,
    sync_frequency ENUM('hourly','daily','weekly','termly','manual') NOT NULL DEFAULT 'manual',
    last_sync_at DATETIME NULL,
    sync_status ENUM('healthy','delayed','failed') NOT NULL DEFAULT 'delayed',
    last_error TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS statutory_returns (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    return_name VARCHAR(160) NOT NULL,
    authority VARCHAR(140) NOT NULL,
    term_id BIGINT UNSIGNED NOT NULL,
    due_date DATE NOT NULL,
    submission_date DATE NULL,
    status ENUM('pending','prepared','submitted','acknowledged','late') NOT NULL DEFAULT 'pending',
    notes TEXT NULL,
    updated_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_returns_term FOREIGN KEY (term_id) REFERENCES terms(id),
    CONSTRAINT fk_returns_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_returns_due_status (due_date, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    action VARCHAR(40) NOT NULL,
    table_name VARCHAR(80) NOT NULL,
    record_id BIGINT UNSIGNED NULL,
    old_value JSON NULL,
    new_value JSON NULL,
    ip_address VARCHAR(45) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_user (user_id, created_at),
    INDEX idx_audit_record (table_name, record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
