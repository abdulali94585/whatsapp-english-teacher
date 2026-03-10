'use strict';

const { generateWeeklyReport, calculateConfidenceScore } = require('../src/services/progress');

function makeFakeStudent(overrides = {}) {
  return {
    name: 'Ravi',
    englishLevel: 1,
    streakCount: 5,
    longestStreak: 10,
    lessonsCompleted: 12,
    wordsLearned: 24,
    points: 120,
    totalPoints: 120,
    mistakeHistory: [],
    getTopWeaknesses() {
      const counts = {};
      for (const m of this.mistakeHistory) {
        counts[m.type] = (counts[m.type] || 0) + 1;
      }
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([type]) => type);
    },
    ...overrides,
  };
}

// ── generateWeeklyReport ──────────────────────────────────────────────────────

test('weekly report includes student name', () => {
  const student = makeFakeStudent();
  const report = generateWeeklyReport(student);
  expect(report).toContain('Ravi');
});

test('weekly report shows correct lesson count', () => {
  const student = makeFakeStudent({ lessonsCompleted: 7 });
  const report = generateWeeklyReport(student);
  expect(report).toContain('7');
});

test('weekly report shows streak', () => {
  const student = makeFakeStudent({ streakCount: 14 });
  const report = generateWeeklyReport(student);
  expect(report).toContain('14');
});

test('weekly report shows focus areas when there are weaknesses', () => {
  const student = makeFakeStudent({
    mistakeHistory: [
      { original: 'I go', corrected: 'I went', type: 'grammar' },
      { original: 'I go', corrected: 'I went', type: 'grammar' },
      { original: 'teh', corrected: 'the', type: 'spelling' },
    ],
  });
  const report = generateWeeklyReport(student);
  expect(report).toContain('Focus Areas');
  expect(report).toContain('Grammar');
});

test('weekly report has tip of the week', () => {
  const student = makeFakeStudent({ englishLevel: 2 });
  const report = generateWeeklyReport(student);
  expect(report).toContain('Tip');
});

// ── calculateConfidenceScore ──────────────────────────────────────────────────

test('confidence score is between 0 and 100', () => {
  const student = makeFakeStudent({ lessonsCompleted: 5, streakCount: 3, englishLevel: 1 });
  const score = calculateConfidenceScore(student);
  expect(score).toBeGreaterThanOrEqual(0);
  expect(score).toBeLessThanOrEqual(100);
});

test('more lessons = higher confidence', () => {
  const low  = makeFakeStudent({ lessonsCompleted: 1,  streakCount: 0, englishLevel: 0 });
  const high = makeFakeStudent({ lessonsCompleted: 20, streakCount: 20, englishLevel: 3 });
  expect(calculateConfidenceScore(high)).toBeGreaterThan(calculateConfidenceScore(low));
});

test('score caps at 100 for a power student', () => {
  const student = makeFakeStudent({
    lessonsCompleted: 100,
    streakCount: 100,
    englishLevel: 3,
    mistakeHistory: [],
  });
  expect(calculateConfidenceScore(student)).toBeLessThanOrEqual(100);
});
