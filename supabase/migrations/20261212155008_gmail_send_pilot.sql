-- Gmail V1: per-user credentials and individual sending, reusing the existing CRM.
create table public.gmail_connections (
 user_id uuid primary key references auth.users(id) on delete cascade,
 generation uuid not null default gen_random_uuid(),
 email text, google_subject text, token_cipher text,
 connected_at timestamptz, updated_at timestamptz not null default now()
);
create table public.gmail_oauth_states (
 state_hash text primary key, user_id uuid not null references auth.users(id) on delete cascade,
 generation uuid not null, binder_hash text not null, flow_cipher text not null,
 expires_at timestamptz not null
);
create table public.gmail_messages (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 request_key uuid not null, fingerprint text not null,
 source_kind text not null check(source_kind in ('lead','weekly')), source_id uuid not null,
 recipient text not null, subject text not null, body text not null, document_ids uuid[] not null,
 reminder boolean not null default false,
 status text not null check(status in ('delivering','simulated','needs_review','accepted','sent')),
 provider_id text, lead_id uuid references public.leads(id) on delete set null,
 created_at timestamptz not null default now(), sent_at timestamptz,
 unique(user_id,request_key)
);
alter table public.gmail_connections enable row level security;
alter table public.gmail_oauth_states enable row level security;
alter table public.gmail_messages enable row level security;
revoke all on public.gmail_connections, public.gmail_oauth_states, public.gmail_messages from public, anon, authenticated;
grant all on public.gmail_connections, public.gmail_oauth_states, public.gmail_messages to service_role;
create index gmail_state_expiry on public.gmail_oauth_states(expires_at);

create function public.gmail_begin_flow(_user_id uuid, _state_hash text, _binder_hash text, _flow_cipher text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare g uuid;
begin
 insert into public.gmail_connections(user_id) values(_user_id)
 on conflict(user_id) do update set generation=gen_random_uuid(),updated_at=now()
 returning generation into g;
 delete from public.gmail_oauth_states where user_id=_user_id or expires_at < now();
 insert into public.gmail_oauth_states values(_state_hash,_user_id,g,_binder_hash,_flow_cipher,now()+interval '10 minutes');
 return g;
end $$;
create function public.gmail_consume_flow(_state_hash text, _binder_hash text)
returns setof public.gmail_oauth_states language sql security invoker set search_path = '' as $$
 delete from public.gmail_oauth_states where state_hash=_state_hash and binder_hash=_binder_hash and expires_at>now() returning *;
$$;
create function public.gmail_disconnect(_user_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare old_cipher text;
begin
 select token_cipher into old_cipher from public.gmail_connections where user_id=_user_id for update;
 update public.gmail_connections set generation=gen_random_uuid(),token_cipher=null,email=null,google_subject=null,connected_at=null,updated_at=now() where user_id=_user_id;
 delete from public.gmail_oauth_states where user_id=_user_id;
 return old_cipher;
end $$;
create function public.gmail_claim_message(_user_id uuid,_generation uuid,_key uuid,_fingerprint text,_source_kind text,_source_id uuid,_recipient text,_subject text,_body text,_documents uuid[],_reminder boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare m public.gmail_messages; inserted_id uuid;
begin
 perform 1 from public.gmail_connections where user_id=_user_id and generation=_generation and token_cipher is not null for share;
 if not found then raise exception 'mailbox_not_connected'; end if;
 -- Existing keys can never be claimed for another attempt, even after errors.
 insert into public.gmail_messages(user_id,request_key,fingerprint,source_kind,source_id,recipient,subject,body,document_ids,reminder,status)
 values(_user_id,_key,_fingerprint,_source_kind,_source_id,_recipient,_subject,_body,_documents,_reminder,'delivering')
 on conflict(user_id,request_key) do nothing returning id into inserted_id;
 select * into strict m from public.gmail_messages where user_id=_user_id and request_key=_key;
 if m.fingerprint<>_fingerprint then raise exception 'idempotency_conflict'; end if;
 return jsonb_build_object('id',m.id,'status',m.status,'claimed',inserted_id is not null,'lead_id',m.lead_id);
end $$;

create function public.gmail_finalize_message(_user_id uuid,_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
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
  remind_note=case when m.reminder and remind_at is null then 'Relance après email Gmail / Follow up after Gmail email' else remind_note end where id=l;
 insert into public.prospect_notes(lead_id,user_id,body) values(l,_user_id,'Gmail — '||m.subject||E'\n'||m.recipient||E'\n\n'||m.body);
 update public.gmail_messages set status='sent',lead_id=l,sent_at=now() where id=m.id;
 return jsonb_build_object('id',m.id,'status','sent','lead_id',l,'claimed',false);
end $$;
revoke all on function public.gmail_begin_flow(uuid,text,text,text),public.gmail_consume_flow(text,text),public.gmail_disconnect(uuid),public.gmail_claim_message(uuid,uuid,uuid,text,text,uuid,text,text,text,uuid[],boolean),public.gmail_finalize_message(uuid,uuid) from public,anon,authenticated;
grant execute on function public.gmail_begin_flow(uuid,text,text,text),public.gmail_consume_flow(text,text),public.gmail_disconnect(uuid),public.gmail_claim_message(uuid,uuid,uuid,text,text,uuid,text,text,text,uuid[],boolean),public.gmail_finalize_message(uuid,uuid) to service_role;
