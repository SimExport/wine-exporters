// Sync Brevo campaign: pull global stats and/or import clickers as CRM leads.
// Requires admin role. Body: { campaign_id: string, mode: 'stats' | 'clicks' | 'both' }
import { authorizeResults, serviceClient, internalJob, withResultOperation } from "../_shared/campaign-results-auth.ts";
import { findBuyerContact } from "../_shared/buyer-match.ts";
import { buildContext, enrich } from "../_shared/campaign-enrichment-openai.mjs";
import { normalizeCountry } from "../_shared/country.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const BREVO_BASE = "https://api.brevo.com/v3";

async function brevoGet(path: string, key: string) {
  const r = await fetch(`${BREVO_BASE}${path}`, {
    headers: { "api-key": key, accept: "application/json" },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Brevo GET ${path} ${r.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

async function brevoPost(path: string, key: string, body: unknown) {
  const r = await fetch(`${BREVO_BASE}${path}`, {
    method: "POST",
    headers: {
      "api-key": key,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Brevo POST ${path} ${r.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

// Extract unique open/click counts from Brevo campaign payload
function extractStats(payload: any): { opens: number; clicks: number } {
  const g = payload?.statistics?.globalStats ?? {};
  const opens =
    Number(g.uniqueViews ?? g.viewed ?? g.opens ?? 0) || 0;
  const clicks =
    Number(g.clickers ?? g.uniqueClicks ?? g.clicks ?? 0) || 0;
  return { opens, clicks };
}

// Poll Brevo processes endpoint until completed or timeout
async function pollProcess(
  processId: number | string,
  key: string,
  { timeoutMs = 45000, intervalMs = 3000 } = {},
): Promise<string | null> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const p = await brevoGet(`/processes/${processId}`, key);
    const status = String(p?.status ?? "").toLowerCase();
    const url =
      p?.export_url ||
      p?.exportUrl ||
      p?.link_to_recipients_export ||
      null;
    if (status === "completed" && url) return url as string;
    if (status === "failed" || status === "error") {
      throw new Error(`Brevo export process ${processId} failed`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return null;
}

function parseEmailsFromCsv(csv: string): string[] {
  const set = new Set<string>();
  const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const matches = csv.match(emailRe);
  if (matches) for (const m of matches) set.add(m.toLowerCase());
  return Array.from(set);
}

async function enrichClickerWithAI(input: {
  admin: any;
  email: string;
  producer_name: string;
  campaign_name: string;
  producer_profile: Record<string, unknown>;
  known_company_name?: string | null;
}): Promise<{ description: string; score: number; matched_company: any | null }> {
  const matched=await findBuyerContact(input.admin,input.email,input.known_company_name??null);
  const context=buildContext({name:input.campaign_name},input.producer_profile,[],
    {origin:"click",email:input.email,company_name:matched?.company_name??input.known_company_name},matched);
  const {value}=await enrich(context,{apiKey:Deno.env.get("OPENAI_API_KEY")});
  return {description:value.description,score:value.score,matched_company:matched};
}

const handler = async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const BREVO_KEY = Deno.env.get("BREVO_API_KEY");
  if (!BREVO_KEY) return json(500, { error: "BREVO_API_KEY not configured" });

  const admin = serviceClient();
  const access = await authorizeResults(req, admin);
  if (!access) return json(401, { error: "Unauthorized" });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  const campaign_id = typeof body?.campaign_id === "string" ? body.campaign_id : null;
  const modeRaw = typeof body?.mode === "string" ? body.mode : "both";
  // No job lease needed for this read-only diagnostic. Authorization above is mandatory.
  if (modeRaw === "recent" && access === "internal") {
    try {
      const result = await brevoGet("/emailCampaigns?limit=50&sort=desc&excludeHtmlContent=true&statistics=globalStats",BREVO_KEY);
      return json(200, {campaigns:result.campaigns.map((c:any)=>({
        id:c.id,name:c.name,status:c.status,sent:c.statistics?.globalStats?.sent,sentDate:c.sentDate
      }))});
    } catch {return json(502,{error:"Brevo list unavailable"});}
  }
  if (modeRaw === "inspect") {
    if (!campaign_id) return json(400, { error: "Missing campaign_id" });
    const { data: row, error } = await admin.from("campaigns")
      .select("brevo_campaign_id").eq("id",campaign_id).maybeSingle();
    if (error || !row?.brevo_campaign_id) return json(404, { error: "Missing campaign" });
    const id = Number(row.brevo_campaign_id);
    if (!Number.isSafeInteger(id) || id < 1) return json(400,{error:"Invalid id"});
    try {
      const report = await brevoGet("/emailCampaigns/" + id + "?statistics=globalStats&excludeHtmlContent=true", BREVO_KEY);
      if (Number(report.id)!==id) return json(502,{error:"Brevo campaign mismatch"});
      const g = report.statistics?.globalStats ?? {};
      return json(200, {id, status:report.status, sentDate:report.sentDate,
        sent:g.sent, delivered:g.delivered, uniqueViews:g.uniqueViews, clickers:g.clickers, uniqueClicks:g.uniqueClicks,
        hardBounces:g.hardBounces,softBounces:g.softBounces});
    } catch {return json(502,{error:"Brevo report unavailable"});}
  }
  if (modeRaw === "recent") return json(403,{error:"Internal only"});
  if(!["stats","clicks","both"].includes(modeRaw)) return json(400,{error:"Invalid mode"});
  const mode = (["stats", "clicks", "both"].includes(modeRaw) ? modeRaw : "both") as
    | "stats"
    | "clicks"
    | "both";
  if (!campaign_id) return json(400, { error: "Missing campaign_id" });
  if (body.defer_enrichment && access !== "internal") return json(403, { error: "Internal mode only" });
  const job = access === "internal" ? await internalJob(req, admin, campaign_id, "sync") : null;
  if (access === "internal" && !job) return json(409, { error: "Invalid result job lease" });
  const deferred = access === "internal";


  const { data: campaign, error: campErr } = await admin
    .from("campaigns")
    .select("id, name, user_id, brevo_campaign_id, target_markets")
    .eq("id", campaign_id)
    .maybeSingle();
  if (campErr || !campaign) return json(404, { error: "Campaign not found" });
  if (!campaign.brevo_campaign_id) return json(400, { error: "Missing brevo_campaign_id on campaign" });
  // Lot C: internal test campaigns never feed client results, prospects or CRM.
  {
    const { data: testCamp, error: testErr } = await admin.rpc("is_test_campaign", { _id: campaign.id });
    if (testErr) return json(500, { error: testErr.message });
    if (testCamp === true) return json(200, { skipped: true, reason: "test_campaign" });
  }

  const brevoId = campaign.brevo_campaign_id;
  const result: {
    opens?: number;
    clicks?: number;
    imported_leads?: number;
    skipped?: number;
    total_clickers?: number;
  } = {};

  try {
    if (mode === "stats" || mode === "both") {
      const payload = await brevoGet(`/emailCampaigns/${brevoId}?statistics=globalStats`, BREVO_KEY);
      const stats = payload?.statistics?.globalStats;
      if (payload?.status !== "sent" || !(Number(stats?.sent)>0))
        return json(422,{error:"Brevo campaign not sent: "+String(payload?.status??"unknown")});
      const { opens, clicks } = extractStats(payload);
      if (stats?.clickers == null && stats?.uniqueClicks == null && stats?.clicks == null)
        return json(502,{error:"Brevo stats incomplete"});
      const statsWrite = await admin
        .from("campaigns")
        .update({ stats_opens: opens, stats_clicks: clicks })
        .eq("id", campaign_id);
      if (statsWrite.error) throw statsWrite.error;
      result.opens = opens;
      result.clicks = clicks;
      // Do not request an export if Brevo confirms no recipients clicked.
      if (mode === "both" && stats.clickers === 0 && !stats.uniqueClicks && !stats.clicks && !job?.sync_process_id && !job?.sync_emails)
        return json(200,{ok:true,...result,total_clickers:0,imported_leads:0,skipped:0});
    }

    if (mode === "clicks" || mode === "both") {
      let emails: string[];
      if (deferred && job) {
        const saveSync = async (values: Record<string, unknown>) => {
          const saved = await admin.from("campaign_result_jobs").update(values).eq("campaign_id", campaign_id).eq("lease_token", job.lease_token);
          if (saved.error) throw saved.error;
        };
        if (Array.isArray(job.sync_emails)) emails = job.sync_emails;
        else if (!job.sync_process_id) {
          const exported = await brevoPost(`/emailCampaigns/${brevoId}/exportRecipients`, BREVO_KEY, { recipientsType: "clickers" });
          const processId = exported.processId ?? exported.id ?? exported.process_id;
          if (!processId) return json(422, {error:"Brevo export missing process id; check status before retry"});
          await saveSync({ sync_process_id: String(processId) });
          return json(200, { ok: true, pending: true });
        } else {
          const process = await brevoGet(`/processes/${job.sync_process_id}`, BREVO_KEY);
          if (["failed", "error"].includes(String(process.status).toLowerCase())) throw new Error("Brevo export failed");
          const url = process.export_url ?? process.exportUrl ?? process.link_to_recipients_export;
          if (String(process.status).toLowerCase() !== "completed" || !url) return json(200, { ok: true, pending: true });
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Brevo export download ${response.status}`);
          emails = parseEmailsFromCsv(await response.text());
          if (!emails.length && result.clicks) return json(422,{error:"Empty Brevo export with confirmed clicks"});
          await saveSync({ sync_emails: emails });
        }
      } else {
      // 1) Ask Brevo to export clickers → returns processId
      const exportResp = await brevoPost(
        `/emailCampaigns/${brevoId}/exportRecipients`,
        BREVO_KEY,
        { recipientsType: "clickers" },
      );
      const processId =
        exportResp?.processId ?? exportResp?.id ?? exportResp?.process_id;
      if (!processId) throw new Error(`Brevo exportRecipients returned no processId: ${JSON.stringify(exportResp).slice(0, 300)}`);

      const exportUrl = await pollProcess(processId, BREVO_KEY);
      if (!exportUrl) throw new Error("Brevo export timed out");

      const csvResp = await fetch(exportUrl);
      if (!csvResp.ok) throw new Error(`Download export failed ${csvResp.status}`);
      const csv = await csvResp.text();
      emails = parseEmailsFromCsv(csv);
      }
      result.total_clickers = emails.length;

      if (emails.length === 0) {
        result.imported_leads = 0;
        result.skipped = 0;
      } else {
        // Exclude already-known emails AND already-known corporate domains:
        // the same company often clicks with a different mailbox than the one
        // used for the interest form (info@ vs alex@), which used to create a
        // duplicate prospect row with a different inferred country.
        const GENERIC_DOMAINS = new Set([
          "gmail.com", "yahoo.com", "yahoo.fr", "hotmail.com", "hotmail.fr",
          "outlook.com", "live.com", "icloud.com", "aol.com", "gmx.de",
          "web.de", "naver.com", "seznam.cz", "orange.fr", "free.fr", "wanadoo.fr",
        ]);
        const domainOf = (email: string) => (email.split("@")[1] ?? "").toLowerCase();
        const [{ data: interested, error: interestedErr }, { data: existingLeads, error: leadsErr }] = await Promise.all([
          admin
            .from("campaign_interested_contacts")
            .select("email")
            .eq("campaign_id", campaign_id),
          admin.from("leads").select("email").eq("campaign_id", campaign_id),
        ]);
        if (interestedErr || leadsErr) throw interestedErr ?? leadsErr;
        const known = new Set<string>();
        const knownDomains = new Set<string>();
        for (const r of [...(interested ?? []), ...(existingLeads ?? [])]) {
          if (!r?.email) continue;
          const e = String(r.email).toLowerCase();
          known.add(e);
          const d = domainOf(e);
          if (d && !GENERIC_DOMAINS.has(d)) knownDomains.add(d);
        }
        const seenDomains = new Set<string>();
        const newEmails = emails.filter((e) => {
          if (known.has(e)) return false;
          const d = domainOf(e);
          if (!d || GENERIC_DOMAINS.has(d)) return true;
          if (knownDomains.has(d) || seenDomains.has(d)) return false;
          seenDomains.add(d);
          return true;
        });

        // Producer profile for AI context
        let producer_profile: Record<string, unknown> = {};
        if (campaign.user_id) {
          const { data: profile } = await admin
            .from("profiles")
            .select("domain_name, aoc, location, target_buyer_description, strengths")
            .eq("user_id", campaign.user_id)
            .maybeSingle();
          if (profile) producer_profile = profile as Record<string, unknown>;
        }
        const producer_name =
          (producer_profile?.domain_name as string) || campaign.name || "the producer";

        let imported = 0;
        const failed: string[] = [];
        const TLD_TO_MARKET: Record<string, string> = {
          au: "Australia", nz: "New Zealand", uk: "United Kingdom", gb: "United Kingdom",
          ie: "Ireland", nl: "Netherlands", be: "Belgium", de: "Germany", at: "Austria",
          ch: "Switzerland", fr: "France", es: "Spain", pt: "Portugal", it: "Italy",
          dk: "Denmark", se: "Sweden", no: "Norway", fi: "Finland", pl: "Poland",
          cz: "Czech Republic", gr: "Greece", jp: "Japan", cn: "China", hk: "Hong Kong",
          sg: "Singapore", kr: "South Korea", tw: "Taiwan", ca: "Canada", us: "United States",
          mx: "Mexico", br: "Brazil", ae: "United Arab Emirates",
        };
        const marketFor = (email: string): string | null => {
          const domain = (email.split("@")[1] ?? "").toLowerCase();
          const parts = domain.split(".");
          for (let i = parts.length - 1; i >= 0; i--) {
            const t = parts[i];
            if (TLD_TO_MARKET[t]) return TLD_TO_MARKET[t];
          }
          // No country TLD (.com, .net…): leave it to AI enrichment rather than
          // wrongly stamping the campaign's first target market.
          return null;
        };
        const importBatch = deferred ? newEmails.slice(0, 20) : newEmails;
        for (const email of importBatch) {
          const enriched = deferred ? { description: null, score: 5, matched_company: await findBuyerContact(admin, email, null) } : await enrichClickerWithAI({
            admin,
            email,
            producer_name,
            campaign_name: campaign.name ?? "",
            producer_profile,
            known_company_name: null,
          });
          const domain = domainOf(email);
          const GENERIC = GENERIC_DOMAINS;
          // Never use the email local part as a company name — infer from the
          // domain when it is a real corporate domain, otherwise leave empty.
          const matchedCompany = (enriched.matched_company?.company_name ?? "").trim();
          const company_name =
            matchedCompany ||
            (domain && !GENERIC.has(domain)
              ? (enriched as any).company_name?.trim?.() || domain
              : (enriched as any).company_name?.trim?.() || "");
          // Clickers stay in the campaign prospect list — the producer decides
          // manually whether to push them into their CRM.
          const { error: leadErr } = await admin
            .from("campaign_interested_contacts")
            .insert({
              campaign_id,
              company_name: company_name.slice(0, 120),
              contact_name: null,
              email,
              country:
                normalizeCountry(marketFor(email)) ??
                normalizeCountry(enriched.matched_company?.country ?? null),
              description: enriched.description,
              recommended_actions: null,
              score: enriched.score,
              origin: "click",
              added_to_crm_by: [],
            });
          if (leadErr) {
            console.error("Clicker prospect insert failed:", email, leadErr.message);
            failed.push(email);
          } else imported++;
        }
        result.imported_leads = imported;
        result.skipped = emails.length - newEmails.length;
        if (failed.length) return json(500, { error: "Clicker import incomplete", failed: failed.length });
        if (deferred && newEmails.length > importBatch.length) return json(200, { ok: true, pending: true, ...result });
      }
    }

    return json(200, { ok: true, ...result });
  } catch (err: any) {
    console.error("sync-brevo-campaign error:", err?.message ?? err);
    return json(500, { error: err?.message ?? "Unknown error", ...result });
  }
};
Deno.serve((req) => withResultOperation(req, handler));