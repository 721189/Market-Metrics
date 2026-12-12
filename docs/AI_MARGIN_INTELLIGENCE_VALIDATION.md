# AI Client Cost & Margin Intelligence — Validation Dossier

**Status:** Discovery hypothesis; not a committed product pivot.  
**Prepared:** 2026-12-12  
**Repository context:** Market-Metrics currently describes an evidence-first market-research engine. This dossier is an adjacent product exploration, not a change to the deployed product.

## 1. Executive decision

The most testable wedge is a **CSV-first AI delivery economics audit** for AI implementation agencies and AI-native service businesses.

The proposed job is to reconcile provider/cloud/telephony usage and invoices, usage-to-client/project/workflow attribution, client revenue or contract allowance, and gross contribution after explicitly modelled delivery costs.

The first offer should be a paid, human-assisted audit. Build a multi-tenant SaaS only after buyers share usable data and pay for the audit or a recurring reporting service.

**Important competitive finding:** this is not an empty market. CloudZero explicitly markets AI spend allocation by customer, feature, model, and unit economics. Generic claims such as 'no one shows cost per customer' are invalid. The plausible wedge to test is a lighter-weight, agency-oriented reconciliation workflow that joins usage exports to project/contract revenue without requiring a full FinOps deployment.

## 2. Competitive landscape

| Competitor | What it already does | Public pricing signal | Implication |
|---|---|---|---|
| CloudZero | AI/cloud spend allocation by customer, product, feature, team and workload; unit economics and cost-to-outcome | Quote-led / enterprise positioning on public pages | Closest strategic competitor. Do not claim customer-level allocation is novel. Test whether smaller agencies find the product, implementation effort, or commercial model too heavy. |
| Finout | Cloud cost management, allocation and showback/chargeback across teams and products | Primarily sales-led | Strong FinOps incumbent; likely broader than a small agency's immediate need. Validate, do not assume. |
| Helicone | LLM gateway/observability, request-level usage and cost tracking | Public self-serve tiers; pricing changes | Solves request/provider visibility, not necessarily revenue and contract margin reconciliation. |
| Portkey | AI gateway, routing, guardrails, logs and cost visibility | Public self-serve tiers; pricing changes | Adjacent infrastructure tool; could be an integration/data source rather than a competitor to replace. |
| Langfuse | LLM traces, evaluations, prompt management and observability; cost metadata | Free/self-hosted path and paid cloud plans | Strong source of trace-level metadata; not itself a project P&L system. |
| LangSmith | Agent tracing, debugging, evaluation and monitoring | Developer free tier; Plus listed at $39/seat/month in recent comparison | Competes for observability budget and workflow, not necessarily client margin reporting. |
| Braintrust / Arize AX | Evaluation and observability, traces/spans, monitoring | Free tiers and paid plans; published entry points differ by usage meter | Quality/telemetry stack; integrate or coexist rather than rebuild evaluations. |
| Productive / Scoro / Teamwork | Agency budgets, time, project costs, invoicing and project margin/forecasting | Self-serve per-seat pricing on some plans | Directly overlap the project-margin side. The product must add AI-provider/runtime cost attribution and reconciliation, not recreate time tracking and invoicing. |

### Differentiation hypothesis to validate

**A reconciliation layer for AI delivery economics**:
- ingest existing usage/billing exports and project/revenue exports,
- map costs to client/project/workflow using explicit identifiers and allocation rules,
- identify unallocated spend and differences between observed usage and provider invoices,
- calculate contribution margin using transparent, user-editable assumptions,
- produce an evidence trail that finance and delivery teams can inspect.

Do not position as a replacement for CloudZero, Langfuse, LangSmith, Productive, or accounting software. The early product may export results back to them.

### Verified competitor capability and pricing snapshot (12 Dec 2026)

| Vendor | Verified official capability | Public pricing signal | Consequence for our wedge |
|---|---|---|---|
| CloudZero | AI spend allocated to customer, product, feature, model, agent and workflow; unit economics; shared/multi-tenant cost allocation; telemetry integrations. | Custom quote; all capabilities in one subscription. | Strongest direct competitor. We cannot claim attribution or cost-per-customer is missing from the market. Test whether a CSV-first service for smaller AI agencies is materially easier/cheaper to adopt. |
| Finout | Cloud and AI spend management, allocation, budgets and cost governance. | Custom quote; annual fee based on committed spend tier, not per-seat. | Strong enterprise FinOps alternative; validate whether target agencies are too small or do not need broad cloud FinOps. |
| Langfuse | LLM traces, observations, scores and usage-based pricing; can be self-hosted. | Official calculator currently shows $29 Core base plus usage; first 100k units free and additional usage tiered. | Observability data source or adjacent tool; not an automatic agency P&L/revenue reconciliation replacement. |
| Portkey | AI gateway, routing, fallbacks, retries, logs, traces, metadata and cost visibility. | Free tier; Production $49/month with 100k recorded logs, overages priced separately; Enterprise custom. | Low-cost telemetry/gateway alternative; could provide source data rather than compete on project economics. |
| Productive | Agency PSA: budgets, tracked labour costs, profitability reports, revenue recognition, retainers and invoicing. | Official pricing page lists Professional at $25/user/month billed annually (page also shows a $240/month total for 10 users); Ultimate quote-led. | Directly covers agency project profitability. Our case only survives if AI/provider cost reconciliation adds a distinct, valued layer. |
| Scoro | Service-business suite with time/labour costing, budgets, margin and financial reports, invoicing and retainers. | Starts at $15/user/month; five-seat minimum. | Same overlap: don't rebuild PSA. Verify whether AI variable costs are absent or handled manually in target workflows. |
| Teamwork.com | PSA with project/client budgets, revenue/cost/profitability insights and project profitability forecasting. | Basics listed at $9.99/user/month billed yearly; higher-tier functionality includes profitability reports. | Another strong incumbent; need evidence of a workflow gap, not a feature checklist gap. |

Sources (official vendor pages; snapshot date 12 Dec 2026):
- CloudZero AI allocation and unit economics: https://www.cloudzero.com/solutions/ai/ ; unit economics docs: https://docs.cloudzero.com/docs/unit-economics ; pricing: https://www.cloudzero.com/pricing/
- Finout pricing and AI/cloud positioning: https://www.finout.io/pricing
- Langfuse pricing: https://langfuse.com/pricing
- Portkey pricing: https://portkey.ai/pricing
- Productive profitability: https://productive.io/profitability/ ; pricing: https://productive.io/pricing/
- Scoro pricing and features: https://www.scoro.com/pricing/
- Teamwork pricing: https://www.teamwork.com/pricing/

Pricing is a dated public snapshot, not a quote or purchasing recommendation. Re-check vendor pages before quoting in sales conversations.

## 3. Initial ideal customer profile

**Primary ICP to test:** AI implementation/automation agencies with:
- 5–50 delivery staff or a meaningful contractor network,
- at least 5 active client projects or recurring AI workflows,
- two or more variable-cost services (e.g. LLM, voice/telephony, vector database, cloud runtime, automation platform),
- fixed-fee, retainer, or usage-allowance contracts,
- a founder/COO/finance owner who reviews project economics monthly.

**Buyer:** founder/CEO, COO/head of delivery, finance controller, or CTO/engineering lead.  
**Daily user:** delivery operations, finance analyst, engineering/platform lead.  
**Exclude initially:** businesses with only experiments, no recurring production usage, no client/project revenue model, or no willingness to share even anonymized exports.

This ICP is a hypothesis. Interviews must establish how many companies actually fit it.

## 4. CSV-first pilot workflow

### Inputs (customer exports; no credentials required)

1. provider_usage.csv — timestamp, provider, model/service, usage quantity, unit, estimated cost, project/customer/workflow identifiers where available, source record ID.
2. provider_invoice.csv — invoice period, provider, service, billed amount, currency, invoice line/reference.
3. project_revenue.csv — customer, project, period, contract revenue or recognized revenue, billing model, currency.
4. mapping_rules.csv — source identifier, canonical customer/project/workflow, mapping method, allocation percentage, effective dates.
5. Optional delivery_costs.csv — labour or contractor cost by project/period, if the buyer already tracks it and agrees to include it.

Use synthetic data during development. For a real pilot, request only the minimum anonymized exports necessary, with written permission and a retention/deletion agreement.

### Canonical data model

- UsageEvent: event time, provider, service/model, quantity, unit, reported cost, currency, customer/project/workflow IDs, source file and source row.
- InvoiceLine: provider, invoice period, service, billed amount, currency, invoice reference.
- RevenueLine: customer/project, period, recognized revenue, currency, revenue basis.
- Allocation: source cost, target dimension, allocated amount, rule, rule version, confidence/status.
- Reconciliation: invoice total, usage-reported total, variance, explained/unexplained amount, period and source references.

### Core calculations

- attributed_ai_cost = direct_mapped_cost + explicitly_allocated_shared_cost
- unallocated_cost = invoice_or_usage_cost_not_assigned_to_a_valid_project
- gross_contribution = recognized_revenue - attributed_ai_cost - included_delivery_costs
- gross_margin_pct = gross_contribution / recognized_revenue, only when recognized revenue is positive.
- invoice_variance = provider_invoice_total - matched_usage_total

Never silently convert missing cost to zero. Distinguish observed and attributed, observed but unallocated, invoice-only, usage-only, estimated, and missing or invalid.

Shared costs must be allocated only through an explicit rule (e.g. measured usage, seat count, or customer-approved percentage); show the rule and allow the user to change it. Do not present estimates as actuals.

## 5. MVP screen / report requirements

1. Import health: accepted/rejected rows, currency coverage, date coverage, duplicate rows, missing identifiers.
2. Spend reconciliation: provider invoice vs usage totals; variance and reasons.
3. Attribution coverage: percentage of cost directly mapped, explicitly allocated, unallocated, or estimated.
4. Client/project economics: revenue, AI cost, optional labour cost, contribution, margin, trend.
5. Cost drivers: provider/service/model/workflow breakdown.
6. Action list: accounts over budget, projects with negative contribution, unallocated spend, pricing review candidates.
7. Audit trail: source file, row ID, mapping rule, formula, assumptions and import timestamp.

No raw prompts, completions, customer PII, or credentials in the MVP. Metadata and financial exports only.

## 6. Paid pilot offer hypothesis

Offer a two-week **AI Delivery Economics Audit**: one onboarding call; one or two months of anonymized exports; a reconciled cost-to-project/customer report; a list of unallocated costs and margin blind spots; and a review call with concrete recommendations.

**Price to test, not validated:** ₹10,000–₹25,000 one-time for the audit; ₹5,000–₹15,000/month for a recurring managed report. Do not represent these as market-cleared prices. Ask the buyer what the outcome is worth and whether they will pay a deposit or invoice.

Do not promise a guaranteed percentage of savings or margin improvement.

## 7. Validation gates

### Problem gate
- At least 8 of 15 qualified interviews describe the problem without being led.
- At least 5 provide a recent, specific example with a consequence (lost margin, manual reconciliation, pricing error, or budget overrun).

### Data gate
- At least 3 businesses can provide anonymized sample exports.
- At least 90% of in-scope invoice spend can be reconciled or assigned a clear exception reason in the pilot; this is a target, not a current result.

### Payment gate
- At least 2 businesses agree to a paid audit/pilot, with actual payment preferred over verbal intent.
- At least 1 pilot wants a recurring monthly report or ongoing access.

### Stop / pivot gate
If interviews show that existing agency systems already capture AI costs accurately, or that no buyer owns/values this reporting, do not build a generic dashboard. Revisit the shortlist (receivables, AP automation, agent quality) using the same paid-validation standard.

## 8. Immediate execution sequence

1. Complete competitor feature/ICP/pricing matrix using vendor-owned pages and demo docs.
2. Continue outreach; record reply, role, company size, production AI usage, current tools, pain evidence, data availability, budget owner and next step.
3. Run interviews; do not pitch until current workflow is understood.
4. Build a local CSV parser/calculation prototype with synthetic fixtures and tests.
5. Demonstrate the report to qualified prospects before implementing integrations or authentication.
6. Secure paid audit(s); only then decide whether to productize.

## 9. Risks and constraints

- Attribution gap: provider billing APIs commonly report organization-level costs; they may not identify the agency's end customer. Customer/project IDs often need application-level instrumentation or explicit mapping.
- Shared infrastructure: vector databases, cloud compute, telephony bundles, and automation platforms require defensible allocation rules.
- Currency/timing: provider usage periods, invoice periods, credits, taxes, discounts and FX can differ. Keep source currency and conversion assumptions.
- False precision: cost estimates, token prices, and missing events must be labelled.
- Data security: customer exports are sensitive commercial data. Start with anonymized files, least privilege, short retention, deletion on request, and no prompt content.
- Competitive overlap: CloudZero already claims multi-dimensional AI cost allocation and customer unit economics. The wedge must be validated in the specific small/mid-market agency segment.

## 10. Decision status

**Proceed with a concierge/CSV prototype and more interviews. Do not yet pivot the Market-Metrics production app or announce this as a validated product.** The next investment decision depends on evidence from real buyers and paid pilots.