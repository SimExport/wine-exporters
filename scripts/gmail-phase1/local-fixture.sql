-- Synthetic local contract fixture. This is NOT a production schema or migration.
-- The launcher must check the loopback target and explicitly set this GUC first.
do $$ begin
 if current_setting('wineexporters.gmail_fixture', true) is distinct from 'local-only' then
  raise exception 'Refusing fixture outside the explicitly selected local test session';
 end if;
end $$;
create table public.user_roles(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),role text not null);
create table public.profiles(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) unique,domain_name text,location text,contact_name text,description text,priority_markets text[],onboarding_completed boolean default true,onboarding_dismissed_at timestamptz,subscription_plan text default 'none',campaigns_remaining integer default 0,sourcing_requests_remaining integer default 0,cuvees text[] default '{}',created_at timestamptz default now());
create table public.user_settings(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) unique,display_name text,ui_language text default 'fr',reply_to_default text,notify_on_approved boolean default false,notify_on_sending boolean default false,notify_on_results boolean default false,notify_on_reply boolean default false,notify_on_high_bounce boolean default false,daily_digest_enabled boolean default false);
create table public.campaigns(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),name text not null,status text default 'manual',target_markets text[] default '{}',managed_by_bo boolean default false,created_at timestamptz default now(),updated_at timestamptz default now());
create table public.pipeline_stages(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),name text,position integer,color text);
create table public.buyer_contacts(id uuid primary key default gen_random_uuid(),company_name text,country text,email text,website_url text,description text);
create table public.leads(id uuid primary key default gen_random_uuid(),campaign_id uuid references public.campaigns(id),buyer_contact_id uuid references public.buyer_contacts(id),buyer_id text not null,market text not null,company_name text,email text,country text,source text default 'manual',source_ref uuid,created_by uuid references auth.users(id),stage_id uuid references public.pipeline_stages(id),created_at timestamptz default now(),updated_at timestamptz default now(),last_activity_at timestamptz default now(),remind_at timestamptz,remind_note text,archived_at timestamptz,first_name text,last_name text,phone text,website_url text,address_line1 text,address_line2 text,postal_code text,city text,prospect_status text default 'new',status text default 'new',owner_notes text,estimated_amount numeric,lost_reason text,message_snippet text,source_score integer,source_relevance text,importer_description text,relevance_reason text,samples_sent_at date,order_won boolean,order_amount numeric,order_details text,next_action text,next_action_at date,mission_name text);
create table public.weekly_importer_recommendations(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),buyer_contact_id uuid references public.buyer_contacts(id),status text default 'ready',contacted_at timestamptz,publish_at timestamptz default now(),week_start date default current_date,reason text,email_subject text,email_body text,opportunity_id uuid);
create table public.prospect_notes(id uuid primary key default gen_random_uuid(),lead_id uuid not null references public.leads(id),user_id uuid not null references auth.users(id),body text not null,created_at timestamptz default now());
create table public.wines(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),name text,is_active boolean default true,created_at timestamptz default now());
create table public.sample_items(id uuid primary key default gen_random_uuid(),lead_id uuid references public.leads(id),wine_id uuid references public.wines(id),quantity integer,comment text,created_at timestamptz default now());
create table public.documents(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),title text not null,category text not null,file_url text not null,file_name text not null,file_size integer not null,language text default 'FR',created_at timestamptz default now());
create function public.has_paid_access(_user_id uuid) returns boolean language sql stable security invoker as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role='paid') $$;
create function public.crm_access_level(_user_id uuid) returns text language sql stable security invoker as $$ select case when public.has_paid_access(_user_id) then 'full' else 'none' end $$;
create function public.is_exportvins_trial_user(_user_id uuid) returns boolean language sql stable security invoker as $$ select false $$;
create function public.activate_exportvins_trial() returns jsonb language sql security invoker as $$ select null::jsonb $$;
create function public.get_importer_profile(_buyer_contact_id uuid) returns jsonb language plpgsql stable security invoker as $$ begin
 if not public.has_paid_access(auth.uid()) then raise exception 'Forbidden'; end if;
 return (select jsonb_build_object('enrichment',null,'people','[]'::jsonb,'emails','[]'::jsonb,'evidence','[]'::jsonb) from public.buyer_contacts where id=_buyer_contact_id);
end $$;
do $$ declare t text; begin
 foreach t in array array['profiles','user_settings','user_roles','campaigns','pipeline_stages','weekly_importer_recommendations','prospect_notes','wines','documents'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy own_select on public.%I for select to authenticated using(user_id=auth.uid())',t);
 end loop;
end $$;
alter table public.leads enable row level security;
create policy own_leads on public.leads for all to authenticated using(exists(select 1 from public.campaigns where id=leads.campaign_id and user_id=auth.uid())) with check(exists(select 1 from public.campaigns where id=leads.campaign_id and user_id=auth.uid()));
alter table public.buyer_contacts enable row level security;
create policy paid_buyers on public.buyer_contacts for select to authenticated using(public.has_paid_access(auth.uid()));
drop policy own_select on public.weekly_importer_recommendations;
create policy published_weekly on public.weekly_importer_recommendations for select to authenticated using(user_id=auth.uid() and public.has_paid_access(auth.uid()) and publish_at<=now());
alter table public.sample_items enable row level security;
create policy own_samples on public.sample_items for select to authenticated using(exists(select 1 from public.leads where id=sample_items.lead_id));
create policy settings_edit on public.user_settings for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy settings_insert on public.user_settings for insert to authenticated with check(user_id=auth.uid());
grant usage on schema public to anon,authenticated,service_role;
grant select on all tables in schema public to authenticated;
grant update,insert on public.user_settings to authenticated;
grant all on all tables in schema public to service_role;
insert into storage.buckets(id,name,public) values('documents','documents',false);
create policy own_documents_storage on storage.objects for select to authenticated using(bucket_id='documents' and (storage.foldername(name))[1]=auth.uid()::text);
