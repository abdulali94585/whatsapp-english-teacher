'use strict';
const { sendText } = require('../services/whatsapp');
const { generateResponse, checkGrammar, generatePronunciationFeedback, generateLevelUpMessage } = require('../services/ai');
const { transcribeVoice } = require('../services/voice');
const { getDailyLesson, formatLessonMessage, formatConversationMessage, formatSpeakingMessage } = require('../services/curriculum');
const { updateStreak } = require('../services/streak');
const { awardPoints, buildPointsMessage, POINTS } = require('../services/points');

const LESSONS_PER_LEVEL = 10; // promote every 10 completed lessons
const MAX_LEVEL = 3;

/**
 * Lesson step order: VOCAB → SENTENCE → CONVERSATION → SPEAKING → COMPLETE
 */
async function handleLesson(student, session, message) {
  const step = session.lessonStep || 0;
  const lesson = getDailyLesson(student.profession, student.lessonsCompleted);

  if (!lesson) {
    await sendText(student.phone, `I'm preparing new lessons for you! Come back tomorrow! 🌟`);
    return;
  }

  switch (step) {
    case 0: return await lessonVocab(student, session, lesson);
    case 1: return await lessonSentence(student, session, message, lesson);
    case 2: return await lessonConversation(student, session, message, lesson);
    case 3: return await lessonSpeaking(student, session, message, lesson);
    default: return await lessonComplete(student, session, lesson);
  }
}

/**
 * Step 0 — Vocabulary introduction
 */
async function lessonVocab(student, session, lesson) {
  await sendText(student.phone, formatLessonMessage(lesson, student.name));
  session.lessonStep = 1;
  await session.save();
}

/**
 * Step 1 — Sentence practice response
 */
async function lessonSentence(student, session, message, lesson) {
  const userText = message.text || '';

  student.addToHistory('user', userText);

  const context =
    `The student just responded to the vocabulary lesson. The lesson words were "${lesson.word1}" and "${lesson.word2}". ` +
    `The example sentence was "${lesson.sentence}". ` +
    `Give encouraging feedback on their response. Then present the sentence practice task: ` +
    `ask them to use the word "${lesson.word1}" in their own sentence about their job as a ${student.profession}.`;

  const aiReply = await generateResponse(student, userText, context);
  student.addToHistory('assistant', aiReply);
  await sendText(student.phone, aiReply);

  // Grammar check
  if (userText.length > 5) {
    const grammarResult = await checkGrammar(userText).catch(() => null);
    if (grammarResult?.hasMistakes) {
      student.logMistake(userText, grammarResult.corrected, grammarResult.type);
      const correction = `✏️ Quick tip: "${grammarResult.corrected}"\n${grammarResult.explanation}`;
      await sendText(student.phone, correction);
    }
  }

  await student.save();
  session.lessonStep = 2;
  await session.save();

  await sendText(student.phone, formatConversationMessage(lesson));
}

/**
 * Step 2 — Conversation practice response
 */
async function lessonConversation(student, session, message, lesson) {
  const userText = message.text || '';

  student.addToHistory('user', userText);

  const context =
    `This is the conversation practice step. The scenario was: "${lesson.conversation}". ` +
    `The student responded with their practice message. Give natural conversational feedback, ` +
    `correct any mistakes naturally (embedded in your response, not as a separate list), ` +
    `and ask a follow-up question related to this scenario to extend the conversation briefly. ` +
    `Keep it SHORT and WhatsApp-friendly.`;

  const aiReply = await generateResponse(student, userText, context);
  student.addToHistory('assistant', aiReply);

  if (userText.length > 5) {
    const grammarResult = await checkGrammar(userText).catch(() => null);
    if (grammarResult?.hasMistakes) {
      student.logMistake(userText, grammarResult.corrected, grammarResult.type);
    }
  }

  await sendText(student.phone, aiReply);
  await student.save();

  session.lessonStep = 3;
  await session.save();

  await sendText(student.phone, formatSpeakingMessage(lesson));
}

/**
 * Step 3 — Speaking exercise (voice message expected)
 */
async function lessonSpeaking(student, session, message, lesson) {
  let feedback = '';

  if (message.type === 'audio' && message.audioId) {
    try {
      const transcript = await transcribeVoice(message.audioId, 'en');
      feedback = await generatePronunciationFeedback(student, transcript);
      awardPoints(student, 'VOICE_PRACTICE');
      student.addToHistory('user', `[Voice] ${transcript}`);
      student.addToHistory('assistant', feedback);
    } catch (err) {
      console.error('[Lesson] Voice transcription error:', err.message);
      feedback = `I couldn't process your voice message this time. Let's move on! Great effort! 🎙️`;
    }
  } else if (message.type === 'text') {
    const userText = message.text || '';
    const context =
      `The student typed their speaking exercise instead of sending a voice message. ` +
      `The speaking task was: "${lesson.speaking}". ` +
      `Give them positive feedback and gently encourage voice practice next time.`;
    feedback = await generateResponse(student, userText, context);
    student.addToHistory('user', userText);
    student.addToHistory('assistant', feedback);
  }

  if (feedback) await sendText(student.phone, feedback);

  await lessonComplete(student, session, lesson);
}

/**
 * Final step — Mark lesson complete, update streak and points, check for level-up
 */
async function lessonComplete(student, session, lesson) {
  // Award lesson completion points
  awardPoints(student, 'LESSON_COMPLETE');

  // Update streak
  const { streakCount, message: streakMsg } = updateStreak(student);

  // Update progress counters
  student.lessonsCompleted += 1;
  student.wordsLearned += 2; // 2 words per lesson

  const pointsMsg = buildPointsMessage(POINTS.LESSON_COMPLETE, student.totalPoints, streakCount);

  // ── Level-up detection ──────────────────────────────────────────────────────
  let levelUpMsg = '';
  if (
    student.englishLevel < MAX_LEVEL &&
    student.lessonsCompleted > 0 &&
    student.lessonsCompleted % LESSONS_PER_LEVEL === 0
  ) {
    const oldLevel = student.englishLevel;
    student.englishLevel = Math.min(student.englishLevel + 1, MAX_LEVEL);
    const levelNames = ['Absolute Beginner', 'Basic Learner', 'Basic Speaker', 'Intermediate'];
    try {
      levelUpMsg = await generateLevelUpMessage(student, oldLevel, student.englishLevel);
    } catch {
      levelUpMsg =
        `🎉 *Level Up!* You have reached Level ${student.englishLevel} — ${levelNames[student.englishLevel]}!\n` +
        `You are making incredible progress, ${student.name}! Keep it up! 🚀`;
    }
  }

  await student.save();

  // Reset lesson flow → free conversation
  session.lessonStep = 0;
  session.flow = 'conversation';
  await session.save();

  let completionMsg =
    `✅ *Lesson Complete!* Amazing work, ${student.name}! 🌟\n\n` +
    `You learned: *${lesson.word1}* & *${lesson.word2}*\n\n` +
    `${pointsMsg}`;

  if (streakMsg) completionMsg += `\n\n${streakMsg}`;

  completionMsg +=
    `\n\n💬 Want to keep practicing? Just chat with me anytime!\n` +
    `Type *"lesson"* tomorrow to start your next lesson.`;

  await sendText(student.phone, completionMsg);

  // Send level-up message separately for impact
  if (levelUpMsg) {
    await sendText(student.phone, levelUpMsg);
  }
}

/**
 * Trigger a new lesson — called when student says "start" / "lesson" / "yes".
 * Guards against re-running a lesson completed today (prevents double streak/points).
 */
async function startLesson(student, session) {
  // ── Daily lesson guard ────────────────────────────────────────────────────
  if (student.lastLessonDate) {
    const now = new Date();
    const lastLesson = new Date(student.lastLessonDate);
    const sameDay =
      lastLesson.getFullYear() === now.getFullYear() &&
      lastLesson.getMonth() === now.getMonth() &&
      lastLesson.getDate() === now.getDate();

    if (sameDay) {
      await sendText(
        student.phone,
        `🌟 You've already completed today's lesson — great job, ${student.name}!\n\n` +
        `Come back tomorrow for your next lesson, or just chat with me to practice free conversation! 💬\n\n` +
        `Your streak: 🔥 *${student.streakCount} days*`
      );
      // Stay in conversation mode
      session.flow = 'conversation';
      await session.save();
      return;
    }
  }

  session.flow = 'lesson';
  session.lessonStep = 0;
  await session.save();

  const lesson = getDailyLesson(student.profession, student.lessonsCompleted);
  if (!lesson) {
    await sendText(student.phone, `No lesson available right now. Check back tomorrow! 🌟`);
    return;
  }
  await lessonVocab(student, session, lesson);
}

module.exports = { handleLesson, startLesson };
