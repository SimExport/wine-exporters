import { activeSubscription } from "./subscription.ts";
export async function subscriptionAllowed(account: any, stripeKey: string, request: typeof fetch = fetch) {
  // Only the server-side RPC can set this marker after checking the existing admin pilot.
  if (account?.admin_pilot === true) return true;
  if (!account || typeof account.email !== "string") return false;
  try { return await activeSubscription(account, stripeKey, request, typeof Deno === 'undefined' ? [] : ['STRIPE_PRICE_STANDARD_ANNUAL','STRIPE_PRICE_FOUNDING_ANNUAL','STRIPE_PRICE_STANDARD_MONTHLY','STRIPE_PRICE_FOUNDING_MONTHLY'].map(key => Deno.env.get(key) ?? '').filter(id => id.startsWith('price_'))); }
  catch { return false; } // Billing outages must never open access.
}
