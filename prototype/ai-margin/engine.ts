export type MoneyRow = {
  projectId?: string;
  currency: string;
  amount: number;
  sourceId: string;
  provider?: string;
};

export type SharedAllocation = {
  sourceId: string;
  projectId: string;
  percentage: number;
};

export type ProjectMargin = {
  projectId: string;
  currency: string;
  revenue: number;
  directAiCost: number;
  allocatedSharedCost: number;
  totalAiCost: number;
  contributionBeforeLabour: number;
  marginPct: number | null;
};

export type MarginReport = {
  projects: ProjectMargin[];
  unallocatedCosts: Array<{ sourceId: string; currency: string; amount: number; reason: string }>;
  totalsByCurrency: Array<{ currency: string; revenue: number; attributedAiCost: number; unallocatedCost: number }>;
};

function assertMoney(row: MoneyRow, label: string): void {
  if (!row.sourceId.trim()) throw new Error(`${label}: sourceId is required`);
  if (!row.currency.trim()) throw new Error(`${label}: currency is required`);
  if (!Number.isFinite(row.amount) || row.amount < 0) {
    throw new Error(`${label}: amount must be a finite non-negative number`);
  }
}

/**
 * Deterministic first-pass margin calculator.
 * It deliberately does not perform FX conversion or infer missing project IDs.
 * Shared costs are allocated only through explicit, caller-supplied rules.
 */
export function calculateMargins(input: {
  usageCosts: MoneyRow[];
  revenue: MoneyRow[];
  sharedAllocations?: SharedAllocation[];
}): MarginReport {
  const allocations = input.sharedAllocations ?? [];
  input.usageCosts.forEach((row, i) => assertMoney(row, `usageCosts[${i}]`));
  input.revenue.forEach((row, i) => assertMoney(row, `revenue[${i}]`));

  const usageBySource = new Map<string, MoneyRow>();
  for (const row of input.usageCosts) {
    if (usageBySource.has(row.sourceId)) throw new Error(`Duplicate usage sourceId: ${row.sourceId}`);
    usageBySource.set(row.sourceId, row);
  }

  const rulesBySource = new Map<string, SharedAllocation[]>();
  for (const rule of allocations) {
    if (!usageBySource.has(rule.sourceId)) throw new Error(`Allocation references unknown sourceId: ${rule.sourceId}`);
    if (!rule.projectId.trim()) throw new Error(`Allocation projectId is required for ${rule.sourceId}`);
    if (!Number.isFinite(rule.percentage) || rule.percentage < 0 || rule.percentage > 1) {
      throw new Error(`Allocation percentage must be between 0 and 1 for ${rule.sourceId}`);
    }
    const bucket = rulesBySource.get(rule.sourceId) ?? [];
    bucket.push(rule);
    rulesBySource.set(rule.sourceId, bucket);
  }

  for (const [sourceId, rules] of rulesBySource) {
    const total = rules.reduce((sum, rule) => sum + rule.percentage, 0);
    if (total > 1 + 1e-9) throw new Error(`Allocation percentages exceed 100% for ${sourceId}`);
    const row = usageBySource.get(sourceId)!;
    if (row.projectId) throw new Error(`Directly mapped cost ${sourceId} cannot also have shared allocations`);
  }

  type Acc = { revenue: number; direct: number; shared: number };
  const projectTotals = new Map<string, Acc>();
  const keyOf = (projectId: string, currency: string) => JSON.stringify([currency, projectId]);
  const ensure = (projectId: string, currency: string): Acc => {
    const key = keyOf(projectId, currency);
    const current = projectTotals.get(key) ?? { revenue: 0, direct: 0, shared: 0 };
    projectTotals.set(key, current);
    return current;
  };

  for (const row of input.revenue) {
    if (!row.projectId?.trim()) throw new Error(`Revenue row ${row.sourceId} must include projectId`);
    ensure(row.projectId, row.currency).revenue += row.amount;
  }

  const unallocatedCosts: MarginReport['unallocatedCosts'] = [];
  for (const row of input.usageCosts) {
    if (row.projectId?.trim()) {
      ensure(row.projectId, row.currency).direct += row.amount;
      continue;
    }
    const rules = rulesBySource.get(row.sourceId) ?? [];
    const allocatedFraction = rules.reduce((sum, rule) => sum + rule.percentage, 0);
    for (const rule of rules) {
      ensure(rule.projectId, row.currency).shared += row.amount * rule.percentage;
    }
    const remainder = row.amount * Math.max(0, 1 - allocatedFraction);
    if (remainder > 1e-9) {
      unallocatedCosts.push({
        sourceId: row.sourceId,
        currency: row.currency,
        amount: remainder,
        reason: rules.length ? 'Partially allocated shared cost' : 'No project mapping or allocation rule',
      });
    }
  }

  const projects: ProjectMargin[] = [...projectTotals.entries()].map(([key, acc]) => {
    const [currency, projectId] = JSON.parse(key) as [string, string];
    const totalAiCost = acc.direct + acc.shared;
    const contributionBeforeLabour = acc.revenue - totalAiCost;
    return {
      projectId, currency, revenue: acc.revenue, directAiCost: acc.direct,
      allocatedSharedCost: acc.shared, totalAiCost, contributionBeforeLabour,
      marginPct: acc.revenue > 0 ? (contributionBeforeLabour / acc.revenue) * 100 : null,
    };
  }).sort((a, b) => a.currency.localeCompare(b.currency) || a.projectId.localeCompare(b.projectId));

  const currencies = new Set([
    ...input.usageCosts.map((row) => row.currency),
    ...input.revenue.map((row) => row.currency),
  ]);
  const totalsByCurrency = [...currencies].sort().map((currency) => {
    const projectRows = projects.filter((row) => row.currency === currency);
    return {
      currency,
      revenue: projectRows.reduce((sum, row) => sum + row.revenue, 0),
      attributedAiCost: projectRows.reduce((sum, row) => sum + row.totalAiCost, 0),
      unallocatedCost: unallocatedCosts.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.amount, 0),
    };
  });

  return { projects, unallocatedCosts, totalsByCurrency };
}