// Only public catalogue references and release switches. Credentials always come from Supabase.
const production: Record<string,string> = {
  "STRIPE_PRICE_EXPORT_1000": "price_1Us0QhK7E7uiZKC0wdrt3nll",
  "STRIPE_PRICE_EXPORT_500": "price_1Us0QdK7E7uiZKC0SmPdCKcR",
  "STRIPE_PRICE_EXPORT_100": "price_1Us0QZK7E7uiZKC0e24QmUGU",
  "STRIPE_PRICE_CAMPAIGN_10": "price_1Us0QVK7E7uiZKC0LUQxi4XY",
  "STRIPE_PRICE_CAMPAIGN_5": "price_1Us0QRK7E7uiZKC0oqEheZUF",
  "STRIPE_PRICE_CAMPAIGN_3": "price_1Us0QNK7E7uiZKC0XMX2Z7rE",
  "STRIPE_PRICE_CAMPAIGN_1": "price_1Us0QKK7E7uiZKC0oI1l1pT1",
  "STRIPE_PRICE_SEARCH_5": "price_1Us0QGK7E7uiZKC08YahAztv",
  "STRIPE_PRICE_SEARCH_3": "price_1Us0QBK7E7uiZKC0vwapn4CQ",
  "STRIPE_PRICE_SEARCH_1": "price_1Us0Q4K7E7uiZKC0Nnwr64Oq",
  "STRIPE_PRICE_FOUNDING_ANNUAL": "price_1Us0PzK7E7uiZKC0jHdo81U8",
  "STRIPE_PRICE_STANDARD_ANNUAL": "price_1Us0PsK7E7uiZKC0GwRBjTKu",
  "STRIPE_PRICE_FOUNDING_MONTHLY": "price_1TI7IsK7E7uiZKC0vIcHojGh",
  "STRIPE_PRICE_STANDARD_MONTHLY": "price_1T17dgK7E7uiZKC0kOXpLP7Y",
  "STRIPE_PORTAL_STANDARD": "bpc_1Us0TKK7E7uiZKC0BMxl0z0M",
  "STRIPE_PORTAL_FOUNDING": "bpc_1Us0TOK7E7uiZKC07bvyn8Ti",
  "MONETIZATION_ENABLED": "true",
  "MONETIZATION_ALLOW_LIVE": "true",
  "APP_URL": "https://wine-exporters.com"
};
export function billingEnv(key: string): string | undefined {
  if (typeof Deno === "undefined") return undefined;
  const override = Deno.env.get(key);
  if (override !== undefined) return override;
  if (Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "") !== "https://dmgafmigqfycyaopdviw.supabase.co") return undefined;
  return Object.prototype.hasOwnProperty.call(production,key) ? production[key] : undefined;
}
