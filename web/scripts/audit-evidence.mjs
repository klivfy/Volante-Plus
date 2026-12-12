// Auditoria completa para triagem do toolchain; o gate de runtime continua
// obrigatório em etapa separada. Um relatório válido com riscos não é uma
// aprovação de segurança ou autorização de release.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { validateAuditReport } from './audit-report-validation.mjs';

const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['audit', '--json', '--workspaces=false'], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
try {
  if (result.error || ![0, 1].includes(result.status)) {
    throw new Error('npm audit não concluiu normalmente.');
  }
  const report = validateAuditReport(JSON.parse(result.stdout));
  mkdirSync('security-reports', { recursive: true });
  writeFileSync('security-reports/npm-audit-full.json', JSON.stringify(report, null, 2) + '\n');
  const { critical, high, total } = report.metadata.vulnerabilities;
  console.log('Auditoria completa: total=' + total + ' high=' + high + ' critical=' + critical);
  for (const [name, v] of Object.entries(report.vulnerabilities)) {
    if (v.severity === 'critical' || v.severity === 'high') {
      console.warn('::warning::Revisar ' + name + ' [' + v.severity + '] antes da liberação.');
    }
  }
  if (critical > 0) console.warn('::warning::Risco crítico na árvore completa: não aprovar liberação sem triagem.');
} catch (error) {
  console.error('Falha na coleta de evidência npm audit:', error.message);
  process.exitCode = 2;
}
