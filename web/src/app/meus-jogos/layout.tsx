import type { Metadata } from 'next';

/** Metadados da rota /meus-jogos (o `page.tsx` é cliente). */
export const metadata: Metadata = {
  title: 'Meus jogos, Volante+',
  description: 'Os lotes de jogos que você guardou neste aparelho.',
};

export default function MeusJogosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
