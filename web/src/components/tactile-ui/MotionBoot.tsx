'use client';

import { useEffect } from 'react';
import { applyMotionVars } from './applyMotionVars';

/** Injeta as curvas de mola no documento para todas as telas do app. */
export default function MotionBoot() {
  useEffect(() => {
    applyMotionVars(document.documentElement);
  }, []);
  return null;
}
