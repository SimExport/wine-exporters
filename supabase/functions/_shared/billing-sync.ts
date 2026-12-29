import { billingEnv } from "./billing-config.ts";
// Stripe -> database snapshot, shared by the webhook, the daily job and check-subscription.
// No SDK import: Stripe and Supabase clients are injected, so the flow is testable with mocks.
export const WINE_PRICES = new Set([
  "price_1TI7IsK7E7uiZKC0vIcHojGh", // 99
  "price_1T17dgK7E7uiZKC0kOXpLP7Y", // 199
  "price_1SjHFEK7E7uiZKC06cBOE57l", // 149
]);
if (typeof Deno !== "undefined") {
  for (const key of ["STRIPE_PRICE_STANDARD_ANNUAL","STRIPE_PRICE_FOUNDING_ANNUAL"]) {
    const id = billingEnv(key);
    if (id?.startsWith("price_")) WINE_PRICES.add(id);
  }
}
// Agency offer that includes platform access: synced once linked, never auto-activated.
export const AGENCY_PRICE = "price_1Sq9gaK7E7uiZKC0BGj4MIjI";
export const LIVE = ["active", "trialing", "past_due", "unpaid"];
const RANK = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete", "canceled", "incomplete_expired"];
export const idOf = (v: any): string | null => typeof v === "string" ? v : v?.id ?? null;
const iso = (t: unknown) => typeof t === "number" && t > 0 ? new Date(t * 1000).toISOString() : null;
const must = (r: any, step: string) => { if (r.error) throw new Error(`${step}: ${r.error.message ?? "error"}`); return r.data; };
const prices = (sub: any): string[] => (sub.items?.data ?? []).map((i: any) => idOf(i.price)).filter(Boolean);

export const invoiceSubscription = (inv: any) => idOf(inv.parent?.subscription_details?.subscription ?? inv.subscription);
export const isPlatformSub = (sub: any) => prices(sub).some((p) => WINE_PRICES.has(p) || p === AGENCY_PRICE);
export const isWineSub = (sub: any) => prices(sub).length > 0 && prices(sub).every((p) => WINE_PRICES.has(p));

export function pickSubscription(subs: any[], storedId?: string | null) {
  return subs.filter((s) => isPlatformSub(s) || s.id === storedId)
    .sort((a, b) => RANK.indexOf(a.status) - RANK.indexOf(b.status) || b.created - a.created)[0] ?? null;
}

export async function snapshot(stripe: any, sub: any) {
  const item = sub.items?.data?.[0];
  const s: Record<string, unknown> = {
    customer: idOf(sub.customer), subscription: sub.id, status: sub.status,
    price_id: idOf(item?.price), unit_amount: item?.price?.unit_amount ?? null, currency: item?.price?.currency ?? null,
    billing_interval: item?.price?.recurring?.interval ?? null,
    current_period_end: iso(item?.current_period_end ?? sub.current_period_end),
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
  };
  if (sub.status === "past_due" || sub.status === "unpaid") {
    const open = (await stripe.invoices.list({ subscription: sub.id, status: "open", limit: 20 })).data
      .filter((i: any) => i.attempted && i.amount_remaining > 0).sort((a: any, b: any) => a.created - b.created)[0];
    if (open) Object.assign(s, { unpaid_invoice_id: open.id, unpaid_since: iso(open.created),
      unpaid_amount: open.amount_remaining, unpaid_invoice_url: open.hosted_invoice_url ?? null });
  }
  if (sub.status === "paused") {
    const paid = (await stripe.invoices.list({ subscription: sub.id, status: "paid", limit: 1 })).data[0];
    const ends = (paid?.lines?.data ?? []).map((l: any) => l.period?.end).filter(Number.isFinite);
    if (ends.length) s.paid_through = iso(Math.max(...ends));
  }
  return s;
}

/** Linked account for a Stripe customer; falls back to the historical profile column. */
export async function findAccount(admin: any, customerId: string) {
  const row = must(await admin.from("billing_accounts").select("user_id, stripe_subscription_id")
    .eq("stripe_customer_id", customerId).maybeSingle(), "account_lookup");
  if (row) return row;
  const legacy = must(await admin.from("profiles").select("user_id").eq("stripe_customer_id", customerId).limit(2), "profile_lookup");
  return legacy.length === 1 ? { user_id: legacy[0].user_id, stripe_subscription_id: null } : null;
}

export async function syncUser(stripe: any, admin: any, userId: string, customerId: string, storedId?: string | null, known?: any[]) {
  const subs = known ?? (await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 50 })).data;
  const sub = pickSubscription(subs, storedId);
  if (!sub || sub.status.startsWith("incomplete")) return null;
  return must(await admin.rpc("billing_sync", { _user_id: userId, _s: await snapshot(stripe, sub) }), "billing_sync");
}

export async function grant(admin: any, userId: string, invoiceId: string, kind: "renewal" | "first") {
  return must(await admin.rpc("billing_grant_credits", { _user_id: userId, _invoice_id: invoiceId, _kind: kind }), "credit_grant");
}

/** Every relevant webhook event: refresh the account, then grant credits once for a finalized renewal. */
export async function handleBillingEvent(stripe: any, admin: any, event: any) {
  const obj = event.data.object;
  const customerId = idOf(obj.customer);
  if (!customerId) return "no_customer";
  const account = await findAccount(admin, customerId);
  if (!account) return "unlinked";
  const row = await syncUser(stripe, admin, account.user_id, customerId, account.stripe_subscription_id);
  if (!row) return "no_subscription";
  if (event.type.startsWith("invoice.") && invoiceSubscription(obj) === row.stripe_subscription_id) {
    if (["invoice.finalized", "invoice.payment_succeeded"].includes(event.type) && obj.billing_reason === "subscription_cycle") {
      return await grant(admin, account.user_id, obj.id, "renewal") ? "renewed" : "already_granted";
    }
    if (event.type === "invoice.payment_succeeded" && obj.billing_reason === "subscription_create") {
      return await grant(admin, account.user_id, obj.id, "first") ? "first" : "already_granted";
    }
  }
  return "synced";
}

/* ---- Unpaid invoices: reminders at D+3, D+7, D+12, free account from D+14 ---- */
export const STEP_DAYS = [3, 7, 12];
export const CLOSE_DAY = 14;
const DAY = 86400000;
const parisDay = (d: Date) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d));

export function dunningAction(unpaidSince: string, sent: { created_at: string }[], now: Date): { step: number } | "close" | null {
  const days = (parisDay(now) - parisDay(new Date(unpaidSince))) / DAY;
  const last = sent.length ? Math.max(...sent.map((s) => parisDay(new Date(s.created_at)))) : null;
  if (last !== null && parisDay(now) - last < 2 * DAY) return null;
  // Never close without at least two reminders, even if the job was off for a while.
  if (days >= CLOSE_DAY && sent.length >= 2) return "close";
  return sent.length < 3 && days >= STEP_DAYS[sent.length] ? { step: sent.length + 1 } : null;
}

export function reminderCopy(step: number, lang: "fr" | "en", amount: string, since: string, closeDate: string) {
  const fr = lang === "fr";
  const keep = fr
    ? "Votre CRM et vos contacts resteront accessibles, mais les campagnes, les recherches sur mesure, la base importateurs et les opportunités seront suspendues."
    : "Your CRM and contacts will stay available, but campaigns, custom searches, the importer database and opportunities will be suspended.";
  const help = fr
    ? "Si vous avez changé de carte ou si vous préférez le prélèvement SEPA, répondez simplement à cet email. Si le règlement est déjà parti, ne tenez pas compte de ce message."
    : "If your card has changed or you would rather pay by SEPA direct debit, simply reply to this email. If your payment is already on its way, please ignore this message.";
  const copies = fr ? [
    { subject: "Votre paiement WineExporters n'est pas passé", title: "Votre paiement n'est pas passé",
      p: [`Le règlement de votre abonnement WineExporters du ${since} (${amount} TTC) n'a pas abouti. Votre accès reste ouvert et vos crédits du mois sont disponibles.`, help] },
    { subject: "Rappel : votre abonnement WineExporters est en attente de règlement", title: "Votre facture est toujours en attente",
      p: [`Votre facture du ${since} (${amount} TTC) n'est pas encore réglée. Sans règlement, votre compte repassera en accès gratuit le ${closeDate}.`, keep, help] },
    { subject: `Votre accès WineExporters est maintenu jusqu'au ${closeDate}`, title: "Dernier rappel avant la suspension",
      p: [`Votre facture du ${since} (${amount} TTC) reste impayée. Votre compte repassera en accès gratuit le ${closeDate}.`, keep, "Dès réception du paiement, votre accès complet est rétabli automatiquement.", help] },
  ] : [
    { subject: "Your WineExporters payment did not go through", title: "Your payment did not go through",
      p: [`The payment for your WineExporters subscription dated ${since} (${amount} incl. VAT) was not completed. Your access stays open and this month's credits are available.`, help] },
    { subject: "Reminder: your WineExporters subscription is awaiting payment", title: "Your invoice is still outstanding",
      p: [`Your invoice dated ${since} (${amount} incl. VAT) has not been paid yet. Without payment, your account will switch to free access on ${closeDate}.`, keep, help] },
    { subject: `Your WineExporters access is maintained until ${closeDate}`, title: "Final reminder before suspension",
      p: [`Your invoice dated ${since} (${amount} incl. VAT) is still unpaid. Your account will switch to free access on ${closeDate}.`, keep, "Full access is restored automatically as soon as we receive your payment.", help] },
  ];
  return { ...copies[step - 1], cta: fr ? "Régler ma facture" : "Pay my invoice",
    footer: "WineExporters by ExportVins" };
}
