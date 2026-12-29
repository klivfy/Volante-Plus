'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

export default function SectionAccordion({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <Accordion
      variant="outlined"
      disableGutters
      // Painéis separados: o MUI só arredonda o primeiro e o último.
      sx={{ '&.MuiAccordion-root': { borderRadius: '12px' }, '&::before': { display: 'none' } }}
      // A11y (heading-order): o MUI v9 embrulha o summary num <h3> default
      // (`MuiAccordion-heading`), o que pulava h1 → h3. O slot `heading`
      // permite alinhar ao h1 da página → h2 por seção.
      slotProps={{ heading: { component: 'h2' } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box>
          {/* O nível de heading vem do slot `heading` do Accordion (acima);
             o Typography aqui é só o texto do título. */}
          <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
          <Typography variant="caption" color="text.secondary">
            {subtitle}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}
