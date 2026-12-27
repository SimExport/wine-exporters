-- Server-managed exceptions for verified subscribers with distinct login and billing emails.
-- No client writes. Never derive links from profile fields, names or OAuth parameters.
create table wine_mcp_private.verified_billing_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 login_email text not null check (login_email = lower(btrim(login_email)) and login_email like '%@%'),
 billing_email text not null unique check (billing_email = lower(btrim(billing_email)) and billing_email like '%@%'),
 stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 verified_at timestamptz not null default now()
);
alter table wine_mcp_private.verified_billing_links enable row level security;
revoke all on wine_mcp_private.verified_billing_links from public, anon, authenticated, service_role;

-- Called only by the two server capabilities after checking the session or access token.
-- Return the Stripe identity exclusively for subscription checks, never for consent or tool data.
create function wine_mcp_private.billing_identity(uid uuid, payload jsonb)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
 link wine_mcp_private.verified_billing_links%rowtype;
 login text := lower(btrim(payload->>'email'));
 customer text := nullif(payload->>'stripe_customer_id','');
begin
 if uid is null or login is null or login='' then raise exception 'account unavailable'; end if;
 select * into link from wine_mcp_private.verified_billing_links where user_id=uid;
 if found then
   if link.login_email <> login or (customer is not null and customer <> link.stripe_customer_id)
     then raise exception 'billing link requires review'; end if;
   return payload || jsonb_build_object('email',link.billing_email,'stripe_customer_id',link.stripe_customer_id);
 end if;
 -- An unlinked identity must not reuse a reserved customer via profile ID or email fallback.
 if exists(select from wine_mcp_private.verified_billing_links l
   where l.stripe_customer_id=customer or l.billing_email=login)
 then raise exception 'billing link unavailable'; end if;
 return payload;
end $$;
revoke all on function wine_mcp_private.billing_identity(uuid,jsonb) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.wineexporters_mcp_broker_capability(_operation text, _request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; uid uuid; sid uuid;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'server credential required' using errcode='42501'; end if;
 if not exists(select 1 from wine_mcp_private.settings where singleton and enabled) then raise exception 'disabled'; end if;
 if _operation='subscription_account' then
  uid:=(_request->>'user_id')::uuid; sid:=(_request->>'session_id')::uuid;
  if not wine_mcp_private.actor(uid,sid) or not wine_mcp_private.eligible(uid) then raise exception 'account unavailable'; end if;
  select jsonb_build_object('email',u.email,'stripe_customer_id',p.stripe_customer_id,'admin_pilot',
   exists(select 1 from wine_mcp_private.test_accounts t join public.user_roles r on r.user_id=t.user_id
    where t.user_id=uid and t.enabled and t.admin_pilot and t.expires_at>clock_timestamp() and r.role='admin'))
  into result from auth.users u join public.profiles p on p.user_id=u.id where u.id=uid;
  if result is null then raise exception 'account unavailable'; end if;
  return wine_mcp_private.billing_identity(uid,result);
 end if;
 return wine_mcp_private.broker(_operation,_request);
end $function$;

CREATE OR REPLACE FUNCTION public.wineexporters_mcp_resource_capability(_operation text, _request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'server credential required' using errcode='42501'; end if;
 if not exists(select 1 from wine_mcp_private.settings where singleton and enabled) then raise exception 'invalid token'; end if;
 result:=wine_mcp_private.resource(_operation,_request);
 if _operation='introspect' then
  return wine_mcp_private.billing_identity((result->>'user_id')::uuid,result)||jsonb_build_object('admin_pilot',
   exists(select 1 from wine_mcp_private.test_accounts t join public.user_roles r on r.user_id=t.user_id
    where t.user_id=(result->>'user_id')::uuid and t.admin_pilot and t.enabled and t.expires_at>clock_timestamp() and r.role='admin'));
 end if;
 return result;
end $function$;

revoke all on function public.wineexporters_mcp_broker_capability(text,jsonb), public.wineexporters_mcp_resource_capability(text,jsonb) from public,anon,authenticated;
grant execute on function public.wineexporters_mcp_broker_capability(text,jsonb), public.wineexporters_mcp_resource_capability(text,jsonb) to service_role;
