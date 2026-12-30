-- Run once against the production MySQL database before deploying this version.
-- Take a database backup first. The information_schema checks make the ALTERs rerunnable.

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings' AND COLUMN_NAME = 'registration_payment_mode') = 0,
  'ALTER TABLE system_settings ADD COLUMN registration_payment_mode VARCHAR(20) NOT NULL DEFAULT ''gateway''',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_settings' AND COLUMN_NAME = 'registration_bank_details') = 0,
  'ALTER TABLE system_settings ADD COLUMN registration_bank_details LONGTEXT NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'transaction_history' AND COLUMN_NAME = 'payment_link_id') = 0,
  'ALTER TABLE transaction_history ADD COLUMN payment_link_id VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE transaction_history MODIFY COLUMN status VARCHAR(30) NULL DEFAULT 'pending';

CREATE TABLE IF NOT EXISTS registration_payment_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id VARCHAR(80) NOT NULL,
  userid VARCHAR(80) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  depositor_name VARCHAR(180) NOT NULL,
  transaction_reference VARCHAR(180) NOT NULL,
  payment_mode VARCHAR(40) NOT NULL,
  payment_date DATE NOT NULL,
  proof_path VARCHAR(500) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  comment TEXT NULL,
  reviewed_by VARCHAR(80) NULL,
  reviewed_at BIGINT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_registration_payment_request_id (request_id),
  UNIQUE KEY uq_registration_payment_reference (transaction_reference),
  KEY idx_registration_payment_user_status (userid, status),
  KEY idx_registration_payment_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Keep the registration request user key compatible with user.userid.
-- Existing request rows are preserved; only the column collation is normalized.
ALTER TABLE registration_payment_requests
  MODIFY COLUMN userid VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;


-- Register the new React Admin Panel page for role-based page assignment.
INSERT INTO file_routes (routes_name, routes_path)
SELECT 'Registration Payments', 'RegistrationPayments'
WHERE NOT EXISTS (
  SELECT 1 FROM file_routes WHERE routes_path = 'RegistrationPayments'
);
