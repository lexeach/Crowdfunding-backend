const router = require("express").Router();
const { pool } = require("../dbConnection/index");
require("dotenv").config();
const Razorpay = require("razorpay");
const verifyToken = require("../middleware/verifyToken");


// Initialize Razorpay with your API keys
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID, // Replace with your actual key
    key_secret: process.env.RAZORPAY_KEY_SECRET, // Replace with your actual secret
});

router.post("/create-payment-link", verifyToken, async (req, res) => {
    const { callback_url } = req.body;
    const { userid } = req.user;

    if (!userid) return res.status(400).json({ error: "Please login first" });
    if (!callback_url) return res.status(400).json({ status: false, message: "callback url is required." });

    try {
        const [[settings]] = await pool.execute("SELECT registration_payment_mode FROM system_settings ORDER BY id DESC LIMIT 1");
        if (!settings || settings.registration_payment_mode !== "gateway") return res.status(403).json({ status: false, message: "Razorpay payment is not currently enabled." });
        const [[level]] = await pool.execute("SELECT amount FROM levels WHERE level=1 LIMIT 1");
        const serverAmount = Number(level?.amount);
        if (!Number.isFinite(serverAmount) || serverAmount <= 0) return res.status(500).json({ status: false, message: "Level 1 fee is not configured." });
        const time = Math.floor(Date.now() / 1000);
        const paymentLink = await razorpay.paymentLink.create({
            amount: Math.round(serverAmount * 100), // Server-controlled Level 1 fee in paise
            currency: "INR",
            description: "Payment for services",
            reminder_enable: true,
            callback_url: callback_url, // Your success callback URL
            callback_method: "get",
            notes: {}, // Additional metadata if needed
        });
        // console.log(paymentLink, 'paymentLink');

        // Record transaction
        await pool.execute(
            `INSERT INTO transaction_history
             (userid, transaction_id, payment_link_id, transaction_type, amount, old_balance, current_balance, datetime, status, upgrade_level)
             VALUES (?, ?, ?, 'registration', ?, 0, 0, ?, 'pending', 1)`,
            [userid, paymentLink.short_url, paymentLink.id, serverAmount, time]
        );

        res.status(200).json({
            status: true,
            payment_link_id: paymentLink.id,
            short_url: paymentLink.short_url,
            long_url: paymentLink.long_url,
        });
    } catch (err) {
        console.error("Razorpay error:", err);
        res.status(500).json({ status: false, error: err.error?.description || "Failed to create payment link" });
    }
});


module.exports = router;
