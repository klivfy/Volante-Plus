import type { Metadata } from 'next';
import TactileLab from '@/components/tactile-ui/TactileLab';

export const metadata: Metadata = {
  title: 'Laboratório tátil — Volante+',
  description:
    'Laboratório de microinterações táteis do Volante+. Demonstra os padrões de interface; não altera o motor estatístico.',
};

export default function LaboratorioPage() {
  return <TactileLab />;
}
