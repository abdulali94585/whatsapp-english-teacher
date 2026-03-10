'use strict';

/**
 * Generate a weekly progress report message for a student.
 * @param {object} student - Student Mongoose document
 * @returns {string} Formatted WhatsApp message
 */
function generateWeeklyReport(student) {
  const weaknesses = student.getTopWeaknesses();
  const levelNames = { 0: 'Beginner', 1: 'Basic', 2: 'Basic Speaker', 3: 'Intermediate' };

  let msg = `📊 *Your Weekly English Report*\n`;
  msg += `─────────────────────\n`;
  msg += `👤 Name: ${student.name}\n`;
  msg += `📚 Level: ${levelNames[student.englishLevel] || 'Learner'}\n`;
  msg += `🔥 Streak: ${student.streakCount} days\n`;
  msg += `✅ Lessons: ${student.lessonsCompleted} completed\n`;
  msg += `💬 Words: ${student.wordsLearned} learned\n`;
  msg += `🏆 Points: ${student.points}\n`;
  msg += `─────────────────────\n`;

  if (weaknesses.length > 0) {
    msg += `\n🎯 *Focus Areas This Week:*\n`;
    for (const w of weaknesses) {
      const icons = { grammar: '📝', spelling: '✏️', vocabulary: '📖', pronunciation: '🎙️' };
      msg += `${icons[w] || '•'} ${w.charAt(0).toUpperCase() + w.slice(1)}\n`;
    }
  }

  msg += `\n💡 *Tip of the Week:*\n${getWeeklyTip(student.englishLevel)}\n`;
  msg += `\nKeep going ${student.name}! You are doing amazing! 🌟`;

  return msg;
}

function getWeeklyTip(level) {
  const tips = {
    0: 'Try to read 5 English words every morning. Small steps make big progress!',
    1: 'Practice saying one new sentence out loud every day. Speaking builds confidence!',
    2: 'When you make a mistake, say the correct sentence 3 times. This helps your brain remember!',
    3: 'Try watching English YouTube videos with subtitles for 10 minutes a day. It really helps!',
  };
  return tips[level] || tips[1];
}

/**
 * Calculate a simple confidence score (0-100) based on student progress.
 */
function calculateConfidenceScore(student) {
  let score = 0;
  score += Math.min(student.lessonsCompleted * 2, 40); // up to 40 pts from lessons
  score += Math.min(student.streakCount * 1, 20);       // up to 20 pts from streak
  score += Math.min(student.englishLevel * 10, 30);     // up to 30 pts from level
  score += student.mistakeHistory.length < 10 ? 10 : 5; // fewer mistakes = more confidence
  return Math.min(score, 100);
}

module.exports = { generateWeeklyReport, calculateConfidenceScore };
