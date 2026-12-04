import { must, parisClock, isMonday, assertJob, deliverWeekly } from '../_shared/weekly-workflows.ts';
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
const ROOT="https://wine-exporters.com/opportunites";
const HEAD={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-weekly-importer-secret","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Content-Type":"application/json; charset=utf-8"};
const resp=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:HEAD});
const uuid=(v:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||""));
const esc=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
const safe=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
async function sign(user:string,secret:string){
 const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode("we-weekly-opportunities:"+user)));
 return Array.from(sig).map(x=>x.toString(16).padStart(2,"0")).join("");
}
function choose(rows:any[]){
 const strong=rows.filter(r=>r.match_category==="forte");
 const open=rows.filter(r=>r.match_category==="ouverte");
 const selected=[...strong.slice(0,3),...open.slice(0,2)];
 for(const r of [...strong.slice(3),...open.slice(2)]){if(selected.length>=5)break;selected.push(r);}
 return selected;
}
const translations:Record<string,string>={
 "Demande ouverte a plusieurs types de domaines":"Open to different wineries",
 "Origine du domaine compatible":"Wine origin matches your estate",
 "Region ou appellation compatible":"Your region or appellation matches",
 "Style de vin compatible":"Your wine style matches",
 "Marche prioritaire du domaine":"One of your priority export markets",
 "Criteres acheteur peu detailles":"Buyer criteria need clarification"
};
function why(row:any,en:boolean){
 const xs=Array.isArray(row.reasons)?row.reasons.slice(0,2):[];
 return xs.map((x:string)=>en?(translations[x]||"Potential match for your winery"):x).join(" · ");
}
function urlOf(r:any){return ROOT+"?weType="+(r.opportunity_type==="tender"?"tender":"direct")+"&weId="+encodeURIComponent(r.opportunity_id);}
function mailContent(rows:any[],en:boolean,estate:string,unsubscribe:string){
 const subject=en?"Your export opportunities and tenders this week":"Vos opportunités et appels d’offres de la semaine";
 const intro=en?"WineExporters has identified new potential opportunities for "+estate+".":"WineExporters a identifié de nouvelles pistes commerciales pour "+estate+".";
 const caution=en?"Matches are indicative. Check mandatory tender criteria, pricing, volumes and deadlines before applying.":"Ces correspondances sont indicatives. Vérifiez les critères obligatoires, les prix, les volumes et les échéances avant toute candidature.";
 const items=rows.map(r=>{
  const label=r.opportunity_type==="tender"?(en?"Tender":"Appel d’offres"):(en?"Buyer request":"Demande d’acheteur");
  const match=r.match_category==="forte"?(en?"Strong match":"Correspondance forte"):(en?"Open opportunity":"Opportunité ouverte");
  return '<div style="padding:15px 0;border-bottom:1px solid #ddd"><div style="font-size:12px;color:#823441;font-weight:700">'+esc(label)+' · '+esc(match)+'</div><div style="font-size:16px;font-weight:700;margin:6px 0">'+esc(r.opportunity_title)+'</div><div style="font-size:13px;color:#555">'+esc(r.market)+(r.deadline?" · "+(en?"Deadline":"Date limite")+" "+esc(r.deadline):"")+'</div><div style="font-size:13px;margin-top:7px">'+esc(why(r,en))+'</div><a href="'+esc(urlOf(r))+'" style="font-size:13px;color:#59191F;display:inline-block;margin-top:8px">'+(en?"View this opportunity":"Consulter cette opportunité")+'</a></div>';
 }).join("");
 const html='<!doctype html><html lang="'+(en?"en":"fr")+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#FAF6F0;margin:0;color:#292929;font-family:Arial,sans-serif"><div style="background:#fff;max-width:600px;margin:0 auto;padding:28px 24px"><div style="font-size:22px;font-weight:700;color:#59191F">WineExporters</div><h1 style="font-family:Georgia,serif;color:#59191F;font-size:23px">'+esc(subject)+'</h1><p style="font-size:14px;line-height:1.6">'+esc(intro)+'</p>'+items+'<p style="font-size:13px;line-height:1.6;color:#666;margin:22px 0">'+esc(caution)+'</p><p><a href="'+ROOT+'" style="display:inline-block;background:#59191F;color:white;text-decoration:none;padding:12px 20px">'+(en?"View all opportunities":"Voir toutes les opportunités")+'</a></p><p style="font-size:12px;color:#666">'+(en?"All published opportunities remain visible in your account.":"Toutes les opportunités publiées restent accessibles dans votre espace.")+'</p><a href="'+esc(unsubscribe)+'" style="font-size:12px;color:#777">'+(en?"Unsubscribe from this weekly email":"Ne plus recevoir cet email hebdomadaire")+'</a></div></body></html>';
 const txt=subject+"\n\n"+intro+"\n\n"+rows.map(r=>(r.opportunity_type==="tender"?"[Appel d’offres] ":"[Acheteur] ")+r.opportunity_title+" — "+r.market+"\n"+why(r,en)+"\n"+urlOf(r)).join("\n\n")+"\n\n"+caution+"\n"+ROOT+"\n"+unsubscribe;
 return {subject,html,text:txt};
}
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:HEAD});
 const dbUrl=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!dbUrl||!key)return resp(503,{error:"Missing configuration"});
 const db=createClient(dbUrl,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:secret,error:se}=await db.rpc("get_weekly_importer_secret");
 if(se||!secret)return resp(503,{error:"Missing secure key"});
 if(req.method==="GET"){
  const u=new URL(req.url);
  if(u.searchParams.get("action")!=="unsubscribe")return resp(404,{error:"Not found"});
  const user=String(u.searchParams.get("uid")||"");const signature=String(u.searchParams.get("sig")||"");
  if(!uuid(user)||!/^([0-9a-f]{64})$/i.test(signature)||!safe(signature,await sign(user,secret)))return resp(403,{error:"Invalid signature"});
  const {error}=await db.from("user_settings").upsert({user_id:user,weekly_opportunity_emails_enabled:false,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(error)return resp(500,{error:"Could not update preferences"});
  return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><body style="font-family:Arial;padding:42px"><h2>Notifications hebdomadaires désactivées</h2><p>Vous conservez votre accès aux opportunités dans WineExporters.</p></body></html>',{status:200,headers:{"content-type":"text/html;charset=utf-8"}});
 }
 if(req.method!=="POST")return resp(405,{error:"Method not allowed"});
 if(!safe(req.headers.get("x-weekly-importer-secret")||"",String(secret)))return resp(401,{error:"Unauthorized"});
 const body=await req.json().catch(()=>({}));
 if(!['prepare_user','notify_user','cron_user','preview_user'].includes(body.action)||!uuid(body.user_id))return resp(400,{error:'Invalid request'});
 const uid=String(body.user_id), weekStart=String(body.week_start??parisClock().monday);
 if(!isMonday(weekStart)||weekStart!==parisClock().monday)return resp(400,{error:'Invalid target week'});
 try {
 if(body.action!=='preview_user')await assertJob(db,body,body.action==='prepare_user'?'opportunity_match':'opportunity_notify');
 const {data:account,error:ae}=await db.auth.admin.getUserById(uid);
 const recipient=account?.user?.email;
 if(ae)throw ae;
 if(!recipient)return resp(200,{status:'skipped',reason:'no_email'});
 const [paid,trial,settings]=await Promise.all([
  db.rpc('has_paid_access',{_user_id:uid}),db.rpc('is_exportvins_trial_user',{_user_id:uid}),
  db.from('user_settings').select('ui_language,weekly_opportunity_emails_enabled').eq('user_id',uid).maybeSingle()
 ]);
 if(paid.error||trial.error||settings.error)throw new Error('Eligibility unavailable');
 if(!paid.data||trial.data)return resp(200,{status:'skipped',reason:'not_eligible'});
 if(settings.data?.weekly_opportunity_emails_enabled===false)return resp(200,{status:'skipped',reason:'disabled'});
 if(body.action==='prepare_user'||body.action==='preview_user') {
   const candidates=must(await db.rpc('we_opportunity_digest_candidates',{p_user_id:uid}));
   const chosen=choose(candidates||[]);
   return resp(200,{status:'prepared',count:chosen.length,items:chosen});
 }
 const prepared=must(await db.from('weekly_workflow_jobs').select('result,updated_at').eq('kind','opportunity_match').eq('user_id',uid).eq('week_start',weekStart).eq('status','done').maybeSingle());
 if(!prepared || Date.now()-Date.parse(prepared.updated_at)>24*60*60*1000)return resp(200,{status:'retry',reason:'matching_not_ready'});
 const valid=async(items:any[])=>must(await db.rpc('validate_weekly_digest_items',{_user:uid,_items:items}));
 const chosen=await valid(prepared.result?.items??[]);
 if(!chosen.length)return resp(200,{status:'skipped',reason:'no_valid_matches'});
 const en=String(settings.data?.ui_language||'fr').toLowerCase().startsWith('en');
 const profile=must(await db.from('profiles').select('domain_name').eq('user_id',uid).maybeSingle());
 const unsub=dbUrl+'/functions/v1/we-opportunity-weekly?action=unsubscribe&uid='+uid+'&sig='+await sign(uid,secret);
 const letter=mailContent(chosen,en,String(profile?.domain_name||(en?'your winery':'votre domaine')),unsub);
 const result=await deliverWeekly(db,'opportunity_notify',uid,weekStart,{
   email:{from:'WineExporters <notifications@exportvins.fr>',to:[recipient],...letter},items:chosen
 },async(items:any[])=>{
   const current=await valid(items);
   return JSON.stringify(current)===JSON.stringify(items);
 });
 if(result.status==='sent') {
   // Reconcile history even if a previous invocation persisted acceptance then crashed.
   const sentItems=result.items??chosen;
   if(sentItems.length)must(await db.from('weekly_opportunity_digest_items').upsert(sentItems.map((r:any)=>({user_id:uid,week_start:weekStart,opportunity_type:r.opportunity_type,opportunity_id:r.opportunity_id})),{onConflict:'user_id,opportunity_type,opportunity_id',ignoreDuplicates:true}));
 }
 return resp(200,result);
 }catch(e){console.error('we-opportunity-weekly',e);return resp(500,{error:'Weekly workflow unavailable'});}
});
