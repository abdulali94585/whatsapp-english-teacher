'use strict';

const STREAK_SAVE_LIMIT = 2; // per calendar month

/**
 * Update student's streak after completing a lesson.
 * Must be called ONCE per lesson completion.
 *
 * @param {object} student - Student Mongoose document (mutates in-place, call .save() after)
 * @returns {{ streakCount: number, isNewRecord: boolean, message: string }}
 */
function updateStreak(student) {
  const now = new Date();
  const lastLesson = student.lastLessonDate;

  // Compute days since last lesson
  const daysSinceLast = lastLesson
    ? Math.floor((now - lastLesson) / (1000 * 60 * 60 * 24))
    : null;

  let streakBroken = false;

  if (daysSinceLast === null) {
    // First ever lesson
    student.streakCount = 1;
  } else if (daysSinceLast === 0) {
    // Already did a lesson today — no change
    return {
      streakCount: student.streakCount,
      isNewRecord: false,
      message: null, // already counted today
    };
  } else if (daysSinceLast === 1) {
    // Consecutive day
    student.streakCount += 1;
  } else {
    // Missed one or more days — try streak save
    const currentMonth = now.getMonth();
    const saveMonth = student.streakSaveMonth;

    // Reset save count if new month
    if (saveMonth !== currentMonth) {
      student.streakSavesUsed = 0;
      student.streakSaveMonth = currentMonth;
    }

    if (student.streakSavesUsed < STREAK_SAVE_LIMIT) {
      // Use a streak save
      student.streakSavesUsed += 1;
      student.streakCount += 1; // streak continues
    } else {
      // Streak is broken
      student.streakCount = 1;
      streakBroken = true;
    }
  }

  student.lastLessonDate = now;

  // Update longest streak
  const isNewRecord = student.streakCount > student.longestStreak;
  if (isNewRecord) {
    student.longestStreak = student.streakCount;
  }

  const message = buildStreakMessage(student.streakCount, isNewRecord, streakBroken);
  return { streakCount: student.streakCount, isNewRecord, message };
}

/**
 * Calculate the discount percentage based on streak count.
 */
function getStreakDiscount(streakCount) {
  if (streakCount >= 30) return 50;
  if (streakCount >= 25) return 30;
  if (streakCount >= 20) return 20;
  if (streakCount >= 15) return 10;
  return 0;
}

function buildStreakMessage(streak, isNewRecord, broken) {
  if (broken) {
    return `Your streak was reset to 1. Don't worry — every champion has a restart day! 💪 Let's build it back up!`;
  }

  const flames = '🔥'.repeat(Math.min(streak, 5));
  let msg = `${flames} You have a *${streak}-day streak!*`;

  if (streak === 7) msg += '\nOne whole week! You are on fire! 🌟';
  else if (streak === 14) msg += '\nTwo weeks strong! You are amazing! 🏆';
  else if (streak === 21) msg += '\nThree weeks! You have built a real habit! 💎';
  else if (streak === 30) msg += '\nFull month! You are a champion! 🎉 You earned a 50% discount!';

  if (isNewRecord) msg += '\n✨ New personal best streak!';

  const discount = getStreakDiscount(streak);
  if (discount > 0 && streak % 5 === 0) {
    msg += `\n\nYour streak earns you a *${discount}% discount* on your next renewal! 🎁`;
  }

  return msg;
}

module.exports = { updateStreak, getStreakDiscount };
