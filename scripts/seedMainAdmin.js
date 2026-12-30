/**
 * Main Admin bootstrap used by both startup and optional manual seed command.
 *
 * Required for automatic bootstrap:
 *   MAIN_ADMIN_NAME, MAIN_ADMIN_EMAIL, MAIN_ADMIN_PASSWORD
 *
 * Application active status is the string/numeric value '1', not boolean true.
 */
require("dotenv").config();

const bcrypt = require("bcrypt");
const { pool } = require("../dbConnection/index");
const { createAdminId } = require("../controllers/createRandomNum");

function getAdminSeedConfig() {
  const name = (process.env.MAIN_ADMIN_NAME || "").trim();
  const email = (process.env.MAIN_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.MAIN_ADMIN_PASSWORD || "";

  const configured = [name, email, password].filter(Boolean).length;
  if (configured === 0) return null;
  if (configured !== 3) {
    throw new Error("Set all three variables: MAIN_ADMIN_NAME, MAIN_ADMIN_EMAIL, MAIN_ADMIN_PASSWORD.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("MAIN_ADMIN_EMAIL is not a valid email address.");
  }
  if (
    password.length < 8 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)
  ) {
    throw new Error("MAIN_ADMIN_PASSWORD must be at least 8 characters and include uppercase, lowercase, number, and special character.");
  }
  return { name, email, password };
}

// The login/admin ID is a separate random numeric value stored in admin_register.admin_id.
// routes_admin.id is only an internal mapping-row primary key and must auto-increment.
async function ensureRoutesAdminIdAutoIncrement(connection) {
  const [columns] = await connection.execute(
    `SELECT EXTRA FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'routes_admin' AND COLUMN_NAME = 'id'
     LIMIT 1`
  );
  if (columns.length === 0) {
    throw new Error("routes_admin.id column was not found; refusing to modify the table automatically.");
  }

  const extra = String(columns[0].EXTRA || '').toLowerCase();
  if (!extra.includes('auto_increment')) {
    // Matches the existing live schema: INT(11) NOT NULL PRIMARY KEY.
    // ALTER preserves existing mapping rows and only changes how new internal IDs are generated.
    await connection.execute(
      "ALTER TABLE routes_admin MODIFY COLUMN id INT(11) NOT NULL AUTO_INCREMENT"
    );
    console.log("[DB MIGRATION] routes_admin.id configured as AUTO_INCREMENT; existing rows preserved.");
  } else {
    console.log("[DB MIGRATION] routes_admin.id already uses AUTO_INCREMENT.");
  }
}

async function grantAllRoutes(connection, adminId) {
  const [routes] = await connection.execute("SELECT id FROM file_routes");
  let added = 0;

  for (const route of routes) {
    const [existing] = await connection.execute(
      "SELECT 1 FROM routes_admin WHERE routes_id = ? AND admin_id = ? LIMIT 1",
      [route.id, adminId]
    );
    if (existing.length === 0) {
      await connection.execute(
        "INSERT INTO routes_admin (routes_id, admin_id) VALUES (?, ?)",
        [route.id, adminId]
      );
      added += 1;
    }
  }
  return { total: routes.length, added };
}

async function ensureMainAdmin() {
  const config = getAdminSeedConfig();
  if (!config) {
    console.warn("[MAIN ADMIN] Auto-bootstrap skipped: MAIN_ADMIN_NAME, MAIN_ADMIN_EMAIL and MAIN_ADMIN_PASSWORD are not configured.");
    return { skipped: true };
  }

  const connection = await pool.getConnection();
  try {
    // DDL runs before the data transaction because MySQL ALTER TABLE implicitly commits.
    await ensureRoutesAdminIdAutoIncrement(connection);
    await connection.beginTransaction();

    const [existing] = await connection.execute(
      "SELECT admin_id, admin_role FROM admin_register WHERE admin_email = ? LIMIT 1 FOR UPDATE",
      [config.email]
    );

    let adminId;
    let created = false;

    if (existing.length > 0) {
      if (existing[0].admin_role !== "Admin") {
        throw new Error("MAIN_ADMIN_EMAIL already belongs to a non-Main-Admin account. Choose a different email.");
      }

      adminId = existing[0].admin_id;

      // Keep the Main Admin active on every deployment/startup.
      // Do not reset block/attempt on every restart; login lockouts must remain effective.
      await connection.execute(
        "UPDATE admin_register SET status = '1' WHERE admin_id = ?",
        [adminId]
      );
    } else {
      const passwordHash = await bcrypt.hash(config.password, 10);
      adminId = await createAdminId();

      await connection.execute(
        `INSERT INTO admin_register
          (admin_id, admin_name, admin_email, admin_password, admin_role, status, block, attempt, created_at)
         VALUES (?, ?, ?, ?, 'Admin', '1', 0, 0, NOW())`,
        [adminId, config.name, config.email, passwordHash]
      );
      created = true;
    }

    const permissions = await grantAllRoutes(connection, adminId);
    await connection.commit();

    console.log(created
      ? "[MAIN ADMIN] Account created automatically."
      : "[MAIN ADMIN] Existing account verified and activated.");
    console.log(`[MAIN ADMIN] Admin ID: ${adminId}`);
    console.log(`[MAIN ADMIN] Email: ${config.email}`);
    console.log("[MAIN ADMIN] Role: Admin | status: '1' (active)");
    console.log(`[MAIN ADMIN] Available routes: ${permissions.total}; newly assigned: ${permissions.added}`);
    console.log(created
      ? "[MAIN ADMIN] Password stored as bcrypt hash."
      : "[MAIN ADMIN] Existing password preserved; no password reset performed.");

    return { created, adminId, email: config.email, permissions };
  } catch (error) {
    try { await connection.rollback(); } catch (_) {}
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { ensureMainAdmin, getAdminSeedConfig };

// Also support `npm run seed:admin` if an operator has a shell in another environment.
if (require.main === module) {
  ensureMainAdmin()
    .catch((error) => {
      console.error("[MAIN ADMIN] Bootstrap failed:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      try { await pool.end(); } catch (_) {}
    });
}
