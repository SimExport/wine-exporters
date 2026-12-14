// Live local Supabase contract tests. Never accepts a hosted target or sends email.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomToken, seal } from '../../supabase/functions/_shared/gmail/core.ts';
const privateDir=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Provide the private local stack directory');
const keys=JSON.parse(await readFile(join(privateDir,'stack.json'),'utf8'));
const base=keys.API_URL;
assert.equal(base,'http://127.0.0.1:54321','Only the fixed local Supabase target is permitted');
const secret=keys.SERVICE_ROLE_KEY,anon=keys.ANON_KEY;
const env=Object.fromEntries((await readFile(join(privateDir,'gmail.env'),'utf8')).split('\n').filter(Boolean).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)];}));
assert.equal(env.GMAIL_SEND_MODE,'simulate','Live local contract tests require simulation');
const origin='http://127.0.0.1:8080';
async function request(path,{method='GET',token=secret,body,headers={},raw=false}={}){
 const r=await fetch(base+path,{method,headers:{apikey:anon,Authorization:`Bearer ${token}`,...(!raw&&body?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:raw?body:JSON.stringify(body),redirect:'manual'});
 const text=await r.text();let data=null;try{data=JSON.parse(text);}catch{}
 return {status:r.status,data,headers:r.headers};
}
function ok(r,label){assert.ok(r.status>=200&&r.status<300,`${label}: HTTP ${r.status}; code ${r.data?.code??r.data?.error??'none'}`);return r.data;}
let accounts=[];try{accounts=JSON.parse(await readFile(join(privateDir,'accounts.json'),'utf8'));}catch{}
for(const email of ['simon@exportvins.fr','other-gmail-pilot@example.invalid']){
 let a=accounts.find(a=>a.email===email);
 if(!a){const password=randomToken()+'Aa1!';const user=ok(await request('/auth/v1/admin/users',{method:'POST',body:{email,password,email_confirm:true,user_metadata:{fixture:'WineExporters Gmail local only'}}}),'create synthetic user');a={id:user.id,email,password};accounts.push(a);await writeFile(join(privateDir,'accounts.json'),JSON.stringify(accounts),{mode:0o600});}
 const session=ok(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:a.password}}),'local sign-in');a.token=session.access_token;
}
await writeFile(join(privateDir,'accounts.json'),JSON.stringify(accounts),{mode:0o600});
const [a,b]=accounts;
const upsert=async(table,rows)=>ok(await request(`/rest/v1/${table}${['profiles','user_settings'].includes(table)?'?on_conflict=user_id':''}`,{method:'POST',body:rows,headers:{Prefer:'resolution=merge-duplicates,return=representation'}}),`seed ${table}`);
const makeId=()=>crypto.randomUUID();
const [campaign,otherCampaign,buyer,otherBuyer,lead,otherLead,weekly,futureWeekly,ownDoc,otherDoc]=Array.from({length:10},makeId);
for(const x of accounts)ok(await request(`/rest/v1/user_roles?user_id=eq.${x.id}`,{method:'DELETE'}),'reset synthetic role');
await upsert('user_roles',accounts.map(x=>({user_id:x.id,role:'paid'})));
await upsert('profiles',accounts.map(x=>({user_id:x.id,domain_name:'Domaine fictif — recette Gmail',location:'France',onboarding_completed:true,subscription_plan:'test'})));
await upsert('user_settings',accounts.map(x=>({user_id:x.id,display_name:'Compte fictif de recette',ui_language:'fr'})));
await upsert('pipeline_stages',accounts.map(x=>({user_id:x.id,name:'Nouveau',position:0,color:'#4b5563'})));
await upsert('campaigns',[{id:campaign,user_id:a.id,name:'Prospects manuels',status:'manual'},{id:otherCampaign,user_id:b.id,name:'Prospects manuels',status:'manual'}]);
await upsert('buyer_contacts',[{id:buyer,company_name:'Acheteur fictif de recette',country:'France',email:a.email},{id:otherBuyer,company_name:'Autre acheteur fictif',country:'France',email:b.email}]);
await upsert('leads',[{id:lead,campaign_id:campaign,buyer_contact_id:buyer,buyer_id:a.email,market:'France',company_name:'Prospect fictif — test Gmail',email:a.email,source:'manual'},{id:otherLead,campaign_id:otherCampaign,buyer_contact_id:otherBuyer,buyer_id:b.email,market:'France',company_name:'Autre prospect fictif',email:b.email,source:'manual'}]);
await upsert('weekly_importer_recommendations',[{id:weekly,user_id:a.id,buyer_contact_id:buyer,reason:'Exemple fictif uniquement',email_subject:'Recette Gmail',email_body:'Message fictif sans envoi.',publish_at:'2026-01-01T00:00:00Z'},{id:futureWeekly,user_id:a.id,buyer_contact_id:buyer,reason:null,email_subject:null,email_body:null,publish_at:'2099-01-01T00:00:00Z'}]);
const pdf=new TextEncoder().encode('%PDF-1.4\n% WineExporters local test fixture only\n%%EOF');
for(const [id,user,title]of [[ownDoc,a,'Document fictif du domaine'],[otherDoc,b,'Document privé autre compte']]){
 const path=`${user.id}/fixture/${id}.pdf`;
 ok(await request(`/storage/v1/object/documents/${path}`,{method:'POST',raw:true,body:pdf,headers:{'Content-Type':'application/pdf','x-upsert':'true'}}),'upload synthetic private PDF');
 await upsert('documents',[{id,user_id:user.id,title,category:'presentation',file_url:`${base}/storage/v1/object/public/documents/${path}`,file_name:'recette.pdf',file_size:pdf.length}]);
}
await upsert('gmail_connections',[{user_id:a.id,email:a.email,token_cipher:await seal({refresh_token:'fictional-local-simulation-only'},env.GMAIL_ENCRYPTION_KEY,`mailbox:${a.id}`),connected_at:new Date().toISOString()}]);
await writeFile(join(privateDir,'fixture.json'),JSON.stringify({userId:a.id,leadId:lead,weeklyId:weekly,ownDoc,otherDoc}),{mode:0o600});
let tests=0;
const pass=label=>{console.log(`PASS ${label}`);tests++;};
const api=(body,token=a.token)=>request('/functions/v1/gmail-mailbox',{method:'POST',token,body,headers:{origin}});
const status=ok(await api({action:'status'}),'mailbox status');assert.equal(status.mode,'simulate');assert.equal(status.connected,true);pass('real GoTrue authentication reaches Gmail Edge Function');
assert.equal((await api({action:'status'},b.token)).status,403);pass('other authenticated account cannot access the pilot');
const msg={key:makeId(),source:{kind:'lead',id:lead},recipient:a.email,subject:'Recette locale — aucun envoi',body:'Message fictif, pièce jointe fictive.',documentIds:[ownDoc],reminder:true};
const sent=ok(await api({action:'send',message:msg}),'simulate individual message');assert.equal(sent.status,'simulated');pass('simulation reads private Storage document through the live runtime');
const repeated=ok(await api({action:'send',message:msg}),'repeat same attempt');assert.equal(repeated.id,sent.id);assert.equal(repeated.status,'simulated');pass('repeated request reuses the same persisted attempt');
assert.equal((await api({action:'send',message:{...msg,body:'changed'}})).status,409);pass('idempotency key cannot be reused with changed content');
assert.equal((await api({action:'send',message:{...msg,key:makeId(),documentIds:[otherDoc]}})).status,403);pass('document belonging to another estate is rejected');
assert.equal((await api({action:'send',message:{...msg,key:makeId(),source:{kind:'lead',id:otherLead},recipient:b.email}})).status,403);pass('another estate CRM prospect is rejected');
assert.equal((await api({action:'send',message:{...msg,key:makeId(),source:{kind:'weekly',id:futureWeekly}}})).status,403);pass('unpublished recommendation stays inaccessible');
const weeklyResult=ok(await api({action:'send',message:{...msg,key:makeId(),source:{kind:'weekly',id:weekly}}}),'weekly simulation');assert.equal(weeklyResult.status,'simulated');pass('published weekly recommendation reuses existing authorization RPC');
const notes=ok(await request(`/rest/v1/prospect_notes?lead_id=eq.${lead}&select=id`),'check CRM notes');assert.equal(notes.length,0);
const leadRows=ok(await request(`/rest/v1/leads?id=eq.${lead}&select=remind_at`),'check reminder');assert.equal(leadRows[0].remind_at,null);pass('simulation creates no CRM note and no reminder');
for(const table of ['gmail_connections','gmail_messages','gmail_oauth_states'])assert.ok((await request(`/rest/v1/${table}?select=*`,{token:a.token})).status>=400);
assert.ok((await request('/rest/v1/rpc/gmail_disconnect',{method:'POST',token:a.token,body:{_user_id:a.id}})).status>=400);pass('Data API credentials, ledger and privileged RPC are blocked for site users');
const started=await api({action:'connect'});const data=ok(started,'begin OAuth');const url=new URL(data.url);assert.equal(url.origin,'https://accounts.google.com');assert.ok(started.headers.get('set-cookie')?.includes('HttpOnly'));
const cookie=started.headers.get('set-cookie').split(';')[0];const state=url.searchParams.get('state');
const denied=await request(`/functions/v1/gmail-oauth-callback?state=${state}&error=access_denied`,{headers:{cookie}});assert.equal(denied.status,303);assert.equal(denied.headers.get('location'),'http://127.0.0.1:8080/settings?gmail=error');
const stale=ok(await request(`/rest/v1/gmail_oauth_states?user_id=eq.${a.id}&select=state_hash`),'check consumed OAuth state');assert.equal(stale.length,0);pass('OAuth refusal consumes the live database state without calling Google');
await request(`/rest/v1/gmail_connections?user_id=eq.${a.id}`,{method:'DELETE'});
console.log(`Local Supabase contract: ${tests} checks passed. No Google token exchange or email send performed.`);
