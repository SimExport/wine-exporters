import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { handleBillingEvent } from "../_shared/billing-sync.ts";
import { activatePaidAccess, paidWineSubscription, processFirstPayment } from "./first-payment.ts";

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[STRIPE-WEBHOOK] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
    apiVersion: "2025-08-27.basil",
  });

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  const signature = req.headers.get("stripe-signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

  if (!signature || !webhookSecret) {
    logStep("ERROR", { message: "Missing signature or webhook secret" });
    return new Response(JSON.stringify({ error: "Missing signature or webhook secret" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }

  let signatureValidated = false;
  try {
    const body = await req.text();
    const event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    signatureValidated = true;

    logStep("Event received", { type: event.type, id: event.id });

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.user_id || session.client_reference_id;
        const customerId = session.customer as string;

        // Payment Links have no user_id: first paid invoice handles their invitation.
        // A completed checkout can still be unpaid for delayed payment methods.
        if (session.payment_status !== "paid" || !userId || !customerId) break;
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        if (!subscriptionId) break;
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const invoiceId = typeof subscription.latest_invoice === "string" ? subscription.latest_invoice : subscription.latest_invoice?.id;
        if (!invoiceId) break;
        const paidInvoice = await stripe.invoices.retrieve(invoiceId);
        if (paidInvoice.customer !== customerId || !await paidWineSubscription(stripe, paidInvoice)) break;
        if (paidInvoice.billing_reason === "subscription_create") {
          await processFirstPayment(stripe, supabaseAdmin, paidInvoice);
          break;
        }
        await activatePaidAccess(supabaseAdmin, userId, customerId);
        break;
      }

      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Stripe.Invoice;
        if (invoice.billing_reason === "subscription_create") {
          const result = await processFirstPayment(stripe, supabaseAdmin, invoice);
          logStep("First payment", { invoiceId: invoice.id, result });
        }
        logStep("Billing", { type: event.type, invoiceId: invoice.id, result: await handleBillingEvent(stripe, supabaseAdmin, event) });
        break;
      }

      case "invoice.finalized":
      case "invoice.payment_failed":
      case "invoice.voided":
      case "invoice.marked_uncollectible":
      case "customer.subscription.updated":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
      case "customer.subscription.deleted": {
        logStep("Billing", { type: event.type, objectId: (event.data.object as { id?: string }).id,
          result: await handleBillingEvent(stripe, supabaseAdmin, event) });
        break;
      }

      default:
        logStep("Unhandled event type", { type: event.type });
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    // Do not log upstream errors that could contain credentials or customer details.
    logStep("ERROR", { message: signatureValidated ? "Processing failed; retry required" : "Invalid signature" });
    return new Response(JSON.stringify({ error: signatureValidated ? "processing_failed" : "invalid_signature" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: signatureValidated ? 503 : 400,
    });
  }
});
