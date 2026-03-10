'use strict';
const Razorpay = require('razorpay');
const Stripe = require('stripe');
const config = require('../config/env');
const { detectRegion } = require('../utils/phoneUtils');
const { getStreakDiscount } = require('./streak');

let razorpayInstance = null;
let stripeInstance = null;

function getRazorpay() {
  if (!razorpayInstance && config.razorpay.keyId) {
    razorpayInstance = new Razorpay({
      key_id: config.razorpay.keyId,
      key_secret: config.razorpay.keySecret,
    });
  }
  return razorpayInstance;
}

function getStripe() {
  if (!stripeInstance && config.stripe.secretKey) {
    stripeInstance = new Stripe(config.stripe.secretKey);
  }
  return stripeInstance;
}

/**
 * Get pricing info for a student based on their phone number.
 */
function getPricing(phone, streakCount = 0) {
  const region = detectRegion(phone);
  const discount = getStreakDiscount(streakCount);

  let pricing;
  if (region === 'IN') {
    const base = config.pricing.india.amount;
    const discounted = Math.round(base * (1 - discount / 100));
    pricing = { region, currency: 'INR', base, discounted, discount, symbol: '₹', gateway: 'razorpay' };
  } else if (region === 'AE') {
    const base = config.pricing.uae.amount;
    const discounted = parseFloat((base * (1 - discount / 100)).toFixed(2));
    pricing = { region, currency: 'AED', base, discounted, discount, symbol: 'AED', gateway: 'stripe' };
  } else {
    const base = config.pricing.global.amount;
    const discounted = parseFloat((base * (1 - discount / 100)).toFixed(2));
    pricing = { region, currency: 'USD', base, discounted, discount, symbol: '$', gateway: 'stripe' };
  }

  return pricing;
}

/**
 * Build the payment message to send to a student after trial expires.
 */
function buildPaymentMessage(student) {
  const pricing = getPricing(student.phone, student.streakCount);
  const { symbol, discounted, discount, gateway } = pricing;

  let msg = `Your 7-day free trial has ended! 🎓\n\n`;
  msg += `To continue learning English with me, subscribe for just *${symbol}${discounted}/month*.\n`;

  if (discount > 0) {
    msg += `\n🎁 Your ${student.streakCount}-day streak earns you a *${discount}% discount!*\n`;
  }

  msg += `\nTap below to subscribe and keep your streak going! 💪`;

  return { msg, pricing };
}

/**
 * Create a Razorpay order for India.
 */
async function createRazorpayOrder(student, amountINR) {
  const razorpay = getRazorpay();
  if (!razorpay) throw new Error('Razorpay not configured');

  const order = await razorpay.orders.create({
    amount: Math.round(amountINR * 100), // paise
    currency: 'INR',
    receipt: `student_${student.phone}_${Date.now()}`,
    notes: {
      phone: student.phone,
      name: student.name,
    },
  });
  return order;
}

/**
 * Create a Stripe payment link for UAE/Global.
 */
async function createStripePaymentLink(student, pricing) {
  const stripe = getStripe();
  if (!stripe) throw new Error('Stripe not configured');

  const priceId = pricing.currency === 'AED' ? config.stripe.priceAed : config.stripe.priceUsd;

  if (!priceId) {
    // Fallback: create a simple checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [
        {
          price_data: {
            currency: pricing.currency.toLowerCase(),
            product_data: { name: 'WhatsApp English Trainer — Monthly' },
            unit_amount: Math.round(pricing.discounted * 100),
            recurring: { interval: 'month' },
          },
          quantity: 1,
        },
      ],
      metadata: { phone: student.phone },
      success_url: 'https://example.com/success',
      cancel_url: 'https://example.com/cancel',
    });
    return session.url;
  }

  const link = await stripe.paymentLinks.create({
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { phone: student.phone },
  });
  return link.url;
}

/**
 * Mark a student's subscription as active after payment.
 * @param {object} student - Student mongoose doc
 * @param {string} plan - 'IN' | 'AE' | 'GLOBAL'
 */
function activateSubscription(student, plan) {
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  student.subscription.status = 'active';
  student.subscription.plan = plan;
  student.subscription.currentPeriodStart = now;
  student.subscription.currentPeriodEnd = periodEnd;
  student.subscription.lastPaymentAt = now;
}

/**
 * Check if student's trial has expired.
 */
function isTrialExpired(student) {
  if (student.subscription.status !== 'trial') return false;
  const trialEnd = student.subscription.trialEndsAt;
  if (!trialEnd) return false;
  return new Date() > trialEnd;
}

module.exports = {
  getPricing,
  buildPaymentMessage,
  createRazorpayOrder,
  createStripePaymentLink,
  activateSubscription,
  isTrialExpired,
  getStripe,
};
