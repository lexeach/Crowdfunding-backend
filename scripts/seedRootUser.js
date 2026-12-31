/**
 * Bootstrap the system's initial referral root user.
 * This is a non-login referral anchor. Its numeric userid is used for BOTH
 * referral and co-referral fields during the first public registration.
 */
require("dotenv").config();
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { pool } = require("../dbConnection/index");
const { createUserId } = require("../controllers/createRandomNum");

const ROOT_EMAIL = (process.env.ROOT_USER_EMAIL || "").trim().toLowerCase();
const ROOT_PASSWORD = process.env.ROOT_USER_PASSWORD || "";
const ROOT_NAME = (process.env.ROOT_USER_NAME || "AUTASIS ROOT USER").trim();

async function ensureRootUser() {
  if (!ROOT_EMAIL || !ROOT_PASSWORD) {
    throw new Error("ROOT_USER_EMAIL and ROOT_USER_PASSWORD must be configured in the Render environment.");
  }
  if (ROOT_PASSWORD.length < 8) {
    throw new Error("ROOT_USER_PASSWORD must be at least 8 characters long.");
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute(
      "SELECT userid, status, is_partner, block FROM user WHERE user_email = ? LIMIT 1 FOR UPDATE",
      [ROOT_EMAIL]
    );

    if (existing.length) {
      const root = existing[0];
      await conn.execute(
        "UPDATE user SET status = 1, is_partner = 1, block = 0 WHERE userid = ?",
        [root.userid]
      );
      await conn.commit();
      console.log(`[ROOT USER] Existing referral root verified. User ID: ${root.userid}`);
      console.log("[ROOT USER] Existing password preserved; environment password is applied only when the root account is first created.");
      return { created: false, userid: root.userid };
    }

    const userid = await createUserId();
    const passwordHash = await bcrypt.hash(ROOT_PASSWORD, 10);
    const paymentPassword = crypto.randomBytes(18).toString("hex");
    const now = Math.floor(Date.now() / 1000);

    // Legacy schemas may have an internal `id` without AUTO_INCREMENT.
    // Detect the actual schema and provide the next internal row id only when needed.
    const [idColumns] = await conn.execute(
      `SELECT EXTRA FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user' AND COLUMN_NAME = 'id' LIMIT 1`
    );
    if (!idColumns.length) throw new Error("user.id column was not found; cannot safely create root user.");
    const idAutoIncrement = String(idColumns[0].EXTRA || "").toLowerCase().includes("auto_increment");

    const columns = [
      "userid", "user_password", "payment_password", "user_name", "user_email",
      "country_code", "mobile_no", "reffereral_code", "coreferrer_code",
      "registration_date", "status", "block", "attempt", "is_partner", "wallet_Address"
    ];
    const values = [userid, passwordHash, paymentPassword, ROOT_NAME, ROOT_EMAIL,
      "+91", "0000000000", "", "", now, 1, 0, 0, 1, "0x..."];

    if (!idAutoIncrement) {
      const [[row]] = await conn.execute("SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM user");
      columns.unshift("id");
      values.unshift(row.nextId);
    }

    const placeholders = columns.map(() => "?").join(", ");
    await conn.execute(
      `INSERT INTO user (${columns.map(c => `\`${c}\``).join(", ")}) VALUES (${placeholders})`,
      values
    );

    await conn.commit();
    console.log(`[ROOT USER] Created initial referral root. User ID: ${userid}`);
    console.log(`[ROOT USER] Email: ${ROOT_EMAIL}`);
    console.log(`[ROOT USER] Configured password saved as bcrypt hash.`);
    console.log(`[ROOT USER] Use ${userid} for both Referral ID and Co-Referral ID for first public registration.`);
    return { created: true, userid };
  } catch (error) {
    try { await conn.rollback(); } catch (_) {}
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = { ensureRootUser };

if (require.main === module) {
  ensureRootUser()
    .catch(error => { console.error("[ROOT USER] Bootstrap failed:", error); process.exitCode = 1; })
    .finally(async () => { try { await pool.end(); } catch (_) {} });
}
