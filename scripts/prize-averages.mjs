#!/usr/bin/env node
/**
 * Prêmio médio pago por faixa, para o valor esperado (web/src/data/prizeAverages.json).
 *
 *   node scripts/prize-averages.mjs --from-dir <pasta>
 *
 * A pasta traz megasena.json, maismilionaria.json e quina.json, baixados de
 * https://loteriascaixa-api.herokuapp.com/api/<modalidade>. É fonte de terceiros,
 * não conferida com a Caixa.
 *
 * Entram os concursos comuns desde `since`. A média é por aposta premiada: soma
 * paga dividida pelo número de ganhadores. A faixa máxima fica de fora, porque
 * entra no cálculo pelo prêmio estimado do próximo concurso.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Faixa da fonte (a máxima é a 1) e as chaves de `prizeRules.ts` que ela reúne. */
const LOTTERIES = {
  // Desde o concurso 3.073 a Mega-Sena reparte o prêmio de outra forma: misturar
  // os anteriores daria uma quadra média 50% acima da paga hoje.
  megasena: { lottery: 'MEGA_SENA', since: 3073, tiers: { 2: ['5'], 3: ['4'] } },
  maismilionaria: {
    lottery: 'MAIS_MILIONARIA',
    since: 212,
    tiers: {
      2: ['6+1', '6+0'], 3: ['5+2'], 4: ['5+1', '5+0'], 5: ['4+2'], 6: ['4+1', '4+0'],
      7: ['3+2'], 8: ['3+1'], 9: ['2+2'], 10: ['2+1'],
    },
  },
  quina: { lottery: 'QUINA', since: 6620, tiers: { 2: ['4'], 3: ['3'], 4: ['2'] } },
};

const fromDir = process.argv[process.argv.indexOf('--from-dir') + 1];
if (!process.argv.includes('--from-dir') || !fromDir) {
  console.error('Uso: node scripts/prize-averages.mjs --from-dir <pasta>');
  process.exit(2);
}

const isoDate = (date) => date.split('/').reverse().join('-');
const output = { source: 'loteriascaixa-api.herokuapp.com', lotteries: {} };
for (const [file, { lottery, since, tiers }] of Object.entries(LOTTERIES)) {
  const draws = JSON.parse(fs.readFileSync(path.join(fromDir, `${file}.json`), 'utf8'))
    .filter((draw) => draw.concurso >= since && !draw.concursoEspecial && draw.valorArrecadado > 0)
    .sort((a, b) => a.concurso - b.concurso);
  const averages = {};
  for (const [tier, keys] of Object.entries(tiers)) {
    const paid = draws.map((draw) => draw.premiacoes.find((prize) => prize.faixa === Number(tier)));
    const winners = paid.reduce((sum, prize) => sum + prize.ganhadores, 0);
    const total = paid.reduce((sum, prize) => sum + prize.ganhadores * prize.valorPremio, 0);
    for (const key of keys) averages[key] = { averagePrize: Math.round((total / winners) * 100) / 100, winners };
  }
  output.lotteries[lottery] = {
    firstContest: draws[0].concurso,
    lastContest: draws.at(-1).concurso,
    contests: draws.length,
    firstDate: isoDate(draws[0].data),
    lastDate: isoDate(draws.at(-1).data),
    averages,
  };
}
const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'src', 'data', 'prizeAverages.json');
fs.writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
console.log(`Gravado ${path.relative(process.cwd(), target)}`);
