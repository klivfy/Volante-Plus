'use client';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';

export default function SobrePage() {
  const { t } = useTranslation();

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('sobre.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t('sobre.subtitle')}
          </Typography>
        </Box>

        <Box>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
            {t('sobre.missionTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('sobre.missionBody')}
          </Typography>
        </Box>

        <Box>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
            {t('sobre.howTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('sobre.howBody')}
          </Typography>
        </Box>

        <Box>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
            {t('sobre.backtestTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('sobre.backtestBody')}
          </Typography>
        </Box>

        {/* LGPD: caminho visível do Sobre para a política + ferramentas do
            titular (rodapé e banner também apontam para /privacidade). */}
        <Box>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
            {t('sobre.privacyTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {t('sobre.privacyBody')}
          </Typography>
          <Button component={NextLink} href="/privacidade" variant="outlined" size="small">
            {t('sobre.privacyLink')}
          </Button>
        </Box>

        <Box>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
            {t('sobre.labTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {t('sobre.labBody')}
          </Typography>
          <Button component={NextLink} href="/laboratorio" variant="outlined" size="small">
            {t('sobre.labLink')}
          </Button>
        </Box>
      </Stack>
    </Container>
  );
}
