import { billingEnv } from "../_shared/billing-config.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { isWineSub, LIVE, syncUser } from "../_shared/billing-sync.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const FRESH_MS = 10 * 60 * 1000; // called several times per page: webhooks keep the row current

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json(401, { error: "Not authenticated" });
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user?.email) return json(401, { error: "Not authenticated" });

    const { data, error } = await admin.from("billing_accounts").select("*").eq("user_id", user.id).maybeSingle();
    if (error) throw new Error("Billing account lookup failed");
    let row = data;
    if (!row || Date.now() - Date.parse(row.synced_at ?? "1970-01-01") > FRESH_MS) {
      const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", { apiVersion: "2025-08-27.basil" });
      if (row) {
        row = await syncUser(stripe, admin, user.id, row.stripe_customer_id, row.stripe_subscription_id) ?? row;
      } else {
        // Not linked yet: adopt a live WineExporters subscription with the login email, unless reserved elsewhere.
        const customers = await stripe.customers.list({ email: user.email, limit: 10 });
        for (const customer of customers.data) {
          const { data: other, error: otherError } = await admin.from("billing_accounts").select("user_id")
            .eq("stripe_customer_id", customer.id).maybeSingle();
          if (otherError) throw new Error("Billing account lookup failed");
          if (other) continue;
          const subs = (await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 50 })).data;
          if (!subs.some((s: any) => ["active", "trialing"].includes(s.status) && isWineSub(s))) continue;
          row = await syncUser(stripe, admin, user.id, customer.id, null, subs);
          if (row) break;
        }
      }
    }
    // Accounts billed outside Stripe have no row: their access is left untouched.
    const subscribed = Boolean(row && LIVE.includes(row.status) && !row.access_closed_at);
    const annual = !!row?.price_id && ["STRIPE_PRICE_STANDARD_ANNUAL","STRIPE_PRICE_FOUNDING_ANNUAL"].some(k => billingEnv(k) === row.price_id);
    return json(200, {
      billing_interval: annual ? "year" : "month",
      subscribed, subscription_plan: subscribed ? (annual ? "annual" : "monthly") : null, subscription_end: row?.current_period_end ?? null,
      status: row?.status ?? null, unit_amount: row?.unit_amount ?? null, currency: row?.currency ?? null,
      cancel_at_period_end: row?.cancel_at_period_end ?? false, access_until: row?.access_until ?? null,
      access_closed: Boolean(row?.access_closed_at),
      unpaid: row?.unpaid_invoice_id ? { amount: row.unpaid_amount, since: row.unpaid_since, url: row.unpaid_invoice_url } : null,
    });
  } catch (error) {
    console.error("[CHECK-SUBSCRIPTION]", error instanceof Error ? error.message : String(error));
    return json(500, { error: "subscription_check_failed" });
  }
});
