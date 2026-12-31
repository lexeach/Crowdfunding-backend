-- Optional company bank details table (legacy AUTASIS schema compatible).
-- This migration intentionally inserts no bank account or PAN data.
CREATE TABLE IF NOT EXISTS `company_bank` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `bank_name` VARCHAR(30) NOT NULL,
  `ifsc` VARCHAR(20) NOT NULL,
  `acc_no` VARCHAR(20) NOT NULL,
  `acc_holder` VARCHAR(50) NOT NULL,
  `pan_no` VARCHAR(20) NOT NULL,
  `status` ENUM('0','1','2') NOT NULL DEFAULT '0',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
