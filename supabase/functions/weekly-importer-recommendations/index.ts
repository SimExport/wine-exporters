import { must, parisClock, addDays, publicWeek, isMonday, assertJob, deliverWeekly } from '../_shared/weekly-workflows.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const aliases: Record<string, string[]> = {
  allemagne:['Germany'], 'germany':['Germany'], 'royaume-uni':['United Kingdom','England (UK)','UK'], 'uk':['United Kingdom','England (UK)','UK'],
  'etats-unis':['USA','United States'], usa:['USA','United States'], 'united states':['USA','United States'],
  'pays-bas':['Netherlands'], 'netherlands':['Netherlands'], suisse:['Switzerland'], switzerland:['Switzerland'],
  belgique:['Belgium'], belgium:['Belgium'], danemark:['Denmark'], denmark:['Denmark'],
  suede:['Sweden'], sweden:['Sweden'], norvege:['Norway'], norway:['Norway'],
  pologne:['Poland'], poland:['Poland'], 'republique tcheque':['Czech Republic','Czechia'], 'czech republic':['Czech Republic','Czechia'],
  autriche:['Austria'], austria:['Austria'], espagne:['Spain'], spain:['Spain'], italie:['Italy'], italy:['Italy'],
  japon:['Japan'], japan:['Japan'], chine:['China'], china:['China'], 'coree du sud':['South Korea','Korea (South)','Korea'], 'south korea':['South Korea','Korea (South)','Korea'],
  australie:['Australia'], australia:['Australia'], 'nouvelle-zelande':['New Zealand'], 'new zealand':['New Zealand'],
  'hong kong':['Hong Kong'], singapour:['Singapore'], singapore:['Singapore'], taiwan:['Taiwan'],
  thailande:['Thailand'], thailand:['Thailand'], vietnam:['Vietnam'], canada:['Canada'], luxembourg:['Luxembourg'],
  irlande:['Ireland'], ireland:['Ireland'], roumanie:['Romania'], roumania:['Romania'],
  grece:['Greece'], greece:['Greece'], bresil:['Brazil'], brazil:['Brazil'], mexique:['Mexico'], mexico:['Mexico'],
  lettonie:['Latvia'], lituanie:['Lithuania'], estonie:['Estonia'], hongrie:['Hungary']
};
function countries(s: unknown) {
  const list = String(s ?? '').split(/[,;\n]+/).map((x:any)=>x.trim()).filter(Boolean);
  return [...new Set(list.flatMap(x => aliases[norm(x)] ?? [x]))];
}
function splitValues(s: unknown) { return String(s ?? '').split(/[,;\n]+/).map((x:any)=>norm(x)).filter(Boolean); }
function hasMatch(values: unknown, terms: string[]) {
  return Array.isArray(values) && values.some(v => norm(v).length > 1 && terms.some(t => t.length > 1 && (norm(v).includes(t) || t.includes(norm(v)))));
}
function regionTerms(profile: any, wines: any[]) {
  const description=norm([profile.aoc,profile.location, ...wines.map(w=>w.appellation)].join(' '));
  const regions:Record<string,string[]> = {
    bordeaux:['bordeaux','pessac','medoc','saint-emilion','saint emilion','graves','sauternes'],
    champagne:['champagne'], alsace:['alsace'], burgundy:['bourgogne','burgundy','chablis','meursault','pommard'],
    languedoc:['languedoc',"pays d'oc",'saint chinian','pic saint loup','minervois','faugeres'],
    rhone:['rhone','chateauneuf','gigondas','vacqueyras','condrieu','crozes'],
    loire:['loire','sancerre','muscadet','vouvray','chinon'], provence:['provence','bandol','cotes de provence'],
    tuscany:['toscana','toscane','chianti','brunello'], piedmont:['piemonte','piedmont','barolo','barbaresco']
  };
  return Object.entries(regions).filter(([_,terms])=>terms.some(t=>description.includes(t))).flatMap(([k,terms])=>[k,...terms]);
}
function origin(profile: any) {
  const s=norm([profile.location,profile.aoc].join(' '));
  if(/italy|italie|italia|toscana|piemonte/.test(s)) return ['italy','italie','italian','italia'];
  if(/spain|espagne|espana|rioja|ribera/.test(s)) return ['spain','espagne','spanish','espana'];
  return ['france','french','francais','francaise'];
}
function wineStyle(w: any) {
  const v=norm([w.color,w.appellation,w.description].join(' '));
  if(/sparkling|effervescent|champagne|cremant|prosecco/.test(v)) return 'sparkling';
  if(/rose|rosado/.test(v)) return 'rose';
  if(/white|blanc|bianco/.test(v)) return 'white';
  if(/red|rouge|rosso|tinto/.test(v)) return 'red';
  return '';
}
const emailOk = (s: unknown) => /^[^\s@;,]+@[^\s@;,]+\.[a-z]{2,}$/i.test(String(s ?? '').trim());

function importerKeys(c:any):string[] {
  const keys:string[]=[];
  if(emailOk(c?.email)) keys.push('email:'+norm(c.email));
  const site=String(c?.website_url??'').trim();
  if(site) {
    try {
      const host=new URL(/^https?:\/\//i.test(site)?site:'https://'+site).hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'');
      if(host.includes('.') && !/(^|\.)(facebook\.com|instagram\.com|linkedin\.com|linktr\.ee|google\.com|maps\.app\.goo\.gl|twitter\.com|x\.com|yelp\.com|wine-searcher\.com|wordpress\.com|wixsite\.com)$/.test(host)) keys.push('host:'+host);
    } catch { /* malformed website: use name and email instead */ }
  }
  const country=norm(countries(c?.country)[0]);
  const name=norm(c?.company_name).replace(/[^a-z0-9]/g,'');
  if(country && name.length>=4) keys.push('name:'+country+':'+name);
  return keys;
}
const seenImporter=(c:any,keys:Set<string>)=>importerKeys(c).some(k=>keys.has(k));
const rememberImporter=(c:any,keys:Set<string>)=>importerKeys(c).forEach(k=>keys.add(k));

const validUUID = (x:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(x??''));
const htmlEscape = (v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const safeEq = (a:string,b:string)=> {
  if(a.length!==b.length)return false;
  let d=0;for(let i=0;i<a.length;i++)d |= a.charCodeAt(i)^b.charCodeAt(i);
  return d===0;
};
async function weeklySignature(userId:string, secret:string){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(userId)));
  return Array.from(sig).map((c:any)=>c.toString(16).padStart(2,'0')).join('');
}
async function sendWeeklyNotice(admin:any,userId:string,week:string,rows:any[]){
  const selected=rows.filter((r:any)=>r.contact?.company_name && r.contact?.email).slice(0,5);
  if(selected.length<5)return {status:'retry',reason:'contacts_no_longer_complete'};
  const {data:settings,error:settingsError}=await admin.from('user_settings').select('ui_language,weekly_importer_emails_enabled').eq('user_id',userId).maybeSingle();
  if(settingsError)throw settingsError;
  if(settings?.weekly_importer_emails_enabled===false) return {notified:false,why:'disabled'};
  const resendKey=Deno.env.get('RESEND_API_KEY');
  if(!resendKey)return {status:'retry',reason:'resend_not_configured'};
  const {data:account,error:accountError}=await admin.auth.admin.getUserById(userId);
  const to=account?.user?.email;
  if(accountError)throw accountError;
  if(!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))return {notified:false,why:'no_email'};
  const isEn=String(settings?.ui_language??'fr').toLowerCase().startsWith('en');
  const title=isEn? 'Your new importers are ready':'Vos nouveaux importateurs sont prêts';
  const subject=isEn? 'Your '+selected.length+' recommended importers this week':'Vos '+selected.length+' importateurs de la semaine sont prêts';
  const intro=isEn? 'We selected these importers based on your estate, wines and priority markets.':'Nous avons sélectionné ces importateurs selon votre domaine, vos vins et vos marchés prioritaires.';
  const action=isEn? 'Discover my importers':'Découvrir mes importateurs';
  const footer=isEn? 'You receive this product update as a WineExporters user.':'Vous recevez cette notification dans le cadre de votre utilisation de WineExporters.';
  const secretResponse=await admin.rpc('get_weekly_importer_secret');
  const secret=secretResponse.data;
  if(secretResponse.error || !secret)throw new Error('Notification secret unavailable');
  const unsubscribe='https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/weekly-importer-recommendations?action=unsubscribe&uid='+encodeURIComponent(userId)+'&sig='+encodeURIComponent(await weeklySignature(userId,secret));
  const url='https://wine-exporters.com/dashboard';
  const rowsHTML=selected.map((r:any)=>'<tr><td style="padding-top:12px;padding-right:16px;padding-bottom:12px;padding-left:16px;border-bottom:1px solid #eeeeee"><p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#1f2937;margin:0"><strong>'+htmlEscape(r.contact.company_name)+'</strong> · '+htmlEscape(r.contact.country)+'</p><p style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#596273;margin-top:5px;margin-bottom:0">'+htmlEscape(String(r.reason??'').slice(0,220))+'</p></td></tr>').join('');
  const html='<!DOCTYPE html><html lang="'+(isEn?'en':'fr')+'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="X-UA-Compatible" content="IE=edge"><title>'+htmlEscape(title)+'</title></head><body style="margin:0;padding:0;background-color:#f7f7f7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding-top:24px;padding-bottom:24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff"><tr><td style="padding-top:26px;padding-right:28px;padding-bottom:12px;padding-left:28px"><p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#88363e;font-weight:bold;margin:0">WineExporters</p><h1 style="font-family:Arial,Helvetica,sans-serif;font-size:23px;line-height:31px;color:#17212b;margin-top:15px;margin-bottom:12px">'+htmlEscape(title)+'</h1><p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#404853;margin:0">'+htmlEscape(intro)+'</p></td></tr><tr><td style="padding-top:10px;padding-right:28px;padding-bottom:20px;padding-left:28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'+rowsHTML+'</table></td></tr><tr><td align="center" style="padding-top:0;padding-right:28px;padding-bottom:28px;padding-left:28px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#823441" style="background-color:#823441;padding-top:12px;padding-right:22px;padding-bottom:12px;padding-left:22px"><a href="'+url+'" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:21px;font-weight:bold;color:#ffffff;text-decoration:none">'+htmlEscape(action)+'</a></td></tr></table></td></tr><tr><td style="padding-top:16px;padding-right:28px;padding-bottom:25px;padding-left:28px;background-color:#f9f9f9"><p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#596273;margin:0">'+htmlEscape(footer)+'</p><p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#596273;margin-top:8px;margin-bottom:0"><a href="'+unsubscribe+'" style="color:#596273">'+(isEn?'Stop weekly recommendations':'Ne plus recevoir les recommandations hebdomadaires')+'</a></p></td></tr></table></td></tr></table></body></html>';
  const textBody=title+'\n\n'+intro+'\n\n'+selected.map((r:any)=>r.contact.company_name+' ('+r.contact.country+')\n'+r.reason).join('\n\n')+'\n\n'+action+': '+url+'\n\n'+footer+'\n'+unsubscribe;
  return await deliverWeekly(admin,'importer_notify',userId,week,{from:'WineExporters <notifications@exportvins.fr>',to:[to],subject,html,text:textBody});
}

export async function handleWeeklyImporter(req:Request, factory:any=createClient){
  if(req.method==='OPTIONS') return new Response(null,{headers:CORS});
  if(req.method!=='POST' && req.method!=='GET') return json(405,{error:'Method not allowed'});
  let ownedJob:any=null; let jobCount=0; let jobError:string|null=null; let admin:any;
  try {
    const generationDeadline=AbortSignal.timeout(90000);
    admin=factory(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input:any,init:any)=>fetch(input,{...init,signal:AbortSignal.any([AbortSignal.timeout(20000),generationDeadline])})}});
    if(req.method==='GET'){
      const u=new URL(req.url);
      if(u.searchParams.get('action')!=='unsubscribe')return json(404,{error:'Not found'});
      const user=String(u.searchParams.get('uid')??'');
      const signature=String(u.searchParams.get('sig')??'');
      if(!validUUID(user) || !/^[0-9a-f]{64}$/i.test(signature))return new Response('Lien invalide',{status:400,headers:{'content-type':'text/plain; charset=utf-8'}});
      const {data:secret}=await admin.rpc('get_weekly_importer_secret');
      if(!secret || !safeEq(signature,await weeklySignature(user,secret)))return new Response('Lien invalide',{status:403,headers:{'content-type':'text/plain; charset=utf-8'}});
      const {error:e}=await admin.from('user_settings').upsert({user_id:user,weekly_importer_emails_enabled:false,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(e)throw e;
      return new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><title>WineExporters</title><body style="font-family:Arial,sans-serif;padding:48px"><h2>Notifications désactivées</h2><p>Vous ne recevrez plus les sélections hebdomadaires par email. Vos importateurs restent accessibles dans WineExporters.</p></body></html>',{status:200,headers:{'content-type':'text/html; charset=utf-8'}});
    }
    const body=await req.json().catch(()=>({}));
    const action=body.action;
    const internal=['prepare_user','notify_user','cron_user'].includes(action);
    let userId:string;
    if(internal){
      const {data:secret,error:secretError}=await admin.rpc('get_weekly_importer_secret');
      const supplied=req.headers.get('x-weekly-importer-secret')??'';
      if(secretError || !secret || !safeEq(supplied,secret))return json(401,{error:'Unauthorized'});
      userId=String(body.user_id??'');
      if(!validUUID(userId))return json(400,{error:'Invalid user'});
    }else{
      const token=(req.headers.get('authorization')??'').replace(/^Bearer\s+/i,'');
      if(!token)return json(401,{error:'Authentication required'});
      const {data:auth,error:authError}=await admin.auth.getUser(token);
      if(authError || !auth.user)return json(401,{error:'Invalid session'});
      userId=auth.user.id;
    }
    const {data:paid,error:paidErr}=await admin.rpc('has_paid_access',{_user_id:userId});
    const {data:trial,error:trialError}=await admin.rpc('is_exportvins_trial_user',{_user_id:userId});
    if(paidErr || trialError || !paid || trial) return json(403,{error:'Subscriber access required'});
    const clock=parisClock();
    const week=internal ? String(body.week_start??clock.monday) : publicWeek();
    if(!isMonday(week) || (internal && ![clock.monday,addDays(clock.monday,7)].includes(week)))return json(400,{error:'Invalid target week'});
    if(internal) await assertJob(admin,{...body,week_start:week},action==='prepare_user'?'importer_generate':'importer_notify');


    const previousKeys=new Set<string>();
    const weeklyUsed=new Set<string>();
    if(action==='list' || internal) {
      for(let offset=0;;offset+=500) {
        const {data:history,error:historyError}=await admin.from('weekly_importer_recommendations')
          .select('id,buyer_contact_id,week_start,buyer_contacts!weekly_importer_recommendations_buyer_contact_id_fkey(company_name,country,email,website_url)')
          .eq('user_id',userId).order('id',{ascending:true}).range(offset,offset+499);
        if(historyError) throw historyError;
        for(const row of history??[]) {
          weeklyUsed.add(row.buyer_contact_id);
          if(row.week_start!==week) rememberImporter(row.buyer_contacts,previousKeys);
        }
        if((history??[]).length<500) break;
      }
    }
    async function listSaved() {
      const {data:rows,error}=await admin.from('weekly_importer_recommendations')
        .select('id,buyer_contact_id,reason,week_start,wine_id,opportunity_id,status,email_subject,email_body')
        .eq('user_id',userId).eq('week_start',week).order('created_at',{ascending:true}).order('id',{ascending:true});
      if(error) throw error;
      if(!internal && week!==publicWeek())return [];
      if(!rows?.length) return [];
      const ids=rows.map((x:any)=>x.buyer_contact_id);
      const {data:contacts,error:ce}=await admin.from('buyer_contacts')
        .select('id,company_name,country,email,website_url,phone,street,city,postal_code').in('id',ids);
      if(ce) throw ce;
      const byId=new Map((contacts??[]).map((c:any)=>[c.id,c]));
      const seen=new Set(previousKeys);
      const result:any[]=[];
      for(const row of rows) {
        const contact=byId.get(row.buyer_contact_id);
        if(!contact || seenImporter(contact,seen)) continue;
        rememberImporter(contact,seen);
        result.push({...row,contact});
        if(result.length===5) break;
      }
      return result;
    }

    if(action==='list' || internal) {
      let rows=await listSaved();
      if(action==='notify_user' || action==='cron_user') {
        if(week!==clock.monday || week!==publicWeek())return json(409,{error:'Not published'});
        if(rows.length<5)return json(200,{status:'retry',reason:'incomplete_selection'});
        return json(200,await sendWeeklyNotice(admin,userId,week,rows));
      }
      if(rows.length>=5)return json(200,{week_start:week,recommendations:rows,count:rows.length});
      if(!internal) {
        // Keep on-demand generation, sharing the same durable user lock and global 3-slot budget.
        must(await admin.from('weekly_workflow_jobs').upsert({kind:'importer_generate',user_id:userId,week_start:week},{onConflict:'kind,user_id,week_start',ignoreDuplicates:true}));
        const claimed=must(await admin.rpc('claim_weekly_work',{_kind:'importer_generate',_user:userId,_week:week}));
        ownedJob=claimed?.[0];
        if(!ownedJob)return json(200,{week_start:week,recommendations:rows,message:'Preparation in progress'});
      }

      const {data:profile,error:pe}=await admin.from('profiles').select('domain_name,location,aoc,priority_markets,avoid_markets,description,contact_name,certifications').eq('user_id',userId).maybeSingle();
      if(pe) throw pe;
      if(!profile) return json(200,{week_start:week,recommendations:[],message:'Complete your estate profile'});
      const allowed=countries(profile.priority_markets).filter(c=>!countries(profile.avoid_markets).some(a=>norm(a)===norm(c)));
      if(!allowed.length) return json(200,{week_start:week,recommendations:[],message:'Set your priority markets in the estate profile'});
      const {data:wines,error:we}=await admin.from('wines').select('id,name,appellation,color,grapes,description,exw_price_eur,is_active').eq('user_id',userId).eq('is_active',true).limit(50);
      if(we) throw we;
      const ownWines:any[]=wines??[]; if(!ownWines.length) return json(200,{week_start:week,recommendations:[],message:'Add your wines to your profile'});
      const originNames=origin(profile); const regions=regionTerms(profile,ownWines);
      const styles:string[]=[...new Set<string>(ownWines.map(wineStyle).filter(Boolean))];

      const {data:campaigns}=await admin.from('campaigns').select('id').eq('user_id',userId);
      const campaignIds=(campaigns??[]).map((x:any)=>x.id);
      const used=new Set<string>();
      if(campaignIds.length) {
        for(let i=0;i<campaignIds.length;i+=100) {
          const {data:leads}=await admin.from('leads').select('buyer_contact_id').in('campaign_id',campaignIds.slice(i,i+100)).not('buyer_contact_id','is',null).limit(3000);
          (leads??[]).forEach((l:any)=>{if(l.buyer_contact_id)used.add(l.buyer_contact_id);});
        }
      }
      weeklyUsed.forEach(id=>used.add(id));
      const seen=new Set(previousKeys);
      rows.forEach(r=>rememberImporter(r.contact,seen));

      // Published requests only: private, unreviewed importer submissions are never included.
      const {data:requests}=await admin.from('importer_requests')
         .select('id,company_name,country,email,origins,wine_styles,requirements').eq('status','published').limit(200);
      const relevantRequests=(requests??[]).filter((r:any)=>
        allowed.some(c=>norm(c)===norm(r.country) || countries(r.country).some(a=>norm(a)===norm(c))) &&
        originNames.some(o=>norm(r.origins).includes(o)) &&
        (!styles.length || !r.wine_styles || styles.some(s=>norm(r.wine_styles).includes(s) || (s==='sparkling'&&norm(r.wine_styles).includes('effervescent'))))
      );
      const matchedRequest=(c:any)=>relevantRequests.find((r:any)=>
        (emailOk(r.email)&&norm(r.email)===norm(c.email)) ||
        (norm(r.company_name).length>5 && norm(r.company_name)===norm(c.company_name)));

      const candidates:any[]=[];
      const marketList=allowed.slice(0,10);
      for(const market of marketList) {
        const {data,error}=await admin.from('buyer_contacts').select('id,company_name,country,email,website_url,phone,street,city,postal_code,updated_at,email_status')
          .eq('country',market).not('email','is',null).order('updated_at',{ascending:false}).limit(100);
        if(error) throw error;
        candidates.push(...(data??[]));
      }
      // Include known matching buyer contacts from newly published, relevant buyer requests.
      const requestEmails=relevantRequests.map((r:any)=>String(r.email??'').trim()).filter(emailOk);
      if(requestEmails.length) {
        const {data:extra}=await admin.from('buyer_contacts').select('id,company_name,country,email,website_url,phone,street,city,postal_code,updated_at,email_status')
          .in('email',requestEmails).limit(100);
        candidates.push(...(extra??[]));
      }
      const unique=[...new Map(candidates.map((c:any)=>[c.id,c])).values()]
        .filter(c=>!used.has(c.id) && !seenImporter(c,seen) && emailOk(c.email) &&
          !/do_not_mail|abuse|invalid|bounced|global_suppression/i.test(c.email_status??''));
      const enr=new Map<string,any>();
      for(let i=0;i<unique.length;i+=150) {
        const ids=unique.slice(i,i+150).map((c:any)=>c.id);
        const {data,error}=await admin.from('buyer_contact_enrichments')
          .select('buyer_contact_id,company_type,wine_origins,wine_regions,wine_appellations,wine_styles,description_fr,description_en,source_urls,confidence,status,direct_import_status')
          .in('buyer_contact_id',ids);
        if(error) throw error;
        (data??[]).forEach((e:any)=>enr.set(e.buyer_contact_id,e));
      }
      const ranked=unique.flatMap(c=>{
        const e=enr.get(c.id); if(!e || e.status==='out_of_scope') return [];
        const type=norm(e.company_type);
        if(/restaurant|hotel|tour operat|software|producteur|producer|distiller|non.?wine|boutique de specialites/.test(type) && !/import|distribut|grossist|wholesale/.test(type)) return [];
        const originFit=hasMatch(e.wine_origins,originNames);
        const regionFit=hasMatch(e.wine_regions,regions);
        const appellationFit=hasMatch(e.wine_appellations,splitValues(profile.aoc).concat(ownWines.map(w=>norm(w.appellation)).filter(Boolean)));
        const stylesFit=hasMatch(e.wine_styles,styles);
        const req=matchedRequest(c);
        if(!originFit && !regionFit && !appellationFit && !req) return [];
        const score=(originFit?5:0)+(regionFit?9:0)+(appellationFit?10:0)+(stylesFit?2:0)+(req?12:0)
          +(e.confidence==='high'?2:0)+(e.source_urls?.length?2:0)
          +(e.direct_import_status?.includes('confirmed')?2:0)+(marketList.length-marketList.indexOf(c.country))/3;
        const relevance:string[]=[];
        if(regionFit) relevance.push('Sa fiche mentionne des vins de '+e.wine_regions.filter((v:string)=>regions.some(r=>norm(v).includes(r)||r.includes(norm(v)))).slice(0,2).join(', '));
        if(appellationFit) relevance.push('Des appellations proches des vôtres figurent dans son portefeuille');
        if(originFit && !regionFit && !appellationFit) relevance.push('Sa fiche mentionne des vins de '+(originNames[0]==='france'?'France':originNames[0]==='italy'?'Italie':'Espagne'));
        if(stylesFit) relevance.push('Son positionnement inclut vos styles de vins');
        if(req) relevance.unshift('Une demande publiée de cette entreprise correspond à votre origine et à vos vins');
        const matchingWine=ownWines.find(w=>stylesFit && hasMatch(e.wine_styles,[wineStyle(w)])) ?? ownWines[0];
        return [{contact:c,score,reason:relevance.slice(0,2).join('. ')+'.',wine_id:matchingWine?.id??null,opportunity_id:req?.id??null}];
      }).sort((a,b)=>b.score-a.score);
      const picks:any[]=[];const countryCount=new Map<string,number>();
      rows.forEach(r=>countryCount.set(r.contact.country,(countryCount.get(r.contact.country)??0)+1));
      for(const c of ranked) {
        if(picks.length+rows.length>=5)break;
        if(seenImporter(c.contact,seen) || (countryCount.get(c.contact.country)??0)>=2) continue;
        picks.push(c);
        rememberImporter(c.contact,seen);
        countryCount.set(c.contact.country,(countryCount.get(c.contact.country)??0)+1);
      }
      if(picks.length) {
        if(internal)await assertJob(admin,body,'importer_generate');
        else if(ownedJob)await assertJob(admin,{...ownedJob,job_id:ownedJob.id,user_id:userId,week_start:week},'importer_generate');
        const {error:insertError}=await admin.from('weekly_importer_recommendations').upsert(
          picks.map((x:any)=>({user_id:userId,buyer_contact_id:x.contact.id,week_start:week,
            reason:x.reason,wine_id:x.wine_id,opportunity_id:x.opportunity_id})),
          {onConflict:'user_id,buyer_contact_id',ignoreDuplicates:true}
        );
        if(insertError) throw insertError;
      }
      rows=await listSaved();
      jobCount=rows.length;
      return json(200,{week_start:week,recommendations:rows,count:rows.length,message:rows.length?'':'No suitable new importers this week'});
    }

    if(action==='draft' || action==='contacted' || action==='dismiss') {
      const id=String(body.recommendation_id??'');
      if(!/^[0-9a-f-]{36}$/i.test(id)) return json(400,{error:'Invalid recommendation ID'});
      const {data:r,error:re}=await admin.from('weekly_importer_recommendations').select('*')
        .eq('id',id).eq('user_id',userId).lte('publish_at',new Date().toISOString()).maybeSingle();
      if(re) throw re;
      if(!r) return json(404,{error:'Recommendation not found'});
      if(action==='contacted' || action==='dismiss') {
        const patch=action==='contacted'?{status:'contacted',contacted_at:new Date().toISOString(),updated_at:new Date().toISOString()}:
          {status:'dismissed',updated_at:new Date().toISOString()};
        const {error}=await admin.from('weekly_importer_recommendations').update(patch).eq('id',id).eq('user_id',userId);
        if(error) throw error;
        return json(200,{ok:true,status:patch.status});
      }
      if(r.email_subject && r.email_body) return json(200,{subject:r.email_subject,body:r.email_body});
      const [p,w,c,e,opp]=await Promise.all([
        admin.from('profiles').select('domain_name,contact_name,location,aoc,description,certifications').eq('user_id',userId).maybeSingle(),
        admin.from('wines').select('id,name,color,appellation,grapes,exw_price_eur,description').eq('id',r.wine_id).maybeSingle(),
        admin.from('buyer_contacts').select('id,company_name,country,email').eq('id',r.buyer_contact_id).maybeSingle(),
        admin.from('buyer_contact_enrichments').select('description_en,description_fr,wine_regions,wine_origins,wine_styles,company_type').eq('buyer_contact_id',r.buyer_contact_id).maybeSingle(),
        r.opportunity_id?admin.from('importer_requests').select('wine_styles,origins,requirements').eq('id',r.opportunity_id).eq('status','published').maybeSingle():Promise.resolve({data:null})
      ]);
      if(!p.data || !c.data) return json(404,{error:'Incomplete producer or buyer profile'});
      if(!Deno.env.get('OPENAI_API_KEY')) return json(503,{error:'OpenAI key not configured'});
      const prompt={
        estate:p.data, wine:w.data, buyer:c.data, importer_public_profile:e.data,
        selection_reason:r.reason, confirmed_published_buyer_request:opp.data
      };
      const api=await fetch('https://api.openai.com/v1/chat/completions',{
        method:'POST',headers:{authorization:'Bearer '+Deno.env.get('OPENAI_API_KEY'),'content-type':'application/json'},
        body:JSON.stringify({model:'gpt-4.1-mini',temperature:0.3,max_tokens:420,response_format:{type:'json_object'},messages:[
          {role:'system',content:'You write concise individual B2B wine-export introduction emails from the estate owner to an importer. Use English by default. Max 130 words, warm professional tone, specific real details, and a clear low-friction question. Never invent products, contacts, prices, existing relationships or buyer interest. Only say an importer currently seeks this wine if the confirmed_published_buyer_request is non-null. Return only a JSON object with subject and body, in plain text. Sign using the actual producer contact name and estate name if known. Never include a marketing unsubscribe footer or HTML.'},
          {role:'user',content:JSON.stringify(prompt)}
        ]})
      });
      if(!api.ok) {
        const err=await api.text();console.error('OpenAI draft status',api.status,err.slice(0,240));
        return json(502,{error:'Email generation temporarily unavailable'});
      }
      const result=await api.json();let parsed:any;
      try {parsed=JSON.parse(result.choices?.[0]?.message?.content??'{}');} catch {return json(502,{error:'Invalid AI draft'});}
      const subject=String(parsed.subject??'').trim().slice(0,180),mailBody=String(parsed.body??'').trim().slice(0,6500);
      if(!subject||!mailBody) return json(502,{error:'Empty AI draft'});
      const {error:saveError}=await admin.from('weekly_importer_recommendations')
        .update({email_subject:subject,email_body:mailBody,updated_at:new Date().toISOString()})
        .eq('id',id).eq('user_id',userId);
      if(saveError) throw saveError;
      return json(200,{subject,body:mailBody});
    }
    return json(400,{error:'Unknown action'});
  } catch(err) {jobError=String(err);console.error('weekly-importer-recommendations',err);return json(500,{error:'Unexpected server error'});}
  finally { if(ownedJob) {
    try { must(await admin.rpc('finish_weekly_work',{_id:ownedJob.id,_token:ownedJob.lease_token,_status:jobCount>=5?'done':'retry',_result:{count:jobCount},_error:jobError,_duration:0})); }
    catch(e){console.error('weekly on-demand completion',e);}
  }}
}
if(import.meta.main)Deno.serve(req=>handleWeeklyImporter(req));
