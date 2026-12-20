'use client';

import Button, { type ButtonProps } from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';

export interface MorphActionButtonProps extends Omit<ButtonProps, 'children'> {
  idleLabel: string;
  busyLabel: string;
  busy: boolean;
}

/**
 * Botão de ação com largura estável: o rótulo troca no mesmo slot e o
 * progresso não empurra os vizinhos. O nome acessível continua sendo o texto
 * visível, para leitores de tela e para os testes de fluxo.
 */
export default function MorphActionButton({
  idleLabel,
  busyLabel,
  busy,
  disabled,
  ...props
}: MorphActionButtonProps) {
  return (
    <Button
      {...props}
      disabled={disabled || busy}
      aria-busy={busy}
      startIcon={busy ? <CircularProgress size={18} color="inherit" aria-hidden /> : props.startIcon}
      sx={{
        minWidth: 168,
        ...props.sx,
      }}
    >
      <span className="tactile-morph-slot">{busy ? busyLabel : idleLabel}</span>
    </Button>
  );
}
