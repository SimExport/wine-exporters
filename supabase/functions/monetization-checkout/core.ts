import {
  annualOffer,
  configuredPrice,
  packFor,
  supportedSubscription,
  validatePrice,
} from "../_shared/monetization.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
};
export function createCheckoutHandler({
  env,
  createClient,
  Stripe,
  syncBilling,
}: {
  env: (key: string) => string | undefined;
  createClient: any;
  Stripe: any;
  syncBilling: (stripe: any, admin: any, customer: string) => Promise<void>;
}) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    if (req.method !== "POST") {
      return json({ error: "method_not_allowed" }, 405);
    }
    if (env("MONETIZATION_ENABLED") !== "true") {
      return json({ error: "unavailable" }, 503);
    }
    try {
      const admin = createClient(
        env("SUPABASE_URL")!,
        env("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false } },
      );
      const { data: { user }, error: authError } = await admin.auth.getUser(
        (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""),
      );
      if (authError || !user?.email) {
        return json({ error: "unauthenticated" }, 401);
      }
      const { sku } = await req.json();
      const pack = packFor(sku);
      if (!pack && sku !== "annual" && sku !== "monthly") {
        return json({ error: "invalid_offer" }, 400);
      }
      if (sku === "annual") {
        const ready = await admin.rpc("annual_checkout_ready");
        if (ready.error || ready.data !== true) return json({error: "annual_unavailable"}, 503);
      }
      if (pack?.kind === "export") {
        const ready = await admin.rpc("importer_credit_ready");
        if (ready.error || ready.data !== true) return json({error: "importer_credits_unavailable"}, 409);
      }
      const stripe = new Stripe(env("STRIPE_SECRET_KEY")!);
      if (
        env("MONETIZATION_ALLOW_LIVE") !== "true" &&
        !/^[sr]k_test_/.test(env("STRIPE_SECRET_KEY") ?? "")
      ) return json({ error: "test_mode_required" }, 503);
      const { data: profile, error: profileError } = await admin.from(
        "profiles",
      ).select("stripe_customer_id").eq("user_id", user.id).single();
      if (profileError) throw Error("profile_unavailable");
      // Never attach an existing customer by email: only the server-stored mapping is authoritative.
      let customerId = profile.stripe_customer_id;
      if (!customerId) {
        const customer = await stripe.customers.create({ email: user.email }, {
          idempotencyKey: `we-customer-${user.id}`,
        });
        customerId = customer.id;
        const saved = await admin.from("profiles").update({
          stripe_customer_id: customerId,
        }).eq("user_id", user.id);
        if (saved.error) throw Error("customer_mapping_failed");
      }
      const customer = await stripe.customers.retrieve(customerId);
      if (
        customer.deleted ||
        customer.email?.trim().toLowerCase() !== user.email.trim().toLowerCase()
      ) return json({ error: "customer_review_required" }, 409);
      const subscriptions = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 100,
      });
      const existing = subscriptions.data.filter((s: any) =>
        !["canceled", "incomplete_expired"].includes(s.status)
      );
      if (subscriptions.has_more || existing.length > 1) {
        return json({ error: "subscription_review_required" }, 409);
      }
      const active = existing.find((s: any) =>
        s.status === "active" && supportedSubscription(s, env) &&
        !s.pause_collection
      );
      if (pack && !active) {
        return json({ error: "active_subscription_required" }, 403);
      }
      if (pack) await syncBilling(stripe, admin, customerId);
      const eligibility = await admin.from("billing_eligibility").select(
        "founding",
      ).eq("user_id", user.id).maybeSingle();
      if (eligibility.error) throw Error("eligibility_unavailable");
      const founding = eligibility.data?.founding === true;
      const offer = pack ? { sku, amount: pack.amount } : sku === "monthly"
        ? {
          sku: founding ? "founding_monthly" : "standard_monthly",
          amount: founding ? 9900 : 19900,
        }
        : annualOffer(founding);
      const priceId = configuredPrice(offer.sku, env);
      const price = await stripe.prices.retrieve(priceId);
      if (sku === "monthly") {
        validatePrice({ ...price, recurring: null }, offer.amount);
        if (
          price.recurring?.interval !== "month" ||
          price.recurring?.interval_count !== 1
        ) throw Error("price_configuration_mismatch");
      } else validatePrice(price, offer.amount, !pack);
      const base = env("APP_URL") ?? "https://wine-exporters.com";
      if (
        !/^https:\/\//.test(base) && !/^http:\/\/localhost(:\d+)?$/.test(base)
      ) throw Error("invalid_app_url");
      if (!pack && existing.length) {
        if (sku === "monthly") {
          return json({ error: "already_subscribed" }, 409);
        }
        // Stripe hosts the preview of proration and asks for confirmation before changing the contract.
        if (!active || active.items.data.length !== 1) {
          return json({ error: "subscription_review_required" }, 409);
        }
        const currentPrice = active.items.data[0].price;
        if (currentPrice.recurring?.interval === "year") {
          return json({ error: "already_annual" }, 409);
        }
        const configuration = env(founding ? "STRIPE_PORTAL_FOUNDING" : "STRIPE_PORTAL_STANDARD");
        if (!configuration?.startsWith("bpc_")) throw Error("portal_configuration_missing");
        const portal = await stripe.billingPortal.sessions.create({
          configuration,
          customer: customerId,
          return_url: `${base}/billing`,
          flow_data: {
            type: "subscription_update_confirm",
            subscription_update_confirm: {
              subscription: active.id,
              items: [{
                id: active.items.data[0].id,
                price: priceId,
                quantity: 1,
              }],
            },
            after_completion: {
              type: "redirect",
              redirect: { return_url: `${base}/billing?subscription_pending=true` },
            },
          },
        });
        return json({ url: portal.url });
      }
      let orderId = crypto.randomUUID();
      if (!pack) {
        const claimed = await admin.rpc("claim_subscription_checkout", {
          _user: user.id,
        });
        if (claimed.error || !claimed.data) {
          throw Error("checkout_claim_failed");
        }
        orderId = claimed.data;
      }
      if (pack) {
        const inserted = await admin.from("credit_orders").insert({
          id: orderId,
          user_id: user.id,
          customer_id: customerId,
          sku,
          kind: pack.kind,
          units: pack.units,
          amount: pack.amount,
          price_id: priceId,
        });
        if (inserted.error) throw Error("order_creation_failed");
      }
      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        client_reference_id: user.id,
        mode: pack ? "payment" : "subscription",
        line_items: [{ price: priceId, quantity: 1 }],
        allow_promotion_codes: false,
        tax_id_collection: { enabled: true },
        automatic_tax: { enabled: true },
        billing_address_collection: "required",
        customer_update: { address: "auto", name: "auto" },
        success_url: `${base}/billing?${pack ? `credits=true&order=${orderId}` : 'subscription_pending=true'}`,
        cancel_url: `${base}/billing?canceled=true`,
        metadata: pack
          ? { purpose: "wineexporters_credits", order_id: orderId }
          : { user_id: user.id },
      }, { idempotencyKey: `we-checkout-${orderId}` });
      if (pack) {
        const attached = await admin.from("credit_orders").update({
          session_id: session.id,
        }).eq("id", orderId);
        if (attached.error) throw Error("order_attachment_failed");
      }
      if (session.status && session.status !== "open") {
        return json({ error: "checkout_confirmation_pending" }, 409);
      }
      return json({ url: session.url });
    } catch {
      return json({ error: "checkout_unavailable" }, 503);
    }
  };
}
