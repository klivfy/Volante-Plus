'use client';

import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { KeyboardEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScoreboardRow } from '@/engine/evidence/scoreboard';
import { formatIsoDate } from '@/lib/formatDate';

const HEIGHT = 220;
const MARGIN = { top: 24, right: 12, bottom: 28, left: 32 };
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface EvidenceChartProps {
  /** Concursos contados, do mais antigo ao mais novo. */
  rows: readonly ScoreboardRow[];
  threshold: number;
}

/**
 * Evidência depois de cada concurso, em escala linear e com o limite à vista:
 * a distância até ele não pode parecer menor do que é. A tabela da página traz
 * os mesmos valores.
 */
export default function EvidenceChart({ rows, threshold }: EvidenceChartProps) {
  const { t } = useTranslation();
  const { vars } = useTheme();
  const palette = vars!.palette;
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    const node = boxRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const lastIndex = rows.length - 1;
  const index = Math.min(picked ?? lastIndex, lastIndex);
  const row = rows[index];
  const peak = Math.max(...rows.map(({ evidence }) => evidence));
  const top = Math.max(threshold, peak) * 1.05;
  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (i: number): number => MARGIN.left + (i / lastIndex) * plotWidth;
  const y = (value: number): number => MARGIN.top + plotHeight * (1 - value / top);
  const line = rows.map(({ evidence }, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(evidence).toFixed(1)}`).join('');
  const ticks = [0, threshold / 3, (threshold * 2) / 3, threshold];

  function handlePointer(event: PointerEvent<SVGSVGElement>): void {
    const { left } = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - left - MARGIN.left) / plotWidth;
    setPicked(Math.round(Math.min(1, Math.max(0, ratio)) * lastIndex));
  }

  function handleKey(event: KeyboardEvent): void {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: lastIndex }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPicked(Math.min(lastIndex, Math.max(0, next)));
  }

  const text = { fill: palette.text.secondary, fontSize: '0.75rem' };
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h3">
        {t('scoreboard.chartTitle', { first: rows[0].contestNumber, last: rows[lastIndex].contestNumber })}
      </Typography>
      {/* A leitura fica fora do gráfico, no mesmo lugar: não cobre a linha nem sai da tela. */}
      <Typography variant="body2" color="text.secondary" data-testid="evidence-readout" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {t('scoreboard.chartReadout', {
          contest: row.contestNumber,
          date: formatIsoDate(row.date),
          evidence: decimal.format(row.evidence),
        })}
      </Typography>
      <Box
        ref={boxRef}
        className="tactile-focusable"
        role="slider"
        tabIndex={0}
        aria-label={t('scoreboard.chartLabel', { threshold })}
        aria-valuemin={0}
        aria-valuemax={lastIndex}
        aria-valuenow={index}
        aria-valuetext={t('scoreboard.chartReadout', {
          contest: row.contestNumber,
          date: formatIsoDate(row.date),
          evidence: decimal.format(row.evidence),
        })}
        onKeyDown={handleKey}
        onBlur={() => setPicked(null)}
        sx={{ height: HEIGHT, borderRadius: 1 }}
      >
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            aria-hidden
            style={{ display: 'block', touchAction: 'pan-y' }}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setPicked(null);
            }}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke={tick === threshold ? palette.text.secondary : palette.divider}
                  strokeDasharray={tick === threshold ? '6 4' : undefined}
                />
                <text x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" style={text}>{tick}</text>
              </g>
            ))}
            <text x={width - MARGIN.right} y={y(threshold) - 8} textAnchor="end" style={text}>
              {t('scoreboard.chartThreshold', { threshold })}
            </text>
            <text x={MARGIN.left} y={HEIGHT - 8} style={text}>{rows[0].contestNumber}</text>
            <text x={width - MARGIN.right} y={HEIGHT - 8} textAnchor="end" style={text}>{rows[lastIndex].contestNumber}</text>
            {picked !== null && (
              <line x1={x(index)} x2={x(index)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} stroke={palette.text.secondary} />
            )}
            <path d={line} fill="none" stroke={palette.primary.main} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <circle
              cx={x(index)}
              cy={y(row.evidence)}
              r={5}
              fill={palette.primary.main}
              stroke={palette.background.default}
              strokeWidth={2}
            />
          </svg>
        )}
      </Box>
    </Box>
  );
}
