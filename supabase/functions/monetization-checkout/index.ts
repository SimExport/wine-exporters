import { billingEnv } from "../_shared/billing-config.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import Stripe from "npm:stripe@23.2.0";
import { createCheckoutHandler } from "./core.ts";
import { syncBillingAccount } from "../stripe-webhook/billing-sync.ts";
Deno.serve(
  createCheckoutHandler({
    env: (key) => billingEnv(key),
    createClient,
    Stripe,
    syncBilling: syncBillingAccount,
  }),
);
