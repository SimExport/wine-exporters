// Edge Function: opportunity-email-draft
// Explicit "Prepare my email" on the Opportunities page: one persisted draft per user + opportunity
// type + id. Never sends an email, never touches credits, campaigns or the CRM.
// Reads go through the caller's own rights (RLS); the service role is used only for the atomic
// claim and for storing the result of the claim this request holds.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { MODEL, handleDraftRequest, importerFacts, tenderFacts, type Deps } from "./core.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const AI_TIMEOUT_MS = 40_000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } }, auth: { persistSession: false },
  });
  let userId: string | null = null;
  if (token) {
    const { data, error } = await userClient.auth.getUser(token);
    if (!error && data?.user) userId = data.user.id;
  }

  let raw: unknown = null;
  try { raw = await req.json(); } catch { /* rejected as invalid_request */ }

  const apiKey = Deno.env.get("OPENAI_API_KEY") ?? "";
  const service = () => createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const deps: Deps = {
    aiConfigured: !!apiKey,
    async loadOpportunity(type, id) {
      const locale = (raw as { locale?: string })?.locale === "en" ? "en" : "fr";
      if (type === "importer") {
        const { data, error } = await userClient.from("importer_requests").select("*").eq("id", id).eq("status", "published").maybeSingle();
        if (error) throw new Error("opportunity_read_failed");
        return data ? { recipient: String(data.email ?? ""), facts: importerFacts(data, locale) } : null;
      }
      const { data, error } = await userClient.from("tender_requests")
        .select("*, agent:tender_agents(name, company, email)").eq("id", id).eq("status", "published").maybeSingle();
      if (error) throw new Error("opportunity_read_failed");
      return data ? { recipient: String(data.agent?.email ?? ""), facts: tenderFacts(data, locale) } : null;
    },
    async claim(r) {
      const { data, error } = await service().rpc("claim_opportunity_email_draft", { _user_id: userId, _type: r.type, _id: r.id, _locale: r.locale });
      if (error || !data) throw new Error("claim_failed");
      if (data.outcome === "claimed") return { outcome: "claimed", draftId: data.draft_id, token: data.claim_token };
      if (data.outcome === "ready") return { outcome: "ready", draftId: data.draft_id, subject: data.subject ?? "", body: data.body ?? "" };
      return { outcome: "in_progress" };
    },
    async loadEstate() {
      const [profile, wines] = await Promise.all([
        userClient.from("profiles").select("domain_name,contact_name,location,aoc,description,grape_varieties,wine_colors,wine_types,certifications,strengths,organic_body").eq("user_id", userId).maybeSingle(),
        userClient.from("wines").select("name,appellation,color,grapes,vintages,organic,is_biodynamic,is_natural,awards,description").eq("user_id", userId).eq("is_active", true).order("created_at", { ascending: true }).limit(12),
      ]);
      if (profile.error || wines.error) throw new Error("estate_read_failed");
      return { profile: profile.data, wines: wines.data ?? [] };
    },
    async generate(prompt) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
        body: JSON.stringify({
          model: MODEL, temperature: 0.4, max_tokens: 700,
          messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }],
          response_format: { type: "json_schema", json_schema: { name: "email_draft", strict: true, schema: {
            type: "object", additionalProperties: false, required: ["subject", "body"],
            properties: { subject: { type: "string" }, body: { type: "string" } },
          } } },
        }),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error(`openai_${response.status}`); }
      const data = await response.json();
      return data?.choices?.[0]?.message?.content ?? null;
    },
    async finish(draftId, claimToken, subject, body) {
      const { data, error } = await service().from("opportunity_email_drafts")
        .update({ status: "ready", email_subject: subject, email_body: body, claim_token: null })
        .eq("id", draftId).eq("user_id", userId).eq("claim_token", claimToken).eq("status", "generating").select("id");
      if (error) throw new Error("draft_save_failed");
      return (data?.length ?? 0) === 1;
    },
    async fail(draftId, claimToken) {
      await service().from("opportunity_email_drafts").update({ status: "failed", claim_token: null })
        .eq("id", draftId).eq("user_id", userId).eq("claim_token", claimToken).eq("status", "generating");
    },
  };

  try {
    const result = await handleDraftRequest(userId, raw, deps);
    return json(result.status, result.body);
  } catch (e) {
    console.error("opportunity-email-draft error:", e instanceof Error ? e.message : "unknown");
    return json(500, { error: "server_error" });
  }
});
