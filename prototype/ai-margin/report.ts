import type { MarginReport } from './engine.js';
import type { ReconciliationLine } from './reconciliation.js';

function cell(value: string | number): string {
  const normalized = typeof value === 'number' ? Number(value.toFixed(8)) : value;
  const raw = String(normalized);
  const firstNonWhitespace = raw.trimStart()[0];
  const unsafePrefix = typeof value === 'string' && (['=', '+', '-', '@'].includes(firstNonWhitespace) || raw.charCodeAt(0) === 9 || raw.charCodeAt(0) === 13);
  const text = unsafePrefix ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Stable, spreadsheet-friendly export; currencies remain separate and no totals are FX-converted. */
export function renderEconomicsCsv(margins: MarginReport, reconciliation: ReconciliationLine[]): string {
  const lines = [
    ['section', 'currency', 'project_or_provider', 'service', 'revenue', 'direct_ai_cost', 'shared_ai_cost', 'total_ai_cost', 'contribution_before_labour', 'margin_pct', 'invoice_total', 'usage_total', 'variance', 'status'].map(cell).join(','),
  ];
  for (const p of margins.projects) lines.push([
    'PROJECT', p.currency, p.projectId, '', p.revenue, p.directAiCost, p.allocatedSharedCost,
    p.totalAiCost, p.contributionBeforeLabour, p.marginPct === null ? '' : Number(p.marginPct.toFixed(2)), '', '', '', '',
  ].map(cell).join(','));
  for (const r of margins.unallocatedCosts) lines.push([
    'UNALLOCATED_COST', r.currency, r.sourceId, r.reason, '', '', '', r.amount, '', '', '', '', '', 'UNALLOCATED',
  ].map(cell).join(','));
  for (const r of reconciliation) lines.push([
    'RECONCILIATION', r.currency, r.provider, r.service, '', '', '', '', '', '',
    r.invoiceTotal, r.usageTotal, r.variance, r.status,
  ].map(cell).join(','));
  return lines.join('\n') + '\n';
}
