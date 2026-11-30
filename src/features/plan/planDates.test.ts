import { describe, expect, it } from 'vitest';
import { localDateString, parseLocalDate, planDayStart, planDays } from './planDates';

const NOW = new Date(2026, 10, 30, 15, 45).getTime(); // 30 Nov 2026, 15:45 local

describe('planDays', () => {
  it('counts the days from today to the day before the exam', () => {
    expect(planDays('2026-12-07', NOW)).toEqual({
      days: 7,
      startsAt: new Date(2026, 10, 30).getTime(),
    });
    expect(planDays('2026-12-01', NOW).days).toBe(1);
  });

  it('keeps between 1 and 14 days', () => {
    expect(planDays('2026-11-30', NOW).days).toBe(1);
    expect(planDays('2027-03-01', NOW).days).toBe(14);
    expect(planDays('not a date', NOW).days).toBe(1);
  });
});

describe('local dates', () => {
  it('round-trips the date input format and moves across months', () => {
    expect(localDateString(NOW, 1)).toBe('2026-12-01');
    expect(parseLocalDate('2026-12-01')).toBe(new Date(2026, 11, 1).getTime());
    expect(parseLocalDate('01/12/2026')).toBeNull();
    expect(planDayStart(new Date(2026, 10, 30).getTime(), 2)).toBe(new Date(2026, 11, 2).getTime());
  });
});
