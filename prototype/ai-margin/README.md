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
npx tsx --test prototype/ai-margin/engine.test.ts
```

## API

Import `calculateMargins` from `engine.ts` and pass normalized usage cost rows, revenue rows, and optional shared allocation rules. See `engine.test.ts` for examples.

## Deliberate limitations

- No CSV parser or upload UI yet.
- No provider API integrations or credential handling.
- No FX conversion, taxes, credits, discounts, or invoice reconciliation yet.
- No labour costing.
- No persistence, authentication, or multi-tenancy.
- No production use until tests, data-handling controls, and buyer validation are complete.

## Next build step

Add a strict CSV import/validation layer with source-row provenance, duplicate detection, currency/date validation, and an invoice-versus-usage reconciliation report. Keep raw prompt/completion content out of scope.