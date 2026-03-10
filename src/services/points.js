'use strict';

const POINTS = {
  LESSON_COMPLETE: 10,
  VOICE_PRACTICE: 15,
  WEEKLY_TEST: 20,
  STREAK_BONUS_7: 5,
  STREAK_BONUS_30: 50,
};

/**
 * Award points to a student for an activity.
 * Mutates student in-place — caller must save.
 *
 * @param {object} student   - Student Mongoose document
 * @param {string} activity  - Activity key ('LESSON_COMPLETE', 'VOICE_PRACTICE', etc.)
 * @returns {number}         - Points awarded
 */
function awardPoints(student, activity) {
  const pts = POINTS[activity] || 0;
  if (pts === 0) return 0;

  student.points = (student.points || 0) + pts;
  student.totalPoints = (student.totalPoints || 0) + pts;
  return pts;
}

/**
 * Get current streak discount percentage for a student.
 * (Import from streak.js to avoid circular: use inline here.)
 */
function getDiscountFromStreak(streakCount) {
  if (streakCount >= 30) return 50;
  if (streakCount >= 25) return 30;
  if (streakCount >= 20) return 20;
  if (streakCount >= 15) return 10;
  return 0;
}

/**
 * Build a short points summary message.
 */
function buildPointsMessage(pointsAwarded, totalPoints, streakCount) {
  const discount = getDiscountFromStreak(streakCount);
  let msg = `🏆 +${pointsAwarded} points! You now have *${totalPoints} total points*.`;
  if (discount > 0) {
    msg += `\n🎁 Your ${streakCount}-day streak earns you a *${discount}% subscription discount*!`;
  }
  return msg;
}

module.exports = { awardPoints, buildPointsMessage, POINTS };
