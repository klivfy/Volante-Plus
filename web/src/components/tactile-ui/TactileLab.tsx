'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import '@/styles/motion.css';
import { applyMotionVars } from './applyMotionVars';
import ElasticSwitch from './ElasticSwitch';
import HoldToConfirm from './HoldToConfirm';
import MagneticButton from './MagneticButton';
import SlidingTabs from './SlidingTabs';
import SkeletonReveal from './SkeletonReveal';
import MorphButton from './MorphButton';
import OriginPopover from './OriginPopover';
import ExpandableSearch from './ExpandableSearch';
import VelocitySlider from './VelocitySlider';
import LiquidHeart from './LiquidHeart';
import OptimisticToggle from './OptimisticToggle';
import InlineValidation from './InlineValidation';
import RollingTicker from './RollingTicker';
import SharedElementCard from './SharedElementCard';
import RubberSheet from './RubberSheet';
import StackedToasts from './StackedToasts';
import GravityDrop from './GravityDrop';
import AnchoredPopover from './AnchoredPopover';
import ViewTransitionDemo from './ViewTransitionDemo';
import AiStreamPanel from './AiStreamPanel';

function Demo({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <Box component="section" className="tactile-card tactile-reveal">
      <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {note}
      </Typography>
      {children}
    </Box>
  );
}

export default function TactileLab() {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const [switchOn, setSwitchOn] = useState(false);
  const [tab, setTab] = useState('treino');
  const [loading, setLoading] = useState(true);
  const [slider, setSlider] = useState(42);
  const [liked, setLiked] = useState(false);
  const [ticker, setTicker] = useState(1280);
  const [sheetOpen, setSheetOpen] = useState(false);
  const failNext = useRef(true);

  useEffect(() => {
    if (rootRef.current) applyMotionVars(rootRef.current);
    const timer = window.setTimeout(() => setLoading(false), 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3 }}>
      <Box
        ref={rootRef}
        className="tactile-root tactile-lab"
        sx={{
          transform: sheetOpen ? 'scale(0.96)' : 'scale(1)',
          transformOrigin: 'center top',
          transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <Stack spacing={2}>
          <Box>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
              {t('laboratorio.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {t('laboratorio.subtitle')}
            </Typography>
          </Box>

          <Demo title={t('laboratorio.switchTitle')} note={t('laboratorio.switchNote')}>
            <ElasticSwitch
              checked={switchOn}
              onCheckedChange={setSwitchOn}
              label={t('laboratorio.switchLabel')}
            />
          </Demo>

          <Demo title={t('laboratorio.holdTitle')} note={t('laboratorio.holdNote')}>
            <HoldToConfirm
              label={t('laboratorio.holdLabel')}
              confirmLabel={t('laboratorio.holdDone')}
              onConfirm={() => undefined}
            />
          </Demo>

          <Demo title={t('laboratorio.magnetTitle')} note={t('laboratorio.magnetNote')}>
            <MagneticButton>{t('laboratorio.magnetLabel')}</MagneticButton>
          </Demo>

          <Demo title={t('laboratorio.tabsTitle')} note={t('laboratorio.tabsNote')}>
            <SlidingTabs
              ariaLabel={t('laboratorio.tabsLabel')}
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'treino', label: t('laboratorio.tabTrain') },
                { id: 'validacao', label: t('laboratorio.tabValid') },
                { id: 'controle', label: t('laboratorio.tabControl') },
              ]}
            />
          </Demo>

          <Demo title={t('laboratorio.skeletonTitle')} note={t('laboratorio.skeletonNote')}>
            <SkeletonReveal loading={loading} minHeight={88}>
              <Typography>{t('laboratorio.skeletonBody')}</Typography>
            </SkeletonReveal>
            <Box sx={{ mt: 1 }}>
              <button
                type="button"
                className="tactile-btn tactile-btn-outlined tactile-focusable"
                onClick={() => {
                  setLoading(true);
                  window.setTimeout(() => setLoading(false), 900);
                }}
              >
                {t('laboratorio.skeletonReload')}
              </button>
            </Box>
          </Demo>

          <Demo title={t('laboratorio.morphTitle')} note={t('laboratorio.morphNote')}>
            <MorphButton
              idleLabel={t('laboratorio.morphIdle')}
              onRun={() => new Promise((resolve) => window.setTimeout(resolve, 900))}
            />
          </Demo>

          <Demo title={t('laboratorio.popoverTitle')} note={t('laboratorio.popoverNote')}>
            <OriginPopover
              triggerLabel={t('laboratorio.popoverTrigger')}
              items={[
                { id: 'copiar', label: t('laboratorio.popoverCopy') },
                { id: 'exportar', label: t('laboratorio.popoverExport') },
                { id: 'limpar', label: t('laboratorio.popoverClear') },
              ]}
            />
          </Demo>

          <Demo title={t('laboratorio.searchTitle')} note={t('laboratorio.searchNote')}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', minHeight: 44 }}>
              <ExpandableSearch placeholder={t('laboratorio.searchPlaceholder')} />
            </Box>
          </Demo>

          <Demo title={t('laboratorio.sliderTitle')} note={t('laboratorio.sliderNote')}>
            <VelocitySlider
              value={slider}
              onChange={setSlider}
              label={t('laboratorio.sliderLabel')}
            />
          </Demo>

          <Demo title={t('laboratorio.heartTitle')} note={t('laboratorio.heartNote')}>
            <LiquidHeart liked={liked} onLikedChange={setLiked} label={t('laboratorio.heartLabel')} />
          </Demo>

          <Demo title={t('laboratorio.optimisticTitle')} note={t('laboratorio.optimisticNote')}>
            <OptimisticToggle
              label={t('laboratorio.optimisticLabel')}
              persist={async () => {
                await new Promise((resolve) => window.setTimeout(resolve, 400));
                if (failNext.current) {
                  failNext.current = false;
                  throw new Error('fail');
                }
              }}
            />
          </Demo>

          <Demo title={t('laboratorio.nudgeTitle')} note={t('laboratorio.nudgeNote')}>
            <InlineValidation />
          </Demo>

          <Demo title={t('laboratorio.tickerTitle')} note={t('laboratorio.tickerNote')}>
            <RollingTicker value={ticker} label={t('laboratorio.tickerLabel')} />
            <Box sx={{ mt: 1 }}>
              <button
                type="button"
                className="tactile-btn tactile-focusable"
                onClick={() => setTicker((value) => value + 37)}
              >
                {t('laboratorio.tickerBump')}
              </button>
            </Box>
          </Demo>

          <Demo title={t('laboratorio.sharedTitle')} note={t('laboratorio.sharedNote')}>
            <SharedElementCard
              cards={[
                {
                  id: 'mega',
                  title: t('lottery.megaSena'),
                  body: t('laboratorio.sharedBody'),
                },
                {
                  id: 'quina',
                  title: t('lottery.quina'),
                  body: t('laboratorio.sharedBody'),
                },
              ]}
            />
          </Demo>

          <Demo title={t('laboratorio.sheetTitle')} note={t('laboratorio.sheetNote')}>
            <button
              type="button"
              className="tactile-btn tactile-focusable"
              onClick={() => setSheetOpen(true)}
            >
              {t('laboratorio.sheetOpen')}
            </button>
          </Demo>

          <Demo title={t('laboratorio.toastTitle')} note={t('laboratorio.toastNote')}>
            <StackedToasts />
          </Demo>

          <Demo title={t('laboratorio.dropTitle')} note={t('laboratorio.dropNote')}>
            <GravityDrop />
          </Demo>

          <Demo title={t('laboratorio.anchorTitle')} note={t('laboratorio.anchorNote')}>
            <AnchoredPopover />
          </Demo>

          <Demo title={t('laboratorio.viewTitle')} note={t('laboratorio.viewNote')}>
            <ViewTransitionDemo />
          </Demo>

          <Demo title={t('laboratorio.aiTitle')} note={t('laboratorio.aiNote')}>
            <AiStreamPanel />
          </Demo>
        </Stack>
      </Box>
      <RubberSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t('laboratorio.sheetTitle')}
      >
        <Typography variant="body2" sx={{ mb: 2 }}>
          {t('laboratorio.sheetBody')}
        </Typography>
      </RubberSheet>
    </Container>
  );
}
