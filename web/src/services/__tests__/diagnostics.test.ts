import { afterEach, describe, expect, it, vi } from 'vitest';
import { diagnosticsConsented, loadDiagnosticsWhenIdle } from '../diagnostics';
import { CONSENT_STORAGE_KEY } from '../consent';

describe('diagnostics consent', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fails closed when access to storage itself throws', () => {
    vi.stubGlobal('window', { get localStorage() { throw new Error('blocked'); } });
    expect(diagnosticsConsented()).toBe(false);
  });

  it('rechecks revoked consent before deferred initialization', () => {
    let granted = true;
    let idle: (() => void) | undefined;
    const getItem = vi.fn((key: string) => key === CONSENT_STORAGE_KEY
      ? JSON.stringify({ version: 1, decidedAt: '2026-12-12', analiticos: false, diagnosticos: granted, marketing: false }) : null);
    vi.stubGlobal('window', {
      localStorage: { getItem },
      requestIdleCallback: (callback: () => void) => { idle = callback; },
    });
    loadDiagnosticsWhenIdle();
    expect(idle).toBeTypeOf('function');
    granted = false;
    idle?.();
    expect(getItem).toHaveBeenCalledTimes(2);
    expect(diagnosticsConsented()).toBe(false);
  });
});
