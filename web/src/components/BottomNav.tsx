'use client';

import AnalyticsIcon from '@mui/icons-material/Analytics';
import CasinoIcon from '@mui/icons-material/Casino';
import InfoIcon from '@mui/icons-material/Info';
import ScienceIcon from '@mui/icons-material/Science';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Paper from '@mui/material/Paper';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { BOTTOM_NAV_HEIGHT, NAV_SIDE_SPACE } from './navigation';

const DESTINATIONS = [
  { labelKey: 'nav.volante', href: '/', icon: <CasinoIcon /> },
  { labelKey: 'nav.backtesting', href: '/backtesting', icon: <AnalyticsIcon /> },
  { labelKey: 'nav.avancado', href: '/analise-avancada', icon: <ScienceIcon /> },
  { labelKey: 'nav.sobre', href: '/sobre', icon: <InfoIcon /> },
] as const;

/** Telas abertas a partir de um destino da barra, que continua marcado nelas. */
const PARENT: Readonly<Record<string, string>> = {
  '/placar': '/analise-avancada',
  '/meus-jogos': '/',
};

/** Navegação principal: barra embaixo no celular, menu à esquerda a partir de 900 px (só CSS). */
export default function BottomNav() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const currentIndex = DESTINATIONS.findIndex((destination) => destination.href === (PARENT[pathname] ?? pathname));

  return (
    <Paper
      component="nav"
      aria-label={t('nav.label')}
      elevation={3}
      square
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: { xs: 0, md: 'auto' },
        top: { md: 0 },
        width: { md: NAV_SIDE_SPACE },
        pl: { md: 'env(safe-area-inset-left)' },
        overflowY: { md: 'auto' },
        zIndex: (theme) => theme.zIndex.appBar,
      }}
    >
      {/*
        Links reais (`component={Link}`) em vez de `onChange` + `router.push`:
        cada item vira um <a> navegável — semântica correta para leitores de
        tela, abrir em nova aba/janela e middle-click. A seleção continua sendo derivada do pathname, que é a única
        fonte da verdade; sem `onChange`, o click só navega (o Next cuida do
        resto) e a troca de rota re-renderiza com o novo índice.
      */}
      <BottomNavigation showLabels value={currentIndex === -1 ? 0 : currentIndex} sx={{
          height: { xs: BOTTOM_NAV_HEIGHT, md: 'auto' },
          flexDirection: { md: 'column' },
          gap: { md: 1 },
          pt: { md: 3 },
          // A cor vem do Paper: no menu lateral, os itens não ocupam a altura toda.
          bgcolor: 'transparent',
          '& .MuiBottomNavigationAction-root': { flex: { md: '0 0 auto' }, minHeight: { md: 64 } },
        }}
      >
        {DESTINATIONS.map((destination, index) => (
          <BottomNavigationAction
            key={destination.href}
            component={Link}
            href={destination.href}
            aria-current={index !== currentIndex ? undefined : destination.href === pathname ? 'page' : 'true'}
            // Sem prefetch: o Next baixava e executava o código das outras
            // telas durante a abertura desta.
            prefetch={false}
            label={t(destination.labelKey)}
            icon={destination.icon}
          />
        ))}
      </BottomNavigation>
    </Paper>
  );
}
