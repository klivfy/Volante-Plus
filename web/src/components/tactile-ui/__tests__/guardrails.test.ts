import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const STYLE = join(__dirname, '../../../styles/motion.css');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : walk(path);
    return path.endsWith('.tsx') || path.endsWith('.css') ? [path] : [];
  });
}

describe('guardrails táteis', () => {
  it('não usa transition: all nem ease-in em entradas', () => {
    const files = [...walk(ROOT), STYLE];
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/transition:\s*all/);
      expect(source, file).not.toMatch(/ease-in(?!-)/);
    }
  });
});
