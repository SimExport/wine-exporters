import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { SCOPES, callbackUrl, validateConfig, authorizationUrl, hash, randomToken, seal, open, mime, documentPath, verifyScopes, verifyIdentity, sendMessage } from '../../supabase/functions/_shared/gmail/core.ts';

const u='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222', lead='33333333-3333-4333-8333-333333333333';
const config={supabaseUrl:'http://127.0.0.1:54321',clientId:'1073603990563-firtlpsnbdeeodr3ft2j880jhqjq98io.apps.googleusercontent.com',clientSecret:'fictional-secret',encryptionKey:btoa('x'.repeat(32)),origin:'http://127.0.0.1:8080',mode:'send',testRecipient:undefined};
const message=()=>({key:crypto.randomUUID(),source:{kind:'lead',id:lead},recipient:'simon@exportvins.fr',subject:'Échanges et tarifs',body:'Bonjour 🍷\nNos vins.',documentIds:[],reminder:true});
const db=new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
insert into auth.users values('${u}'),('${other}');
create table public.campaigns(id uuid primary key default gen_random_uuid(),user_id uuid,name text,status text,target_markets text[],managed_by_bo boolean,created_at timestamptz default now());
create table public.pipeline_stages(id uuid primary key default gen_random_uuid(),user_id uuid,position integer);
create table public.buyer_contacts(id uuid primary key,company_name text,country text);
create table public.leads(id uuid primary key default gen_random_uuid(),campaign_id uuid,buyer_contact_id uuid,buyer_id text,market text,company_name text,email text,country text,source text,created_by uuid,stage_id uuid,created_at timestamptz default now(),last_activity_at timestamptz,remind_at timestamptz,remind_note text);
create table public.weekly_importer_recommendations(id uuid primary key,user_id uuid,buyer_contact_id uuid,status text,contacted_at timestamptz);
create table public.prospect_notes(id uuid primary key default gen_random_uuid(),lead_id uuid,user_id uuid,body text,created_at timestamptz default now());
insert into campaigns(id,user_id,name,status) values('${lead}','${u}','Prospects manuels','manual');
insert into leads(id,campaign_id,email) values('${lead}','${lead}','simon@exportvins.fr');
grant usage on schema public to anon,authenticated,service_role;
grant all on all tables in schema public to service_role;
`);
await db.exec(await readFile(new URL('../../supabase/migrations/20261212155008_gmail_send_pilot.sql',import.meta.url),'utf8'));
after(()=>db.close());
const scalar=async(sql,params=[]) => (await db.query(sql,params)).rows[0];
const mailbox=async()=>{
 const cipher=await seal({refresh_token:'fictional-refresh'},config.encryptionKey,`mailbox:${u}`);
 await db.query(`insert into gmail_connections(user_id,email,token_cipher) values($1,$2,$3) on conflict(user_id) do update set token_cipher=$3,email=$2`,[u,'simon@exportvins.fr',cipher]);
 return await scalar('select * from gmail_connections where user_id=$1',[u]);
};
function deps(row, options={}){
 const counters={sends:0,refresh:0};
 const d={
  authorize:async(source,to)=>{assert.equal(source.id,lead);if(options.denied)throw Error('forbidden');assert.equal(to,'simon@exportvins.fr');},
  attachments:async()=>[],connection:async()=>row,
  claim:async(m,f,g)=>{const r=await scalar('select gmail_claim_message($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) result',[u,g,m.key,f,m.source.kind,m.source.id,m.recipient,m.subject,m.body,m.documentIds,m.reminder]);return r.result;},
  refresh:async()=>{counters.refresh++;return 'fictional-access';},
  deliver:async()=>{counters.sends++;if(options.timeout)throw Error('timeout after sending');return `gmail-${crypto.randomUUID()}`;},
  transition:async(id,status,provider)=>{if(options.ackFailure&&status==='accepted')throw Error('DB outage after Gmail acceptance');await db.query('update gmail_messages set status=$1,provider_id=coalesce($2,provider_id) where id=$3 and status=\'delivering\'',[status,provider??null,id]);},
  finalize:async(id)=>{if(options.finalizeFailure)throw Error('finalization temporarily unavailable');return (await scalar('select gmail_finalize_message($1,$2) result',[u,id])).result;},
 };
 return {d,counters};
}

test('V1 supports hosted Supabase and scopes remain strictly send-only',()=>{
 validateConfig(config);
 const hosted={...config,supabaseUrl:'https://dmgafmigqfycyaopdviw.supabase.co',origin:'https://wine-exporters.com'};
 validateConfig(hosted);
 assert.equal(callbackUrl(hosted),'https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/gmail-oauth-callback');
 for(const c of [{...hosted,origin:'http://wine-exporters.com'},{...hosted,origin:'https://wine-exporters.com/path'},{...hosted,supabaseUrl:'https://evil.invalid'},{...hosted,supabaseUrl:hosted.supabaseUrl+'/path'}]) assert.throws(()=>validateConfig(c));
 assert.throws(()=>validateConfig({...config,mode:'all'}));
 assert.throws(()=>validateConfig({...config,clientSecret:''}));
 verifyScopes(SCOPES.join(' '));assert.throws(()=>verifyScopes([...SCOPES,'https://mail.google.com/'].join(' ')));
 const url=new URL(authorizationUrl(config,randomToken(),'challenge','nonce'));
 assert.equal(url.searchParams.get('redirect_uri'),callbackUrl(config));assert.equal(url.searchParams.get('scope'),SCOPES.join(' '));assert.equal(url.searchParams.get('include_granted_scopes'),'false');
});
test('ciphertext is authenticated and bound to the estate and purpose',async()=>{
 const encrypted=await seal({refresh_token:'fictional'},config.encryptionKey,`mailbox:${u}`);
 assert.ok(!encrypted.includes('fictional'));assert.equal((await open(encrypted,config.encryptionKey,`mailbox:${u}`)).refresh_token,'fictional');
 await assert.rejects(open(encrypted,config.encryptionKey,`mailbox:${other}`));
 await assert.rejects(open(encrypted,config.encryptionKey,'flow:other'));
 const parts=encrypted.split('.');parts[2]='X'+parts[2].slice(1);await assert.rejects(open(parts.join('.'),config.encryptionKey,`mailbox:${u}`));
});
test('identity requires verified email and matching nonce; attachments reject external URLs and traversal',()=>{
 assert.throws(()=>verifyIdentity({sub:'s',nonce:'wrong',email:'simon@exportvins.fr',email_verified:true},'expected'));
 assert.throws(()=>verifyIdentity({sub:'s',nonce:'n',email:'simon@exportvins.fr',email_verified:false},'n'));
 const path=`${config.supabaseUrl}/storage/v1/object/public/documents/${u}/prices.pdf`;
 assert.equal(documentPath(path,config.supabaseUrl,u),`${u}/prices.pdf`);
 for(const p of [path.replace(u,other),path.replace('127.0.0.1','169.254.169.254'),path+'?token=untrusted',path.replace('prices.pdf','%252e%252e/a')]) {
  assert.throws(()=>documentPath(p,config.supabaseUrl,u));
 }
 assert.throws(()=>documentPath(path.replace('prices.pdf','%2e%2e%2fother.pdf'),config.supabaseUrl,u));
});
test('MIME supports Unicode and binary attachments, prevents header injection',()=>{
 const m=message(); const raw=mime('simon@exportvins.fr',m,[{id:'d',name:'tarifs é.pdf',bytes:new Uint8Array([0,255,1])}]);
 const decoded=Buffer.from(raw,'base64url').toString('utf8');
 assert.match(decoded,/Content-Transfer-Encoding: base64/);assert.match(decoded,/AP8B/);assert.ok(!decoded.includes('fictional-refresh'));
 assert.throws(()=>mime('simon@exportvins.fr\r\nBcc: other@example.com',m,[]));
});
test('anon and authenticated cannot read credentials or call privileged RPCs',async()=>{
 for(const role of ['anon','authenticated']){
  await db.exec(`set role ${role}`);
  try{await assert.rejects(db.query('select * from gmail_connections'));await assert.rejects(db.query('select gmail_disconnect($1)',[u]));await assert.rejects(db.query('select * from gmail_messages'));}
  finally{await db.exec('reset role');}
 }
});
test('service role can operate the protected tables with invoker RPCs',async()=>{
 await db.exec('set role service_role');
 try { await db.query('select * from gmail_connections'); await db.query('select gmail_begin_flow($1,$2,$3,$4)',[other,'service-state','binder','encrypted']); }
 finally { await db.exec('reset role'); }
});

test('OAuth state is atomic, browser-bound, expiring; disconnect invalidates in-flight callbacks',async()=>{
 const r=await scalar('select gmail_begin_flow($1,$2,$3,$4) g',[u,'state-hash','binder','encrypted-flow']);
 assert.equal((await db.query('select * from gmail_consume_flow($1,$2)',['state-hash','wrong'])).rows.length,0);
 const claims=await Promise.all([db.query('select * from gmail_consume_flow($1,$2)',['state-hash','binder']),db.query('select * from gmail_consume_flow($1,$2)',['state-hash','binder'])]);
 assert.equal(claims.reduce((n,r)=>n+r.rows.length,0),1);
 await scalar('select gmail_begin_flow($1,$2,$3,$4) g',[u,'expired','binder','encrypted']);
 await db.query('update gmail_oauth_states set expires_at=now()-interval \'1 minute\'');
 assert.equal((await db.query('select * from gmail_consume_flow($1,$2)',['expired','binder'])).rows.length,0);
 await scalar('select gmail_disconnect($1)',[u]);
 assert.equal((await db.query('update gmail_connections set token_cipher=$1 where user_id=$2 and generation=$3 returning user_id',['stale',u,r.g])).rows.length,0);
});
test('concurrent send attempts call Gmail once, finalize once and preserve existing reminders',async()=>{
 const row=await mailbox(), m=message(), x=deps(row);
 await db.query('update leads set remind_at=$1,remind_note=$2 where id=$3',['2030-01-01','existing reminder',lead]);
 const out=await Promise.all([sendMessage(m,u,config,x.d),sendMessage(m,u,config,x.d)]);
 assert.equal(x.counters.sends,1);assert.ok(out.some(x=>x.status==='sent'));
 await sendMessage(m,u,config,x.d);assert.equal(x.counters.sends,1);
 assert.equal((await scalar('select count(*)::int n from prospect_notes')).n,1);
 assert.equal((await scalar('select remind_note from leads where id=$1',[lead])).remind_note,'existing reminder');
 await assert.rejects(sendMessage({...m,body:'changed'},u,config,x.d),/idempotency_conflict/);
});
test('ambiguous provider and acknowledgement failures are retained and never retried',async()=>{
 for(const option of [{timeout:true},{ackFailure:true}]){
  const row=await mailbox(),m=message(),x=deps(row,option);
  assert.equal((await sendMessage(m,u,config,x.d)).status,'needs_review');
  assert.equal((await sendMessage(m,u,config,x.d)).status,'needs_review');assert.equal(x.counters.sends,1);
 }
});
test('accepted message reconciles DB without resending; other owners cannot finalize',async()=>{
 const row=await mailbox(),m=message(),x=deps(row,{finalizeFailure:true});
 const first=await sendMessage(m,u,config,x.d);assert.equal(first.status,'accepted');
 await assert.rejects(db.query('select gmail_finalize_message($1,$2)',[other,first.id]));
 const stable=deps(row);assert.equal((await sendMessage(m,u,config,stable.d)).status,'sent');assert.equal(stable.counters.sends,0);
});
test('simulation has no provider calls or CRM side effects; unauthorized source is rejected before claim',async()=>{
 const row=await mailbox(),x=deps(row),m=message();
 const before=(await scalar('select count(*)::int n from prospect_notes')).n;
 assert.equal((await sendMessage(m,u,{...config,mode:'simulate'},x.d)).status,'simulated');assert.equal(x.counters.refresh,0);assert.equal(x.counters.sends,0);
 assert.equal((await scalar('select count(*)::int n from prospect_notes')).n,before);
 await assert.rejects(sendMessage(message(),u,config,deps(row,{denied:true}).d));
 assert.equal((await scalar('select count(*)::int n from gmail_messages where request_key=$1',[m.key])).n,1);
});


test('weekly acceptance reuses the manual CRM container and finalizes only once',async()=>{
 const weekly='44444444-4444-4444-8444-444444444444',contact='55555555-5555-4555-8555-555555555555';
 await db.query('insert into buyer_contacts values($1,$2,$3)',[contact,'Fictional test importer','France']);
 await db.query('insert into weekly_importer_recommendations(id,user_id,buyer_contact_id,status) values($1,$2,$3,$4)',[weekly,u,contact,'ready']);
 const row=await mailbox(), m={...message(),source:{kind:'weekly',id:weekly},recipient:'weekly@example.test'};
 const claim=(await scalar('select gmail_claim_message($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) result',[u,row.generation,m.key,'weekly-fingerprint','weekly',weekly,m.recipient,m.subject,m.body,[],true])).result;
 await db.query("update gmail_messages set status='accepted',provider_id='fixture-gmail-id' where id=$1",[claim.id]);
 const result=(await scalar('select gmail_finalize_message($1,$2) result',[u,claim.id])).result;
 await db.query('select gmail_finalize_message($1,$2)',[u,claim.id]);
 assert.equal(result.status,'sent');
 assert.equal((await scalar('select count(*)::int n from leads where buyer_contact_id=$1',[contact])).n,1);
 assert.equal((await scalar('select status from weekly_importer_recommendations where id=$1',[weekly])).status,'contacted');
 assert.equal((await scalar('select count(*)::int n from campaigns')).n,1);
});


test('V1 sends to the authorized CRM recipient; optional acceptance restriction never changes the recipient',async()=>{
 const row=await mailbox(), m={...message(),recipient:'buyer@example.test'};
 const x=deps(row);x.d.authorize=async(source,to)=>{assert.equal(source.id,lead);assert.equal(to,m.recipient);};
 assert.equal((await sendMessage(m,u,config,x.d)).status,'sent');assert.equal(x.counters.sends,1);
 const blocked=deps(row);blocked.d.authorize=x.d.authorize;
 await assert.rejects(sendMessage({...m,key:crypto.randomUUID()},u,{...config,testRecipient:'simon@exportvins.fr'},blocked.d),/test_recipient_only/);
 assert.equal(blocked.counters.sends,0);
});
