export const LEGACY_WINE_PRICES = [
  "price_1TI7IsK7E7uiZKC0vIcHojGh",
  "price_1SjHFEK7E7uiZKC06cBOE57l",
  "price_1T17dgK7E7uiZKC0kOXpLP7Y",
];
export function supportedSubscription(
  sub: any,
  env: (key: string) => string | undefined,
) {
  const allowed = new Set([
    ...LEGACY_WINE_PRICES,
    ...[
      "STANDARD_ANNUAL",
      "FOUNDING_ANNUAL",
      "STANDARD_MONTHLY",
      "FOUNDING_MONTHLY",
    ].map((key) => env(`STRIPE_PRICE_${key}`)).filter(Boolean),
  ]);
  return sub.items?.data?.length === 1 && !sub.items.has_more &&
    allowed.has(sub.items.data[0].price?.id);
}
// Server-owned catalogue. Amounts are EUR cents, excluding tax.
export type CreditKind = "campaign" | "search" | "export";
export const PACKS = {
  search_1: { kind: "search", units: 1, amount: 3900 },
  search_3: { kind: "search", units: 3, amount: 9900 },
  search_5: { kind: "search", units: 5, amount: 14900 },
  campaign_1: { kind: "campaign", units: 1, amount: 8900 },
  campaign_3: { kind: "campaign", units: 3, amount: 24900 },
  campaign_5: { kind: "campaign", units: 5, amount: 37900 },
  campaign_10: { kind: "campaign", units: 10, amount: 69900 },
  export_100: { kind: "export", units: 100, amount: 1900 },
  export_500: { kind: "export", units: 500, amount: 4900 },
  export_1000: { kind: "export", units: 1000, amount: 7900 },
} as const;
export type PackId = keyof typeof PACKS;
export function packFor(value: unknown) {
  return typeof value === "string" &&
      Object.prototype.hasOwnProperty.call(PACKS, value)
    ? PACKS[value as PackId]
    : null;
}
export function annualOffer(founding: boolean) {
  return {
    sku: founding ? "founding_annual" : "standard_annual",
    amount: founding ? 99000 : 199000,
  };
}
export function configuredPrice(
  sku: string,
  env: (key: string) => string | undefined,
) {
  const id = env(`STRIPE_PRICE_${sku.toUpperCase()}`);
  if (!id?.startsWith("price_")) throw Error("price_unavailable");
  return id;
}
export function validatePrice(price: any, amount: number, annual = false) {
  if (
    !price.active || price.tax_behavior === "inclusive" ||
    price.currency !== "eur" || price.unit_amount !== amount ||
    (annual
      ? price.recurring?.interval !== "year" ||
        price.recurring?.interval_count !== 1
      : price.recurring != null)
  ) {
    throw Error("price_configuration_mismatch");
  }
}
const idOf = (v: any) => typeof v === "string" ? v : v?.id;
export async function fulfillCreditCheckout(
  stripe: any,
  admin: any,
  eventSession: any,
  paidAt?: number,
) {
  // Re-read Stripe; never grant from a success page or an unpaid completed event.
  const session = await stripe.checkout.sessions.retrieve(eventSession.id, {
    expand: ["line_items"],
  });
  if (
    session.mode !== "payment" ||
    session.metadata?.purpose !== "wineexporters_credits"
  ) return false;
  if (session.payment_status !== "paid" || session.status !== "complete") {
    return true;
  }
  const { data: order, error } = await admin.from("credit_orders").select("*")
    .eq("id", session.metadata.order_id).single();
  if (error || !order) throw Error("order_missing");
  const lines = session.line_items?.data ?? [];
  if (
    session.client_reference_id !== order.user_id ||
    idOf(session.customer) !== order.customer_id ||
    session.id !== order.session_id || session.currency !== "eur" ||
    session.amount_subtotal !== order.amount ||
    lines.length !== 1 || lines[0].quantity !== 1 ||
    idOf(lines[0].price) !== order.price_id || !idOf(session.payment_intent)
  ) {
    throw Error("order_mismatch");
  }
  const result = await admin.rpc("fulfill_credit_order", {
    _order: order.id,
    _session: session.id,
    _payment: idOf(session.payment_intent),
    _paid_at: new Date((paidAt ?? session.created) * 1000).toISOString(),
  });
  if (result.error) throw Error("credit_fulfillment_failed");
  return true;
}
export async function refundCreditPurchase(admin: any, charge: any) {
  const payment = idOf(charge.payment_intent);
  if (!payment || !charge.amount_refunded) return;
  const result = await admin.rpc("refund_credit_purchase", {
    _payment: payment,
    _refunded: charge.amount_refunded,
  });
  if (result.error) throw Error("credit_refund_failed");
}
