const { pool } = require('../dbConnection/index');

/**
 * Idempotent compatibility migration for the deployed legacy MySQL database.
 * It only adds missing structures and inserts a baseline settings row when none exists.
 * It does not overwrite existing business settings or user data.
 */
async function ensureDatabaseConfiguration() {
  const connection = await pool.getConnection();
  try {
    const [settingsTable] = await connection.execute(
      "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='system_settings'"
    );
    if (!Number(settingsTable[0].n)) {
      throw new Error('Required table system_settings is missing. Restore the base schema before starting the API.');
    }

    const columns = [
      ['deadline_timestamp', "ALTER TABLE system_settings ADD COLUMN deadline_timestamp BIGINT NOT NULL DEFAULT 86400"],
      ['registration_payment_mode', "ALTER TABLE system_settings ADD COLUMN registration_payment_mode VARCHAR(20) NOT NULL DEFAULT 'gateway'"],
      ['registration_bank_details', "ALTER TABLE system_settings ADD COLUMN registration_bank_details LONGTEXT NULL"]
    ];
    for (const [column, ddl] of columns) {
      const [found] = await connection.execute(
        "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='system_settings' AND COLUMN_NAME=?",
        [column]
      );
      if (!Number(found[0].n)) await connection.query(ddl);
    }

    // is_notTurbo_per is NOT NULL without a default in the supplied SQL dump.
    const [hasSettings] = await connection.execute('SELECT COUNT(*) AS n FROM system_settings');
    if (!Number(hasSettings[0].n)) {
      await connection.execute(`
        INSERT INTO system_settings
          (id, tax_rate, registration_fees, partner_referral_required, partner_fee,
           is_top_approving, total_users, total_qualified_users, company_revenue,
           tax_liability, system_reserve, total_distributed, min_withdrawal,
           SPONSOR_REWARD_PERCENT, COREFFERAL_REWARD_PERCENT, is_notTurbo_per,
           passed_perc, registration_payment_mode, deadline_timestamp)
        VALUES (1, 0, 0, 3, 2000, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 'gateway', 86400)
      `);
      console.warn('[DB CONFIG] Created baseline system_settings row. Review business fee values in Admin Settings.');
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS company_bank (
        id INT NOT NULL AUTO_INCREMENT,
        bank_name VARCHAR(30) NOT NULL,
        ifsc VARCHAR(20) NOT NULL,
        acc_no VARCHAR(20) NOT NULL,
        acc_holder VARCHAR(50) NOT NULL,
        pan_no VARCHAR(20) NOT NULL,
        status ENUM('0','1','2') NOT NULL DEFAULT '0',
        created_at DATETIME NULL,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Manual registration payments must be present in the runtime schema, not only in a one-off SQL file.
    // Match the legacy user.userid collation so lookups and joins behave consistently.
    await connection.query(`
      CREATE TABLE IF NOT EXISTS registration_payment_requests (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        request_id VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        userid VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        depositor_name VARCHAR(180) NOT NULL,
        transaction_reference VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    // Repair legacy/manual table definitions: id must auto-increment or each insert may reuse 0.
    const [requestIdColumn] = await connection.execute(
      "SELECT COLUMN_TYPE, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='registration_payment_requests' AND COLUMN_NAME='id' LIMIT 1"
    );
    if (!requestIdColumn.length) throw new Error('registration_payment_requests.id is missing. Restore the table schema before starting the API.');
    if (!String(requestIdColumn[0].EXTRA || '').toLowerCase().includes('auto_increment')) {
      await connection.query('ALTER TABLE registration_payment_requests MODIFY id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT');
      console.log('[DB CONFIG] Repaired registration_payment_requests.id to AUTO_INCREMENT.');
    }

    // Repair tables created earlier with the database's default (often general_ci) collation.
    await connection.query(`ALTER TABLE registration_payment_requests
      MODIFY userid VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      MODIFY request_id VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      MODIFY transaction_reference VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL`);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS withdrawal_request (
        id INT NOT NULL AUTO_INCREMENT,
        userid VARCHAR(100) NOT NULL,
        bank_account VARCHAR(100) NOT NULL,
        pancard VARCHAR(30) DEFAULT NULL,
        transaction_id VARCHAR(100) NOT NULL,
        transaction_reference VARCHAR(180) DEFAULT NULL,
        transaction_mode VARCHAR(80) DEFAULT NULL,
        amount DECIMAL(30,18) NOT NULL DEFAULT 0,
        amount_dollar DECIMAL(18,8) NOT NULL DEFAULT 0,
        status ENUM('0','1','2') NOT NULL DEFAULT '0',
        comment VARCHAR(1000) DEFAULT NULL,
        agent_name VARCHAR(100) DEFAULT NULL,
        date_time INT NOT NULL,
        agent_time INT DEFAULT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uq_withdrawal_transaction_id (transaction_id),
        KEY idx_withdrawal_user (userid),
        KEY idx_withdrawal_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Ensure the registration-payment page is registered for Admin Assignment.
    // Main Admin sees it automatically; Team accounts can be granted access from Admin Assignment.
    const [fileRoutesTable] = await connection.execute(
      "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='file_routes'"
    );
    if (Number(fileRoutesTable[0].n)) {
      await connection.execute(
        "INSERT INTO file_routes (routes_name, routes_path) SELECT 'Registration Payments', 'RegistrationPayments' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM file_routes WHERE routes_path='RegistrationPayments')"
      );
    } else {
      console.warn('[DB CONFIG] file_routes table is missing; Registration Payments cannot be assigned to Team accounts yet.');
    }

    console.log('[DB CONFIG] Required settings, company_bank, registration payment requests, withdrawal_request and admin route verified.');
  } finally {
    connection.release();
  }
}

module.exports = { ensureDatabaseConfiguration };
