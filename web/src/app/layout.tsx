import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "@/styles/motion.css";
import ThemeProvider from "./providers";
import BottomNav from "@/components/BottomNav";
import SkipLink from "@/components/SkipLink";
import SplashScreen from "@/components/SplashScreen";
import SiteFooter from "@/components/SiteFooter";
import MotionBoot from "@/components/tactile-ui/MotionBoot";
import { CONSENT_STORAGE_KEY } from "@/services/consent";
import PlausibleScript from "@/components/PlausibleScript";
import { NAV_BOTTOM_SPACE, NAV_SIDE_SPACE } from "@/components/navigation";

/**
 * Google Sans Flex (OFL-1.1, ver `src/fonts/OFL.txt`): variável 100–900,
 * auto-hospedada. O `next/font/local` injeta o `@font-face` com preload e
 * cria a variável `--font-google-sans-flex` no `<html>`, consumida pela
 * pilha tipográfica do tema (`theme.ts`). Auto-hospedar mantém o app sem
 * requisição de fonte a terceiros (LGPD) e funcional offline (PWA).
 */
const googleSansFlex = localFont({
  src: "../fonts/GoogleSansFlex.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-google-sans-flex",
});

export const metadata: Metadata = {
  title: "Volante+: análise de loterias",
  description:
    "Aplicação web para análise e geração de jogos de loterias usando backtesting e desempenho histórico",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Volante+",
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    // Ícone de "tile" ao fixar o PWA na tela Iniciar do Windows. Caminho
    // adaptado para /icon-144x144.png (em vez de /icons/icon-144.png) para
    // seguir a mesma convenção dos outros ícones do manifest, todos na raiz
    // de public/.
    "msapplication-TileImage": "/icon-144x144.png",
    // Cor da marca (verde Mega-Sena tone 40 M3, `theme.ts#BRAND`), não o roxo
    // padrão do scaffold MUI — o tile do Windows com a cor antiga destoava do app.
    "msapplication-TileColor": "#216A00",
  },
};

// A partir do Next 16 `viewport` e `themeColor` saíram de `metadata` e passaram
// a ter um export próprio; deixá-los em `metadata` emite aviso e é ignorado.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F9F9F9" },
    { media: "(prefers-color-scheme: dark)", color: "#131313" },
  ],
};

/**
 * Quem já decidiu sobre privacidade não pode ver o banner piscar: ele vem no
 * HTML do servidor, então esta marca o esconde antes da primeira pintura.
 */
const CONSENT_PREPAINT = `try{if(localStorage.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)}))document.documentElement.dataset.consent="decided"}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={googleSansFlex.variable} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: CONSENT_PREPAINT }} />
        {/* LGPD: o script de métricas (Plausible) saiu do <head> estático —
            agora é injetado SOMENTE com consentimento da categoria
            `analiticos`, via componente cliente (ver PlausibleScript). */}
        <PlausibleScript />
        <ThemeProvider>
          <MotionBoot />
          <SkipLink />
          <SplashScreen />
          {/* Antes do conteúdo: no computador o menu fica à esquerda, e a ordem do
              Tab segue a da tela. O SkipLink pula os quatro itens. */}
          <BottomNav />
          {/* `id="conteudo"` + tabIndex={-1}: destino do skip link — o foco
              vai direto ao conteúdo, sem passar pelo BottomNav. */}
          <div
            id="conteudo"
            tabIndex={-1}
            style={{
              paddingBottom: NAV_BOTTOM_SPACE,
              paddingLeft: NAV_SIDE_SPACE,
              minHeight: '100dvh',
            }}
          >
            {children}
            <SiteFooter />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
