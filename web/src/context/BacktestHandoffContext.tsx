'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import { INITIAL_HANDOFF, VolanteHandoffState } from '@/lib/volanteHandoff';

interface BacktestHandoffContextType {
  state: VolanteHandoffState;
  update: React.Dispatch<React.SetStateAction<VolanteHandoffState>>;
}

const BacktestHandoffContext = createContext<BacktestHandoffContextType | undefined>(undefined);

/** Guarda, só em memória, o que o backtest passa para o Volante (ver `lib/volanteHandoff`). */
export function BacktestHandoffProvider({ children }: { children: React.ReactNode }) {
  const [state, update] = useState(INITIAL_HANDOFF);
  const value = useMemo(() => ({ state, update }), [state]);
  return <BacktestHandoffContext.Provider value={value}>{children}</BacktestHandoffContext.Provider>;
}

export function useBacktestHandoff() {
  const context = useContext(BacktestHandoffContext);
  if (!context) {
    throw new Error('useBacktestHandoff deve ser usado dentro de BacktestHandoffProvider');
  }
  return context;
}
