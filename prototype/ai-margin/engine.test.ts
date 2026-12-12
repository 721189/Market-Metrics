import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMargins } from './engine.ts';

test('calculates direct project cost and contribution margin', () => {
  const report = calculateMargins({
    usageCosts: [{ sourceId: 'u1', projectId: 'p1', currency: 'USD', amount: 30 }],
    revenue: [{ sourceId: 'r1', projectId: 'p1', currency: 'USD', amount: 100 }],
  });
  assert.equal(report.projects[0].totalAiCost, 30);
  assert.equal(report.projects[0].contributionBeforeLabour, 70);
  assert.equal(report.projects[0].marginPct, 70);
  assert.equal(report.unallocatedCosts.length, 0);
});

test('allocates shared cost only by explicit rules and exposes remainder', () => {
  const report = calculateMargins({
    usageCosts: [{ sourceId: 'shared-1', currency: 'USD', amount: 100 }],
    revenue: [
      { sourceId: 'r1', projectId: 'p1', currency: 'USD', amount: 200 },
      { sourceId: 'r2', projectId: 'p2', currency: 'USD', amount: 100 },
    ],
    sharedAllocations: [
      { sourceId: 'shared-1', projectId: 'p1', percentage: 0.6 },
      { sourceId: 'shared-1', projectId: 'p2', percentage: 0.2 },
    ],
  });
  assert.equal(report.projects.find((p) => p.projectId === 'p1')?.allocatedSharedCost, 60);
  assert.equal(report.projects.find((p) => p.projectId === 'p2')?.allocatedSharedCost, 20);
  assert.ok(Math.abs(report.unallocatedCosts[0].amount - 20) < 1e-9);
  assert.ok(Math.abs(report.totalsByCurrency[0].unallocatedCost - 20) < 1e-9);
});

test('keeps currencies separate', () => {
  const report = calculateMargins({
    usageCosts: [{ sourceId: 'u1', projectId: 'p1', currency: 'USD', amount: 10 }],
    revenue: [
      { sourceId: 'r1', projectId: 'p1', currency: 'USD', amount: 100 },
      { sourceId: 'r2', projectId: 'p1', currency: 'INR', amount: 1000 },
    ],
  });
  assert.equal(report.projects.length, 2);
  assert.deepEqual(report.totalsByCurrency.map((x) => x.currency), ['INR', 'USD']);
});

test('rejects allocations above 100 percent', () => {
  assert.throws(() => calculateMargins({
    usageCosts: [{ sourceId: 'shared-1', currency: 'USD', amount: 100 }],
    revenue: [],
    sharedAllocations: [
      { sourceId: 'shared-1', projectId: 'p1', percentage: 0.7 },
      { sourceId: 'shared-1', projectId: 'p2', percentage: 0.4 },
    ],
  }), /exceed 100%/);
});

test('rejects duplicate usage source IDs and invalid money values', () => {
  assert.throws(() => calculateMargins({
    usageCosts: [
      { sourceId: 'dup', projectId: 'p1', currency: 'USD', amount: 1 },
      { sourceId: 'dup', projectId: 'p1', currency: 'USD', amount: 2 },
    ],
    revenue: [],
  }), /Duplicate usage sourceId/);
  assert.throws(() => calculateMargins({
    usageCosts: [{ sourceId: 'bad', projectId: 'p1', currency: 'USD', amount: -1 }],
    revenue: [],
  }), /non-negative/);
});