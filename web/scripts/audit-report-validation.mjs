// Valida o formato do npm audit v2 antes de permitir qualquer aprovação.
// Uma resposta JSON de erro da registry não é evidência de ausência de riscos.
const SEVERITIES = ['info', 'low', 'moderate', 'high', 'critical'];
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validateAuditReport(report) {
  if (!record(report) || Object.hasOwn(report, 'error') || report.auditReportVersion !== 2 ||
      !record(report.vulnerabilities) || !record(report.metadata?.vulnerabilities)) {
    throw new Error('npm audit não retornou um relatório v2 completo.');
  }
  const counts = report.metadata.vulnerabilities;
  const observed = Object.fromEntries(SEVERITIES.map((level) => [level, 0]));
  for (const [name, vulnerability] of Object.entries(report.vulnerabilities)) {
    if (!record(vulnerability) || !SEVERITIES.includes(vulnerability.severity) ||
        !Array.isArray(vulnerability.via)) {
      throw new Error('Entrada de vulnerabilidade inválida: ' + name);
    }
    observed[vulnerability.severity]++;
  }
  let total = 0;
  for (const level of SEVERITIES) {
    if (!Number.isSafeInteger(counts[level]) || counts[level] !== observed[level]) {
      throw new Error('Contagem de vulnerabilidades inconsistente: ' + level);
    }
    total += counts[level];
  }
  if (counts.total !== total) {
    throw new Error('Total de vulnerabilidades inconsistente.');
  }
  return report;
}

export function blocksAudit(severity, baselineHasPackage) {
  // Exceções por pacote não autorizam automaticamente um novo risco crítico.
  return severity === 'critical' || (severity === 'high' && !baselineHasPackage);
}
