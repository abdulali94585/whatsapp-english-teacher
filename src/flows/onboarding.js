'use strict';
const Student = require('../models/Student');
const Session = require('../models/Session');
const { sendText, sendButtons, sendList } = require('../services/whatsapp');
const { checkGrammar, generatePronunciationFeedback } = require('../services/ai');
const { transcribeVoice } = require('../services/voice');
const { detectCountry } = require('../utils/phoneUtils');
const config = require('../config/env');

const LANGUAGE_OPTIONS = [
  { id: 'lang_hindi', title: 'Hindi' },
  { id: 'lang_malayalam', title: 'Malayalam' },
  { id: 'lang_tamil', title: 'Tamil' },
  { id: 'lang_urdu', title: 'Urdu' },
  { id: 'lang_bengali', title: 'Bengali' },
  { id: 'lang_arabic', title: 'Arabic' },
  { id: 'lang_english', title: 'English Only' },
];

const PROFESSION_OPTIONS = [
  { id: 'prof_driver', title: 'Driver 🚗' },
  { id: 'prof_delivery', title: 'Delivery Rider 🛵' },
  { id: 'prof_restaurant', title: 'Restaurant Worker 🍽️' },
  { id: 'prof_shop', title: 'Shop / Sales Worker 🏪' },
  { id: 'prof_student', title: 'Student 📚' },
  { id: 'prof_office', title: 'Office Worker 💼' },
  { id: 'prof_other', title: 'Other' },
];

const SELF_EVAL_OPTIONS = [
  { id: 'eval_0', title: "Can't read English" },
  { id: 'eval_1', title: 'Can read, not speak' },
  { id: 'eval_2', title: 'Speak a little' },
  { id: 'eval_3', title: 'Speak but make mistakes' },
];

/**
 * Main onboarding handler — routes to the correct step based on session state.
 */
async function handleOnboarding(student, session, message) {
  const step = session.step || 'WELCOME';

  switch (step) {
    case 'WELCOME':
      return await stepWelcome(student, session, message);
    case 'ASK_NAME':
      return await stepAskName(student, session, message);
    case 'ASK_LANGUAGE':
      return await stepAskLanguage(student, session, message);
    case 'ASK_PROFESSION':
      return await stepAskProfession(student, session, message);
    case 'ASSESS_READ':
      return await stepAssessRead(student, session, message);
    case 'ASSESS_UNDERSTAND':
      return await stepAssessUnderstand(student, session, message);
    case 'ASSESS_WRITE':
      return await stepAssessWrite(student, session, message);
    case 'ASSESS_VOICE':
      return await stepAssessVoice(student, session, message);
    case 'ASSESS_SELF':
      return await stepAssessSelf(student, session, message);
    default:
      await sendText(student.phone, "Let's start your registration! What is your name?");
      session.step = 'ASK_NAME';
      await session.save();
  }
}

async function stepWelcome(student, session) {
  const msg =
    `Hello 👋\n\nI am Alex, your personal English coach!\n\n` +
    `I will help you improve your English in just *5 minutes a day*. 📚\n\n` +
    `Together we will:\n` +
    `✅ Learn new words every day\n` +
    `✅ Practice real conversations\n` +
    `✅ Build your confidence step by step\n\n` +
    `To get started, I just need to know a few things about you.\n\n` +
    `First — *what is your name?* 😊`;

  await sendText(student.phone, msg);
  session.step = 'ASK_NAME';
  await session.save();
}

async function stepAskName(student, session, message) {
  const name = (message.text || '').trim();
  if (!name || name.length < 2) {
    await sendText(student.phone, "I didn't catch that! Please type your first name. 😊");
    return;
  }

  student.name = name.charAt(0).toUpperCase() + name.slice(1);
  student.country = detectCountry(student.phone);
  await student.save();

  await sendList(
    student.phone,
    `Nice to meet you, ${student.name}! 🎉`,
    `Which language do you prefer for explanations? I will explain new concepts in this language to help you understand better.`,
    'Choose Language',
    [{ title: 'Languages', rows: LANGUAGE_OPTIONS }]
  );

  session.step = 'ASK_LANGUAGE';
  await session.save();
}

async function stepAskLanguage(student, session, message) {
  const payload = message.listPayload || message.buttonPayload || message.text || '';
  const langMap = {
    lang_hindi: 'Hindi', lang_malayalam: 'Malayalam', lang_tamil: 'Tamil',
    lang_urdu: 'Urdu', lang_bengali: 'Bengali', lang_arabic: 'Arabic', lang_english: 'English',
  };

  const lang = langMap[payload] || 'English';
  student.nativeLanguage = lang;
  await student.save();

  await sendList(
    student.phone,
    `Great choice! 👍`,
    `Now ${student.name}, what is your profession? I will personalise your lessons based on your job so you learn English you actually use every day!`,
    'Choose Profession',
    [{ title: 'Professions', rows: PROFESSION_OPTIONS }]
  );

  session.step = 'ASK_PROFESSION';
  await session.save();
}

async function stepAskProfession(student, session, message) {
  const payload = message.listPayload || message.buttonPayload || message.text || '';
  const profMap = {
    prof_driver: 'driver', prof_delivery: 'delivery', prof_restaurant: 'restaurant',
    prof_shop: 'shop', prof_student: 'student', prof_office: 'office', prof_other: 'other',
  };

  const profession = profMap[payload] || 'other';
  student.profession = profession;
  await student.save();

  const msg =
    `Perfect! I will design your lessons around your work as a *${profession}*. 🎯\n\n` +
    `Now let's do a quick *level check* so I can teach you at exactly the right level.\n\n` +
    `It only takes 2 minutes! Ready?\n\n` +
    `*Step 1 of 5 — Reading Test*\n\nPlease read this sentence and type it again:\n\n` +
    `_"I am going to work today."_`;

  await sendText(student.phone, msg);
  session.step = 'ASSESS_READ';
  await session.save();
}

async function stepAssessRead(student, session, message) {
  const answer = (message.text || '').toLowerCase().trim();
  const target = 'i am going to work today';
  const score = fuzzyMatch(answer, target);
  session.tempData = { ...session.tempData, readScore: score };
  await session.save();

  await sendText(
    student.phone,
    `Good! 👍\n\n*Step 2 of 5 — Understanding Test*\n\nWhat does this sentence mean?\n\n_"I am tired today."_\n\nWrite the meaning in your own words.`
  );
  session.step = 'ASSESS_UNDERSTAND';
  await session.save();
}

async function stepAssessUnderstand(student, session, message) {
  const answer = (message.text || '').trim();
  const hasContent = answer.length > 3;
  session.tempData = { ...session.tempData, understandScore: hasContent ? 1 : 0 };

  student.assessmentAnswers = { ...(student.assessmentAnswers || {}), understandTest: answer };
  await student.save();
  await session.save();

  await sendText(
    student.phone,
    `Great! 🌟\n\n*Step 3 of 5 — Writing Test*\n\nWrite ONE sentence about your job.\n\nFor example: "I drive a taxi every day."\n\nNow you try!`
  );
  session.step = 'ASSESS_WRITE';
  await session.save();
}

async function stepAssessWrite(student, session, message) {
  const answer = (message.text || '').trim();

  // Check grammar of the written sentence
  const grammarResult = await checkGrammar(answer).catch(() => null);
  student.assessmentAnswers = { ...(student.assessmentAnswers || {}), writeTest: answer };
  await student.save();

  const writeScore = answer.length > 5 ? (grammarResult?.hasMistakes ? 0.5 : 1) : 0;
  session.tempData = { ...session.tempData, writeScore, writeAnswer: answer };
  await session.save();

  let feedback = '';
  if (grammarResult?.hasMistakes) {
    feedback = `Almost! A small correction: _"${grammarResult.corrected}"_ ✏️\n\n`;
  }

  await sendText(
    student.phone,
    `${feedback}Excellent! Almost done! 🎉\n\n` +
    `*Step 4 of 5 — Speaking Test*\n\n🎙️ Please send a *voice message* introducing yourself.\n\nSay:\n_"Hello, my name is... I am a... I live in..."_\n\nGo ahead!`
  );
  session.step = 'ASSESS_VOICE';
  await session.save();
}

async function stepAssessVoice(student, session, message) {
  let voiceScore = 0;
  let transcript = '';

  if (message.type === 'audio' && message.audioId) {
    try {
      transcript = await transcribeVoice(message.audioId, 'en');
      voiceScore = transcript.length > 10 ? 1 : 0.5;
      student.assessmentAnswers = { ...(student.assessmentAnswers || {}), voiceTranscript: transcript };
      await student.save();
    } catch (err) {
      console.error('[Onboarding] Voice transcription failed:', err.message);
    }
  } else if (message.type === 'text') {
    // Student typed instead of speaking — still accept it
    voiceScore = 0.3;
  }

  session.tempData = { ...session.tempData, voiceScore, voiceTranscript: transcript };
  await session.save();

  await sendButtons(
    student.phone,
    `*Step 5 of 5 — Self Evaluation*\n\nWhich one describes you best right now?`,
    SELF_EVAL_OPTIONS.slice(0, 3)
  );

  // Send the full list as well (handles 4th option and WhatsApp 3-button limit)
  await sendList(
    student.phone,
    'Which level are you?',
    'Select the option that best describes your current English level.',
    'Choose Level',
    [{ title: 'My English Level', rows: SELF_EVAL_OPTIONS }]
  );

  session.step = 'ASSESS_SELF';
  await session.save();
}

async function stepAssessSelf(student, session, message) {
  const payload = message.listPayload || message.buttonPayload || message.text || '';
  const selfMap = { eval_0: 0, eval_1: 1, eval_2: 2, eval_3: 3 };
  const selfScore = selfMap[payload] ?? 1;

  session.tempData = { ...session.tempData, selfScore };

  student.assessmentAnswers = { ...(student.assessmentAnswers || {}), selfEval: String(selfScore) };
  await student.save();

  // ── Classify Level ──────────────────────────────────────────────────────────
  const { readScore = 0, understandScore = 0, writeScore = 0, voiceScore = 0 } = session.tempData;
  const total = readScore + understandScore + writeScore + voiceScore + (selfScore / 3);

  let level;
  if (total < 0.8) level = 0;
  else if (total < 1.8) level = 1;
  else if (total < 2.8) level = 2;
  else level = 3;

  const levelNames = ['Absolute Beginner', 'Basic Learner', 'Basic Speaker', 'Intermediate'];

  student.englishLevel = level;

  // Set up free trial
  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + config.trial.days);
  student.subscription.status = 'trial';
  student.subscription.trialEndsAt = trialEnd;

  student.onboardingComplete = true;
  student.onboardingStep = 'DONE';
  await student.save();

  session.flow = 'lesson';
  session.step = 'IDLE';
  session.tempData = {};
  await session.save();

  const msg =
    `🎉 *Assessment Complete, ${student.name}!*\n\n` +
    `Your English level: *Level ${level} — ${levelNames[level]}*\n\n` +
    `I have designed a personalised learning plan just for you! ✨\n\n` +
    `📅 You have a *7-day FREE trial* starting now.\n` +
    `⏱️ Just *5 minutes a day* — that is all you need!\n\n` +
    `Are you ready for your *first lesson*? Type *"yes"* or *"start"* and let's begin! 🚀`;

  await sendText(student.phone, msg);
}

// ── Utilities ──────────────────────────────────────────────────────────────

function fuzzyMatch(answer, target) {
  if (!answer) return 0;
  const clean = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  const a = clean(answer);
  const t = clean(target);
  if (a === t) return 1;
  const aWords = new Set(a.split(' '));
  const tWords = t.split(' ');
  const hits = tWords.filter((w) => aWords.has(w)).length;
  return hits / tWords.length;
}

module.exports = { handleOnboarding };
