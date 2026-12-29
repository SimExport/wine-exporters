import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const U='00000000-0000-4000-8000-000000000001';
const V='00000000-0000-4000-8000-000000000002';
const R='00000000-0000-4000-8000-000000000003';
async function fixture() {
 const db=new PGlite();
 await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 GRANT USAGE ON SCHEMA auth TO authenticated,anon;
 CREATE TABLE public.user_credits(user_id uuid PRIMARY KEY,campaign_credits int DEFAULT 1,search_credits int DEFAULT 1,export_credits int DEFAULT 500,next_reset_date date DEFAULT current_date+interval '1 month',updated_at timestamptz DEFAULT now());
 CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,stripe_customer_id text);
 CREATE TABLE public.sourcing_requests(id uuid PRIMARY KEY,user_id uuid,status text DEFAULT 'pending',processing_started_at timestamptz,error_message text,result_json jsonb,result_summary text,processing_completed_at timestamptz,validated_at timestamptz);
 CREATE TABLE public.campaigns(id uuid PRIMARY KEY,user_id uuid,status text DEFAULT 'draft',message_html text,email_content jsonb,subject_selected text,credit_consumed_at timestamptz,validation_requested_at timestamptz);
 CREATE FUNCTION public.is_exportvins_trial_user(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 CREATE FUNCTION public.has_campaign_editor_access(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 CREATE FUNCTION public.campaign_html_is_valid(text,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
 INSERT INTO auth.users VALUES('${U}'),('${V}');
 INSERT INTO public.user_credits(user_id) VALUES('${U}'),('${V}');
 INSERT INTO public.profiles VALUES('${U}','cus_u'),('${V}','cus_v');
 INSERT INTO public.sourcing_requests(id,user_id) VALUES('${R}','${U}');
 SELECT set_config('request.jwt.claim.sub','${U}',false);
 `);
 await db.exec(`CREATE SCHEMA wine_mcp_private;
 CREATE FUNCTION wine_mcp_private.discovery(uid uuid,op text,args jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $body$
 DECLARE balance integer;reset_date date;
 BEGIN
  select export_credits,next_reset_date into balance,reset_date from public.user_credits where user_id=uid for update;
  if not found or balance is null then raise exception 'balance unavailable'; end if;
  if reset_date is null or current_date>=reset_date then
   balance:=500; reset_date:=(current_date+interval '1 month')::date;
   update public.user_credits set export_credits=balance,next_reset_date=reset_date,updated_at=now() where user_id=uid;
  end if;
  RETURN jsonb_build_object('export_credits',balance,'next_reset_date',reset_date);
 END $body$;`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261229133310_credit_packs_annual_p1.sql',import.meta.url),'utf8'));
 await db.exec(`SELECT public.sync_billing_account('${U}','cus_u','sub_u','year',199000,'active',now()+interval '1 year')`);
 return db;
}
async function scalar(db:PGlite,sql:string) { const result=await db.query<any>(sql); return Object.values(result.rows[0])[0] as any; }
async function purchase(db:PGlite,kind='search',units=3,age='0 days') {
 const id=crypto.randomUUID();
 await db.query(`INSERT INTO public.credit_orders(id,user_id,customer_id,session_id,price_id,sku,kind,units,amount) VALUES($1,$2,'cus_u',$3,'price_test','test',$4,$5,9900)`,[id,U,'cs_'+id,kind,units]);
 await db.query(`SELECT public.fulfill_credit_order($1,$2,$3,now()-$4::interval)`,[id,'cs_'+id,'pi_'+id,age]);
 return id;
}
test('SQL wallet: monthly first, lot expiry order, idempotent fulfillment, insufficient credit is all-or-nothing',async()=>{
 const db=await fixture();
 try {
  const old=await purchase(db,'search',3,'2 months'); const next=await purchase(db,'search',3);
  await db.query(`SELECT public.fulfill_credit_order($1,$2,$3,now())`,[old,'cs_'+old,'pi_'+old]);
  assert.equal(await scalar(db,"SELECT billing_private.debit('"+U+"','search',1,'a')"),6);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${old}'`),3);
  assert.equal(await scalar(db,`SELECT billing_private.debit('${U}','search',2,'b')`),4);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${old}'`),1);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${next}'`),3);
  assert.equal(await scalar(db,`SELECT billing_private.debit('${U}','search',2,'b')`),4);
  assert.equal(await scalar(db,`SELECT billing_private.debit('${U}','search',5,'c')`),-1);
  assert.equal(await scalar(db,`SELECT billing_private.balance('${U}','search')`),4);
 } finally {await db.close();}
});
test('SQL wallet: expired/inactive purchases excluded and monthly annual renewal never adds 12 credits',async()=>{
 const db=await fixture();try {
  await purchase(db,'campaign',3,'13 months'); await purchase(db,'campaign',3);
  assert.equal(await scalar(db,`SELECT billing_private.balance('${U}','campaign')`),4);
  await db.exec(`UPDATE public.credit_subscription_state SET status='past_due' WHERE user_id='${U}';`);
  assert.equal(await scalar(db,`SELECT billing_private.balance('${U}','campaign')`),1);
  await db.exec(`UPDATE public.credit_subscription_state SET status='active' WHERE user_id='${U}'; UPDATE public.user_credits SET campaign_credits=0,search_credits=0,next_reset_date=current_date-interval '2 months' WHERE user_id='${U}'; SELECT public.credit_wallet();`);
  assert.equal(await scalar(db,`SELECT campaign_credits FROM public.user_credits WHERE user_id='${U}'`),1);
  await db.exec(`SELECT billing_private.debit('${U}','campaign',1,'monthly'); SELECT public.sync_billing_account('${U}','cus_u','sub_u','year',199000,'active',now()+interval '1 year');`);
  assert.equal(await scalar(db,`SELECT campaign_credits FROM public.user_credits WHERE user_id='${U}'`),0);
 }finally{await db.close();}
});
test('SQL refunds: duplicate/out-of-order partial refunds never restore credits',async()=>{
 const db=await fixture();try {
  const id=await purchase(db);
  await db.exec(`SELECT billing_private.debit('${U}','search',2,'used'); SELECT public.refund_credit_purchase('pi_${id}',3300); SELECT public.refund_credit_purchase('pi_${id}',3300); SELECT public.refund_credit_purchase('pi_${id}',1000);`);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${id}'`),1);
  await db.exec(`SELECT public.refund_credit_purchase('pi_${id}',9900);`);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${id}'`),0);
 }finally{await db.close();}
});
test('SQL sourcing: parallel claims debit once, failure restores exact lot, success and request are atomic',async()=>{
 const db=await fixture();try {
  await purchase(db); await db.exec(`UPDATE public.user_credits SET search_credits=0 WHERE user_id='${U}';`);
  const outcomes=await Promise.allSettled([db.query(`SELECT public.claim_sourcing_credit('${R}') token`),db.query(`SELECT public.claim_sourcing_credit('${R}') token`)]);
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
  const token=(outcomes.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<any>).value.rows[0].token;
  assert.equal(await scalar(db,`SELECT billing_private.balance('${U}','search')`),2);
  await assert.rejects(db.exec(`SELECT public.finish_sourcing_credit('${R}',gen_random_uuid(),false)`),/claim mismatch/);
  await db.exec(`SELECT public.finish_sourcing_credit('${R}','${token}',false);`);
  assert.equal(await scalar(db,`SELECT billing_private.balance('${U}','search')`),3);
  const retry=await scalar(db,`SELECT public.claim_sourcing_credit('${R}')`);
  await db.exec(`SELECT public.complete_sourcing_credit('${R}','${retry}','{"shortlist":[]}','summary')`);
  assert.equal(await scalar(db,`SELECT status FROM public.sourcing_requests WHERE id='${R}'`),'validated');
  await assert.rejects(db.exec(`SELECT public.claim_sourcing_credit('${R}')`),/already claimed/);
 }finally{await db.close();}
});
test('SQL campaign submission: debit and state in same transaction, resubmission is free',async()=>{
 const db=await fixture();try {
  await db.exec(`INSERT INTO public.campaigns(id,user_id) VALUES('${R}','${U}'); SELECT public.submit_campaign('${R}');`);
  assert.equal(await scalar(db,`SELECT campaign_credits FROM public.user_credits WHERE user_id='${U}'`),0);
  await db.exec(`UPDATE public.campaigns SET status='draft' WHERE id='${R}'; SELECT public.submit_campaign('${R}');`);
  assert.equal(await scalar(db,`SELECT count(*) FROM public.credit_movements WHERE kind='campaign'`),1);
  await db.exec(`SELECT set_config('request.jwt.claim.sub','${V}',false);`);
  await assert.rejects(db.exec(`SELECT public.submit_campaign('${R}')`),/Forbidden/);
 }finally{await db.close();}
});
test('SQL permissions: owner-only reads, no client grant/refund/eligibility writes, anonymous wallet denied',async()=>{
 const db=await fixture();try {
  await purchase(db);
  await db.exec(`SET ROLE authenticated;`);
  assert.equal(await scalar(db,'SELECT count(*) FROM public.credit_purchases'),1);
  await assert.rejects(db.exec(`UPDATE public.billing_eligibility SET founding=true`),/permission denied/);
  await assert.rejects(db.exec(`SELECT public.refund_credit_purchase('pi_x',100)`),/permission denied/);
  await assert.rejects(db.exec(`SELECT public.claim_sourcing_credit('${R}')`),/permission denied/);
  await db.exec(`SELECT set_config('request.jwt.claim.sub','${V}',false)`);
  assert.equal(await scalar(db,'SELECT count(*) FROM public.credit_purchases'),0);
  await db.exec(`RESET ROLE; SET ROLE anon`);
  await assert.rejects(db.exec('SELECT public.credit_wallet()'),/permission denied/);
 }finally{await db.close();}
});
test('SQL subscription checkout claim is stable across concurrent tabs and expires after 24 hours',async()=>{
 const db=await fixture();try {
  const claims=await Promise.all([scalar(db,`SELECT public.claim_subscription_checkout('${U}')`),scalar(db,`SELECT public.claim_subscription_checkout('${U}')`)]);
  assert.equal(claims[0],claims[1]);
  await db.exec(`UPDATE billing_private.subscription_checkouts SET expires_at=now()-interval '1 second';`);
  assert.notEqual(await scalar(db,`SELECT public.claim_subscription_checkout('${U}')`),claims[0]);
  await db.exec('SET ROLE authenticated');
  await assert.rejects(db.exec(`SELECT public.claim_subscription_checkout('${U}')`),/permission denied/);
 }finally{await db.close();}
});
test('SQL stale billing sync does not overwrite a newer cancellation and profile billing is protected',async()=>{
 const db=await fixture();try{
  await db.exec(`SELECT public.sync_billing_account('${U}','cus_u','sub_u','year',199000,'canceled',now()+interval '1 year',now()+interval '1 second'); SELECT public.sync_billing_account('${U}','cus_u','sub_u','year',199000,'active',now()+interval '1 year',now()-interval '1 second');`);
  assert.equal(await scalar(db,`SELECT status FROM public.credit_subscription_state WHERE user_id='${U}'`),'canceled');
  await db.exec(`GRANT UPDATE ON public.profiles TO authenticated; GRANT SELECT ON public.profiles TO authenticated; SET ROLE authenticated;`);
  await assert.rejects(db.exec(`UPDATE public.profiles SET stripe_customer_id='cus_other' WHERE user_id='${U}'`),/server managed/);
 }finally{await db.close();}
});

test('SQL MCP renewal uses the same monthly wallet without consuming or losing annual allowances',async()=>{
 const db=await fixture();try{
  await db.exec(`UPDATE public.user_credits SET campaign_credits=0,search_credits=0,export_credits=0,next_reset_date=current_date-1 WHERE user_id='${U}'; SELECT wine_mcp_private.discovery('${U}','get_account_credits','{}');`);
  const balance=await scalar(db,`SELECT public.credit_wallet()`);
  assert.equal(balance.campaign_credits,1);assert.equal(balance.search_credits,1);assert.equal(balance.export_credits,500);
 }finally{await db.close();}
});

const B1='00000000-0000-4000-8000-000000000011';
const B2='00000000-0000-4000-8000-000000000012';
const B3='00000000-0000-4000-8000-000000000013';
async function phaseTwoFixture() {
 const db=await fixture();
 try {
  await db.exec(`CREATE TABLE public.buyer_contacts(id uuid PRIMARY KEY);
  INSERT INTO public.buyer_contacts VALUES('${B1}'),('${B2}'),('${B3}');
  CREATE TABLE wine_mcp_private.contact_unlocks(user_id uuid,buyer_contact_id uuid,cycle_end date,unlocked_at timestamptz);
  INSERT INTO wine_mcp_private.contact_unlocks VALUES('${U}','${B1}',current_date-30,now()-interval '2 months');`);
  await db.exec(`CREATE FUNCTION public.billing_sync(_user_id uuid,_s jsonb) RETURNS void LANGUAGE plpgsql AS $$
 DECLARE st text := _s->>'status';
 BEGIN
  IF st IN ('active','trialing','past_due','unpaid') AND _s->>'current_period_end' IS NOT NULL THEN
    UPDATE user_credits SET next_reset_date = ((_s->>'current_period_end')::timestamptz AT TIME ZONE 'Europe/Paris')::date
     WHERE user_id = _user_id;
  END IF;
 END $$;`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261229133311_credit_packs_annual_p2_foundation.sql',import.meta.url),'utf8'));
  return db;
 } catch (e) { await db.close(); throw e; }
}
test('P2 annual: gated by default, paid annual pool is granted once; extraction still renews monthly',async()=>{
 const db=await phaseTwoFixture();try{
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).campaign_credits,1);
  await db.exec('UPDATE billing_private.phase2_settings SET annual_flexible=true');
  let wallet=await scalar(db,'SELECT public.credit_wallet()');
  assert.equal(wallet.annual.campaign,12);assert.equal(wallet.annual.search,12);
  assert.equal(wallet.monthly.campaign,0);assert.equal(wallet.export_credits,500);
  assert.equal(await scalar(db,`SELECT billing_private.debit('${U}','campaign',3,'annual-1')`),9);
  await db.exec(`UPDATE public.user_credits SET export_credits=0,next_reset_date=current_date-1 WHERE user_id='${U}';
  SELECT wine_mcp_private.discovery('${U}','get_account_credits','{}');`);
  wallet=await scalar(db,'SELECT public.credit_wallet()');
  assert.equal(wallet.annual.campaign,9);assert.equal(wallet.export_credits,500);
  await db.exec(`SELECT public.sync_billing_account('${U}','cus_u','sub_u','year',199000,'active',now()+interval '1 year 1 day');`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).annual.campaign,9);
 }finally{await db.close();}
});
test('P2 annual: annual included before purchases; search failure restores exactly once',async()=>{
 const db=await phaseTwoFixture();try{
  await db.exec('UPDATE billing_private.phase2_settings SET annual_flexible=true');
  const id=await purchase(db,'search',3);
  const token=await scalar(db,`SELECT public.claim_sourcing_credit('${R}')`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).annual.search,11);
  await db.exec(`SELECT public.finish_sourcing_credit('${R}','${token}',false)`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).annual.search,12);
  await assert.rejects(db.exec(`SELECT public.finish_sourcing_credit('${R}','${token}',false)`),/claim mismatch/);
  assert.equal(await scalar(db,`SELECT billing_private.debit('${U}','search',13,'use-annual')`),2);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${id}'`),2);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).annual.search,0);
 }finally{await db.close();}
});
test('P2 annual: past-due suspends balance; next paid year grants twelve once',async()=>{
 const db=await phaseTwoFixture();try{
  await db.exec('UPDATE billing_private.phase2_settings SET annual_flexible=true; SELECT public.credit_wallet()');
  await db.exec(`SELECT billing_private.debit('${U}','campaign',4,'spent'); UPDATE public.credit_subscription_state SET status='past_due' WHERE user_id='${U}'`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).campaign_credits,0);
  await db.exec(`UPDATE public.credit_subscription_state SET status='active' WHERE user_id='${U}'`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).campaign_credits,8);
  await db.exec(`UPDATE billing_private.annual_allowances SET period_end=now()-interval '1 second' WHERE user_id='${U}'`);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).campaign_credits,12);
  assert.equal((await scalar(db,'SELECT public.credit_wallet()')).campaign_credits,12);
 }finally{await db.close();}
});
test('P2 importer registry: historical MCP grants survive renewal, paid grant is idempotent across channels',async()=>{
 const db=await phaseTwoFixture();try{
  await assert.rejects(db.exec(`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B1}'::uuid],'export')`),/phase_two_disabled/);
  await db.exec('UPDATE billing_private.phase2_settings SET persistent_importer_unlocks=true');
  const id=await purchase(db,'export',100);
  await db.exec(`UPDATE public.user_credits SET export_credits=1 WHERE user_id='${U}'`);
  const result=await scalar(db,`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B1}'::uuid,'${B2}'::uuid,'${B2}'::uuid,'${B3}'::uuid],'export')`);
  assert.equal(result.credits_used,2);assert.equal(result.credits_remaining,99);
  assert.equal(await scalar(db,`SELECT remaining FROM public.credit_purchases WHERE id='${id}'`),99);
  const replay=await scalar(db,`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B1}'::uuid,'${B2}'::uuid],'mcp')`);
  assert.equal(replay.credits_used,0);assert.equal(replay.credits_remaining,99);
  await db.exec(`UPDATE public.user_credits SET next_reset_date=current_date-1 WHERE user_id='${U}'`);
  assert.equal((await scalar(db,`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B3}'::uuid],'mcp')`)).credits_used,0);
  await db.exec('SET ROLE authenticated');
  await assert.rejects(db.exec(`SELECT billing_private.grant_importer_unlocks('${U}',ARRAY['${B2}'::uuid],'included')`),/permission denied/);
 }finally{await db.close();}
});
test('P2 importer registry: insufficient credit never grants; cross-account access remains isolated',async()=>{
 const db=await phaseTwoFixture();try{
  await db.exec(`UPDATE billing_private.phase2_settings SET persistent_importer_unlocks=true;
  UPDATE public.user_credits SET export_credits=0 WHERE user_id='${U}'`);
  await assert.rejects(db.exec(`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B2}'::uuid],'export')`),/insufficient credits/);
  assert.equal(await scalar(db,`SELECT count(*) FROM billing_private.importer_unlocks WHERE user_id='${U}' AND buyer_contact_id='${B2}'`),0);
  await db.exec(`SELECT public.sync_billing_account('${V}','cus_v','sub_v','month',19900,'active',now()+interval '1 month');`);
  assert.equal((await scalar(db,`SELECT billing_private.charge_importer_unlocks('${V}',ARRAY['${B1}'::uuid],'mcp')`)).credits_used,1);
 }finally{await db.close();}
});

test('Annual invoice snapshots preserve the monthly importer reset, monthly snapshots retain Stripe dates',async()=>{
 const db=await phaseTwoFixture();try{
  const snapshot=(interval:string)=>`SELECT public.billing_sync('${U}',jsonb_build_object('status','active','billing_interval','${interval}','current_period_end',current_date+365))`;
  await db.exec(`UPDATE public.user_credits SET next_reset_date=current_date+8 WHERE user_id='${U}';`+snapshot('year'));
  assert.equal(await scalar(db,`SELECT next_reset_date-current_date FROM public.user_credits WHERE user_id='${U}'`),8);
  await db.exec(snapshot('month'));
  assert.equal(await scalar(db,`SELECT next_reset_date-current_date FROM public.user_credits WHERE user_id='${U}'`),365);
  await db.exec(snapshot('year'));
  assert.equal(await scalar(db,`SELECT next_reset_date=(current_date+interval '1 month')::date FROM public.user_credits WHERE user_id='${U}'`),true);
 }finally{await db.close();}
});

test('Importer credit billing rejects in-app profile views at positive and zero balance',async()=>{
 const db=await phaseTwoFixture();try{
  await db.exec('UPDATE billing_private.phase2_settings SET persistent_importer_unlocks=true');
  for(const balance of [500,0]){
   await db.exec(`UPDATE public.user_credits SET export_credits=${balance} WHERE user_id='${U}'`);
   await assert.rejects(db.exec(`SELECT billing_private.charge_importer_unlocks('${U}',ARRAY['${B2}'::uuid],'view')`),/invalid unlock/);
   assert.equal(await scalar(db,`SELECT export_credits FROM public.user_credits WHERE user_id='${U}'`),balance);
   assert.equal(await scalar(db,`SELECT count(*) FROM billing_private.importer_unlocks WHERE user_id='${U}' AND buyer_contact_id='${B2}'`),0);
  }
 }finally{await db.close();}
});

test('Export and MCP share paid IDs, including zero balance, unavailable contacts, retry and rollback',async()=>{
 const db=await phaseTwoFixture();try{
 await db.exec(`CREATE TABLE public.billing_accounts(user_id uuid,stripe_customer_id text,stripe_subscription_id text,unit_amount int,status text,current_period_end timestamptz,access_closed_at timestamptz,price_id text);
 CREATE TABLE wine_mcp_private.contact_unlock_requests(user_id uuid,request_id uuid,cycle_end date,buyer_ids uuid[]);
 CREATE FUNCTION wine_mcp_private.contact_payload(id uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN id<>'${B3}'::uuid THEN jsonb_build_object('id',id) END $$;
 CREATE OR REPLACE FUNCTION wine_mcp_private.discovery(uid uuid,op text,args jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
declare result jsonb; payload jsonb; row_data jsonb; contacts jsonb:='[]'; b_id uuid; ids uuid[]; rid uuid; req wine_mcp_private.contact_unlock_requests; replay boolean:=false;
 balance integer; reset_date date; cost integer:=0; n integer; off integer; q text; market_filter text; wanted_id uuid; exists_unlock boolean; deadline_state text;
begin
 if uid is null or jsonb_typeof(args) is distinct from 'object' then raise exception 'invalid request'; end if;
 if op='get_account_credits' or op='unlock_importer_contacts' then
  perform billing_private.refresh_month(uid);
  select export_credits,next_reset_date into balance,reset_date from public.user_credits where user_id=uid for update;
  if op='get_account_credits' then return jsonb_build_object('export_credits',balance,'next_reset_date',reset_date,'credit_rule','One credit per newly unlocked importer with usable contact information per cycle. Search and profile consultation are free.'); end if;
  if args->'confirm_credit_spend' is distinct from 'true'::jsonb then raise exception 'confirmation required'; end if;
  rid:=(args->>'request_id')::uuid;
  if rid is null or jsonb_typeof(args->'ids') is distinct from 'array' or jsonb_array_length(args->'ids') not between 1 and 10 then raise exception 'invalid unlock request'; end if;
  select array_agg(distinct v::uuid order by v::uuid) into ids from jsonb_array_elements_text(args->'ids') v;
  if ids is null or array_position(ids,null) is not null then raise exception 'invalid importer IDs'; end if;
  select * into req from wine_mcp_private.contact_unlock_requests where user_id=uid and request_id=rid;
  if found then
   if req.buyer_ids<>ids or req.cycle_end<>reset_date then raise exception 'request id conflict or expired cycle'; end if;
   replay:=true;
  end if;
  -- All grants for this user serialize on the same credit row. Deduplication is account-wide for MCP.
  foreach b_id in array ids loop
   if not exists(select 1 from public.buyer_contacts where id=b_id) then raise exception 'importer unavailable'; end if;
   exists_unlock:=exists(select 1 from wine_mcp_private.contact_unlocks where user_id=uid and buyer_contact_id=b_id and cycle_end=reset_date);
   row_data:=wine_mcp_private.contact_payload(b_id);
   if row_data is null or (replay and not exists_unlock) then
    contacts:=contacts||jsonb_build_array(jsonb_build_object('id',b_id,'contact_available',false,'credits_used',0));
   else
    if not exists_unlock then
     insert into wine_mcp_private.contact_unlocks(user_id,buyer_contact_id,cycle_end) values(uid,b_id,reset_date);
     cost:=cost+1;
    end if;
    contacts:=contacts||jsonb_build_array(row_data||jsonb_build_object('contact_available',true,'credits_used',case when exists_unlock then 0 else 1 end));
   end if;
  end loop;
  if balance<cost then raise exception 'insufficient credits'; end if;
  if cost>0 then
   update public.user_credits set export_credits=export_credits-cost,updated_at=now() where user_id=uid;
   balance:=balance-cost;
  end if;
  if not replay then insert into wine_mcp_private.contact_unlock_requests(user_id,request_id,cycle_end,buyer_ids) values(uid,rid,reset_date,ids); end if;
  return jsonb_build_object('contacts',contacts,'credits_used',cost,'credits_remaining',balance,'next_reset_date',reset_date,'replayed',replay);
 end if;

 return null; end $body$;`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261229133312_credit_packs_annual_importers.sql',import.meta.url),'utf8'));
 const exp=(id:string)=>`SELECT public.charge_importer_export(ARRAY['${id}'::uuid])`;
 const mcp=(id:string)=>`SELECT wine_mcp_private.discovery('${U}','unlock_importer_contacts','{"confirm_credit_spend":true,"request_id":"${id}","ids":["${id}"]}')`;
 await assert.rejects(db.exec(exp(B2)),/export unavailable/);
 await db.exec(`DELETE FROM billing_private.importer_unlocks; UPDATE billing_private.phase2_settings SET persistent_importer_unlocks=true;
 UPDATE public.user_credits SET export_credits=1 WHERE user_id='${U}';
 INSERT INTO public.credit_orders(id,user_id,customer_id,session_id,price_id,sku,kind,units,amount)
 VALUES('${R}','${U}','cus_u','session','p','export_100','export',100,1900);
 SELECT public.fulfill_credit_order('${R}','session','payment',now());
 UPDATE public.credit_purchases SET remaining=1;
 SET ROLE authenticated;`);
 assert.equal((await scalar(db,exp(B1))).credits_remaining,1);
 await db.exec('RESET ROLE');
 assert.equal((await scalar(db,mcp(B1))).credits_used,0);
 assert.equal((await scalar(db,mcp(B3))).credits_used,0);
 assert.equal((await scalar(db,mcp(B2))).credits_remaining,0);
 assert.equal((await scalar(db,mcp(B2))).credits_used,0);
 assert.equal((await scalar(db,exp(B2))).credits_used,0);
 await assert.rejects(db.exec(exp(B3)),/insufficient credits/);
 assert.equal(await scalar(db,'SELECT count(*)::int FROM billing_private.importer_unlocks'),2);
 }finally{await db.close();}
});
