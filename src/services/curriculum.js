'use strict';
const path = require('path');

// Cache all loaded curricula at startup
const curricula = {};
const professions = ['driver', 'delivery', 'restaurant', 'shop', 'student', 'office', 'other'];

for (const p of professions) {
  const filePath = path.join(__dirname, '../../curriculum', `${p}.json`);
  try {
    curricula[p] = require(filePath);
  } catch (err) {
    console.error(`[Curriculum] Could not load curriculum for ${p}:`, err.message);
    curricula[p] = { lessons: [] };
  }
}

/**
 * Get the daily lesson for a student.
 * Cycles through lessons using lessonsCompleted count.
 *
 * @param {string} profession - Student's profession
 * @param {number} lessonsCompleted - How many lessons the student has done
 * @returns {{ day, word1, word2, sentence, conversation, speaking } | null}
 */
function getDailyLesson(profession, lessonsCompleted) {
  const curriculum = curricula[profession] || curricula['other'];
  const lessons = curriculum.lessons || [];
  if (lessons.length === 0) return null;

  // Cycle through lessons if more than 30 days
  const index = lessonsCompleted % lessons.length;
  return lessons[index];
}

/**
 * Format a daily lesson into a WhatsApp-ready message.
 * @param {object} lesson
 * @param {string} studentName
 * @returns {string}
 */
function formatLessonMessage(lesson, studentName) {
  const name = studentName || 'there';
  return (
    `Hey ${name}! Ready for today's English lesson? Let's go! 🚀\n\n` +
    `📘 *Today's Words*\n` +
    `Word 1: *${lesson.word1}*\n` +
    `Word 2: *${lesson.word2}*\n\n` +
    `📝 *Example Sentence*\n` +
    `"${lesson.sentence}"\n\n` +
    `Try saying this sentence in your own words! What does it mean to you?`
  );
}

/**
 * Format the conversation practice step.
 */
function formatConversationMessage(lesson) {
  return (
    `Great! Now let's practice a real conversation 💬\n\n` +
    `${lesson.conversation}\n\n` +
    `Go ahead — type your response and I'll give you feedback!`
  );
}

/**
 * Format the speaking exercise step.
 */
function formatSpeakingMessage(lesson) {
  return (
    `Almost done! Last step — speaking practice 🎙️\n\n` +
    `Try saying this out loud and send me a voice message:\n\n` +
    `"${lesson.speaking}"\n\n` +
    `Send me a voice note and I'll tell you how you did! 🌟`
  );
}

module.exports = {
  getDailyLesson,
  formatLessonMessage,
  formatConversationMessage,
  formatSpeakingMessage,
};
