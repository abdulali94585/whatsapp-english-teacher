'use strict';
const cron = require('node-cron');
const Student = require('../models/Student');
const { sendText } = require('./whatsapp');
const { generateWeeklyReport } = require('./progress');

const REMINDER_MESSAGES = [
  "Hey {name} 👋\nYour English lesson is waiting! Just 5 minutes can make a big difference. Come on, let's go! 💪",
  "Hi {name}! 😊\nDon't forget your English practice today. Your streak is counting on you! 🔥",
  "Hello {name}! 🌟\nYour teacher is ready! Let's do your English lesson — it only takes 5 minutes.",
  "{name}, good morning! ☀️\nA new day, a new English lesson! Let's keep that streak going strong! 💫",
  "Hey {name}! 🎯\nConsistency is the secret to fluency. Your 5-minute lesson is waiting for you right now!",
];

let isSchedulerRunning = false;

/**
 * Start the reminder cron job and the weekly report cron job.
 */
function startReminderScheduler() {
  if (isSchedulerRunning) return;
  isSchedulerRunning = true;

  // Inactivity reminders — run every 30 minutes
  cron.schedule('*/30 * * * *', async () => {
    await checkAndSendReminders();
  });

  // Weekly progress report — every Sunday at 6:00 AM UTC
  cron.schedule('0 6 * * 0', async () => {
    await sendWeeklyReports();
  });

  console.log('[Reminder] Scheduler started — inactivity check every 30 min, weekly report every Sunday 06:00 UTC.');
}

// ── Inactivity Reminders ──────────────────────────────────────────────────────

async function checkAndSendReminders() {
  const now = new Date();

  try {
    const sixHoursAgo = new Date(now - 6 * 60 * 60 * 1000);

    // Find students who:
    // 1. Have completed onboarding
    // 2. Have not been seen in the last 6+ hours
    // 3. Are on trial or have an active subscription
    // 4. Have not done a lesson today
    const todayMidnight = new Date(now);
    todayMidnight.setHours(0, 0, 0, 0);

    const inactiveStudents = await Student.find({
      onboardingComplete: true,
      lastSeenAt: { $lt: sixHoursAgo },
      $and: [
        {
          $or: [
            { 'subscription.status': 'trial' },
            { 'subscription.status': 'active' },
          ],
        },
        {
          $or: [
            { lastLessonDate: null },
            { lastLessonDate: { $lt: todayMidnight } },
          ],
        },
      ],
    }).limit(100);

    for (const student of inactiveStudents) {
      if (!student.phone) continue;

      const lastSeen = student.lastSeenAt;
      const hoursSinceActive = lastSeen
        ? (now - lastSeen) / (1000 * 60 * 60)
        : 999;

      const reminderCount = student.remindersSent || 0;

      // Cap at 3 reminders per inactivity window; stop after 48h
      if (hoursSinceActive > 48 || reminderCount >= 3) continue;

      let shouldSend = false;
      if (hoursSinceActive >= 6  && hoursSinceActive < 12 && reminderCount === 0) shouldSend = true;
      if (hoursSinceActive >= 12 && hoursSinceActive < 24 && reminderCount === 1) shouldSend = true;
      if (hoursSinceActive >= 24 && reminderCount === 2)                          shouldSend = true;

      if (shouldSend) {
        await sendReminder(student);
      }
    }
  } catch (err) {
    console.error('[Reminder] Error in inactivity scheduler:', err.message);
  }
}

async function sendReminder(student) {
  try {
    const msgTemplate = REMINDER_MESSAGES[student.remindersSent % REMINDER_MESSAGES.length];
    const msg = msgTemplate.replace('{name}', student.name || 'there');

    await sendText(student.phone, msg);

    student.remindersSent = (student.remindersSent || 0) + 1;
    student.lastReminderAt = new Date();
    await student.save();

    console.log(`[Reminder] Sent inactivity reminder to ${student.phone} (reminder #${student.remindersSent})`);
  } catch (err) {
    console.error(`[Reminder] Failed to send inactivity reminder to ${student.phone}:`, err.message);
  }
}

// ── Weekly Progress Reports ───────────────────────────────────────────────────

async function sendWeeklyReports() {
  console.log('[Reminder] Sending weekly progress reports...');
  try {
    // Send to students who are active and have completed at least 3 lessons
    const students = await Student.find({
      onboardingComplete: true,
      lessonsCompleted: { $gte: 3 },
      $or: [
        { 'subscription.status': 'trial' },
        { 'subscription.status': 'active' },
      ],
    }).limit(500);

    let sent = 0;
    for (const student of students) {
      if (!student.phone) continue;
      try {
        const report = generateWeeklyReport(student);
        await sendText(student.phone, `📅 *Your Weekly English Update!*\n\n${report}`);
        sent++;
      } catch (err) {
        console.error(`[Reminder] Weekly report failed for ${student.phone}:`, err.message);
      }
    }
    console.log(`[Reminder] Weekly reports sent to ${sent} student(s).`);
  } catch (err) {
    console.error('[Reminder] Weekly report scheduler error:', err.message);
  }
}

/**
 * Reset reminder counter when a student messages the bot.
 * Call this any time a student messages the bot.
 */
function resetReminderCount(student) {
  student.remindersSent = 0;
  student.lastSeenAt = new Date();
}

module.exports = { startReminderScheduler, resetReminderCount };
