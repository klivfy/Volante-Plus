// Gera o export estático de ../web para o programa de Windows.
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../web/', import.meta.url));

rmSync(join(web, 'out'), { recursive: true, force: true });
const result = spawnSync('npx', ['next', 'build', '--webpack'], {
  cwd: web,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    DESKTOP_BUILD: '1',
    NEXT_PUBLIC_DESKTOP: '1',
    // Vazios de propósito: um `.env` local não pode ligar métricas no programa.
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN: '',
    NEXT_PUBLIC_SENTRY_DSN: '',
    NEXT_TELEMETRY_DISABLED: '1',
  },
});
if (result.status !== 0) process.exit(result.status ?? 1);

// Sobras de um build web anterior em public/: o programa não usa service worker.
for (const name of readdirSync(join(web, 'out'))) {
  if (/^(sw|workbox-.*|worker-.*)\.js(\.map)?$/.test(name)) rmSync(join(web, 'out', name));
}
