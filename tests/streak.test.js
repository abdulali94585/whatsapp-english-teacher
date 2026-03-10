'use strict';

const { updateStreak, getStreakDiscount } = require('../src/services/streak');

function makeFakeStudent(overrides = {}) {
  return {
    streakCount: 0,
    longestStreak: 0,
    lastLessonDate: null,
    streakSavesUsed: 0,
    streakSaveMonth: -1,
    ...overrides,
  };
}

// ── updateStreak ──────────────────────────────────────────────────────────────

test('first lesson sets streak to 1', () => {
  const student = makeFakeStudent();
  const result = updateStreak(student);
  expect(student.streakCount).toBe(1);
  expect(result.streakCount).toBe(1);
  expect(result.isNewRecord).toBe(true);
});

test('consecutive day increments streak', () => {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const student = makeFakeStudent({ streakCount: 5, longestStreak: 5, lastLessonDate: yesterday });
  const result = updateStreak(student);
  expect(student.streakCount).toBe(6);
  expect(result.isNewRecord).toBe(true);
});

test('doing two lessons on same day does not increment streak', () => {
  const now = new Date();
  const student = makeFakeStudent({ streakCount: 3, longestStreak: 3, lastLessonDate: now });
  const result = updateStreak(student);
  expect(student.streakCount).toBe(3); // unchanged
  expect(result.message).toBeNull();
});

test('missed day with streak save available continues streak', () => {
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const student = makeFakeStudent({
    streakCount: 7,
    longestStreak: 7,
    lastLessonDate: twoDaysAgo,
    streakSavesUsed: 0,
    streakSaveMonth: new Date().getMonth(),
  });
  updateStreak(student);
  expect(student.streakCount).toBe(8); // streak saved
  expect(student.streakSavesUsed).toBe(1);
});

test('missed day with no saves remaining resets streak', () => {
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const student = makeFakeStudent({
    streakCount: 10,
    longestStreak: 10,
    lastLessonDate: twoDaysAgo,
    streakSavesUsed: 2,
    streakSaveMonth: new Date().getMonth(),
  });
  updateStreak(student);
  expect(student.streakCount).toBe(1); // reset
});

// ── getStreakDiscount ─────────────────────────────────────────────────────────

test('discount tiers are correct', () => {
  expect(getStreakDiscount(0)).toBe(0);
  expect(getStreakDiscount(14)).toBe(0);
  expect(getStreakDiscount(15)).toBe(10);
  expect(getStreakDiscount(20)).toBe(20);
  expect(getStreakDiscount(25)).toBe(30);
  expect(getStreakDiscount(30)).toBe(50);
  expect(getStreakDiscount(45)).toBe(50);
});
