-- Manual registration payment integrity migration. BACK UP DATABASE FIRST.
-- Existing request rows and their IDs are preserved; this only repairs the id generator.
SET @id_extra = (
  SELECT EXTRA FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'registration_payment_requests'
    AND COLUMN_NAME = 'id'
  LIMIT 1
);
SET @ddl = IF(
  @id_extra IS NULL,
  'SELECT 1',
  IF(LOCATE('auto_increment', LOWER(@id_extra)) = 0,
     'ALTER TABLE registration_payment_requests MODIFY id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT',
     'SELECT 1')
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
