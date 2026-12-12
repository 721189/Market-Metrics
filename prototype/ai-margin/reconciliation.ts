import type { ImportedInvoice, ImportedUsage } from './csv.js';

export type ReconciliationLine = {
  provider: string; service: string; currency: string;
  invoiceTotal: number; usageTotal: number; variance: number;
  status: 'MATCHED' | 'INVOICE_EXCEEDS_USAGE' | 'USAGE_EXCEEDS_INVOICE' | 'INVOICE_ONLY' | 'USAGE_ONLY';
  invoiceRows: number[]; usageRows: number[];
};

const key = (provider: string, service: string, currency: string) =>
  JSON.stringify([provider.trim().toLowerCase(), service.trim().toLowerCase(), currency.toUpperCase()]);

/** Aggregate-only reconciliation; never converts currencies or invents explanations for variance. */
export function reconcileInvoices(invoices: ImportedInvoice[], usage: ImportedUsage[], tolerance = 0.01): ReconciliationLine[] {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error('tolerance must be a finite non-negative amount');
  const groups = new Map<string, { provider: string; service: string; currency: string; invoice: number; usage: number; invoiceRows: number[]; usageRows: number[] }>();
  const ensure = (provider: string, service: string, currency: string) => {
    const id = key(provider, service, currency);
    const group = groups.get(id) ?? { provider, service, currency, invoice: 0, usage: 0, invoiceRows: [], usageRows: [] };
    groups.set(id, group);
    return group;
  };
  for (const row of invoices) {
    const group = ensure(row.provider, row.service, row.currency);
    group.invoice += row.amount; group.invoiceRows.push(row.sourceRow);
  }
  for (const row of usage) {
    const group = ensure(row.provider, row.service, row.currency);
    group.usage += row.amount; group.usageRows.push(row.sourceRow);
  }
  return [...groups.values()].map((g) => {
    const variance = g.invoice - g.usage;
    const status: ReconciliationLine['status'] = !g.usageRows.length ? 'INVOICE_ONLY'
      : !g.invoiceRows.length ? 'USAGE_ONLY'
      : Math.abs(variance) <= tolerance ? 'MATCHED'
      : variance > 0 ? 'INVOICE_EXCEEDS_USAGE' : 'USAGE_EXCEEDS_INVOICE';
    return {
      provider: g.provider, service: g.service, currency: g.currency,
      invoiceTotal: g.invoice, usageTotal: g.usage, variance, status,
      invoiceRows: g.invoiceRows, usageRows: g.usageRows,
    };
  }).sort((a, b) => a.currency.localeCompare(b.currency) || a.provider.localeCompare(b.provider) || a.service.localeCompare(b.service));
}
