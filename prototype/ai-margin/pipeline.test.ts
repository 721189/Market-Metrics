import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parseInvoiceCsv, parseRevenueCsv, parseUsageCsv } from './csv.ts';
import { reconcileInvoices } from './reconciliation.ts';
import { renderEconomicsCsv } from './report.ts';
import { calculateMargins } from './engine.ts';

test('imports quoted CSV, BOM, CRLF and preserves source-row provenance', () => {
  const result = parseUsageCsv('\uFEFFsource_id,date,provider,service,project_id,currency,amount\r\nu-1,2026-12-01,OpenAI,"gpt, hosted",p-1,USD,1.25\r\n');
  assert.equal(result.accepted, 1);
  assert.equal(result.rows[0].service, 'gpt, hosted');
  assert.equal(result.rows[0].sourceRow, 2);
});

test('reports malformed rows without discarding valid rows', () => {
  const result = parseUsageCsv('source_id,date,provider,service,currency,amount\nu1,2026-02-30,OpenAI,gpt,USD,1\nu2,2026-12-01,OpenAI,gpt,USD,2\n');
  assert.equal(result.accepted, 1);
  assert.equal(result.rejected, 1);
  assert.match(result.issues[0].message, /valid calendar date/);
});

test('rejects missing, unknown and duplicate headers and malformed CSV', () => {
  assert.throws(() => parseUsageCsv('source_id,date\nu1,2026-12-01'), /Missing required/);
  assert.throws(() => parseUsageCsv('source_id,date,provider,service,currency,amount,ammount\nu1,2026-12-01,p,s,USD,1,1'), /Unknown CSV columns/);
  assert.throws(() => parseUsageCsv('source_id,source_id,date,provider,service,currency,amount\nu1,u2,2026-12-01,p,s,USD,1'), /duplicate headers/);
  assert.throws(() => parseUsageCsv('source_id,date,provider,service,currency,amount\n"unfinished,2026-12-01,p,s,USD,1'), /unterminated/);
});

test('rejects duplicate IDs, invalid currency and non-decimal money', () => {
  const duplicates = parseUsageCsv('source_id,date,provider,service,currency,amount\nu1,2026-12-01,p,s,USD,1\nu1,2026-12-02,p,s,USD,2');
  assert.equal(duplicates.accepted, 1);
  assert.equal(duplicates.rejected, 1);
  assert.match(duplicates.issues[0].message, /Duplicate source_id/);
  const bad = parseUsageCsv('source_id,date,provider,service,currency,amount\nu1,2026-12-01,p,s,US,1\nu2,2026-12-01,p,s,USD,-1');
  assert.equal(bad.rejected, 2);
});

test('reconciles invoice and usage by provider, service and currency without FX', () => {
  const invoices = parseInvoiceCsv('invoice_id,invoice_date,provider,service,currency,amount\ni1,2026-12-01,OpenAI,gpt,USD,10\ni2,2026-12-01,Anthropic,claude,USD,5').rows;
  const usage = parseUsageCsv('source_id,date,provider,service,currency,amount\nu1,2026-12-01,OpenAI,gpt,USD,9.99\nu2,2026-12-01,OpenAI,embeddings,USD,2').rows;
  const rows = reconcileInvoices(invoices, usage);
  assert.equal(rows.find((r) => r.service === 'gpt')?.status, 'MATCHED');
  assert.equal(rows.find((r) => r.service === 'claude')?.status, 'INVOICE_ONLY');
  assert.equal(rows.find((r) => r.service === 'embeddings')?.status, 'USAGE_ONLY');
});

test('builds a deterministic combined economics CSV from synthetic fixtures', () => {
  const margins = calculateMargins({
    usageCosts: [{ sourceId: 'u1', projectId: 'client-a', currency: 'USD', amount: 12 }],
    revenue: [{ sourceId: 'r1', projectId: 'client-a', currency: 'USD', amount: 100 }],
  });
  const reconciliation = reconcileInvoices(
    parseInvoiceCsv('invoice_id,invoice_date,provider,service,currency,amount\ni1,2026-12-01,OpenAI,gpt,USD,12').rows,
    parseUsageCsv('source_id,date,provider,service,currency,amount\nu1,2026-12-01,OpenAI,gpt,USD,12').rows,
  );
  const output = renderEconomicsCsv(margins, reconciliation);
  assert.match(output, /PROJECT,USD,client-a/);
  assert.match(output, /RECONCILIATION,USD,OpenAI,gpt/);
  assert.match(output, /MATCHED/);
});

test('imports revenue with required project and date fields', () => {
  const result = parseRevenueCsv('source_id,project_id,recognized_on,currency,amount\nr1,p1,2026-12-01,INR,1000');
  assert.equal(result.rows[0].projectId, 'p1');
});

test('CSV report neutralizes spreadsheet formula injection in imported labels', () => {
  const margins = calculateMargins({
    usageCosts: [],
    revenue: [{ sourceId: 'r1', projectId: '=HYPERLINK("https://example.invalid")', currency: 'USD', amount: 10 }],
  });
  const output = renderEconomicsCsv(margins, []);
  assert.match(output, /'=/);
});

test('runs the checked-in synthetic fixture through margin and reconciliation calculations', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const load = (name: string) => readFileSync(resolve(here, 'fixtures', name), 'utf8');
  const usage = parseUsageCsv(load('usage.csv'));
  const invoices = parseInvoiceCsv(load('invoices.csv'));
  const revenue = parseRevenueCsv(load('revenue.csv'));
  assert.equal(usage.rejected + invoices.rejected + revenue.rejected, 0);
  const margins = calculateMargins({
    usageCosts: usage.rows.map((row) => ({ sourceId: row.sourceId, projectId: row.projectId, currency: row.currency, amount: row.amount })),
    revenue: revenue.rows.map((row) => ({ sourceId: row.sourceId, projectId: row.projectId, currency: row.currency, amount: row.amount })),
    sharedAllocations: [
      { sourceId: 'usage-voice-shared', projectId: 'client-alpha', percentage: 0.5 },
      { sourceId: 'usage-voice-shared', projectId: 'client-beta', percentage: 0.5 },
    ],
  });
  const alpha = margins.projects.find((row) => row.projectId === 'client-alpha');
  const beta = margins.projects.find((row) => row.projectId === 'client-beta');
  assert.equal(alpha?.totalAiCost, 22.5);
  assert.equal(beta?.totalAiCost, 18.25);
  const reconciled = reconcileInvoices(invoices.rows, usage.rows);
  assert.equal(reconciled.find((row) => row.service === 'gpt-api')?.status, 'MATCHED');
  assert.equal(reconciled.find((row) => row.service === 'voice-api')?.status, 'INVOICE_EXCEEDS_USAGE');
  assert.equal(reconciled.find((row) => row.service === 'voice-api')?.variance, 5);
});

test('executes the documented demo CLI and emits a complete synthetic report', () => {
  const output = execFileSync('npx', ['tsx', 'prototype/ai-margin/demo.ts'], {
    cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const here = dirname(fileURLToPath(import.meta.url));
  const expected = readFileSync(resolve(here, 'fixtures', 'expected-report.csv'), 'utf8');
  assert.equal(output, expected);
  assert.match(output, /PROJECT,USD,client-alpha/);
  assert.match(output, /PROJECT,USD,client-beta/);
  assert.match(output, /RECONCILIATION,USD,VoiceCo,voice-api/);
  assert.match(output, /INVOICE_EXCEEDS_USAGE/);
});
