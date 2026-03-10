'use strict';

const { awardPoints, buildPointsMessage, POINTS } = require('../src/services/points');

function makeFakeStudent(overrides = {}) {
  return { points: 0, totalPoints: 0, streakCount: 0, ...overrides };
}

test('LESSON_COMPLETE awards 10 points', () => {
  const student = makeFakeStudent();
  const pts = awardPoints(student, 'LESSON_COMPLETE');
  expect(pts).toBe(10);
  expect(student.points).toBe(10);
  expect(student.totalPoints).toBe(10);
});

test('VOICE_PRACTICE awards 15 points', () => {
  const student = makeFakeStudent({ points: 10, totalPoints: 10 });
  const pts = awardPoints(student, 'VOICE_PRACTICE');
  expect(pts).toBe(15);
  expect(student.points).toBe(25);
});

test('WEEKLY_TEST awards 20 points', () => {
  const student = makeFakeStudent();
  const pts = awardPoints(student, 'WEEKLY_TEST');
  expect(pts).toBe(20);
});

test('unknown activity awards 0 points', () => {
  const student = makeFakeStudent();
  const pts = awardPoints(student, 'UNKNOWN_THING');
  expect(pts).toBe(0);
  expect(student.points).toBe(0);
});

test('buildPointsMessage includes discount for high streak', () => {
  const msg = buildPointsMessage(10, 100, 20);
  expect(msg).toContain('20%');
  expect(msg).toContain('100 total points');
});

test('buildPointsMessage has no discount below 15 streak', () => {
  const msg = buildPointsMessage(10, 50, 10);
  expect(msg).not.toContain('discount');
});
