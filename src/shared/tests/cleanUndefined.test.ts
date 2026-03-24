import { describe, expect, it } from 'vitest';
import { cleanUndefined } from '../utils/cleanUndefined';

describe('cleanUndefined', () => {
  it('removes undefined keys recursively and preserves null/date', () => {
    const sampleDate = new Date('2026-03-08T00:00:00.000Z');
    const input = {
      keep: 'ok',
      drop: undefined,
      nested: {
        keepNested: 42,
        dropNested: undefined,
        nullValue: null,
      },
      list: [1, undefined, { x: undefined, y: 'yes' }],
      when: sampleDate,
    };

    const output = cleanUndefined(input) as Record<string, unknown>;

    expect(output).toEqual({
      keep: 'ok',
      nested: {
        keepNested: 42,
        nullValue: null,
      },
      list: [1, undefined, { y: 'yes' }],
      when: sampleDate,
    });
  });

  it('returns primitives unchanged', () => {
    expect(cleanUndefined('text')).toBe('text');
    expect(cleanUndefined(7)).toBe(7);
    expect(cleanUndefined(null)).toBeNull();
  });
});
