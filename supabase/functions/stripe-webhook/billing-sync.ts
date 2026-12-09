import { WINEEXPORTERS_PRICES } from "./first-payment.ts";
const idOf = (v: any) => typeof v === "string" ? v : v?.id;
export async function syncBillingAccount(
  stripe: any,
  admin: any,
  customerId: string,
) {
  const observedAt = new Date().toISOString();
  // Read current state, not event order. A delayed cancellation cannot revoke a replacement contract.
  const all = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
  });
  if (all.has_more) throw Error("subscription_review_required");
  const supported = all.data.filter((s: any) =>
    s.items.data.length === 1 &&
    WINEEXPORTERS_PRICES.has(idOf(s.items.data[0].price))
  );
  const viable = supported.filter((s: any) =>
    ["active", "past_due", "unpaid", "paused", "trialing"].includes(s.status)
  );
  if (viable.length > 1) throw Error("multiple_subscriptions");
  const sub = viable[0] ??
    supported.sort((a: any, b: any) => b.created - a.created)[0];
  if (!sub) return;
  const { data: profile, error } = await admin.from("profiles").select(
    "user_id",
  ).eq("stripe_customer_id", customerId).maybeSingle();
  if (error || !profile) throw Error("billing_profile_missing");
  const item = sub.items.data[0];
  const end = item.current_period_end ?? sub.current_period_end;
  if (
    !Number.isFinite(end) || end <= 0 ||
    !["month", "year"].includes(item.price.recurring?.interval)
  ) throw Error("billing_period_missing");
  const invoice = sub.latest_invoice
    ? await stripe.invoices.retrieve(idOf(sub.latest_invoice))
    : null;
  // Stripe can mark an upgraded subscription active before the new invoice has been paid.
  const paid = invoice?.status === "paid" && invoice.amount_remaining === 0;
  const result = await admin.rpc("sync_billing_account", {
    _user: profile.user_id,
    _customer: customerId,
    _subscription: sub.id,
    _interval: item.price.recurring.interval,
    _amount: item.price.unit_amount,
    _observed_at: observedAt,
    _status: sub.status === "active" && !paid ? "past_due" : sub.status,
    _end: new Date(end * 1000).toISOString(),
  });
  if (result.error) throw Error("billing_sync_failed");
}
