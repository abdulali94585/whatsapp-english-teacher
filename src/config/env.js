'use strict';
require('dotenv').config();

const required = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_VERIFY_TOKEN',
  'OPENAI_API_KEY',
  'MONGODB_URI',
];

for (const key of required) {
  if (!process.env[key]) {
    // IMPORTANT: Never use process.exit() in a serverless function — it kills
    // the container silently. Throw instead so the error surfaces in logs.
    throw new Error(`[CONFIG] Missing required environment variable: ${key}. Make sure all env vars are set in Netlify dashboard.`);
  }
}

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  mongodb: {
    uri: process.env.MONGODB_URI,
  },

  whatsapp: {
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
    appSecret: process.env.WHATSAPP_APP_SECRET || '',
    apiVersion: 'v19.0',
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o',
    voiceModel: process.env.OPENAI_VOICE_MODEL || 'whisper-1',
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    priceAed: process.env.STRIPE_PRICE_AED || '',
    priceUsd: process.env.STRIPE_PRICE_USD || '',
  },

  pricing: {
    india: { currency: 'INR', amount: parseFloat(process.env.PRICE_INDIA_INR || '499') },
    uae: { currency: 'AED', amount: parseFloat(process.env.PRICE_UAE_AED || '20') },
    global: { currency: 'USD', amount: parseFloat(process.env.PRICE_GLOBAL_USD || '5.99') },
  },

  trial: {
    days: parseInt(process.env.TRIAL_DAYS || '7', 10),
  },
};
