import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLotteryTheme, M3_NEUTRAL } from './theme';
import { Lottery } from './types/domain';

/** O popup da extensão não usa o MUI: as cores são cópias em CSS e precisam acompanhar o tema. */
const css = readFileSync(new URL('../../extension/popup-app/src/styles/globals.css', import.meta.url), 'utf8');
const [light, dark] = css.split('@media (prefers-color-scheme: dark)');

function vars(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(`${selector} {`);
  const block = source.slice(start, source.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2].toUpperCase()]));
}

const popup = (scheme: 'light' | 'dark', lottery: Lottery) => {
  const own = `main[data-lottery="${lottery}"]`;
  const base = { ...vars(light, ':root'), ...(lottery === Lottery.MEGA_SENA ? {} : vars(light, own)) };
  if (scheme === 'light') return base;
  return { ...base, ...vars(dark, ':root'), ...(lottery === Lottery.MEGA_SENA ? {} : vars(dark, own)) };
};

describe.each(Object.values(Lottery))('cores do popup (%s)', (lottery) => {
  const theme = createLotteryTheme(lottery) as unknown as {
    colorSchemes: Record<'light' | 'dark', { palette: { primary: { main: string; contrastText: string }; error: { main: string } } }>;
  };

  it.each(['light', 'dark'] as const)('esquema %s: iguais às do tema da web', (scheme) => {
    const palette = theme.colorSchemes[scheme].palette;
    const colors = popup(scheme, lottery);
    expect(colors.primary).toBe(palette.primary.main.toUpperCase());
    expect(colors['on-primary']).toBe(palette.primary.contrastText.toUpperCase());
    expect(colors.error).toBe(palette.error.main.toUpperCase());
    expect(colors.surface).toBe(M3_NEUTRAL[scheme].surface);
    expect(colors['surface-high']).toBe(M3_NEUTRAL[scheme].surfaceContainerHigh);
    expect(colors['on-surface']).toBe(M3_NEUTRAL[scheme].onSurface);
    expect(colors['on-surface-variant']).toBe(M3_NEUTRAL[scheme].onSurfaceVariant);
    expect(colors.outline).toBe(M3_NEUTRAL[scheme].outline);
    expect(colors['outline-variant']).toBe(M3_NEUTRAL[scheme].outlineVariant);
  });
});
