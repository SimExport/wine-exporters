# Credit packs and annual billing — issues #7 and #8

## Scope

P1 implements campaign/search top-ups and annual billing behind disabled-by-default UI/server switches. Existing visual components and monthly prices are retained. The Lovable plan-mode draft is untouched. No deployment, live migration, Stripe object creation or real payment is part of this PR.

| Category | Units | Price excluding tax, EUR |
| --- | --- | --- |
| Search | 1 / 3 / 5 | 39 / 99 / 149 |
| Campaign | 1 / 3 / 5 / 10 | 89 / 249 / 379 / 699 |
| Extraction (phase 2, purchase refused server-side) | 100 / 500 / 1000 | 19 / 49 / 79 |
| Standard annual | 12 monthly allowances | 1990 |
| Eligible Founding annual | 12 monthly allowances | 990 |

Annual billing does **not** release twelve campaigns/searches upfront. Included allowances still reset monthly. Purchased balances are separate lots, valid twelve calendar months from the paid webhook, usable only while a supported Stripe subscription is active. Monthly allowances are spent first, then the earliest-expiring purchased lot.

## Implementation

- `billing_private.debit` serializes campaign/search balance changes on the existing `user_credits` row. `submit_campaign` retains the full existing email validation and state guard; its debit and submission remain one transaction. Rejected campaign resubmissions remain free.
- Sourcing uses a database reservation/token. Two invocations cannot claim the same request; success commits the result and reservation together. A definite processing failure returns the precise original lot allocation. A missing/ambiguous result commit stays reserved for reconciliation; no automatic reclaim that could run AI twice.
- The wallet reports included/purchased balances and next monthly renewal. Billing shows lots, remaining units and expirations; dashboard and contextual campaign/search actions reuse the same catalogue dialog. FR/EN copy is isolated in one module.
- Checkout verifies auth, server-owned customer mapping plus customer email, supported product, current subscription, server Founding eligibility and the Stripe price amount/currency/interval. Browser amounts and eligibility flags never authorize a purchase. One subscription checkout identity is shared across tabs for 24 hours. Monthly checkout delegates to the same guard only when the server feature is enabled.
- Existing monthly subscribers change to annual through Stripe's `subscription_update_confirm` portal flow. Stripe displays payment/proration before confirmation. No background contract updates. Existing annual subscribers cannot create another annual checkout. Two existing subscriptions require review.
- The existing signed webhook fulfills only re-read, paid, completed one-shot Checkouts with matching stored order/customer/price/amount. Both completed and asynchronous success events converge on one unique order/payment receipt. No balance grant from the return page. A refund arriving first attempts fulfillment before applying the cumulative refund.
- Subscription synchronization re-reads current Stripe state; repeated invoices never reset credits directly. A stale sync cannot overwrite a newer sync. Failed/unpaid upgrades do not enable purchased credits. Cancellation keeps a replacement active contract. Existing first-payment invitation claims and notification rules remain in place. Browser subscription checks observe Stripe and sync billing state; they never grant roles or first-payment access.
- New tables have owner-only read RLS, no browser writes. Fulfillment/refund/claim/sync RPCs are service-role only; internal functions live in a non-exposed schema. Browser updates cannot change Stripe identity or subscription plan in profiles. Founding eligibility is server-administered; there is no automatic inference from user-editable metadata.
- MCP annual access accepts explicitly configured annual price IDs while retaining customer identity checks. Campaign/search execution is not exposed by the isolated MCP. Its renewal block routes through the same monthly reset so a first MCP call cannot postpone annual accounts’ campaign/search allowances. The migration checks the exact deployed function block and fails closed on drift. Existing monthly extraction unlock/debit semantics remain unchanged in P1.

## Configuration for an isolated test environment

Leave all switches absent in production. Apply the migration and deploy functions together **only in an isolated test project**, then configure:

- UI: `VITE_MONETIZATION_ENABLED=true`.
- Server: `MONETIZATION_ENABLED=true`, `APP_URL` (fixed trusted application origin), Stripe test key and webhook signing secret. Live keys are rejected unless a separate `MONETIZATION_ALLOW_LIVE=true` is explicitly configured later.
- `STRIPE_PRICE_SEARCH_1/3/5`, `STRIPE_PRICE_CAMPAIGN_1/3/5/10`, `STRIPE_PRICE_STANDARD_ANNUAL`, `STRIPE_PRICE_FOUNDING_ANNUAL`, `STRIPE_PRICE_STANDARD_MONTHLY`, `STRIPE_PRICE_FOUNDING_MONTHLY`. These must reference preconfigured EUR prices with the exact catalogue amount/interval. This code never creates Stripe products/prices. Configure subscription price variables consistently on checkout, webhook, check-subscription and isolated MCP functions.
- Populate `billing_eligibility` for verified ExportVins/Founding accounts, including grandfathered existing Founding subscribers, before exposing annual changes. Do not populate from user claims.
- Configure a test Customer Portal allowing the selected annual transition and verify the actual proration, renewal, invoices and tax treatment. No automatic tax configuration or registrations are changed by this PR. Existing tax settings must be verified before sale.
- Subscribe the signed test webhook to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.payment_succeeded`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`. Await asynchronous payment confirmation; cancellation never grants a lot.

No destructive rollback: disable UI/server switches to stop new purchases. Preserve paid lots, receipts and movements. Do not drop the schema or revert debit functions after accepting purchases.

## Validation and release limits

`npm ci --ignore-scripts`, `npm run test:monetization`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run build`; targeted existing Deno payment/MCP tests and function type checks are also included in the PR workflow. The dependency lock was already stale on main; it is reconciled with the existing package.json plus the two pinned test dependencies, without intentional runtime package upgrades.

The database tests execute the actual migration in local PostgreSQL WASM (PGlite), against a minimal fixture of pre-existing tables/functions. They validate transactions, RPC permissions and RLS. Concurrent promise tests validate claim behavior on its serialized connection; they are **not** proof of multi-session PostgreSQL lock behavior. A full migration replay against a production-schema clone, separate-connection contention test, real signed Stripe test-mode lifecycle (including prorated changes/SEPA/refunds), and authenticated responsive UI review remain required before release. No Stripe/Supabase test environment was provisioned or mutated automatically.

A processing crash with an outstanding sourcing reservation requires manual reconciliation. Refunds revoke the rounded-up proportional unspent purchased allowance and never create a negative balance; already consumed refunded units need support review. Billing includes purchase amounts/expirations and the latest 100 consumption/refund movements. The paid return polls the owner-only order status for up to 30 seconds; slower asynchronous payments remain pending and can be refreshed later. Billing support must review existing duplicate customer/subscription mappings and populate Founding eligibility before enabling the feature.

Phase 2: extraction sales and a shared account-wide, persistent importer-unlock registry across browser/CRM/MCP (including contacts included in campaigns/searches), plus flexible use of twelve annual campaigns/searches. Extraction prices are present for review but checkout refuses them. The current app export path still charges per export and the isolated MCP uses monthly unlock cycles, so enabling extraction sales now would violate the no-double-charge requirement.

### Results from this branch

- 19/19 new targeted tests: nine SQL/permission/transaction tests and ten checkout/webhook/catalogue/MCP policy tests.
- 20/20 existing Deno tests: first-payment invitations/activation and isolated MCP validation.
- TypeScript application check and type-check of the five changed Edge Function entry points passed.
- Clean npm installation and production build with the UI feature enabled passed. The directory prerender falls back to historical pages when its anonymous guide read is unavailable; existing bundle-size/dynamic-import notices remain.
- Existing Node test suite: 238 passed / two failed, reproduced unchanged on `main` (`304b432`) with the same dependencies: importer profile sheet expects `importerProfile.commercialNotes`; opportunity-email-draft test fails during module loading. These are outside this change.
- The narrow MCP renewal replacement matches the actual function definition read from the connected database. That was a read-only inspection; no SQL migration or data write was executed there.
