// Analyse de marché pour les prospects du formulaire public /market-analysis.
// Workflow entièrement séparé de process-sourcing-request (abonnés) : aucun
// crédit utilisateur n'est lu ni décrémenté ici.
import { createClient } from "npm:@supabase/supabase-js@2";
import { resolveCountryVariants } from "../_shared/country-variants.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
import { callOpenAI, sourcingPrompt, compactCandidates, OPENAI_MODEL } from "../_shared/sourcing-openai.ts";
import { normalizeText, rankCandidates, evidenceReason } from "../process-sourcing-request/selection.ts";

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });


function clean(value:unknown){
  return String(value??"").replace(/\b[^\s@]+@[^\s@]+\b/g,"").replace(/https?:\/\/\S+/gi,"").replace(/\+?\d[\d ()-]{7,}\d/g,"").trim();
}
export async function publicAnalysis(row:any) {
    const marketName=String(row.target_country??"").trim();
    if(!marketName)throw new Error("Missing market");
    const profile={domain_name:row.winery_name,location:row.winery_location,aoc:row.appellations_cuvees,
      wine_types:row.wine_types,certifications:row.certifications,export_price_range:row.export_price_range,
      target_buyer_description:row.importer_preferences,exclusions:row.exclusions,additional_context:row.additional_context};
    const canonical=resolveCountryVariants(marketName,[])[0]||marketName;
    const variants=Array.from(new Set([
      canonical, marketName,
      ...(normalizeText(canonical)==="united states"||normalizeText(canonical)==="usa"
         ? ["USA","United States","United States of America"]:[]),
      ...(normalizeText(canonical)==="united kingdom"
         ? ["United Kingdom","England (UK)","Scotland (UK)","Wales (UK)","Northern Ireland (UK)","UK"]:[])
    ]));
    const contactsAll:any[]=[];
    const pageSize=1000;
    for(let offset=0;offset<30000;offset+=pageSize){
      const {data: page,error: pageErr}=await supabase.from("buyer_contacts")
       .select("id,country,company_name,website_url,city")
       .in("country",variants).order("id",{ascending:true}).range(offset,offset+pageSize-1);
      if(pageErr)throw pageErr;
      contactsAll.push(...(page??[]));
      if((page??[]).length<pageSize)break;
    }
    if(contactsAll.length===30000)throw new Error("Market fetch exceeded safety cap");

    const contacts=contactsAll;
    // Fetch all available commercial enrichment data (no status/percentage filter).
    const enriched=new Map<string,any>();
    const chunks:string[][]=[];
    for(let i=0;i<contacts.length;i+=200)
      chunks.push(contacts.slice(i,i+200).map(c=>c.id));
    for(let i=0;i<chunks.length;i+=4){
      const batch=await Promise.all(chunks.slice(i,i+4).map(ids=>
        supabase.from("buyer_contact_enrichments")
         .select("buyer_contact_id,company_type,description_fr,description_en,wine_origins,wine_regions,wine_appellations,wine_styles,wine_specialties,distribution_channels,direct_import_status,commercial_notes,source_urls,featured_producers,price_positioning")
         .in("buyer_contact_id",ids)));
      for(const result of batch){
        if(result.error)throw result.error;
        for(const row of result.data??[])enriched.set(row.buyer_contact_id,row);
      }
    }

    const ranked=rankCandidates(contacts,enriched,profile,[],{names:new Set(),sites:new Set(),emails:new Set()});
    const selected=ranked.filter(c=>evidenceReason(c,c.enrichment,profile,[])).slice(0,85);
    if(!selected.length)return {shortlist:[],market_summary:null,recommended_approach:[]};
    const compact=compactCandidates(selected).map(({source_urls,commercial_notes,...item})=>item);
    const userPrompt=["DOMAINE ET VINS (formulaire public)",JSON.stringify(profile),"MARCHÉ",marketName,
      "ENTREPRISES CANDIDATES ("+compact.length+")",JSON.stringify(compact),
      "Choisis uniquement des IDs de cette liste et classe les entreprises les plus pertinentes."].join("\n\n");
    const result=await callOpenAI(sourcingPrompt(true),userPrompt,true);
    const source=new Map(selected.map(c=>[c.id,c]));
    const seen=new Set<string>(),shortlist:any[]=[];
    for(const pick of result.shortlist.sort((a:any,b:any)=>b.score-a.score)){
      const c=source.get(pick.id);
      if(!c||seen.has(c.id)||!Number.isInteger(pick.score)||pick.score<7||pick.score>10||!clean(pick.reason))continue;
      seen.add(c.id);
      shortlist.push({buyer_contact_id:c.id,company_name:c.company_name,city:c.city,country:c.country,
        website_url:c.website_url,score:pick.score,reason:clean(pick.reason)});
      if(shortlist.length===10)break;
    }
    const approach=(result.recommended_approach??[]).map(clean).filter(Boolean).slice(0,3);
    if(!clean(result.summary_markdown)||!approach.length||(!shortlist.length && result.shortlist.length))
      throw new Error("Invalid preview");
    return {shortlist,market_summary:clean(result.summary_markdown),recommended_approach:approach,
      selection_metadata:{engine_version:"openai_preview_v1",model:OPENAI_MODEL,candidates_compared:selected.length}};
}
// Notification interne (équipe WineExporters). Un échec d'email ne doit jamais
// impacter l'analyse : l'erreur est simplement journalisée.
async function notifyInternal(searchId: string) {
  try {
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/notify-prospect-market-analysis`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({ prospect_market_search_id: searchId }),
    });
    if (!res.ok) {
      console.error("internal notification failed", searchId, res.status, await res.text());
    }
  } catch (err) {
    console.error("internal notification error", searchId, err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let id: string | undefined;
  try {
    const body = await req.json();
    id = body?.prospect_market_search_id;
  } catch (_) {}
  if (!id) return json({ error: "prospect_market_search_id required" }, 400);

  const { data: row, error: rowErr } = await supabase
    .from("prospect_market_searches")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (rowErr || !row) return json({ error: "request not found" }, 404);

  if (row.status === "completed") return json({ status: "completed" });
  if (row.status === "processing") {
    const started = row.processed_at ?? row.created_at;
    const ts = started ? new Date(started).getTime() : 0;
    if (Date.now() - ts < 5 * 60 * 1000) return json({ error: "already processing" }, 409);
  }

  const started=new Date().toISOString();
  let claim=supabase.from("prospect_market_searches")
    .update({status:"processing",processing_error:null,processed_at:started}).eq("id",id).eq("status",row.status);
  if(row.processed_at) claim=claim.eq("processed_at",row.processed_at);
  else claim=claim.is("processed_at",null);
  const claimed=await claim.select("id").maybeSingle();
  if(claimed.error)return json({error:"claim failed"},500);
  if(!claimed.data)return json({error:"already processing"},409);
  try{
    const result=await publicAnalysis(row);
    const saved=await supabase.from("prospect_market_searches").update({
      status:"completed",result_json:result,result_summary:result.market_summary,processing_error:null,
      processed_at:new Date().toISOString()
    }).eq("id",id).eq("processed_at",started).eq("status","processing").select("id").single();
    if(saved.error)throw saved.error;
    if(!row.admin_notification_sent_at)await notifyInternal(id);
    return json({status:"completed",shortlist:result.shortlist.length});
  }catch(error){
    const reason=error instanceof Error?error.message:"Analysis failed";
    console.error("prospect-market-analysis failed",id,reason.slice(0,300));
    await supabase.from("prospect_market_searches").update({status:"failed",processing_error:reason.slice(0,500)})
      .eq("id",id).eq("status","processing").eq("processed_at",started);
    return json({error:"Analysis failed"},500);
  }
});
