# AI Delivery Economics — Synthetic Demo Report

**Status:** Illustrative only. Every row below is synthetic; no customer data is used.
**Reporting period:** 1–2 December 2026
**Currency:** USD only. No FX conversion.

## Executive readout

| Metric | Result |
|---|---:|
| Project revenue represented | $160.00 |
| Direct AI usage cost | $20.75 |
| Explicitly allocated shared voice cost | $20.00 |
| Total attributed AI cost | $40.75 |
| Contribution before labour | $119.25 |
| Unallocated usage cost | $0.00 |
| Invoice-versus-usage variance | $5.00 |

Contribution is before labour, tax, credits, discounts, overhead and other delivery expenses. It is not net profit.

## Project economics

| Project | Revenue | Direct AI | Shared AI | Total AI | Contribution before labour | Margin before labour |
|---|---:|---:|---:|---:|---:|---:|
| Client Alpha | $100.00 | $12.50 | $10.00 | $22.50 | $77.50 | 77.50% |
| Client Beta | $60.00 | $8.25 | $10.00 | $18.25 | $41.75 | 69.58% |

The shared VoiceCo usage line ($20.00) is allocated 50% to each project by an explicit synthetic rule. No cost is silently assigned.

## Provider reconciliation

| Provider / service | Invoice | Usage | Variance (invoice − usage) | Status |
|---|---:|---:|---:|---|
| OpenAI / gpt-api | $20.75 | $20.75 | $0.00 | Matched |
| VoiceCo / voice-api | $25.00 | $20.00 | $5.00 | Invoice exceeds usage |

The $5.00 difference is an exception requiring investigation. This prototype does not assume whether it is tax, a fixed fee, timing, credits, a missing event, or a billing adjustment.

## Recommended operator actions

1. Inspect the VoiceCo invoice line and determine whether the $5.00 difference is a fixed fee, tax, period mismatch, or missing usage record.
2. Confirm the shared voice allocation rule reflects measured usage. The 50/50 split is only a demo assumption.
3. Add labour/contractor costs before using these margins for pricing or delivery decisions.
4. Validate that invoice and usage exports cover the same billing period before interpreting variance.
5. Review any unallocated or estimated amounts separately from actual attributed costs.

## What this demo proves — and does not prove

**Demonstrates:** CSV parsing, source-row provenance, strict validation, duplicate detection, explicit shared-cost allocation, currency isolation, invoice-versus-usage exceptions, and a spreadsheet-safe report export.

**Does not demonstrate:** provider API integrations, automatic customer identity mapping, billing-period matching, FX, taxes/credits/discounts, labour costing, multi-tenant access control, production security, or customer willingness to pay.

## Pilot success criteria

A real paid audit should target at least 90% of in-scope invoice spend reconciled or assigned a clearly labelled exception; show attribution coverage and assumptions; preserve a source trail; and identify decisions the buyer can act on. These are proposed acceptance criteria, not measured results.
