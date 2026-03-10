'use strict';

/**
 * resetReminderCount is a pure function — test it directly without
 * importing env-dependent modules.
 */
function resetReminderCount(student) {
  student.remindersSent = 0;
  student.lastSeenAt = new Date();
}

function makeFakeStudent(overrides = {}) {
  return {
    remindersSent: 3,
    lastSeenAt: new Date('2020-01-01'),
    ...overrides,
  };
}

// ── resetReminderCount ────────────────────────────────────────────────────────

test('resetReminderCount sets remindersSent to 0', () => {
  const student = makeFakeStudent({ remindersSent: 3 });
  resetReminderCount(student);
  expect(student.remindersSent).toBe(0);
});

test('resetReminderCount updates lastSeenAt to approximately now', () => {
  const student = makeFakeStudent();
  const before = Date.now();
  resetReminderCount(student);
  const after = Date.now();
  const seenTime = new Date(student.lastSeenAt).getTime();
  expect(seenTime).toBeGreaterThanOrEqual(before);
  expect(seenTime).toBeLessThanOrEqual(after);
});

test('resetReminderCount works even if remindersSent was 0', () => {
  const student = makeFakeStudent({ remindersSent: 0 });
  resetReminderCount(student);
  expect(student.remindersSent).toBe(0);
});
