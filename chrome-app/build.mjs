// Gera chrome-app/dist (pasta para "Carregar sem compactação") e o .zip dela,
// a partir do mesmo export estático que o programa de Windows usa.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const dist = here('dist');

function run(command, args, cwd) {
  const { status } = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

run(process.execPath, [here('../windows-web/build-web.mjs')], here('.'));

rmSync(dist, { recursive: true, force: true });
cpSync(here('../web/out'), dist, { recursive: true });
for (const name of ['_not-found', '_not-found.html', '_not-found.txt', 'store-assets']) {
  rmSync(join(dist, name), { recursive: true, force: true });
}

// Nomes começados em "_" são reservados pelo Chrome (ver routes.js).
function unreserve(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) unreserve(join(dir, entry.name));
    if (entry.name.startsWith('_')) renameSync(join(dir, entry.name), join(dir, `x${entry.name}`));
  }
}
unreserve(dist);

// O Manifest V3 proíbe script embutido no HTML: cada um vira um arquivo.
mkdirSync(join(dist, 'inline'), { recursive: true });
const INLINE = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g;
function externalize(attributes, code) {
  const name = `${createHash('sha256').update(code).digest('hex').slice(0, 16)}.js`;
  writeFileSync(join(dist, 'inline', name), code);
  return `<script${attributes} src="/inline/${name}"></script>`;
}

for (const file of readdirSync(dist, { recursive: true })) {
  if (!/\.(html|js|css|txt)$/.test(file)) continue;
  const path = join(dist, file);
  const original = readFileSync(path, 'utf8');
  let text = original
    .replaceAll('/_next/', '/x_next/')
    .replaceAll('static/chunks/app/_', 'static/chunks/app/x_')
    .replaceAll('/_buildManifest.js', '/x_buildManifest.js')
    .replaceAll('/_ssgManifest.js', '/x_ssgManifest.js');
  if (file.endsWith('.html')) text = text.replace(INLINE, (_, attributes, code) => externalize(attributes, code));
  if (text !== original) writeFileSync(path, text);
}

const manifest = JSON.parse(readFileSync(here('manifest.json'), 'utf8'));
manifest.version = JSON.parse(readFileSync(here('../web/package.json'), 'utf8')).version;
writeFileSync(join(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
cpSync(here('background.js'), join(dist, 'background.js'));
cpSync(here('routes.js'), join(dist, 'routes.js'));
cpSync(here('../extension/shared/icons'), join(dist, 'icons'), { recursive: true });

const zip = `volante-plus-chrome-${manifest.version}.zip`;
rmSync(here(zip), { force: true });
run('zip', ['-qr', '-X', `../${zip}`, '.'], dist);
console.log(`ok: chrome-app/dist e chrome-app/${zip}`);
