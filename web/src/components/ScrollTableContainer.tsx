'use client';

import TableContainer, { type TableContainerProps } from '@mui/material/TableContainer';
import { useEffect, useRef, useState, type ElementType } from 'react';

export interface ScrollTableContainerProps extends TableContainerProps {
  /** Nome da região rolável para leitores de tela. */
  label: string;
  component?: ElementType;
  variant?: 'outlined' | 'elevation';
}

/**
 * Tabela que rola na horizontal. Só recebe foco quando de fato transborda:
 * aí as setas do teclado rolam o conteúdo, sem parada extra de Tab nas demais.
 */
export default function ScrollTableContainer({ label, children, ...props }: ScrollTableContainerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setOverflowing(node.scrollWidth > node.clientWidth));
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <TableContainer
      ref={ref}
      {...props}
      {...(overflowing && { tabIndex: 0, role: 'region', 'aria-label': label, className: 'tactile-focusable' })}
    >
      {children}
    </TableContainer>
  );
}
