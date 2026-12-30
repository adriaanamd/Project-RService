import { describe, expect, it } from 'vitest';
import { formatFreshness, getInitials } from './initials.util';

describe('initials.util', () => {
  it('extracts up to 3 initials matching Capstone JDC pin format', () => {
    expect(getInitials('Juan Dela Cruz')).toBe('JDC');
    expect(getInitials('John Andrei King')).toBe('JAK');
    expect(getInitials('Marianne Sylvia')).toBe('MS');
    expect(getInitials('Adriaan')).toBe('AD');
    expect(getInitials('')).toBe('RS');
  });

  it('marks locations 60 seconds or older as stale', () => {
    const now = Date.parse('2026-12-30T12:01:00Z');
    expect(formatFreshness('2026-12-30T12:00:55Z', now)).toEqual({
      label: 'Just now',
      isStale: false,
    });
    expect(formatFreshness('2026-12-30T12:00:20Z', now)).toEqual({
      label: '40s ago',
      isStale: false,
    });
    expect(formatFreshness('2026-12-30T11:59:55Z', now)).toEqual({
      label: '1m ago',
      isStale: true,
    });
  });
});
