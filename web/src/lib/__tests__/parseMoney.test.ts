import { describe, expect, it } from 'vitest';
import { parseBrl } from '../parseMoney';

describe('parseBrl', () => {
  it.each([
    ['804', 804], ['804,00', 804], ['1.234,50', 1234.5], ['R$ 12', 12], ['12.5', 12.5], ['1.234', 1234], ['0', 0], ['7,5', 7.5],
  ])('%s', (text, value) => expect(parseBrl(text)).toBe(value));

  it.each(['', 'abc', '-5', '1,234', '1.23.4', '12,', '1e3'])('recusa "%s"', (text) => expect(parseBrl(text)).toBeNull());
});
