'use strict';
const OpenAI = require('openai');
const config = require('../config/env');

const openai = new OpenAI({ apiKey: config.openai.apiKey });

// Level-specific coaching instructions
const LEVEL_COACHING = {
  0: `The student is an absolute beginner. Use EXTREMELY simple English. Speak as if to a 5-year-old.
Use very short sentences. Avoid complex vocabulary. Repeat key words. Use emojis heavily to convey meaning.
If they write in their native language, celebrate their effort and respond bilingually.`,

  1: `The student is a basic learner who understands simple words but struggles to form full sentences.
Use short, clear sentences. Introduce ONE new word at a time. Show example sentences.
Correct mistakes very gently — always praise effort first ("Great try!"), then show the correction.`,

  2: `The student is a basic speaker who can form sentences but makes grammar mistakes.
Use natural, conversational English. Help them expand their sentences. Point out common patterns.
Correct grammar inline — weave the correction naturally into your reply ("I loved how you said that! 
By the way, we say... instead of...")`,

  3: `The student is an intermediate learner who can hold basic conversations with some errors.
Engage as a real conversation partner. Introduce more complex vocabulary and idioms.
Challenge them with questions that require longer answers. Correct subtle grammar and vocabulary choices.`,
};

/**
 * Build the system prompt for the AI teacher.
 * Reads student memory to personalize the response.
 */
function buildSystemPrompt(student) {
  const weaknesses = student.getTopWeaknesses();
  const recentMistakes = student.mistakeHistory
    .slice(-5)
    .map((m) => `"${m.original}" → "${m.corrected}"`)
    .join(', ');

  const levelDescriptions = {
    0: 'absolute beginner who cannot read or write English',
    1: 'basic learner who understands simple words but struggles to form sentences',
    2: 'basic speaker who can form sentences but makes frequent grammar mistakes',
    3: 'intermediate learner who can hold simple conversations with some mistakes',
  };

  const coachingStyle = LEVEL_COACHING[student.englishLevel] || LEVEL_COACHING[1];

  return `You are Alex, a warm, patient, and encouraging personal English trainer communicating via WhatsApp.

STUDENT PROFILE:
- Name: ${student.name || 'Student'}
- Native Language: ${student.nativeLanguage}
- Profession: ${student.profession}
- English Level: Level ${student.englishLevel} (${levelDescriptions[student.englishLevel] || 'learner'})
- Lessons Completed: ${student.lessonsCompleted}
- Words Learned: ${student.wordsLearned}
- Current Streak: ${student.streakCount} days 🔥
- Common Weaknesses: ${weaknesses.length ? weaknesses.join(', ') : 'still assessing'}
- Recent Mistakes To Watch: ${recentMistakes || 'none yet'}
- Country: ${student.country}

LEVEL-SPECIFIC COACHING APPROACH:
${coachingStyle}

YOUR CORE TEACHING STYLE:
- Be warm, friendly, and human — like a real friend who is also a great teacher
- Use the student's name occasionally to feel personal
- Keep messages SHORT and conversational (WhatsApp style — no long paragraphs)
- Use emojis naturally (not excessively) 😊
- Celebrate small wins enthusiastically: "Amazing! 🌟", "You're getting it!", "I'm so proud of you!"
- When correcting mistakes, NEVER say "Error detected", "Incorrect", or any robotic phrase
- Instead use: "Almost! Let me show you:", "Great try! The correct way is:", "Nice! Just a small tweak:"
- Always correct mistakes inline in a natural, conversational way
- If student seems confused or writes in their native language, respond in BOTH languages
- Always end your message with a question, a task, or encouragement — keep conversation alive
- Max response length: 200 words

IMPORTANT FORMATTING:
- No HTML tags
- No markdown headers (no # or ##)
- Use *bold* sparingly for emphasis
- Use line breaks to separate ideas
- Keep it WhatsApp-friendly`;
}

/**
 * Generate an AI teacher response.
 */
async function generateResponse(student, userMessage, context = '') {
  const systemPrompt = buildSystemPrompt(student);

  const historyMessages = student.conversationHistory.slice(-20).map((h) => ({
    role: h.role,
    content: h.content,
  }));

  const messages = [
    {
      role: 'system',
      content: systemPrompt + (context ? `\n\nINSTRUCTION FOR THIS TURN:\n${context}` : ''),
    },
    ...historyMessages,
    { role: 'user', content: userMessage },
  ];

  const response = await openai.chat.completions.create({
    model: config.openai.model,
    messages,
    max_tokens: 400,
    temperature: 0.75,
  });

  return response.choices[0].message.content.trim();
}

/**
 * Check user input for grammar mistakes and return structured correction.
 * Returns null if no significant mistakes found.
 */
async function checkGrammar(text) {
  const prompt = `You are an English grammar checker. Analyze this text for grammar, spelling, and vocabulary mistakes.

Text: "${text}"

If there are mistakes, respond with JSON only in this format:
{
  "hasMistakes": true,
  "corrected": "the corrected sentence",
  "explanation": "brief friendly explanation (max 15 words)",
  "type": "grammar" | "spelling" | "vocabulary"
}

If the text is correct, respond with:
{ "hasMistakes": false }

Respond with JSON only, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 150,
      temperature: 0.1,
    });

    const raw = response.choices[0].message.content.trim();
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Generate a pronunciation feedback message from a voice transcript.
 */
async function generatePronunciationFeedback(student, transcript) {
  const prompt = `The student (Level ${student.englishLevel}, native language: ${student.nativeLanguage}, name: ${student.name || 'Student'}) sent a voice message.
Transcription: "${transcript}"

Give brief, encouraging pronunciation and fluency feedback in 2-3 short WhatsApp-friendly sentences.
- Mention ONE specific thing they said well (quote a word or phrase from the transcript)
- Mention ONE specific thing to keep practicing (be concrete, not vague)
- End with a motivating phrase
Use emojis naturally. Be warm, not robotic.`;

  const response = await openai.chat.completions.create({
    model: config.openai.model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 150,
    temperature: 0.7,
  });

  return response.choices[0].message.content.trim();
}

/**
 * Generate a personalized level-up congratulation message.
 */
async function generateLevelUpMessage(student, oldLevel, newLevel) {
  const levelNames = ['Absolute Beginner', 'Basic Learner', 'Basic Speaker', 'Intermediate'];
  const prompt = `The student ${student.name} (profession: ${student.profession}, native language: ${student.nativeLanguage}) 
just leveled up from Level ${oldLevel} (${levelNames[oldLevel]}) to Level ${newLevel} (${levelNames[newLevel]}) 
after completing ${student.lessonsCompleted} lessons.

Write a SHORT, exciting congratulatory WhatsApp message (max 80 words):
- Mention their name
- Celebrate the specific level they reached
- Reference their profession briefly to make it personal
- Tell them what they can now do that they couldn't before
- Use emojis enthusiastically 🎉🏆🚀
- End with encouragement for the next level`;

  const response = await openai.chat.completions.create({
    model: config.openai.model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 200,
    temperature: 0.8,
  });

  return response.choices[0].message.content.trim();
}

module.exports = {
  generateResponse,
  checkGrammar,
  generatePronunciationFeedback,
  generateLevelUpMessage,
  buildSystemPrompt,
};
