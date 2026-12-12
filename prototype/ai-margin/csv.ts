export type CsvIssue = { row: number; field?: string; message: string };
export type CsvParseResult<T> = { rows: T[]; issues: CsvIssue[]; accepted: number; rejected: number };
export type ImportedUsage = {
  sourceId: string; occurredOn: string; provider: string; service: string;
  projectId?: string; currency: string; amount: number; sourceRow: number;
};
export type ImportedInvoice = {
  invoiceId: string; invoiceDate: string; provider: string; service: string;
  currency: string; amount: number; sourceRow: number;
};
export type ImportedRevenue = {
  sourceId: string; projectId: string; recognizedOn: string;
  currency: string; amount: number; sourceRow: number;
};

type CsvRecord = { values: string[]; row: number };

function parseRecords(input: string): { headers: string[]; records: CsvRecord[] } {
  const source = input.replace(/^\uFEFF/, '');
  const records: CsvRecord[] = [];
  let fields: string[] = [], field = '', quoted = false, row = 1, recordRow = 1;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else {
        if (ch === '\n') row++;
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { fields.push(field); field = ''; }
    else if (ch === '\n') {
      fields.push(field.replace(/\r$/, '')); field = '';
      if (fields.some((v) => v.trim() !== '')) records.push({ values: fields, row: recordRow });
      fields = []; row++; recordRow = row;
    } else field += ch;
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field');
  fields.push(field.replace(/\r$/, ''));
  if (fields.some((v) => v.trim() !== '')) records.push({ values: fields, row: recordRow });
  if (!records.length) throw new Error('CSV is empty');
  const headers = records.shift()!.values.map((v) => v.trim().toLowerCase());
  if (headers.some((h) => !h)) throw new Error('CSV contains an empty header');
  if (new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate headers');
  return { headers, records };
}

function validate<T>(
  input: string,
  required: string[],
  allowed: string[],
  map: (get: (name: string) => string, row: number) => T,
): CsvParseResult<T> {
  const { headers, records } = parseRecords(input);
  const missing = required.filter((h) => !headers.includes(h));
  const unknown = headers.filter((h) => !allowed.includes(h));
  if (missing.length) throw new Error(`Missing required CSV columns: ${missing.join(', ')}`);
  if (unknown.length) throw new Error(`Unknown CSV columns: ${unknown.join(', ')}`);
  const rows: T[] = [], issues: CsvIssue[] = [];
  for (const record of records) {
    if (record.values.length !== headers.length) {
      issues.push({ row: record.row, message: `Expected ${headers.length} columns, received ${record.values.length}` });
      continue;
    }
    const get = (name: string) => record.values[headers.indexOf(name)]?.trim() ?? '';
    try { rows.push(map(get, record.row)); }
    catch (error) { issues.push({ row: record.row, message: error instanceof Error ? error.message : 'Invalid row' }); }
  }
  return { rows, issues, accepted: rows.length, rejected: issues.length };
}

function requiredText(value: string, field: string): string {
  if (!value) throw new Error(`${field} is required`);
  return value;
}
function date(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${field} must use YYYY-MM-DD`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error(`${field} is not a valid calendar date`);
  return value;
}
function money(get: (name: string) => string): { currency: string; amount: number } {
  const currency = requiredText(get('currency').toUpperCase(), 'currency');
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('currency must be a 3-letter code');
  const raw = requiredText(get('amount'), 'amount');
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(raw)) throw new Error('amount must be a non-negative decimal with up to 8 fractional digits');
  const amount = Number(raw);
  if (!Number.isFinite(amount)) throw new Error('amount must be finite');
  return { currency, amount };
}

function uniqueRows<T extends { sourceRow: number }>(result: CsvParseResult<T>, id: (row: T) => string, label: string): CsvParseResult<T> {
  const seen = new Set<string>();
  const rows: T[] = [];
  const issues = [...result.issues];
  for (const row of result.rows) {
    const value = id(row);
    if (seen.has(value)) issues.push({ row: row.sourceRow, field: label, message: `Duplicate ${label}: ${value}` });
    else { seen.add(value); rows.push(row); }
  }
  return { rows, issues, accepted: rows.length, rejected: issues.length };
}

export function parseUsageCsv(input: string): CsvParseResult<ImportedUsage> {
  return uniqueRows(validate(input, ['source_id', 'date', 'provider', 'service', 'currency', 'amount'],
    ['source_id', 'date', 'provider', 'service', 'project_id', 'currency', 'amount'],
    (get, sourceRow) => {
      const { currency, amount } = money(get);
      return {
        sourceId: requiredText(get('source_id'), 'source_id'),
        occurredOn: date(get('date'), 'date'),
        provider: requiredText(get('provider'), 'provider'),
        service: requiredText(get('service'), 'service'),
        ...(get('project_id') ? { projectId: get('project_id') } : {}),
        currency, amount, sourceRow,
      };
    }), (row) => row.sourceId, 'source_id');
}

export function parseInvoiceCsv(input: string): CsvParseResult<ImportedInvoice> {
  return uniqueRows(validate(input, ['invoice_id', 'invoice_date', 'provider', 'service', 'currency', 'amount'],
    ['invoice_id', 'invoice_date', 'provider', 'service', 'currency', 'amount'],
    (get, sourceRow) => {
      const { currency, amount } = money(get);
      return {
        invoiceId: requiredText(get('invoice_id'), 'invoice_id'),
        invoiceDate: date(get('invoice_date'), 'invoice_date'),
        provider: requiredText(get('provider'), 'provider'),
        service: requiredText(get('service'), 'service'),
        currency, amount, sourceRow,
      };
    }), (row) => row.invoiceId, 'invoice_id');
}

export function parseRevenueCsv(input: string): CsvParseResult<ImportedRevenue> {
  return uniqueRows(validate(input, ['source_id', 'project_id', 'recognized_on', 'currency', 'amount'],
    ['source_id', 'project_id', 'recognized_on', 'currency', 'amount'],
    (get, sourceRow) => {
      const { currency, amount } = money(get);
      return {
        sourceId: requiredText(get('source_id'), 'source_id'),
        projectId: requiredText(get('project_id'), 'project_id'),
        recognizedOn: date(get('recognized_on'), 'recognized_on'),
        currency, amount, sourceRow,
      };
    }), (row) => row.sourceId, 'source_id');
}

export function rejectDuplicateIds<T>(rows: T[], id: (row: T) => string, label: string): CsvIssue[] {
  const seen = new Set<string>(), duplicates = new Set<string>(), issues: CsvIssue[] = [];
  for (const row of rows) {
    const value = id(row);
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  for (const value of duplicates) issues.push({ row: 0, field: label, message: `Duplicate ${label}: ${value}` });
  return issues;
}
