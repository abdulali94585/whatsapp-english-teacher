'use strict';
const mongoose = require('mongoose');

/**
 * Session tracks the current conversational state for a student.
 * Allows the server to be stateless — all flow state is in DB.
 */
const sessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    flow: {
      type: String,
      enum: ['onboarding', 'lesson', 'conversation', 'assessment', 'payment', 'idle'],
      default: 'onboarding',
    },
    step: { type: String, default: 'WELCOME' },
    // Temporary data used within a multi-step flow
    tempData: { type: mongoose.Schema.Types.Mixed, default: {} },
    // Current lesson number within today's session
    lessonStep: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Auto-update updatedAt
sessionSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Session', sessionSchema);
