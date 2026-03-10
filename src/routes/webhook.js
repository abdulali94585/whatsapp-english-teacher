'use strict';
const express = require('express');
const router = express.Router();
const config = require('../config/env');
const Student = require('../models/Student');
const Session = require('../models/Session');
const { parseMessage } = require('../utils/messageParser');
const { markRead, sendText, sendButtons } = require('../services/whatsapp');
const { handleOnboarding } = require('../flows/onboarding');
const { handleLesson, startLesson } = require('../flows/lesson');
const { handleConversation } = require('../flows/conversation');
const { resetReminderCount } = require('../services/reminder');
const {
  buildPaymentMessage,
  createRazorpayOrder,
  createStripePaymentLink,
  activateSubscription,
  isTrialExpired,
  getPricing,
} = require('../services/payment');

// ── GET /webhook — WhatsApp token verification ───────────────────────────────
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === config.whatsapp.verifyToken) {
    console.log('[Webhook] Token verified ✓');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// ── POST /webhook — Receive inbound messages ─────────────────────────────────
router.post('/', async (req, res) => {
  try {
    const body = req.body;
    console.log('[Webhook] Received POST body:', JSON.stringify(body).slice(0, 300));

    const message = parseMessage(body);
    if (!message) {
      console.log('[Webhook] No actionable message found, returning 200.');
      return res.sendStatus(200);
    }

    const { from, messageId, type } = message;
    console.log(`[Webhook] Message from: ${from}, type: ${type}`);

    if (!from) {
      console.log('[Webhook] No sender phone, returning 200.');
      return res.sendStatus(200);
    }

    // Mark message as read (non-blocking, don't let failure stop processing)
    markRead(messageId).catch((err) => console.warn('[Webhook] markRead failed:', err.message));

    // ── Load or create student & session ─────────────────────────────────────
    let student = await Student.findOne({ phone: from });
    let session = await Session.findOne({ phone: from });

    if (!student) {
      console.log(`[Webhook] New student: ${from}`);
      student = new Student({ phone: from });
      await student.save();
    }

    if (!session) {
      console.log(`[Webhook] New session for: ${from}`);
      session = new Session({ phone: from, flow: 'onboarding', step: 'WELCOME' });
      await session.save();
    }

    // Update last seen & reset reminders
    resetReminderCount(student);
    await student.save();

    // ── Check subscription access ─────────────────────────────────────────────
    if (student.onboardingComplete && isTrialExpired(student)) {
      if (student.subscription.status === 'trial') {
        await handlePaymentPrompt(student, session, message);
      }
      return res.sendStatus(200);
    }

    // ── Onboarding ────────────────────────────────────────────────────────────
    if (!student.onboardingComplete) {
      console.log(`[Webhook] Routing to onboarding, step: ${session.step}`);
      await handleOnboarding(student, session, message);
      return res.sendStatus(200);
    }

    // ── Special trigger words (work from any flow state) ─────────────────
    const lowerText = (message.text || '').toLowerCase().trim();
    console.log(`[Webhook] Text: "${lowerText}", flow: ${session.flow}`);

    if (['start', 'lesson', 'yes', 'begin', 'go'].includes(lowerText) && session.flow !== 'lesson') {
      await startLesson(student, session);
      return res.sendStatus(200);
    }

    if (lowerText === 'subscribe' || lowerText === 'pay' || lowerText === 'payment') {
      await handlePaymentPrompt(student, session, message);
      return res.sendStatus(200);
    }

    // Help and progress commands work from any flow
    if (['help', 'menu', 'options'].includes(lowerText) ||
      ['report', 'progress', 'my progress'].includes(lowerText) ||
      ['streak', 'my streak', 'points', 'my points', 'level', 'my level',
        'save', 'save streak', 'streak save'].includes(lowerText)) {
      session.flow = 'conversation';
      await session.save();
      await handleConversation(student, session, message);
      return res.sendStatus(200);
    }

    // ── Route to correct flow ─────────────────────────────────────────────
    if (session.flow === 'lesson') {
      await handleLesson(student, session, message);
    } else {
      // Default: free conversation
      session.flow = 'conversation';
      await session.save();
      await handleConversation(student, session, message);
    }

    return res.sendStatus(200);
  } catch (err) {
    console.error('[Webhook] Unhandled error:', err.message, err.stack);
    // Still return 200 to prevent WhatsApp from retrying endlessly
    return res.sendStatus(200);
  }
});

// ── Payment webhook — Razorpay ────────────────────────────────────────────────
router.post('/payment/razorpay', express.json(), async (req, res) => {
  try {
    const event = req.body.event;
    if (event === 'subscription.activated' || event === 'payment.captured') {
      const notes = req.body.payload?.payment?.entity?.notes || {};
      const phone = notes.phone;
      if (phone) {
        const student = await Student.findOne({ phone });
        if (student) {
          activateSubscription(student, 'IN');
          await student.save();
          await sendText(phone, `🎉 Payment confirmed! Your English lessons continue. Let's keep learning! 🚀\nType *"lesson"* to start today's session.`);
        }
      }
    }
    res.sendStatus(200);
  } catch (err) {
    console.error('[Webhook] Razorpay error:', err);
    res.sendStatus(500);
  }
});

// ── Payment webhook — Stripe ──────────────────────────────────────────────────
router.post('/payment/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    const { getStripe } = require('../services/payment');
    const Stripe = require('stripe');
    const stripe = new Stripe(config.stripe.secretKey);

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, config.stripe.webhookSecret);
    } catch {
      return res.sendStatus(400);
    }

    if (event.type === 'customer.subscription.created' || event.type === 'invoice.paid') {
      const metadata = event.data.object.metadata || {};
      const phone = metadata.phone;
      if (phone) {
        const student = await Student.findOne({ phone });
        if (student) {
          const region = student.country === 'AE' ? 'AE' : 'GLOBAL';
          activateSubscription(student, region);
          await student.save();
          await sendText(phone, `🎉 Payment confirmed! Welcome to your English journey! 🚀\nType *"lesson"* to start today's session.`);
        }
      }
    }
    res.sendStatus(200);
  } catch (err) {
    console.error('[Webhook] Stripe error:', err);
    res.sendStatus(500);
  }
});

// ── Helper ────────────────────────────────────────────────────────────────────
async function handlePaymentPrompt(student, session, message) {
  const { msg, pricing } = buildPaymentMessage(student);
  await sendText(student.phone, msg);

  try {
    if (pricing.gateway === 'razorpay') {
      const order = await createRazorpayOrder(student, pricing.discounted);
      await sendText(
        student.phone,
        `📲 *Pay with UPI / Card (India)*\nOrder ID: ${order.id}\n\nOpen Razorpay and use this Order ID, or reply *"help"* if you need assistance paying.`
      );
    } else {
      const link = await createStripePaymentLink(student, pricing);
      await sendText(student.phone, `💳 *Subscribe here:*\n${link}`);
    }
  } catch (err) {
    console.error('[Payment] Error creating payment link:', err.message);
    await sendText(student.phone, `Please contact support to complete your subscription. We apologize for the inconvenience!`);
  }
}

module.exports = router;
