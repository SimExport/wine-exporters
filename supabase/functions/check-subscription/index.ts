import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

import { WINEEXPORTERS_PRICES } from '../stripe-webhook/first-payment.ts';
import { syncBillingAccount } from '../stripe-webhook/billing-sync.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

// Stripe Basil exposes billing periods on subscription items.
function resolveSubscriptionEnd(subscription: Stripe.Subscription): string | null {
  const validTimestamp = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value) && value > 0 &&
    Number.isFinite(new Date(value * 1000).getTime());
  const itemEnds = (subscription.items?.data ?? [])
    .map((item: Stripe.SubscriptionItem) => item.current_period_end)
    .filter(validTimestamp);
  const legacyEnd = (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end;
  const end = itemEnds.length > 0 ? Math.min(...itemEnds) : legacyEnd;
  return validTimestamp(end) ? new Date(end * 1000).toISOString() : null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Function started");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");
    logStep("Stripe key verified");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header provided");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError) throw new Error(`Authentication error: ${userError.message}`);
    
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated or email not available");
    logStep("User authenticated", { userId: user.id, email: user.email });

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const stored = await supabaseClient.from('profiles').select('stripe_customer_id').eq('user_id',user.id).maybeSingle();
    if (stored.error) throw Error('profile_unavailable');
    const candidates = stored.data?.stripe_customer_id ? { data: [{ id: stored.data.stripe_customer_id }], has_more: false }
      : await stripe.customers.list({ email: user.email, limit: 100 });
    if (candidates.has_more || candidates.data.length > 1) throw Error('customer_review_required');
    if (!candidates.data.length) return new Response(JSON.stringify({ subscribed: false, subscription_plan: null, subscription_end: null }), { headers: {...corsHeaders,'Content-Type':'application/json'} });
    const customerId = candidates.data[0].id;
    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted || customer.email?.trim().toLowerCase() !== user.email.trim().toLowerCase()) throw Error('customer_identity_mismatch');

    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "active",
      limit: 100,
    });
    subscriptions.data = subscriptions.data.filter((s: Stripe.Subscription) => s.items.data.length === 1 && WINEEXPORTERS_PRICES.has(s.items.data[0].price.id));
    if (subscriptions.has_more || subscriptions.data.length > 1) throw Error('subscription_review_required');

    const hasActiveSub = subscriptions.data.length > 0;
    let subscriptionPlan: string | null = null;
    let subscriptionEnd: string | null = null;

    if (hasActiveSub) {
      const subscription = subscriptions.data[0];
      subscriptionEnd = resolveSubscriptionEnd(subscription);
      if (subscriptionEnd === null) logStep("Subscription period unavailable", { subscriptionId: subscription.id });
      subscriptionPlan = subscription.items.data[0].price.recurring?.interval === 'year' ? 'annual' : 'monthly';
      logStep("Active subscription found", { 
        subscriptionId: subscription.id, 
        endDate: subscriptionEnd,
        plan: subscriptionPlan
      });

    }
    // This endpoint observes billing only. First-payment access/roles are granted
    // exclusively by the existing signed webhook, never by a browser resync.
    if (!stored.data?.stripe_customer_id && hasActiveSub) {
      const mapped = await supabaseClient.from('profiles').update({ stripe_customer_id: customerId }).eq('user_id',user.id);
      if (mapped.error) throw Error('customer_mapping_failed');
    }
    await syncBillingAccount(stripe, supabaseClient, customerId);
    const { data: billing, error: billingError } = await supabaseClient.from('billing_accounts').select('status,period_end').eq('user_id',user.id).maybeSingle();
    if (billingError) throw Error('billing_unavailable');
    const paidActive = hasActiveSub && billing?.status === 'active' && Date.parse(billing.period_end)>Date.now();
    const activePrice = subscriptions.data[0]?.items.data[0]?.price;
    return new Response(JSON.stringify({
      billing_interval: activePrice?.recurring?.interval ?? null,
      amount: activePrice?.unit_amount ?? null,
      subscribed: paidActive,
      subscription_plan: subscriptionPlan,
      subscription_end: subscriptionEnd
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
