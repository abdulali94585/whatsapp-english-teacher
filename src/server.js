'use strict';
require('./config/env'); // validates env vars on startup

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const config = require('./config/env');
const webhookRouter = require('./routes/webhook');
const { startReminderScheduler } = require('./services/reminder');

const app = express();

// ── Security ──────────────────────────────────────────────────────────────────
app.use(helmet());

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests.',
});
app.use(limiter);

// ── Body parsing ──────────────────────────────────────────────────────────────
// Use raw body for Stripe webhook, JSON for everything else
app.use((req, res, next) => {
  if (req.path === '/webhook/payment/stripe') {
    // Stripe requires raw body for signature verification
    express.raw({ type: 'application/json' })(req, res, next);
  } else {
    express.json()(req, res, next);
  }
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/webhook', webhookRouter);
app.use('/', webhookRouter); // Fallback for serverless root calls

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    env: config.nodeEnv,
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[Server] Error:', err.stack || err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Database connection ───────────────────────────────────────────────────────
let isConnected = false;

async function connectToDB() {
  if (isConnected) return;
  try {
    await mongoose.connect(config.mongodb.uri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    console.log('[DB] Connected to MongoDB ✓');
    // Only start cron-based reminders in a traditional persistent server.
    // In serverless (Netlify), there is no persistent process, so cron is a no-op.
    if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SCHEDULER === 'true') {
      startReminderScheduler();
    }
  } catch (err) {
    console.error('[DB] Failed to connect to MongoDB:', err.message);
    throw err;
  }
}

// ── Startup ───────────────────────────────────────────────────────────────────
// Only start the server if this file is run directly (not as a module/function)
if (require.main === module) {
  connectToDB()
    .then(() => {
      app.listen(config.port, () => {
        console.log(`\n🚀 WhatsApp English Trainer running on port ${config.port}`);
        console.log(`   Webhook URL: http://localhost:${config.port}/webhook`);
        console.log(`   Health:      http://localhost:${config.port}/health`);
        console.log(`   Environment: ${config.nodeEnv}\n`);
      });
    })
    .catch(() => process.exit(1));
}

// Export for serverless / testing
app.connectToDB = connectToDB;
module.exports = app;
