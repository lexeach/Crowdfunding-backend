const express = require('express');
const http = require('http');
const bodyParser = require('body-parser');
const cors = require('cors');
const app = express();
let server;
require('dotenv').config();

// DB pool is shared by API routes and the automatic Main Admin bootstrap.
const { pool } = require('./dbConnection/index');
const { ensureMainAdmin } = require('./scripts/seedMainAdmin');
const { ensureRootUser } = require('./scripts/seedRootUser');
const { ensureDatabaseConfiguration } = require('./scripts/ensureDatabaseConfiguration');

app.use(express.json());
app.use(express.static('public'));
app.use('/api', express.static(__dirname + '/templates'));
app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.json());

const allowedOrigins = (process.env.FRONTEND_URL || "").split(",").map(value => value.trim()).filter(Boolean);
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    credentials: true,
    exposedHeaders: ["x-auth-token"]
}));

app.get("/health", (req, res) => res.status(200).json({ status: "ok" }));

// API routes
app.use('/api/user', require('./routes/users'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/razorePay'));
app.use('/api/website', require('./routes/website'));

// Error handling middleware
app.use((err, req, res, next) => {
    err.statusCode = err.statusCode || 500;
    err.message = err.message || "Internal Server Error";
    res.status(err.statusCode).json({ message: err.message });
});

const port = Number(process.env.PORT || process.env.SECURE_PORT || 5000);
server = http.createServer(app);

async function startServer() {
    // Fail deployment startup if the configured database is unavailable.
    const dbConnection = await pool.getConnection();
    dbConnection.release();
    console.log('Connected to MySQL (startup check).');

    // Verify and initialize required database structures before serving requests.
    await ensureDatabaseConfiguration();

    // Automatically create/activate the Main Admin before accepting traffic.
    await ensureMainAdmin();

    // Create/verify the referral root before public registration traffic is accepted.
    await ensureRootUser();

    server.listen(port, "0.0.0.0", () => {
        console.log(`API server listening on port ${port}`);
    });
}

startServer().catch(async (error) => {
    console.error('Application startup failed:', error);
    try { await pool.end(); } catch (_) {}
    process.exit(1);
});
