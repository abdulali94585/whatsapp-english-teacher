require('dotenv').config();
const express = require('express');

const app = express();

// Parse JSON incoming requests
app.use(express.json());

// Load the verify token from environment variables
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'my_secure_verify_token_123';

// ─── GET /webhook: Meta webhook verification ──────────────────────────────────────────
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  // Check if a request is a webhook verification request
  if (mode && token) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('WEBHOOK_VERIFIED');
      res.status(200).send(challenge);
    } else {
      // Respond with '403 Forbidden' if verify tokens do not match
      res.sendStatus(403);
    }
  } else {
    // Return a '400 Bad Request' if query parameters are missing
    res.sendStatus(400);
  }
});

// ─── POST /webhook: Receive incoming webhook events from WhatsApp ─────────────────────
app.post('/webhook', (req, res) => {
  // Log the entire request body to the console so you can see incoming events
  console.log('Incoming webhook event:', JSON.stringify(req.body, null, 2));

  // Meta requires a 200 OK response within 20 seconds
  res.sendStatus(200);
});

// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
