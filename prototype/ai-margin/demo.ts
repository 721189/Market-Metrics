import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parseInvoiceCsv, parseRevenueCsv, parseUsageCsv } from './csv.js';
import { calculateMargins } from './engine.js';
import { reconcileInvoices } from './reconciliation.js';
import { renderEconomicsCsv } from './report.js';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string) => readFileSync(resolve(here, 'fixtures', name), 'utf8');
const usage = parseUsageCsv(load('usage.csv'));
const invoices = parseInvoiceCsv(load('invoices.csv'));
const revenue = parseRevenueCsv(load('revenue.csv'));
const imports = [
  ['usage', usage], ['invoices', invoices], ['revenue', revenue],
] as const;
for (const [name, result] of imports) {
  if (result.rejected) {
    process.stderr.write(`${name}: ${result.rejected} rejected row(s): ${JSON.stringify(result.issues)}\n`);
    process.exitCode = 1;
  }
}
if (process.exitCode) process.exit();

const margins = calculateMargins({
  usageCosts: usage.rows.map((row) => ({
    sourceId: row.sourceId, projectId: row.projectId,
    currency: row.currency, amount: row.amount, provider: row.provider,
  })),
  revenue: revenue.rows.map((row) => ({
    sourceId: row.sourceId, projectId: row.projectId,
    currency: row.currency, amount: row.amount,
  })),
  sharedAllocations: [
    { sourceId: 'usage-voice-shared', projectId: 'client-alpha', percentage: 0.5 },
    { sourceId: 'usage-voice-shared', projectId: 'client-beta', percentage: 0.5 },
  ],
});
const reconciliation = reconcileInvoices(invoices.rows, usage.rows);
process.stdout.write(renderEconomicsCsv(margins, reconciliation));
