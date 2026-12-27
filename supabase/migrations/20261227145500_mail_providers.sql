create table public.mail_smtp_limits(user_id uuid primary key references auth.users(id) on delete cascade,started timestamptz not null default now(),attempts integer not null default 1);
alter table public.mail_smtp_limits enable row level security;
revoke all on public.mail_smtp_limits from public,anon,authenticated;
grant all on public.mail_smtp_limits to service_role;
create function public.mail_smtp_attempt(_uid uuid) returns boolean language plpgsql set search_path='' as $$
declare n integer;
begin
 insert into public.mail_smtp_limits as t (user_id) values(_uid)
 on conflict (user_id) do update set
 attempts=case when t.started<now()-interval '15 minutes' then 1 else t.attempts+1 end,
 started=case when t.started<now()-interval '15 minutes' then now() else t.started end returning attempts into n;
 return n<=5;
end $$;
create function public.mail_smtp_connect(_uid uuid,_email text,_cipher text) returns boolean language plpgsql set search_path='' as $$
begin
 if not public.has_paid_access(_uid) then raise exception 'access_required'; end if;
 insert into public.gmail_connections as t(user_id,email,token_cipher,connected_at) values(_uid,_email,_cipher,now())
 on conflict(user_id) do update set email=_email,token_cipher=_cipher,connected_at=now(),updated_at=now(),generation=gen_random_uuid(),google_subject=null where t.token_cipher is null;
 if not found then raise exception 'disconnect_first'; end if;
 delete from public.gmail_oauth_states where user_id=_uid;
 return true;
end $$;
revoke all on function public.mail_smtp_attempt(uuid),public.mail_smtp_connect(uuid,text,text) from public,anon,authenticated;
grant execute on function public.mail_smtp_attempt(uuid),public.mail_smtp_connect(uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.gmail_finalize_message(_user_id uuid, _id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m public.gmail_messages; l uuid; c uuid; contact_id uuid; company text; market text;
begin
 select * into strict m from public.gmail_messages where id=_id and user_id=_user_id for update;
 if m.status='sent' then return jsonb_build_object('id',m.id,'status',m.status,'lead_id',m.lead_id,'claimed',false); end if;
 if m.status<>'accepted' or m.provider_id is null then raise exception 'message_not_accepted'; end if;
 -- Serialize CRM deduplication for this estate, without locking other estates.
 perform pg_advisory_xact_lock(hashtextextended(_user_id::text,7341));
 if m.source_kind='lead' then
  select a.id into l from public.leads a join public.campaigns b on b.id=a.campaign_id where a.id=m.source_id and b.user_id=_user_id;
  if l is null then raise exception 'lead_not_owned'; end if;
 else
  select buyer_contact_id into contact_id from public.weekly_importer_recommendations where id=m.source_id and user_id=_user_id;
  if contact_id is null then raise exception 'recommendation_not_owned'; end if;
  select a.id into l from public.leads a join public.campaigns b on b.id=a.campaign_id
   where b.user_id=_user_id and (a.buyer_contact_id=contact_id or lower(trim(a.email))=m.recipient) order by a.created_at limit 1;
  if l is null then
   select id into c from public.campaigns where user_id=_user_id and name='Prospects manuels' and status='manual' order by created_at limit 1;
   if c is null then
    insert into public.campaigns(user_id,name,status,target_markets,managed_by_bo)
     values(_user_id,'Prospects manuels','manual','{}',false) returning id into c;
   end if;
   select company_name,country into company,market from public.buyer_contacts where id=contact_id;
   insert into public.leads(campaign_id,buyer_contact_id,buyer_id,market,company_name,email,country,source,created_by,stage_id)
    values(c,contact_id,m.recipient,coalesce(market,'unknown'),company,m.recipient,market,'manual',_user_id,
     (select id from public.pipeline_stages where user_id=_user_id order by position limit 1)) returning id into l;
  end if;
  update public.weekly_importer_recommendations set status='contacted',contacted_at=now() where id=m.source_id and user_id=_user_id;
 end if;
 update public.leads set last_activity_at=now(),
  remind_at=case when m.reminder then coalesce(remind_at,now()+interval '7 days') else remind_at end,
  remind_note=case when m.reminder and remind_at is null then 'Relance après email / Follow up after email' else remind_note end where id=l;
 insert into public.prospect_notes(lead_id,user_id,body) values(l,_user_id,(case when m.provider_id like 'smtp:%' then 'SMTP' when m.provider_id like 'microsoft:%' then 'Microsoft' else 'Gmail' end)||' — '||m.subject||E'\n'||m.recipient||E'\n\n'||m.body);
 update public.gmail_messages set status='sent',lead_id=l,sent_at=now() where id=m.id;
 return jsonb_build_object('id',m.id,'status','sent','lead_id',l,'claimed',false);
end $function$;