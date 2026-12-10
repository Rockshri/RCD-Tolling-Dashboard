import { describe, expect, it } from 'vitest';
import { normaliseIndianMobile } from '../lib/labels.js';

describe('normaliseIndianMobile (CR-04)', () => {
  it('strips spaces, hyphens, parens and plus sign', () => {
    expect(normaliseIndianMobile('98765 43210')).toBe('9876543210');
    expect(normaliseIndianMobile('+91-98765-43210')).toBe('9876543210');
    expect(normaliseIndianMobile('(98765) 43210')).toBe('9876543210');
  });

  it('strips 91 and 0 prefixes', () => {
    expect(normaliseIndianMobile('919876543210')).toBe('9876543210');
    expect(normaliseIndianMobile('09876543210')).toBe('9876543210');
  });

  it('accepts bare 10-digit mobile starting 6, 7, 8 or 9', () => {
    expect(normaliseIndianMobile('6123456789')).toBe('6123456789');
    expect(normaliseIndianMobile('7123456789')).toBe('7123456789');
    expect(normaliseIndianMobile('8123456789')).toBe('8123456789');
    expect(normaliseIndianMobile('9123456789')).toBe('9123456789');
  });

  it('rejects mobile starting with 0-5 (landline / invalid)', () => {
    expect(normaliseIndianMobile('5123456789')).toBeNull();
    expect(normaliseIndianMobile('0123456789')).toBeNull();
    expect(normaliseIndianMobile('4123456789')).toBeNull();
  });

  it('rejects wrong length', () => {
    expect(normaliseIndianMobile('98765')).toBeNull(); // 5 digits
    expect(normaliseIndianMobile('987654321')).toBeNull(); // 9 digits
    expect(normaliseIndianMobile('98765432100')).toBeNull(); // 11 digits (not 91 prefix)
  });

  it('rejects non-digits', () => {
    expect(normaliseIndianMobile('98765abcde')).toBeNull();
    expect(normaliseIndianMobile('abcdefghij')).toBeNull();
  });

  it('handles empty / null input', () => {
    expect(normaliseIndianMobile('')).toBeNull();
    expect(normaliseIndianMobile(null)).toBeNull();
    expect(normaliseIndianMobile(undefined)).toBeNull();
  });
});
