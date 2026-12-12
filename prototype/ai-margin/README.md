# AI Margin Prototype (Phase 0)

This is an isolated, experimental calculation core for the AI delivery economics hypothesis. It does not change the Market-Metrics application or production deployment.

## Current scope

- Deterministic calculation of direct AI cost per project.
- Explicit percentage-based allocation of shared costs.
- Separate reporting of unallocated cost; no silent zero-fill.
- Currency isolation; no implicit foreign-exchange conversion.
- Contribution and margin before labour costs (labour is excluded until a trusted input is available).

## Run tests

From the repository root:

```bash
npm run test:ai-margin
```

## API

Import `calculateMargins` from `engine.ts` and pass normalized usage cost rows, revenue rows, and optional shared allocation rules. See `engine.test.ts` for examples.

## Deliberate limitations

- Strict CSV imports for usage, invoices and revenue, with row-level validation and source-row provenance.
- No provider API integrations or credential handling.
- Invoice-versus-usage reconciliation by provider/service/currency, with explicit invoice-only and usage-only exceptions.
- Combined economics CSV export; no FX conversion, taxes, credits or discount modelling yet.
- No labour costing.
- No persistence, authentication, or multi-tenancy.
- No production use until tests, data-handling controls, and buyer validation are complete.

## CSV contracts

- Usage: `source_id,date,provider,service,project_id,currency,amount` (`project_id` optional).
- Invoice: `invoice_id,invoice_date,provider,service,currency,amount`.
- Revenue: `source_id,project_id,recognized_on,currency,amount`.
- Dates must be real `YYYY-MM-DD` calendar dates; currency is a three-letter code; amounts are non-negative decimal strings with up to eight fractional digits.
- Duplicate source/invoice IDs are rejected after the first occurrence. Invalid rows are reported with source row numbers; headers must be known and required columns present.
- Reconciliation groups on provider, service and currency only. It does not infer billing-period alignment, explain variance, or convert FX.

## Run the synthetic pipeline tests

`npm run test:ai-margin` runs calculation, import, reconciliation and report-export tests. Keep raw prompts/completions out of scope.

## Run the synthetic demo

From the repository root:

```bash
npm run demo:ai-margin
```

The demo reads the synthetic files in `fixtures/` and writes a combined report CSV to stdout. Redirect it to a local file if needed:

```bash
npm run demo:ai-margin > ai-margin-report.csv
```

The fixture contains two client projects, a shared voice-service cost allocated 50/50 by an explicit rule, and an invoice variance to demonstrate exception reporting. All records are synthetic. The CLI test compares its complete stdout byte-for-byte with `fixtures/expected-report.csv`.
