import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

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
    .map(item => item.current_period_end)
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
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    
    if (customers.data.length === 0) {
      logStep("No Stripe customer found");
      return new Response(JSON.stringify({ 
        subscribed: false,
        subscription_plan: null,
        subscription_end: null 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const customerId = customers.data[0].id;
    logStep("Found Stripe customer", { customerId });

    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "active",
      limit: 1,
    });

    const hasActiveSub = subscriptions.data.length > 0;
    let subscriptionPlan: string | null = null;
    let subscriptionEnd: string | null = null;

    if (hasActiveSub) {
      const subscription = subscriptions.data[0];
      subscriptionEnd = resolveSubscriptionEnd(subscription);
      if (subscriptionEnd === null) logStep("Subscription period unavailable", { subscriptionId: subscription.id });
      subscriptionPlan = "monthly"; // Existing response contract
      logStep("Active subscription found", { 
        subscriptionId: subscription.id, 
        endDate: subscriptionEnd,
        plan: subscriptionPlan
      });

      // Entitlements are managed by the credit system, not by subscription checks.
      // Preserve an existing paid plan rather than rewriting it on every page load.
      const { data: existingProfile, error: profileError } = await supabaseClient
        .from('profiles')
        .select('subscription_plan')
        .eq('user_id', user.id)
        .maybeSingle();
      if (profileError) throw new Error(`Profile lookup failed: ${profileError.message}`);
      const storedPlan = existingProfile?.subscription_plan;
      const profilePatch = {
        stripe_customer_id: customerId,
        ...((storedPlan === 'paid' || storedPlan === 'monthly') ? {} : { subscription_plan: subscriptionPlan }),
      };
      const { error: updateError } = await supabaseClient
        .from('profiles')
        .update(profilePatch)
        .eq('user_id', user.id);

      if (updateError) {
        logStep("Failed to update profile", { error: updateError.message });
      } else {
        logStep("Profile updated with subscription plan");
      }

      // S'assurer que le rôle est bien 'paid' (sauf admin)
      const { data: existingRole } = await supabaseClient
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingRole?.role !== 'admin' && existingRole?.role !== 'paid') {
        await supabaseClient
          .from('user_roles')
          .upsert({ user_id: user.id, role: 'paid' }, { onConflict: 'user_id' });
      }
    } else {
      logStep("No active subscription found");
      
      // Remettre subscription_plan à 'none' si aucun abonnement actif
      await supabaseClient
        .from('profiles')
        .update({ subscription_plan: 'none' })
        .eq('user_id', user.id);
    }

    return new Response(JSON.stringify({
      subscribed: hasActiveSub,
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
