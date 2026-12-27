const levelController = require("./getLevel_income");
const { trx_id } = require("./createRandomNum");

/**
 * Activate a user's Level 1 inside the caller's already-open SQL transaction.
 * Used by both Razorpay confirmation and manual-payment approval.
 */
async function activateLevelOne(conn, userid, paymentId, time = Math.floor(Date.now() / 1000)) {
  const [[user]] = await conn.execute("SELECT * FROM user WHERE userid = ? LIMIT 1 FOR UPDATE", [userid]);
  if (!user) throw new Error("User not found");
  if (Number(user.block) !== 0) throw new Error("User account is blocked");

  const [[levelCheck]] = await conn.execute(
    `SELECT EXISTS(SELECT 1 FROM user_levels WHERE userid = ? AND level = 1 AND is_active = TRUE) AS level_exists`,
    [userid]
  );
  if (levelCheck.level_exists) throw new Error("Level already activated");

  const [[levelAmount]] = await conn.execute("SELECT amount FROM levels WHERE level = 1 LIMIT 1");
  if (!levelAmount || !Number.isFinite(Number(levelAmount.amount)) || Number(levelAmount.amount) <= 0) {
    throw new Error("Level 1 amount is not configured");
  }
  const amount = Number(levelAmount.amount);

  const [[referrer]] = await conn.execute("SELECT * FROM user WHERE userid = ? LIMIT 1", [user.reffereral_code]);
  const [[coreferrer]] = await conn.execute("SELECT * FROM user WHERE userid = ? LIMIT 1", [user.coreferrer_code]);
  if (!referrer || !coreferrer) throw new Error("Referral or co-referral account was not found");

  await conn.execute(
    `UPDATE system_settings SET company_revenue = company_revenue + ?, system_reserve = system_reserve + ? ORDER BY id DESC LIMIT 1`,
    [amount, amount]
  );
  await conn.execute("INSERT INTO user_levels (userid, level, is_active, upgrade_time) VALUES (?, 1, TRUE, ?)", [userid, time]);
  await conn.execute("INSERT INTO partner_levels (userid, level, is_active, upgrade_time) VALUES (?, 1, TRUE, ?)", [userid, time]);
  await conn.execute("UPDATE user SET status = 1 WHERE userid = ?", [userid]);

  if (Number(referrer.referred_users || 0) + 1 === 3 && Number(referrer.registration_date || 0) + 2592000 >= time) {
    const turboIncome = Number(referrer.turbo_income || 0);
    await conn.execute(
      `UPDATE user SET referred_users = referred_users + 1, referred_date = ?, is_turbo = TRUE, isWithdraw_beforeTurbo = TRUE, income = income + ?, turbo_income = 0, turbo_active_date = ?, sponser_income = sponser_income + ? WHERE userid = ?`,
      [time, turboIncome, time, turboIncome, referrer.userid]
    );
    await conn.execute("UPDATE system_settings SET total_distributed = total_distributed + ?, system_reserve = system_reserve - ?", [turboIncome, turboIncome]);
    const turboTx = await trx_id();
    await conn.execute(
      `INSERT INTO transaction_history (userid, transaction_id, transaction_type, amount, old_balance, current_balance, datetime) VALUES (?, ?, 'get_turbo_income', ?, ?, ?, ?)`,
      [referrer.userid, turboTx, turboIncome, Number(referrer.income || 0), Number(referrer.income || 0) + turboIncome, time]
    );
  } else {
    await conn.execute("UPDATE user SET referred_users = referred_users + 1, referred_date = ? WHERE userid = ?", [time, referrer.userid]);
  }
  await conn.execute("UPDATE user SET coreferred_users = coreferred_users + 1 WHERE userid = ?", [coreferrer.userid]);
  await conn.execute("UPDATE system_settings SET total_users = total_users + 1");

  for (let level = 1; level <= 10; level++) {
    await conn.execute("INSERT INTO height_levels (userid, pool_level, time) VALUES (?, ?, ?)", [userid, level, time]);
    await conn.execute("INSERT INTO partner_height_levels (userid, pool_level, time) VALUES (?, ?, ?)", [userid, level, time]);
  }
  await conn.execute(
    `INSERT INTO notification_history (userid, action, type, status, time) VALUES (?, ?, ?, ?, ?)`,
    [userid, "Congrats! You have activated your Level 1.", "activation_level", 0, time]
  );
  await levelController.processReferralBonuses(conn, userid, userid, 1, amount, 1, time, paymentId, true);
  await levelController.processCoreferralBonuses(conn, userid, userid, 1, amount, 1, time, paymentId, true);
  return { level: 1, amount };
}

module.exports = { activateLevelOne };
