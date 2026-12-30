'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import SectionAccordion from '@/components/SectionAccordion';
import { generateClosure, offeredGuarantees } from '@/engine/closureDesigner';
import { BatchCoverage, closureTrevos, compareBatchCoverage } from '@/engine/coverageComparison';
import { hasTrevos, lotteryRules } from '@/engine/prizeRules';
import { Lottery } from '@/types/domain';
import { currency, integer } from './format';

/** Três algarismos: há chances abaixo de 0,1%, que uma casa decimal esconde. */
const chance = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumSignificantDigits: 3 });
const twoDigits = (n: number): string => String(n).padStart(2, '0');

interface Result {
  games: number[][];
  trevos?: [number, number][];
  guarantee: number;
  poolSize: number;
  coverage: BatchCoverage;
}

/**
 * Fechamento da modalidade em tela, com a chance comparada à de um lote sem
 * dezenas repetidas. Só no programa do Windows. A conta mais cara (15 dezenas)
 * fica abaixo de 0,2 s, por isso roda na própria tela.
 */
export default function CoverageSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const { numbersPerBet, maxSelection, numberUniverse } = lotteryRules(lottery);
  const guarantees = offeredGuarantees(lottery);
  const limits = { min: numbersPerBet + 1, max: maxSelection, universe: numberUniverse };
  const [input, setInput] = useState('');
  const [guarantee, setGuarantee] = useState(guarantees[0]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  function generate(): void {
    setError(null);
    setResult(null);
    const parts = input.split(/[,;\s]+/).filter(Boolean);
    const numbers = parts.map(Number);
    const fail = (key: string, values: Record<string, unknown> = {}): void =>
      setError(t(`advanced.coverage.${key}`, { ...limits, ...values }));

    if (parts.some((part) => !/^\d+$/.test(part))) return fail('invalidInput');
    const outside = numbers.find((n) => n < 1 || n > numberUniverse);
    if (outside !== undefined) return fail('outside', { number: outside });
    const repeated = numbers.find((n, i) => numbers.indexOf(n) !== i);
    if (repeated !== undefined) return fail('repeated', { number: repeated });
    if (numbers.length < limits.min || numbers.length > limits.max) {
      return fail('wrongCount', { count: numbers.length });
    }

    try {
      const games = generateClosure(lottery, numbers, guarantee).games.map((game) => game.numbers);
      const trevos = hasTrevos(lottery) ? closureTrevos(games.length) : undefined;
      const coverage = compareBatchCoverage(lottery, games, trevos?.map((pair) => [pair]));
      setResult({ games, trevos, guarantee, poolSize: numbers.length, coverage });
    } catch {
      setError(t('advanced.runError'));
    }
  }

  return (
    <SectionAccordion title={t('advanced.coverage.title')} subtitle={t('advanced.coverage.subtitle')}>
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          {t('advanced.coverage.explanation')}
        </Typography>
        <TextField
          label={t('advanced.coverage.inputLabel', limits)}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setResult(null);
          }}
          fullWidth
        />
        <TextField
          select
          label={t('advanced.coverage.guaranteeLabel')}
          value={guarantee}
          onChange={(event) => {
            setGuarantee(Number(event.target.value));
            setResult(null);
          }}
          fullWidth
        >
          {guarantees.map((hits) => (
            <MenuItem key={hits} value={hits}>
              {t('advanced.coverage.guaranteeOption', { hits })}
            </MenuItem>
          ))}
        </TextField>
        <Button variant="outlined" onClick={generate}>
          {t('advanced.coverage.generate')}
        </Button>

        {error && <Alert severity="error">{error}</Alert>}
        {result && <CoverageResult result={result} />}
      </Stack>
    </SectionAccordion>
  );
}

function CoverageResult({ result }: { result: Result }) {
  const { t } = useTranslation();
  const { games, trevos, guarantee, poolSize, coverage } = result;

  return (
    <Stack spacing={1}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {t('advanced.coverage.summary', {
          games: integer.format(coverage.gamesCount),
          cost: currency.format(coverage.cost),
        })}
      </Typography>
      <Typography variant="body2">
        {t('advanced.coverage.guarantee', { hits: guarantee, total: poolSize })}
      </Typography>
      {trevos && guarantee < 4 && (
        <Typography variant="body2">{t('advanced.coverage.needsTrevo', { hits: guarantee })}</Typography>
      )}
      <Alert severity="info">
        <Typography variant="body2">
          {t('advanced.coverage.closureChance', { chance: chance.format(coverage.anyPrize) })}
        </Typography>
        <Typography variant="body2">
          {coverage.disjointAnyPrize === null
            ? t('advanced.coverage.noComparison', { games: integer.format(coverage.gamesCount) })
            : t('advanced.coverage.disjointChance', {
                games: integer.format(coverage.gamesCount),
                cost: currency.format(coverage.cost),
                chance: chance.format(coverage.disjointAnyPrize),
              })}
        </Typography>
        <Typography variant="body2" sx={{ mt: 1 }}>
          {t('advanced.coverage.verdict')}
        </Typography>
      </Alert>
      <Box
        role="region"
        aria-label={t('advanced.coverage.gamesLabel')}
        tabIndex={0}
        sx={{ maxHeight: 320, overflowY: 'auto' }}
      >
        {games.map((game, index) => (
          <Typography key={index} variant="body2" sx={{ fontFamily: 'monospace' }}>
            {game.map(twoDigits).join(' · ')}
            {trevos && ` | ${t('advanced.coverage.trevos', { pair: trevos[index].join(' e ') })}`}
          </Typography>
        ))}
      </Box>
    </Stack>
  );
}
