import type { Metadata } from 'next';

/** Metadados da rota /placar (o `page.tsx` é cliente). */
export const metadata: Metadata = {
  title: 'Placar de previsões — Volante+',
  description: 'A previsão de um modelo registrado, comparada com os resultados seguintes e com o acaso.',
};

export default function PlacarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
