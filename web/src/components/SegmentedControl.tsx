'use client';

import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** Rótulo acessível do grupo. */
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * Controle segmentado único do app. O indicador desliza até o segmento ativo
 * em 120 ms, sem overshoot: a troca de modalidade e de modo é frequente.
 * Os botões continuam com `aria-pressed`, como o fluxo e2e já espera.
 */
export default function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const pill = pillRef.current;
    if (!root || !pill) return;

    const paint = () => {
      const selected = root.querySelector<HTMLElement>('.Mui-selected');
      if (!selected) return;
      const rootBox = root.getBoundingClientRect();
      const selectedBox = selected.getBoundingClientRect();
      const left = selectedBox.left - rootBox.left;
      const top = selectedBox.top - rootBox.top;
      // Largura real, não `scaleX`: a escala deformava os cantos em elipse.
      pill.style.width = `${selectedBox.width}px`;
      pill.style.height = `${selectedBox.height}px`;
      pill.style.transform = `translate(${left}px, ${top}px)`;
      pill.style.transition = reduced
        ? 'none'
        : 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)';
      // Daqui em diante a pílula é o fundo do item escolhido.
      root.dataset.painted = '';
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(root);
    return () => observer.disconnect();
  }, [value, options, reduced]);

  return (
    <Box ref={rootRef} className="tactile-segmented">
      <span ref={pillRef} className="tactile-segmented-pill" aria-hidden="true" />
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        sx={{
          border: 0,
          // Com o texto ampliado, os rótulos passam para outra linha em vez de cortar.
          flexWrap: 'wrap',
          '& .MuiToggleButton-root': {
            flex: '1 1 0',
            width: 'auto',
            minWidth: 'min-content',
            backgroundColor: 'transparent',
            borderColor: 'transparent',
            borderRadius: '9999px',
          },
          '& .MuiToggleButton-root.Mui-disabled': { borderColor: 'transparent' },
          '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
            backgroundColor: 'transparent',
            color: 'primary.contrastText',
          },
        }}
        onChange={(_, next: T | null) => {
          if (next !== null) onChange(next);
        }}
      >
        {options.map((option) => (
          <ToggleButton key={String(option.value)} value={option.value}>
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}
