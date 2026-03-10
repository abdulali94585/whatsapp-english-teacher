'use strict';
const { sendText, sendButtons } = require('../services/whatsapp');
const { generateResponse, checkGrammar, generatePronunciationFeedback } = require('../services/ai');
const { transcribeVoice } = require('../services/voice');
const { generateWeeklyReport } = require('../services/progress');
const { awardPoints } = require('../services/points');

const LEVEL_NAMES = { 0: 'Absolute Beginner', 1: 'Basic Learner', 2: 'Basic Speaker', 3: 'Intermediate' };
const STREAK_SAVES_PER_MONTH = 2;

/**
 * Free conversation mode — student chats freely with AI teacher.
 * Handles text, voice messages, and special commands.
 */
async function handleConversation(student, session, message) {
  let userText = message.text || '';

  // ── Voice message in conversation mode ──────────────────────────────────
  if (message.type === 'audio' && message.audioId) {
    try {
      const transcript = await transcribeVoice(message.audioId, 'en');
      const voiceFeedback = await generatePronunciationFeedback(student, transcript);
      awardPoints(student, 'VOICE_PRACTICE');
      student.addToHistory('user', `[Voice] ${transcript}`);
      student.addToHistory('assistant', voiceFeedback);
      await student.save();
      await sendText(student.phone, voiceFeedback);
      return;
    } catch (err) {
      await sendText(student.phone, `I couldn't hear that clearly. Could you try again? 🎙️`);
      return;
    }
  }

  if (!userText) return;

  // ── Special commands ─────────────────────────────────────────────────────
  const lowerText = userText.toLowerCase().trim();

  if (['report', 'progress', 'my progress'].includes(lowerText)) {
    const report = generateWeeklyReport(student);
    await sendText(student.phone, report);
    return;
  }

  if (['help', 'menu', 'options'].includes(lowerText)) {
    await sendHelp(student.phone);
    return;
  }

  if (['streak', 'my streak'].includes(lowerText)) {
    await sendText(
      student.phone,
      `🔥 Your current streak: *${student.streakCount} days*!\n` +
      `Longest ever: *${student.longestStreak} days*\n\n` +
      `Streak saves remaining this month: *${STREAK_SAVES_PER_MONTH - (student.streakSavesUsed || 0)}*\n\n` +
      `Keep it going ${student.name}! 💪`
    );
    return;
  }

  if (['points', 'my points'].includes(lowerText)) {
    await sendText(
      student.phone,
      `🏆 You have *${student.points} points*!\n` +
      `Total earned: *${student.totalPoints}*\n\n` +
      `Great work! Keep learning to earn more! 🌟`
    );
    return;
  }

  if (['level', 'my level'].includes(lowerText)) {
    const levelName = LEVEL_NAMES[student.englishLevel] || 'Learner';
    const lessonsToNext = student.englishLevel < 3
      ? 10 - (student.lessonsCompleted % 10)
      : null;
    let msg =
      `📚 Your English Level: *Level ${student.englishLevel} — ${levelName}*\n` +
      `Lessons completed: *${student.lessonsCompleted}*\n` +
      `Words learned: *${student.wordsLearned}*\n`;
    if (lessonsToNext !== null) {
      msg += `\n⬆️ *${lessonsToNext} more lesson${lessonsToNext === 1 ? '' : 's'}* until your next level up!`;
    } else {
      msg += `\n🎓 You are at the top level! Keep polishing your English! 💎`;
    }
    await sendText(student.phone, msg);
    return;
  }

  if (['save', 'save streak', 'streak save'].includes(lowerText)) {
    const currentMonth = new Date().getMonth();
    const isNewMonth = student.streakSaveMonth !== currentMonth;
    const savesUsed = isNewMonth ? 0 : (student.streakSavesUsed || 0);
    const savesLeft = STREAK_SAVES_PER_MONTH - savesUsed;

    await sendText(
      student.phone,
      `🛡️ *Streak Save Info*\n\n` +
      `You have *${savesLeft} streak save${savesLeft === 1 ? '' : 's'}* remaining this month.\n\n` +
      `Streak saves are used automatically if you miss a day — I protect your streak for you! ✨\n` +
      `Current streak: 🔥 *${student.streakCount} days*`
    );
    return;
  }

  // ── Standard conversation with grammar checking ──────────────────────────
  student.addToHistory('user', userText);

  const aiReply = await generateResponse(student, userText);
  student.addToHistory('assistant', aiReply);

  // Grammar check
  const grammarResult = await checkGrammar(userText).catch(() => null);
  if (grammarResult?.hasMistakes) {
    student.logMistake(userText, grammarResult.corrected, grammarResult.type);
    const correction = `✏️ Quick correction: _"${grammarResult.corrected}"_\n${grammarResult.explanation}`;
    await sendText(student.phone, aiReply);
    await sendText(student.phone, correction);
  } else {
    await sendText(student.phone, aiReply);
  }

  await student.save();
}

async function sendHelp(phone) {
  const msg =
    `Here's what you can do 📋\n\n` +
    `📚 *lesson* — Start today's lesson\n` +
    `📊 *progress* — See your weekly report\n` +
    `🔥 *streak* — Check your streak & saves\n` +
    `📈 *level* — Check your current level\n` +
    `🏆 *points* — Check your points\n` +
    `🛡️ *save streak* — Learn about streak saves\n` +
    `💬 Just *chat* — Practice free conversation\n` +
    `🎙️ *Voice message* — Pronunciation practice\n\n` +
    `I am always here to help you grow! 😊`;

  await sendText(phone, msg);
}

module.exports = { handleConversation };
