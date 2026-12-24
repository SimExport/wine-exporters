import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dunningAction, handleBillingEvent, pickSubscription, snapshot } from "./billing-sync.ts";

const P99 = "price_1TI7IsK7E7uiZKC0vIcHojGh";
const sub = (id: string, status: string, price = P99, created = 1) =>
  ({ id, status, created, customer: "c1", items: { data: [{ price: { id: price, unit_amount: 9900, currency: "eur" }, current_period_end: 1800000000 }] } });
const at = (d: string) => new Date(`${d}T07:30:00Z`);
const mail = (d: string) => ({ created_at: `${d}T07:30:00Z` });

Deno.test("active subscription wins over paused, unrelated products ignored", () => {
  assertEquals(pickSubscription([sub("a", "paused", P99, 5), sub("b", "active"), sub("x", "active", "price_other", 9)])?.id, "b");
  assertEquals(pickSubscription([sub("x", "active", "price_other")]), null);
});
Deno.test("reminders at D+3, D+7, D+12, closing at D+14", () => {
  const s = "2026-12-18T13:46:36Z";
  assertEquals(dunningAction(s, [], at("2026-12-20")), null);
  assertEquals(dunningAction(s, [], at("2026-12-21")), { step: 1 });
  assertEquals(dunningAction(s, [mail("2026-12-21")], at("2026-12-24")), null);
  assertEquals(dunningAction(s, [mail("2026-12-21")], at("2026-12-25")), { step: 2 });
  assertEquals(dunningAction(s, [mail("2026-12-21"), mail("2026-12-25")], at("2026-12-30")), { step: 3 });
  const all = [mail("2026-12-21"), mail("2026-12-25"), mail("2026-12-30")];
  assertEquals(dunningAction(s, all, at("2026-12-31")), null);
  assertEquals(dunningAction(s, all, at("2027-01-01")), "close");
});
Deno.test("never closes without two reminders", () => {
  assertEquals(dunningAction("2026-12-01T10:00:00Z", [], at("2026-12-24")), { step: 1 });
  assertEquals(dunningAction("2026-12-01T10:00:00Z", [mail("2026-12-23")], at("2026-12-24")), null);
  assertEquals(dunningAction("2026-12-01T10:00:00Z", [mail("2026-12-22")], at("2026-12-24")), { step: 2 });
});
Deno.test("snapshot: oldest attempted unpaid invoice, paid period on pause", async () => {
  const stripe = { invoices: { list: async (q: any) => ({ data: q.status === "open"
    ? [{ id: "new", attempted: true, amount_remaining: 5, created: 20 }, { id: "old", attempted: true, amount_remaining: 5, created: 10 }, { id: "sepa", attempted: false, amount_remaining: 5, created: 1 }]
    : [{ lines: { data: [{ period: { end: 1798361657 } }] } }] }) } };
  assertEquals((await snapshot(stripe, sub("a", "past_due"))).unpaid_invoice_id, "old");
  assertEquals((await snapshot(stripe, sub("a", "paused"))).paid_through, "2026-12-27T08:54:17.000Z");
});
Deno.test("events: renewal granted once finalized, other subscription and unlinked customer ignored", async () => {
  const calls: any[] = [];
  let linked = true;
  const admin = {
    from: (t: string) => { const q: any = { select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: linked ? { user_id: "u1", stripe_subscription_id: "s1" } : null, error: null }),
      limit: async () => ({ data: [], error: null }) }; return q; },
    rpc: async (n: string, a: any) => { calls.push([n, a]); return { error: null, data: n === "billing_sync" ? { stripe_subscription_id: "s1" } : true }; },
  };
  const stripe = { subscriptions: { list: async () => ({ data: [sub("s1", "active")] }) } };
  const ev = (type: string, s = "s1", reason = "subscription_cycle") => ({ type, data: { object: { id: "in1", customer: "c1", billing_reason: reason, parent: { subscription_details: { subscription: s } } } } });
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.finalized")), "renewed");
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.payment_failed")), "synced");
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.finalized", "other")), "synced");
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.finalized", "s1", "subscription_create")), "synced");
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.payment_succeeded", "s1", "subscription_create")), "first");
  linked = false;
  assertEquals(await handleBillingEvent(stripe, admin, ev("invoice.finalized")), "unlinked");
});
