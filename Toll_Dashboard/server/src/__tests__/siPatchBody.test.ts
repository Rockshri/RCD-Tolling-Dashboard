// CR-09 §9 unit test for the PATCH /api/si/works/:plazaId zod body schema.
// Pure schema test — no DB, no supertest.

import { describe, expect, it } from 'vitest';
import { siPatchBodySchema } from '../routes/si.js';

describe('siPatchBodySchema', () => {
  it('accepts a non-empty values map with strings and nulls', () => {
    const r = siPatchBodySchema.safeParse({
      values: { ms_wim: 'ok', swb: null },
    });
    expect(r.success).toBe(true);
  });

  it('rejects an empty values map', () => {
    const r = siPatchBodySchema.safeParse({ values: {} });
    expect(r.success).toBe(false);
  });

  it('rejects a missing values field', () => {
    const r = siPatchBodySchema.safeParse({});
    expect(r.success).toBe(false);
  });

  it('rejects unknown top-level keys (.strict())', () => {
    const r = siPatchBodySchema.safeParse({
      values: { ms_wim: 'x' },
      extra: true,
    });
    expect(r.success).toBe(false);
  });

  it('rejects non-string / non-null cell values', () => {
    const r = siPatchBodySchema.safeParse({
      values: { ms_wim: 42 },
    });
    expect(r.success).toBe(false);
  });

  it('accepts whitespace strings — trimming happens in the handler, not the schema', () => {
    const r = siPatchBodySchema.safeParse({
      values: { ms_wim: '   ' },
    });
    expect(r.success).toBe(true);
  });
});
