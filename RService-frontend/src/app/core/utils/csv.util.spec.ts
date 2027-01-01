import { describe, expect, it } from 'vitest';
import { buildCsvContent, escapeCsvCell } from './csv.util';

describe('csv.util', () => {
  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('Grade 12, STEM A')).toBe('"Grade 12, STEM A"');
    expect(escapeCsvCell('He said "OK"')).toBe('"He said ""OK"""');
    expect(escapeCsvCell(null)).toBe('');
  });

  it('builds CRLF-separated CSV output', () => {
    const csv = buildCsvContent(
      ['Name', 'Note'],
      [
        ['Juan Dela Cruz', 'Picked up, gate 1'],
        ['John King', 'On time'],
      ],
    );
    expect(csv).toBe('Name,Note\r\nJuan Dela Cruz,"Picked up, gate 1"\r\nJohn King,On time');
  });
});
