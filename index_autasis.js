const express = require('express');
const http = require('http');
const https = require('https');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const app = express();
let server;
require('dotenv').config();
// DB IMPORT
require('./dbConnection/index');
// require('./controllers/scheduler');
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
// Render terminates HTTPS at its edge; the Node service listens on the assigned PORT.
const port = Number(process.env.PORT || process.env.SECURE_PORT || 5000);
server = http.createServer(app);
server.listen(port, "0.0.0.0", () => {
    console.log(`API server listening on port ${port}`);
});
