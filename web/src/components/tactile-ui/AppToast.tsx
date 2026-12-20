'use client';

import { useEffect } from 'react';

export interface AppToastProps {
  message: string | null;
  onClose: () => void;
}

/** Aviso curto acima da barra inferior, com entrada por opacidade e transform. */
export default function AppToast({ message, onClose }: AppToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, 4000);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  return (
    <div className="tactile-toast-stack" role="status">
      <div className="tactile-toast tactile-app-toast">{message}</div>
    </div>
  );
}
