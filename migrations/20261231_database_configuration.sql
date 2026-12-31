-- Idempotent schema additions for the supplied legacy MySQL database.
-- BACK UP THE DATABASE BEFORE RUNNING.
-- The backend also runs equivalent checks at startup.

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='system_settings' AND COLUMN_NAME='deadline_timestamp')=0,
 'ALTER TABLE system_settings ADD COLUMN deadline_timestamp BIGINT NOT NULL DEFAULT 86400','SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='system_settings' AND COLUMN_NAME='registration_payment_mode')=0,
 'ALTER TABLE system_settings ADD COLUMN registration_payment_mode VARCHAR(20) NOT NULL DEFAULT ''gateway''','SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='system_settings' AND COLUMN_NAME='registration_bank_details')=0,
 'ALTER TABLE system_settings ADD COLUMN registration_bank_details LONGTEXT NULL','SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS company_bank (
 id INT NOT NULL AUTO_INCREMENT, bank_name VARCHAR(30) NOT NULL, ifsc VARCHAR(20) NOT NULL,
 acc_no VARCHAR(20) NOT NULL, acc_holder VARCHAR(50) NOT NULL, pan_no VARCHAR(20) NOT NULL,
 status ENUM('0','1','2') NOT NULL DEFAULT '0', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS withdrawal_request (
 id INT NOT NULL AUTO_INCREMENT, userid VARCHAR(100) NOT NULL, bank_account VARCHAR(100) NOT NULL,
 pancard VARCHAR(30) DEFAULT NULL, transaction_id VARCHAR(100) NOT NULL,
 transaction_reference VARCHAR(180) DEFAULT NULL, transaction_mode VARCHAR(80) DEFAULT NULL,
 amount DECIMAL(30,18) NOT NULL DEFAULT 0, amount_dollar DECIMAL(18,8) NOT NULL DEFAULT 0,
 status ENUM('0','1','2') NOT NULL DEFAULT '0', comment VARCHAR(1000) DEFAULT NULL,
 agent_name VARCHAR(100) DEFAULT NULL, date_time INT NOT NULL, agent_time INT DEFAULT NULL,
 PRIMARY KEY(id), UNIQUE KEY uq_withdrawal_transaction_id(transaction_id),
 KEY idx_withdrawal_user(userid), KEY idx_withdrawal_status(status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert baseline only when settings table has no row. Existing values are preserved.
INSERT INTO system_settings
(id,tax_rate,registration_fees,partner_referral_required,partner_fee,is_top_approving,total_users,
 total_qualified_users,company_revenue,tax_liability,system_reserve,total_distributed,min_withdrawal,
 SPONSOR_REWARD_PERCENT,COREFFERAL_REWARD_PERCENT,is_notTurbo_per,passed_perc,
 registration_payment_mode,deadline_timestamp)
SELECT 1,0,0,3,2000,0,1,0,0,0,0,0,1,0,0,0,0,'gateway',86400
WHERE NOT EXISTS (SELECT 1 FROM system_settings);
