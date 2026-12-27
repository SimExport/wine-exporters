// Daily reconciliation with Stripe (missed webhooks, unlinked payments) and unpaid-invoice reminders.
// Reminders and closures run only when app_settings.billing_dunning_enabled is true. {"dry_run":true} changes nothing.
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { CLOSE_DAY, dunningAction, findAccount, grant, idOf, isPlatformSub, LIVE, reminderCopy, syncUser } from "../_shared/billing-sync.ts";
import { layout, sendResend } from "../_shared/we-email.ts";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sameSecret = (a: string, b: string) => {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
};
const must = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };

Deno.serve(async (req) => {
  const expected = Deno.env.get("CAMPAIGN_RESULTS_INTERNAL_SECRET");
  if (!expected || !sameSecret(req.headers.get("x-campaign-results-secret") ?? "", expected)) return json(401, { error: "Unauthorized" });
  const dry = (await req.json().catch(() => ({})))?.dry_run === true;
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", { apiVersion: "2025-08-27.basil" });
  const out = { dry, synced: 0, granted: [] as string[], unlinked: [] as string[], reminders: [] as unknown[], closed: [] as string[], errors: [] as string[] };

  // 1. Reconcile every platform subscription.
  const byCustomer = new Map<string, any[]>();
  for await (const sub of stripe.subscriptions.list({ status: "all", limit: 100 })) {
    const c = idOf(sub.customer)!;
    byCustomer.set(c, [...(byCustomer.get(c) ?? []), sub]);
  }
  const granted = new Set((must(await admin.from("billing_credit_grants").select("invoice_id").order("granted_at", { ascending: false }).limit(1000)) as any[]).map((g) => g.invoice_id));
  for (const [customer, subs] of byCustomer) {
    try {
      const account = await findAccount(admin, customer);
      if (!account) {
        if (subs.some((s) => LIVE.includes(s.status) && isPlatformSub(s))) out.unlinked.push(customer);
        continue;
      }
      if (dry) { out.synced++; continue; }
      const row: any = await syncUser(stripe, admin, account.user_id, customer, account.stripe_subscription_id, subs);
      if (!row) continue;
      out.synced++;
      const latest = idOf(subs.find((s) => s.id === row.stripe_subscription_id)?.latest_invoice);
      if (latest && !granted.has(latest) && LIVE.includes(row.status) && !row.access_closed_at) {
        const inv: any = await stripe.invoices.retrieve(latest);
        if (inv.billing_reason === "subscription_cycle" && ["open", "paid"].includes(inv.status) &&
          await grant(admin, account.user_id, latest, "renewal")) out.granted.push(latest);
      }
    } catch (e) { out.errors.push(`${customer}: ${e instanceof Error ? e.message : e}`); }
  }

  // 2. A paid subscription without an account must reach Simon.
  if (!dry) {
    for (const c of out.unlinked) must(await admin.rpc("record_system_incident", {
      _key: `billing:unlinked:${c}`, _source: "billing", _category: "Abonnements", _severity: "blocking",
      _title: "Abonnement Stripe sans compte WineExporters",
      _message: "Un abonnement actif dans Stripe n'est relié à aucun compte. Vérifier l'email de facturation et relier le client.",
      _technical: c, _resource_type: null, _resource_id: null, _resource_name: null }));
    const open = must(await admin.from("system_incidents").select("id, dedupe_key, alert_state").eq("source", "billing").eq("status", "open")) as any[];
    for (const i of open.filter((x) => !out.unlinked.includes(x.dedupe_key.replace("billing:unlinked:", "")))) {
      must(await admin.from("system_incidents").update({ status: "resolved", resolved_at: new Date().toISOString(),
        resolved_alert_state: i.alert_state === "sent" ? "pending" : "none",
        alert_state: ["pending", "failed"].includes(i.alert_state) ? "none" : i.alert_state }).eq("id", i.id));
    }
  }

  // 3. Unpaid invoices.
  const enabled = must(await admin.from("app_settings").select("value").eq("key", "billing_dunning_enabled").maybeSingle())?.value === true;
  const unpaid = must(await admin.from("billing_accounts").select("*").in("status", ["past_due", "unpaid"])
    .is("access_closed_at", null).not("unpaid_invoice_id", "is", null)) as any[];
  for (const a of unpaid) {
    try {
      const sent = must(await admin.from("billing_reminders").select("step, created_at").eq("invoice_id", a.unpaid_invoice_id)) as any[];
      const action = dunningAction(a.unpaid_since, sent, new Date());
      if (!action) continue;
      if (dry || !enabled) { out.reminders.push({ user: a.user_id, action, sent: false, enabled }); continue; }
      if (action === "close") {
        if (must(await admin.rpc("billing_close_access", { _user_id: a.user_id, _reason: "unpaid" }))) out.closed.push(a.user_id);
        continue;
      }
      const email = (await admin.auth.admin.getUserById(a.user_id)).data.user?.email;
      if (!email) throw new Error("email_missing");
      const st = must(await admin.from("user_settings").select("ui_language").eq("user_id", a.user_id).maybeSingle());
      const lang = String(st?.ui_language ?? "fr").toLowerCase().startsWith("en") ? "en" : "fr";
      const locale = lang === "en" ? "en-GB" : "fr-FR";
      const day = (d: Date) => d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
      const amount = new Intl.NumberFormat(locale, { style: "currency", currency: String(a.currency ?? "eur").toUpperCase() }).format(a.unpaid_amount / 100);
      const since = new Date(a.unpaid_since);
      // Announced date can never be earlier than the date the closing rule can actually apply.
      const close = new Date(Math.max(since.getTime() + CLOSE_DAY * 86400000, Date.now() + 2 * 86400000));
      const c = reminderCopy(action.step, lang, amount, day(since), day(close));
      // Claim before sending: an uncertain delivery is never repeated.
      const claim = await admin.from("billing_reminders").insert({ invoice_id: a.unpaid_invoice_id, step: action.step, user_id: a.user_id });
      if (claim.error) { if (claim.error.code === "23505") continue; throw new Error(claim.error.message); }
      const key = { invoice_id: a.unpaid_invoice_id, step: action.step };
      try {
        const id = await sendResend(email, c.subject, layout({ title: c.title, paragraphs: c.p, ctaLabel: c.cta,
          ctaUrl: a.unpaid_invoice_url ?? "https://wine-exporters.com/billing", footer: c.footer }));
        must(await admin.from("billing_reminders").update({ state: "sent", resend_id: id ?? null }).match(key));
        out.reminders.push({ user: a.user_id, step: action.step, sent: true });
      } catch (e) {
        // An explicit Resend refusal means nothing was sent: free the claim for tomorrow.
        if (e instanceof Error && e.message.startsWith("Resend ")) await admin.from("billing_reminders").delete().match(key);
        throw e;
      }
    } catch (e) { out.errors.push(`${a.user_id}: ${e instanceof Error ? e.message : e}`); }
  }
  if (out.errors.length) console.error("[BILLING-LIFECYCLE]", JSON.stringify(out.errors));
  return json(200, out);
});
