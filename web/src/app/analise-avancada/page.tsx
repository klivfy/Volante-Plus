'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';
import LotterySelector from '@/components/LotterySelector';
import { IS_DESKTOP } from '@/config/platform';
import { Lottery } from '@/types/domain';
import { trackLotterySelection } from '@/services/analytics';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import BenchmarkSection from './BenchmarkSection';
import CoverageSection from './CoverageSection';
import ExpectedValueSection from './ExpectedValueSection';
import FairnessSection from './FairnessSection';
import NextContestValueSection from './NextContestValueSection';
import NullTestSection from './NullTestSection';
import PowerAnalysisSection from './PowerAnalysisSection';
import WheelingSection from './WheelingSection';

/**
 * Tela "Análise Avançada": expõe, sem alterar nenhuma tela existente, os
 * módulos de validação estatística mais rigorosa descritos no documento de
 * extensão (poder estatístico, walk-forward multi-corte, benchmark de
 * estratégias com correção de múltiplas comparações, testes de fairness do
 * próprio sorteio, wheeling systems e EV/Kelly).
 *
 * Cada seção fica no próprio arquivo e computa sob demanda. Os cálculos
 * pesados rodam em `workers/advanced.worker.ts`, fora da thread da tela.
 */
export default function AnaliseAvancadaPage() {
  const { t } = useTranslation();
  const { lottery: themeLottery, setLottery: setThemeLottery } = useLotteryTheme();
  // Mesmo contrato das telas / e /backtesting: abre na modalidade do tema
  // global, não na Mega-Sena fixa.
  const [lottery, setLottery] = useState<Lottery>(pageLottery(themeLottery));

  // Mesmo contrato das telas / e /backtesting: a troca recolore o tema global
  // e registra o evento de telemetria — não é só estado local desta página.
  const handleLotteryChange = (newLottery: Lottery) => {
    setLottery(newLottery);
    setThemeLottery(newLottery);
    trackLotterySelection(newLottery);
  };

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3, pb: 10 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('advanced.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('advanced.subtitle')}
          </Typography>
        </Box>

        <LotterySelector value={lottery} onChange={handleLotteryChange} />

        <Box>
          <Typography variant="body2" color="text.secondary">
            {t('scoreboard.entry')}
          </Typography>
          <Button component={NextLink} href="/placar" variant="outlined" sx={{ mt: 1 }}>
            {t('scoreboard.open')}
          </Button>
        </Box>

        <PowerAnalysisSection lottery={lottery} />
        <FairnessSection lottery={lottery} />
        {IS_DESKTOP && <NullTestSection lottery={lottery} />}
        <BenchmarkSection key={lottery} lottery={lottery} />
        {IS_DESKTOP ? <CoverageSection key={lottery} lottery={lottery} /> : <WheelingSection />}
        {IS_DESKTOP ? (
          <NextContestValueSection lottery={lottery} />
        ) : (
          <ExpectedValueSection lottery={lottery} />
        )}
      </Stack>
    </Container>
  );
}
