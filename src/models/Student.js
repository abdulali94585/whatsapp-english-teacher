'use strict';
const mongoose = require('mongoose');

const mistakeSchema = new mongoose.Schema({
  original: String,
  corrected: String,
  type: { type: String, enum: ['grammar', 'spelling', 'vocabulary', 'pronunciation'] },
  date: { type: Date, default: Date.now },
});

const conversationEntrySchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'] },
  content: String,
  timestamp: { type: Date, default: Date.now },
});

const subscriptionSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ['trial', 'active', 'expired', 'cancelled'],
    default: 'trial',
  },
  plan: { type: String, enum: ['IN', 'AE', 'GLOBAL'], default: 'GLOBAL' },
  trialEndsAt: { type: Date },
  currentPeriodStart: { type: Date },
  currentPeriodEnd: { type: Date },
  razorpaySubscriptionId: { type: String },
  stripeSubscriptionId: { type: String },
  stripeCustomerId: { type: String },
  lastPaymentAt: { type: Date },
});

const studentSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: '' },
    country: { type: String, default: '' },
    nativeLanguage: { type: String, default: 'English' },
    profession: {
      type: String,
      enum: ['driver', 'delivery', 'restaurant', 'shop', 'student', 'office', 'other'],
      default: 'other',
    },
    englishLevel: { type: Number, min: 0, max: 3, default: 0 },

    // Progress
    lessonsCompleted: { type: Number, default: 0 },
    wordsLearned: { type: Number, default: 0 },
    weeklyLessons: { type: Number, default: 0 },
    weeklyReset: { type: Date, default: Date.now },

    // Memory
    mistakeHistory: [mistakeSchema],
    conversationHistory: {
      type: [conversationEntrySchema],
      default: [],
    },
    learningWeaknesses: [{ type: String }],

    // Streak
    streakCount: { type: Number, default: 0 },
    longestStreak: { type: Number, default: 0 },
    lastLessonDate: { type: Date },
    streakSavesUsed: { type: Number, default: 0 },
    streakSaveMonth: { type: Number, default: -1 }, // month index to reset saves

    // Gamification
    points: { type: Number, default: 0 },
    totalPoints: { type: Number, default: 0 },

    // Subscription
    subscription: { type: subscriptionSchema, default: () => ({}) },

    // Behaviour
    activeHours: [{ type: Number }], // hour-of-day histogram
    lastSeenAt: { type: Date, default: Date.now },
    remindersSent: { type: Number, default: 0 },
    lastReminderAt: { type: Date },

    // Onboarding
    onboardingComplete: { type: Boolean, default: false },
    onboardingStep: { type: String, default: 'WELCOME' },

    // Assessment raw answers
    assessmentAnswers: {
      readTest: String,
      understandTest: String,
      writeTest: String,
      voiceTranscript: String,
      selfEval: String,
    },
  },
  { timestamps: true }
);

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Add a message to conversation history (keep last 40 turns).
 */
studentSchema.methods.addToHistory = function (role, content) {
  this.conversationHistory.push({ role, content });
  if (this.conversationHistory.length > 40) {
    this.conversationHistory = this.conversationHistory.slice(-40);
  }
};

/**
 * Log a mistake to history (keep last 100).
 */
studentSchema.methods.logMistake = function (original, corrected, type = 'grammar') {
  this.mistakeHistory.push({ original, corrected, type });
  if (this.mistakeHistory.length > 100) {
    this.mistakeHistory = this.mistakeHistory.slice(-100);
  }
};

/**
 * Check if the student's subscription (or trial) is currently active.
 */
studentSchema.methods.hasActiveAccess = function () {
  const sub = this.subscription;
  const now = new Date();
  if (sub.status === 'trial' && sub.trialEndsAt && sub.trialEndsAt > now) return true;
  if (sub.status === 'active' && sub.currentPeriodEnd && sub.currentPeriodEnd > now) return true;
  return false;
};

/**
 * Return the top 3 recurring weaknesses (most frequent mistake types).
 */
studentSchema.methods.getTopWeaknesses = function () {
  const counts = {};
  for (const m of this.mistakeHistory) {
    counts[m.type] = (counts[m.type] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type]) => type);
};

module.exports = mongoose.model('Student', studentSchema);
