import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAuditReport, blocksAudit } from './audit-report-validation.mjs';

function report(vulnerabilities = {}) {
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 };
  for (const v of Object.values(vulnerabilities)) {
    counts[v.severity]++;
    counts.total++;
  }
  return { auditReportVersion: 2, vulnerabilities, metadata: { vulnerabilities: counts } };
}

test('accepts a complete zero-risk report', () => {
  const valid = report();
  assert.equal(validateAuditReport(valid), valid);
});

test('accepts valid reports with advisories', () => {
  const valid = report({ a: { severity: 'high', via: ['b'] }, b: { severity: 'moderate', via: [] } });
  assert.equal(validateAuditReport(valid), valid);
});

test('rejects registry errors, missing fields and invalid schema', () => {
  for (const invalid of [null, [], {}, { error: { code: 'E503' } }, { ...report(), error: {} },
    { ...report(), auditReportVersion: 1 }, { ...report(), vulnerabilities: [] }]) {
    assert.throws(() => validateAuditReport(invalid));
  }
});

test('rejects inconsistent or absent counts', () => {
  for (const value of [-1, 1, '0', undefined]) {
    const invalid = report();
    invalid.metadata.vulnerabilities.high = value;
    assert.throws(() => validateAuditReport(invalid));
  }
  const invalid = report();
  invalid.metadata.vulnerabilities.total = 1;
  assert.throws(() => validateAuditReport(invalid));
});

test('rejects malformed advisory entries', () => {
  for (const value of [null, {}, { severity: 'high' }, { severity: 'unknown', via: [] }]) {
    assert.throws(() => validateAuditReport({ ...report(), vulnerabilities: { a: value } }));
  }
});

test('critical always blocks; high blocks outside baseline', () => {
  assert.equal(blocksAudit('critical', true), true);
  assert.equal(blocksAudit('critical', false), true);
  assert.equal(blocksAudit('high', true), false);
  assert.equal(blocksAudit('high', false), true);
  assert.equal(blocksAudit('moderate', false), false);
});
