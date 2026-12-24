import { createClient } from "npm:@supabase/supabase-js@2";
import { normalizeCountry } from "../_shared/country.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_INTERESTS = [
  "samples",
  "price_list",
  "presentation",
  "technical_sheets",
  "visio_call",
  "phone_call",
] as const;

const INTEREST_LABELS: Record<string, string> = {
  samples: "Send samples",
  price_list: "Send price list",
  presentation: "Send presentation deck",
  technical_sheets: "Send technical sheets",
  visio_call: "Schedule a video call",
  phone_call: "Schedule a phone call",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function clean(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  return t.slice(0, max);
}

function isEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

import { buildContext, enrich } from "../_shared/campaign-enrichment-openai.mjs";

async function qualify(db:any,campaignId:string,contact:any) {
  const camp=await db.from("campaigns").select("name,user_id,target_markets,markets,selected_wines,cuvees,segments,volume_band,price_min,price_max,subject_selected,message_text,client_note").eq("id",campaignId).single();
  if(camp.error)throw camp.error;
  const [profile,wines]=await Promise.all([
    db.from("profiles").select("domain_name,aoc,location,certifications,organic_conversion,current_markets,priority_markets,avoid_markets,target_buyer_description,strengths,description").eq("user_id",camp.data.user_id).maybeSingle(),
    db.from("wines").select("id,name,appellation,color,grapes,exw_price_eur,vintages,organic,is_biodynamic,is_natural,awards,is_active,description").eq("user_id",camp.data.user_id)
  ]);
  if(profile.error||wines.error)throw profile.error??wines.error;
  const context=buildContext(camp.data,profile.data??{},wines.data??[],contact);
  const {value}=await enrich(context,{apiKey:Deno.env.get("OPENAI_API_KEY"),timeoutMs:35000});
  return {description:value.description,score:value.score,recommended_actions:value.recommended_actions.map((a:string)=>"• "+a.replace(/^[•-]\s*/,"")).join("\n")};
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const campaign_id = clean(body?.campaign_id, 64);
  const full_name = clean(body?.full_name, 120);
  const emailRaw = clean(body?.email, 255);
  const company = clean(body?.company, 200);
  const country = clean(body?.country, 100);
  const phone = clean(body?.phone, 40);
  const interestsRaw = Array.isArray(body?.interests) ? body.interests : [];
  const interests = interestsRaw.filter(
    (s: unknown): s is string =>
      typeof s === "string" && (ALLOWED_INTERESTS as readonly string[]).includes(s),
  );
  const message = clean(body?.message, 1000);

  if (!campaign_id || !full_name || !emailRaw) {
    return json(400, { error: "Missing required fields" });
  }
  const email = emailRaw.toLowerCase();
  if (!isEmail(email)) {
    return json(400, { error: "Invalid email" });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: campaignInfo, error: campErr } = await supabase.rpc(
    "get_campaign_public_info",
    { _campaign_id: campaign_id },
  );
  if (campErr || !campaignInfo || (Array.isArray(campaignInfo) && campaignInfo.length === 0)) {
    return json(404, { error: "Campaign not found" });
  }
  const info = Array.isArray(campaignInfo) ? campaignInfo[0] : campaignInfo;
  const producer_name: string = info?.producer_name ?? info?.campaign_name ?? "the producer";

  const actions=interests.map((v:string)=>"• "+INTEREST_LABELS[v]).join("\n");
  let enriched:{description:string|null;score:number|null;recommended_actions:string}={
    description:null,score:null,recommended_actions:actions||"• Relancer le prospect"
  };
  try {
    enriched=await qualify(supabase,campaign_id,{origin:"form",contact_name:full_name,email,company_name:company,country,phone,
      message:[message,actions].filter(Boolean).join("\n")});
  }catch(e){console.error("Form qualification pending",campaign_id,e instanceof Error?e.message:"OpenAI failed");}

  const { error: insertErr } = await supabase
    .from("campaign_interested_contacts")
    .insert({
      campaign_id,
      company_name: company || full_name,
      contact_name: full_name,
      email,
      country: normalizeCountry(country),
      phone,
      message,
      description: enriched.description,
      recommended_actions: enriched.recommended_actions,
      score: enriched.score,
      origin: "form",
    });

  if (insertErr) {
    console.error("Insert failed:", insertErr);
    return json(500, { error: "Could not save your submission" });
  }

  // NOTE: no CRM lead is created here on purpose — the producer decides
  // manually whether to add the prospect to their CRM from the campaign page.

  // Fire-and-forget confirmation email to the prospect
  try {
    supabase.functions
      .invoke("send-interest-confirmation", {
        body: {
          email,
          full_name,
          producer_name,
          user_name: producer_name,
        },
      })
      .then(({ error }) => {
        if (error) console.error("Confirmation email invoke error:", error);
      });
  } catch (e) {
    console.error("Failed to enqueue confirmation email:", e);
  }

  return json(200, { ok: true });
});
