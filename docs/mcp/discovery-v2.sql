-- Source snapshot of the deployed MCP discovery v2 pilot. Requires existing wine_mcp_private OAuth schema.
-- No website credit RPCs, Stripe rules or customer-facing RLS are changed.
create table if not exists wine_mcp_private.contact_unlocks(user_id uuid not null references auth.users(id) on delete cascade,buyer_contact_id uuid not null,cycle_end date not null,unlocked_at timestamptz not null default now(),primary key(user_id,buyer_contact_id,cycle_end));
create table if not exists wine_mcp_private.contact_unlock_requests(user_id uuid not null references auth.users(id) on delete cascade,request_id uuid not null,cycle_end date not null,buyer_ids uuid[] not null,created_at timestamptz not null default now(),primary key(user_id,request_id));
create table if not exists wine_mcp_private.discovery_quota(user_id uuid not null references auth.users(id) on delete cascade,day date not null,calls integer not null default 0 check(calls>=0),rows_read integer not null default 0 check(rows_read>=0),primary key(user_id,day));
alter table wine_mcp_private.contact_unlocks enable row level security;
alter table wine_mcp_private.contact_unlock_requests enable row level security;
alter table wine_mcp_private.discovery_quota enable row level security;
revoke all on wine_mcp_private.contact_unlocks,wine_mcp_private.contact_unlock_requests,wine_mcp_private.discovery_quota from public,anon,authenticated;

CREATE OR REPLACE FUNCTION wine_mcp_private.safe_profile_text(v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when v is null or v ~* '(@|https?://|www[.]|([+][0-9]|[0-9])([ .()/+-]*[0-9]){6,})' then null else left(v,1800) end
$function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.safe_profile_array(v text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (select wine_mcp_private.safe_profile_text(s) as x from unnest(v) s limit 40) a where x is not null
$function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.browse_quota(uid uuid, n integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if n<0 or n>30 then raise exception 'invalid quota count'; end if;
 insert into wine_mcp_private.discovery_quota(user_id,day,calls,rows_read)
 values(uid,(now() at time zone 'Europe/Paris')::date,1,n)
 on conflict(user_id,day) do update set calls=wine_mcp_private.discovery_quota.calls+1,rows_read=wine_mcp_private.discovery_quota.rows_read+excluded.rows_read
 where wine_mcp_private.discovery_quota.calls<120 and wine_mcp_private.discovery_quota.rows_read+excluded.rows_read<=300;
 if not found then raise exception 'daily discovery limit reached'; end if;
end $function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.contact_payload(bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare b public.buyer_contacts; emails jsonb; people jsonb; base_email text; base_phone text;
begin
 select * into b from public.buyer_contacts where id=bid;
 if not found then return null; end if;
 base_email:=case when b.email ~ '^[^[:space:]@,;]+@[^[:space:]@,;]+[.][^[:space:]@,;]+$' and coalesce(b.email_status,'') !~* '^(abuse|do_not_mail)' then b.email end;
 base_phone:=case when length(regexp_replace(coalesce(b.phone,''),'[^0-9]','','g')) between 6 and 20 then b.phone end;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into emails from (
  select distinct lower(btrim(e.email)) as email,e.email_purpose,e.confidence,e.last_verified_at
  from public.buyer_contact_enrichment_emails e where e.buyer_contact_id=bid
  and e.email ~ '^[^[:space:]@,;]+@[^[:space:]@,;]+[.][^[:space:]@,;]+$'
  and not (coalesce(b.email_status,'') ~* '^(abuse|do_not_mail)' and lower(btrim(e.email))=lower(btrim(coalesce(b.email,''))))
  order by last_verified_at desc nulls last,email limit 5
 ) x;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into people from (
  select p.full_name,p.job_title,
   case when p.business_email ~ '^[^[:space:]@,;]+@[^[:space:]@,;]+[.][^[:space:]@,;]+$'
     and not (coalesce(b.email_status,'') ~* '^(abuse|do_not_mail)' and lower(btrim(p.business_email))=lower(btrim(coalesce(b.email,'')))) then p.business_email end as business_email,
   case when length(regexp_replace(coalesce(p.business_phone,''),'[^0-9]','','g')) between 6 and 20 then p.business_phone end as business_phone,
   p.confidence,p.last_verified_at
  from public.buyer_contact_enrichment_people p where p.buyer_contact_id=bid
  order by p.last_verified_at desc nulls last,p.id limit 10
 ) x where x.business_email is not null or x.business_phone is not null;
 if base_email is null and base_phone is null and jsonb_array_length(emails)=0 and jsonb_array_length(people)=0 then return null; end if;
 return jsonb_build_object('id',bid,'company_name',b.company_name,'country',b.country,'website_url',b.website_url,'email',base_email,'email_status',case when base_email is not null then b.email_status end,'phone',base_phone,'business_emails',emails,'professional_contacts',people);
end $function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.clean_opportunity_requirements(v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(string_agg(btrim(s),E'\n' order by ord),'')
 from regexp_split_to_table(coalesce(v,''),E'\\n|(?<=[.!?])[[:space:]]+') with ordinality a(s,ord)
 where btrim(s)<>'' and s !~* '(tally|exportvins|reconfirm|non[[:space:]]+renouvel|not[[:space:]]+renewed|contr[oô]le[[:space:]]+manuel|manual[[:space:]]+(review|check|verification)|formulaire[[:space:]]+re[cç]u|request[[:space:]]+(submitted|received)|inquiry[[:space:]]+(submitted|received|via)|demande[[:space:]]+directe[[:space:]]+re[cç]ue|prospect[[:space:]]+identifi|identified[[:space:]]+by[[:space:]]+wineexporters|(recherche|int[ée]r[êe]t|demande)[[:space:]]+ant[ée]rieur|previously|previous[[:space:]]+(interest|request|search)|v[ée]rifi(cation|[ée]e?s?)[[:space:]]+(interne|par)|internal[[:space:]]+(note|check|verification)|ne[[:space:]]+contactez[[:space:]]+pas|do[[:space:]]+not[[:space:]]+contact|pas[[:space:]]+autoris[ée]|did[[:space:]]+not[[:space:]]+authori[sz]e|r[ée]ponses?[[:space:]]+centralis[ée]|adresse[[:space:]]+(d.|fournie|de livraison|pour les)|shipping[[:space:]]+address|(sample|delivery)[[:space:]]+address|address[[:space:]]+(provided|for)|avant[[:space:]]+exp[ée]dition|before[[:space:]]+(shipping|dispatch)|site[[:space:]]+(web[[:space:]]+)?de[[:space:]]+l.|company.*website.*(states|shows|lists|indicates))'
$function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.discovery(uid uuid, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare result jsonb; payload jsonb; row_data jsonb; contacts jsonb:='[]'; b_id uuid; ids uuid[]; rid uuid; req wine_mcp_private.contact_unlock_requests; replay boolean:=false;
 balance integer; reset_date date; cost integer:=0; n integer; off integer; q text; market_filter text; wanted_id uuid; exists_unlock boolean; deadline_state text;
begin
 if uid is null or jsonb_typeof(args) is distinct from 'object' then raise exception 'invalid request'; end if;
 if op='get_account_credits' or op='unlock_importer_contacts' then
  select export_credits,next_reset_date into balance,reset_date from public.user_credits where user_id=uid for update;
  if not found or balance is null then raise exception 'balance unavailable'; end if;
  if reset_date is null or current_date>=reset_date then
   balance:=500; reset_date:=(current_date+interval '1 month')::date;
   update public.user_credits set export_credits=balance,next_reset_date=reset_date,updated_at=now() where user_id=uid;
  end if;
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

 if op in ('get_market_overview','search_importers') then
  market_filter:=btrim(args->>'country');
  if market_filter is null or length(market_filter) not between 2 and 70 or market_filter ~ '[%_\\]' then raise exception 'invalid country'; end if;
 end if;
 if op='get_market_overview' then
  perform wine_mcp_private.browse_quota(uid,1);
  select jsonb_build_object('country',market_filter,'record_count',count(*),'credits_used',0) into result from public.buyer_contacts where lower(country)=lower(market_filter);
  return result;
 elsif op='search_importers' then
  n:=coalesce((args->>'limit')::integer,5); off:=coalesce((args->>'offset')::integer,0); q:=nullif(btrim(args->>'keyword'),'');
  if n not between 1 and 30 or off not between 0 and 30000 or coalesce(length(q),0)>120 or coalesce(length(args->>'company_name'),0)>100 then raise exception 'invalid search'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into payload from (
   select b.id,wine_mcp_private.safe_profile_text(b.company_name) as company_name,wine_mcp_private.safe_profile_text(b.country) as country,wine_mcp_private.safe_profile_text(b.city) as city,
   wine_mcp_private.safe_profile_text(e.company_type) as company_type,wine_mcp_private.safe_profile_array(e.wine_origins) as wine_origins,wine_mcp_private.safe_profile_array(e.wine_styles) as wine_styles,wine_mcp_private.safe_profile_array(e.wine_regions) as wine_regions,wine_mcp_private.safe_profile_array(e.distribution_channels) as distribution_channels
   from public.buyer_contacts b left join public.buyer_contact_enrichments e on e.buyer_contact_id=b.id
   where lower(b.country)=lower(market_filter) and b.company_name is not null and b.company_name<>''
   and (not(args ? 'company_name') or position(lower(args->>'company_name') in lower(b.company_name))>0)
   and (q is null or position(lower(q) in lower(concat_ws(' ',wine_mcp_private.safe_profile_text(e.description_fr),wine_mcp_private.safe_profile_text(e.description_en),wine_mcp_private.safe_profile_text(e.company_type),wine_mcp_private.safe_profile_array(e.wine_origins)::text,wine_mcp_private.safe_profile_array(e.wine_regions)::text,wine_mcp_private.safe_profile_array(e.wine_styles)::text,wine_mcp_private.safe_profile_array(e.wine_appellations)::text,wine_mcp_private.safe_profile_array(e.featured_producers)::text)))>0)
   order by (e.buyer_contact_id is not null) desc,b.company_name,b.id limit n offset off
  ) x;
  perform wine_mcp_private.browse_quota(uid,jsonb_array_length(payload));
  return jsonb_build_object('records',payload,'credits_used',0,'next_offset',case when jsonb_array_length(payload)=n then off+n end,'contact_details_locked',true);
 elsif op='get_importer_details' then
  b_id:=(args->>'id')::uuid;
  select jsonb_build_object('record',jsonb_build_object('id',b.id,'company_name',wine_mcp_private.safe_profile_text(b.company_name),'country',wine_mcp_private.safe_profile_text(b.country),'city',wine_mcp_private.safe_profile_text(b.city)),
   'enrichment',case when e.buyer_contact_id is null then null else jsonb_build_object('company_type',wine_mcp_private.safe_profile_text(e.company_type),'description_fr',wine_mcp_private.safe_profile_text(e.description_fr),'description_en',wine_mcp_private.safe_profile_text(e.description_en),'wine_origins',wine_mcp_private.safe_profile_array(e.wine_origins),'wine_styles',wine_mcp_private.safe_profile_array(e.wine_styles),'wine_regions',wine_mcp_private.safe_profile_array(e.wine_regions),'wine_appellations',wine_mcp_private.safe_profile_array(e.wine_appellations),'featured_producers',wine_mcp_private.safe_profile_array(e.featured_producers),'wine_specialties',wine_mcp_private.safe_profile_array(e.wine_specialties),'distribution_channels',wine_mcp_private.safe_profile_array(e.distribution_channels),'price_positioning',wine_mcp_private.safe_profile_text(e.price_positioning),'direct_import_status',wine_mcp_private.safe_profile_text(e.direct_import_status),'confidence',wine_mcp_private.safe_profile_text(e.confidence)) end)
  into payload from public.buyer_contacts b left join public.buyer_contact_enrichments e on e.buyer_contact_id=b.id where b.id=b_id;
  perform wine_mcp_private.browse_quota(uid,case when payload is null then 0 else 1 end);
  return coalesce(payload,'{"record":null}'::jsonb)||jsonb_build_object('credits_used',0,'contact_details_locked',true);
 elsif op in ('list_opportunities','list_tenders') then
  n:=coalesce((args->>'limit')::integer,10); off:=coalesce((args->>'offset')::integer,0); q:=nullif(btrim(args->>'query'),''); market_filter:=nullif(btrim(args->>'market'),''); wanted_id:=(args->>'id')::uuid;
  if n not between 1 and 20 or off not between 0 and 1000 or coalesce(length(q),0)>150 or coalesce(length(market_filter),0)>70 then raise exception 'invalid filters'; end if;
  if op='list_opportunities' then
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into payload from (
    select r.id,r.company_name,r.country,case when btrim(coalesce(r.email,'')) !~* '@exportvins[.]fr$' then r.full_name end as full_name,r.email,case when btrim(coalesce(r.email,'')) !~* '@exportvins[.]fr$' then r.phone end as phone,(btrim(coalesce(r.email,'')) ~* '@exportvins[.]fr$') as mediated_contact,r.wine_styles,r.wine_styles_fr,r.wine_styles_en,r.origins,r.origins_fr,r.origins_en,r.volume,r.volume_fr,r.volume_en,wine_mcp_private.clean_opportunity_requirements(r.requirements) as requirements,wine_mcp_private.clean_opportunity_requirements(r.requirements_fr) as requirements_fr,wine_mcp_private.clean_opportunity_requirements(r.requirements_en) as requirements_en,r.created_at,
     exists(select 1 from public.opportunity_archives a where a.user_id=uid and a.opportunity_type='importer' and a.opportunity_id=r.id) as archived,
     'https://wine-exporters.com/opportunites?weType=direct&weId='||r.id::text as url
    from public.importer_requests r where r.status='published' and (wanted_id is null or r.id=wanted_id)
    and (coalesce((args->>'include_archived')::boolean,false) or not exists(select 1 from public.opportunity_archives a where a.user_id=uid and a.opportunity_type='importer' and a.opportunity_id=r.id))
    and (market_filter is null or position(lower(market_filter) in lower(coalesce(r.country,'')))>0)
    and (q is null or position(lower(q) in lower(concat_ws(' ',r.company_name,r.wine_styles,r.wine_styles_fr,r.wine_styles_en,r.origins,r.origins_fr,r.origins_en,wine_mcp_private.clean_opportunity_requirements(r.requirements),wine_mcp_private.clean_opportunity_requirements(r.requirements_fr),wine_mcp_private.clean_opportunity_requirements(r.requirements_en))))>0)
    order by r.created_at desc nulls last,r.id limit n offset off
   ) x;
  else
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into payload from (
    select t.id,t.reference,t.market,t.category,t.category_fr,t.category_en,t.designation_origin,t.designation_origin_fr,t.designation_origin_en,t.price,t.available_volume,t.available_volume_fr,t.available_volume_en,t.vintage,t.deadline_answer,t.deadline_sample,t.style_profile,t.style_profile_fr,t.style_profile_en,wine_mcp_private.clean_opportunity_requirements(t.requirements) as requirements,wine_mcp_private.clean_opportunity_requirements(t.requirements_fr) as requirements_fr,wine_mcp_private.clean_opportunity_requirements(t.requirements_en) as requirements_en,t.created_at,
     case when t.deadline_answer is null then 'unconfirmed' when t.deadline_answer<(now() at time zone 'Europe/Paris')::date then 'expired' else 'open' end as deadline_state,
     case when a.id is not null then jsonb_build_object('name',a.name,'company',a.company,'email',a.email,'phone',a.phone,'address',a.address) end as agent,
     exists(select 1 from public.opportunity_archives ar where ar.user_id=uid and ar.opportunity_type='tender' and ar.opportunity_id=t.id) as archived,
     'https://wine-exporters.com/opportunites?weType=tender&weId='||t.id::text as url
    from public.tender_requests t left join public.tender_agents a on a.id=t.agent_id
    where t.status='published' and (wanted_id is null or t.id=wanted_id)
    and (coalesce((args->>'include_expired')::boolean,false) or t.deadline_answer is null or t.deadline_answer>=(now() at time zone 'Europe/Paris')::date)
    and (coalesce((args->>'include_archived')::boolean,false) or not exists(select 1 from public.opportunity_archives ar where ar.user_id=uid and ar.opportunity_type='tender' and ar.opportunity_id=t.id))
    and (market_filter is null or position(lower(market_filter) in lower(t.market))>0)
    and (q is null or position(lower(q) in lower(concat_ws(' ',t.reference,t.category,t.category_fr,t.category_en,t.designation_origin,t.designation_origin_fr,t.designation_origin_en,t.style_profile,t.style_profile_fr,t.style_profile_en,wine_mcp_private.clean_opportunity_requirements(t.requirements),wine_mcp_private.clean_opportunity_requirements(t.requirements_fr),wine_mcp_private.clean_opportunity_requirements(t.requirements_en),t.price,t.vintage)))>0)
    order by t.deadline_answer asc nulls last,t.reference,t.id limit n offset off
   ) x;
  end if;
  return jsonb_build_object('records',payload,'credits_used',0,'next_offset',case when jsonb_array_length(payload)=n then off+n end,'published_only',true,'note','Published WineExporters records; verify deadline and conditions before responding.');
 end if;
 raise exception 'unsupported discovery operation';
end $function$;

CREATE OR REPLACE FUNCTION wine_mcp_private.resource(op text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 g wine_mcp_private.grants; cfg wine_mcp_private.settings; c wine_mcp_private.clients;
 uid uuid; result jsonb; payload jsonb; args jsonb:=coalesce(p->'arguments','{}');
 balance integer; reset_date date; cost integer:=0; requested integer;
 rid uuid; receipt wine_mcp_private.receipts; wanted_scope text;
begin
 select * into cfg from wine_mcp_private.settings where singleton and enabled;
 if not found or p->>'resource' is distinct from cfg.resource then raise exception 'invalid token'; end if;
 -- Shared grant lock linearizes revocation vs operations. Separate grants still share credit-row locks.
 select g0.* into g from wine_mcp_private.tokens t0 join wine_mcp_private.grants g0 on g0.id=t0.grant_id
 where t0.token_hash=p->>'token_hash' and t0.expires_at>clock_timestamp() and g0.revoked_at is null for update of g0;
 if not found then raise exception 'invalid token'; end if;
 select * into c from wine_mcp_private.clients where id=g.client_id and enabled;
 if c.id is null or g.resource<>cfg.resource or not(g.scopes<@c.scopes)
  or not wine_mcp_private.actor(g.user_id,g.session_id) or not wine_mcp_private.eligible(g.user_id)
  or not wine_mcp_private.test_scopes_allowed(g.user_id,g.scopes)
 then raise exception 'invalid token'; end if;
 uid:=g.user_id;
 if op='introspect' then
  select jsonb_build_object('user_id',uid,'email',u.email,'stripe_customer_id',pr.stripe_customer_id,'scopes',g.scopes)
  into result from auth.users u join public.profiles pr on pr.user_id=u.id where u.id=uid;
  if result is null then raise exception 'account unavailable'; end if;
  return result;
 end if;
 wanted_scope:=case when op in ('get_account_credits','get_my_domain_profile') then 'wineexporters:account'
  when op in ('get_market_overview','search_importers','get_importer_details','unlock_importer_contacts','list_opportunities','list_tenders') then 'wineexporters:importers'
  when op in ('list_my_prospects','get_prospect_history') then 'wineexporters:crm:read'
  when op in ('set_follow_up','update_prospect_status','add_my_prospect','record_contact_activity') then 'wineexporters:crm:write' else null end;
 if wanted_scope is null or not(wanted_scope=any(g.scopes)) then raise exception 'insufficient scope'; end if;
 if op in ('get_my_domain_profile','list_my_prospects','get_prospect_history','set_follow_up','update_prospect_status','add_my_prospect','record_contact_activity') then
  return wine_mcp_private.crm(uid,op,args);
 end if;
 return wine_mcp_private.discovery(uid,op,args);
end;
$function$;
revoke all on function wine_mcp_private.safe_profile_text(text),wine_mcp_private.safe_profile_array(text[]),wine_mcp_private.browse_quota(uuid,integer),wine_mcp_private.contact_payload(uuid),wine_mcp_private.clean_opportunity_requirements(text),wine_mcp_private.discovery(uuid,text,jsonb),wine_mcp_private.resource(text,jsonb) from public,anon,authenticated;
