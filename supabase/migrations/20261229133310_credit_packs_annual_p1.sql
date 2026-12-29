-- P1: campaign/search top-ups and annual billing. No annual quota pool, no live configuration.
CREATE SCHEMA IF NOT EXISTS billing_private;
REVOKE ALL ON SCHEMA billing_private FROM PUBLIC, anon, authenticated;
CREATE TABLE public.billing_eligibility (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id), founding boolean NOT NULL DEFAULT false
);
CREATE TABLE public.credit_subscription_state (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id), customer_id text NOT NULL UNIQUE,
 subscription_id text NOT NULL UNIQUE, billing_interval text NOT NULL CHECK (billing_interval IN ('month','year')),
 amount integer NOT NULL, status text NOT NULL, period_end timestamptz NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.credit_orders (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id), customer_id text NOT NULL,
 session_id text UNIQUE, payment_id text UNIQUE, price_id text NOT NULL, sku text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('campaign','search','export')), units integer NOT NULL CHECK (units>0),
 amount integer NOT NULL CHECK (amount>0), state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','refunded')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.credit_purchases (
 id uuid PRIMARY KEY REFERENCES public.credit_orders(id), user_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL CHECK (kind IN ('campaign','search','export')), units integer NOT NULL CHECK (units>0),
 remaining integer NOT NULL CHECK (remaining>=0 AND remaining<=units), expires_at timestamptz NOT NULL,
 refunded_amount integer NOT NULL DEFAULT 0 CHECK (refunded_amount>=0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_purchases_balance ON public.credit_purchases(user_id,kind,expires_at) WHERE remaining>0;
CREATE TABLE public.credit_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL, operation text NOT NULL, monthly_units integer NOT NULL, lots jsonb NOT NULL DEFAULT '[]',
 cycle_end date, refunded boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,kind,operation)
);
CREATE TABLE billing_private.sourcing_claims (
 request_id uuid PRIMARY KEY REFERENCES public.sourcing_requests(id), token uuid NOT NULL,
 status text NOT NULL CHECK (status IN ('processing','completed','failed')), user_id uuid NOT NULL
);
ALTER TABLE billing_private.sourcing_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON billing_private.sourcing_claims FROM PUBLIC, anon, authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['billing_eligibility','credit_subscription_state','credit_orders','credit_purchases','credit_movements'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated',t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
  EXECUTE format('CREATE POLICY owner_read ON public.%I FOR SELECT TO authenticated USING (user_id=(select auth.uid()))',t);
 END LOOP;
END $$;

-- All balance writers lock user_credits first. Purchased credits never enter the monthly columns.
CREATE FUNCTION billing_private.refresh_month(uid uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.user_credits; a public.credit_subscription_state; next_date date;
BEGIN
 SELECT * INTO c FROM public.user_credits WHERE user_id=uid FOR UPDATE;
 IF c.user_id IS NULL THEN RAISE EXCEPTION 'balance missing'; END IF;
 SELECT * INTO a FROM public.credit_subscription_state WHERE user_id=uid;
 IF a.user_id IS NOT NULL AND a.status='active' AND a.period_end>now() AND c.next_reset_date<=current_date THEN
  next_date:=c.next_reset_date;
  WHILE next_date<=current_date LOOP next_date:=(next_date+interval '1 month')::date; END LOOP;
  UPDATE public.user_credits SET campaign_credits=1,search_credits=1,export_credits=500,
   next_reset_date=next_date,updated_at=now() WHERE user_id=uid;
 ELSIF a.user_id IS NULL AND (c.next_reset_date IS NULL OR c.next_reset_date<=current_date) THEN
  -- Preserve the legacy export-only reset for manually provisioned accounts.
  UPDATE public.user_credits SET export_credits=500,next_reset_date=(current_date+interval '1 month')::date,
   updated_at=now() WHERE user_id=uid;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.ensure_export_credits_reset() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN IF auth.uid() IS NOT NULL THEN PERFORM billing_private.refresh_month(auth.uid()); END IF; END $$;

CREATE FUNCTION billing_private.purchased_allowed(uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.credit_subscription_state WHERE user_id=uid AND status='active' AND period_end>now());
$$;
CREATE FUNCTION billing_private.balance(uid uuid, category text) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE monthly integer; purchased integer;
BEGIN
 SELECT CASE category WHEN 'campaign' THEN campaign_credits WHEN 'search' THEN search_credits WHEN 'export' THEN export_credits END
 INTO monthly FROM public.user_credits WHERE user_id=uid;
 SELECT coalesce(sum(remaining),0)::integer INTO purchased FROM public.credit_purchases
 WHERE user_id=uid AND kind=category AND expires_at>now() AND billing_private.purchased_allowed(uid);
 RETURN coalesce(monthly,0)+purchased;
END $$;
CREATE FUNCTION billing_private.debit(uid uuid, category text, units integer, operation_id text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE monthly integer; used integer; needed integer; take integer; lot record; allocations jsonb:='[]'; cycle date;
BEGIN
 IF category NOT IN ('campaign','search','export') OR units IS NULL OR units<=0 OR units>1000 OR operation_id IS NULL THEN RAISE EXCEPTION 'invalid debit'; END IF;
 IF uid IS NULL OR public.is_exportvins_trial_user(uid) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM billing_private.refresh_month(uid);
 IF EXISTS(SELECT 1 FROM public.credit_movements WHERE user_id=uid AND kind=category AND operation=operation_id AND NOT refunded) THEN
  RETURN billing_private.balance(uid,category);
 END IF;
 IF billing_private.balance(uid,category)<units THEN RETURN -1; END IF;
 SELECT CASE category WHEN 'campaign' THEN campaign_credits WHEN 'search' THEN search_credits ELSE export_credits END,next_reset_date
 INTO monthly,cycle FROM public.user_credits WHERE user_id=uid;
 used:=least(monthly,units); needed:=units-used;
 UPDATE public.user_credits SET campaign_credits=campaign_credits-CASE WHEN category='campaign' THEN used ELSE 0 END,
  search_credits=search_credits-CASE WHEN category='search' THEN used ELSE 0 END,
  export_credits=export_credits-CASE WHEN category='export' THEN used ELSE 0 END,updated_at=now() WHERE user_id=uid;
 IF needed>0 THEN
  FOR lot IN SELECT * FROM public.credit_purchases WHERE user_id=uid AND kind=category AND remaining>0 AND expires_at>now()
   ORDER BY expires_at,id FOR UPDATE LOOP
   take:=least(needed,lot.remaining);
   UPDATE public.credit_purchases SET remaining=remaining-take WHERE id=lot.id;
   allocations:=allocations||jsonb_build_array(jsonb_build_object('id',lot.id,'units',take));
   needed:=needed-take; EXIT WHEN needed=0;
  END LOOP;
 END IF;
 INSERT INTO public.credit_movements(user_id,kind,operation,monthly_units,lots,cycle_end)
 VALUES(uid,category,operation_id,used,allocations,cycle);
 RETURN billing_private.balance(uid,category);
END $$;
CREATE FUNCTION public.credit_wallet() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); c public.user_credits; bought jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthenticated' USING ERRCODE='42501'; END IF;
 PERFORM billing_private.refresh_month(uid);
 SELECT * INTO c FROM public.user_credits WHERE user_id=uid;
 SELECT coalesce(jsonb_object_agg(kind,n),'{}') INTO bought FROM (
  SELECT kind,sum(remaining) n FROM public.credit_purchases WHERE user_id=uid AND expires_at>now()
  AND billing_private.purchased_allowed(uid) GROUP BY kind) b;
 RETURN jsonb_build_object('campaign_credits',billing_private.balance(uid,'campaign'),'search_credits',billing_private.balance(uid,'search'),
  'export_credits',billing_private.balance(uid,'export'),'next_reset_date',c.next_reset_date,
  'monthly',jsonb_build_object('campaign',c.campaign_credits,'search',c.search_credits,'export',c.export_credits),'purchased',bought);
END $$;
CREATE OR REPLACE FUNCTION public.consume_campaign_credit() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT billing_private.debit(auth.uid(),'campaign',1,gen_random_uuid()::text); $$;
CREATE OR REPLACE FUNCTION public.consume_search_credit() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT billing_private.debit(auth.uid(),'search',1,gen_random_uuid()::text); $$;
-- The existing export API remains monthly-only until phase 2 shared importer unlocks.

CREATE FUNCTION public.fulfill_credit_order(_order uuid,_session text,_payment text,_paid_at timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.credit_orders;
BEGIN
 SELECT * INTO o FROM public.credit_orders WHERE id=_order;
 IF o.id IS NULL THEN RAISE EXCEPTION 'order missing'; END IF;
 PERFORM 1 FROM public.user_credits WHERE user_id=o.user_id FOR UPDATE;
 SELECT * INTO o FROM public.credit_orders WHERE id=_order FOR UPDATE;
 IF o.session_id IS DISTINCT FROM _session OR (o.payment_id IS NOT NULL AND o.payment_id<>_payment) THEN RAISE EXCEPTION 'order mismatch'; END IF;
 IF o.state<>'pending' THEN RETURN; END IF;
 UPDATE public.credit_orders SET state='paid',payment_id=_payment WHERE id=_order;
 INSERT INTO public.credit_purchases(id,user_id,kind,units,remaining,expires_at)
 VALUES(o.id,o.user_id,o.kind,o.units,o.units,_paid_at+interval '12 months');
END $$;
CREATE FUNCTION public.refund_credit_purchase(_payment text,_refunded integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.credit_orders; p public.credit_purchases; revoked integer;
BEGIN
 SELECT * INTO o FROM public.credit_orders WHERE payment_id=_payment;
 IF o.id IS NULL THEN RETURN; END IF;
 PERFORM 1 FROM public.user_credits WHERE user_id=o.user_id FOR UPDATE;
 SELECT * INTO p FROM public.credit_purchases WHERE id=o.id FOR UPDATE;
 IF _refunded<=p.refunded_amount THEN RETURN; END IF;
 -- A partial refund revokes the rounded-up proportional allocation, never creates negative balances.
 revoked:=ceil(o.units*least(_refunded,o.amount)::numeric/o.amount)-ceil(o.units*p.refunded_amount::numeric/o.amount);
 UPDATE public.credit_purchases SET remaining=greatest(0,remaining-revoked),refunded_amount=least(_refunded,o.amount) WHERE id=o.id;
 UPDATE public.credit_orders SET state='refunded' WHERE id=o.id;
END $$;

CREATE FUNCTION public.sync_billing_account(_user uuid,_customer text,_subscription text,_interval text,_amount integer,_status text,_end timestamptz,_observed_at timestamptz DEFAULT now()) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.user_credits WHERE user_id=_user FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.credit_subscription_state WHERE user_id=_user AND updated_at>_observed_at) THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_user AND stripe_customer_id=_customer) THEN RAISE EXCEPTION 'customer mismatch'; END IF;
 INSERT INTO public.credit_subscription_state(user_id,customer_id,subscription_id,billing_interval,amount,status,period_end)
 VALUES(_user,_customer,_subscription,_interval,_amount,_status,_end)
 ON CONFLICT(user_id) DO UPDATE SET subscription_id=_subscription,billing_interval=_interval,amount=_amount,
 status=_status,period_end=_end,updated_at=_observed_at;
 PERFORM billing_private.refresh_month(_user);
END $$;

CREATE FUNCTION public.claim_sourcing_credit(_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.sourcing_requests; c billing_private.sourcing_claims; claim uuid:=gen_random_uuid();
BEGIN
 SELECT * INTO r FROM public.sourcing_requests WHERE id=_id FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'request missing'; END IF;
 SELECT * INTO c FROM billing_private.sourcing_claims WHERE request_id=_id;
 -- No automatic reclamation of an ambiguous in-flight AI attempt.
 IF c.status IN ('processing','completed') THEN RAISE EXCEPTION 'request already claimed'; END IF;
 IF r.status IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'request already claimed'; END IF;
 IF billing_private.debit(r.user_id,'search',1,'sourcing:'||claim::text)<0 THEN RAISE EXCEPTION 'no_credits'; END IF;
 INSERT INTO billing_private.sourcing_claims(request_id,token,status,user_id) VALUES(_id,claim,'processing',r.user_id)
 ON CONFLICT(request_id) DO UPDATE SET token=claim,status='processing';
 UPDATE public.sourcing_requests SET status='in_progress',processing_started_at=now(),error_message=NULL WHERE id=_id;
 RETURN claim;
END $$;
CREATE FUNCTION public.finish_sourcing_credit(_id uuid,_token uuid,_success boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c billing_private.sourcing_claims; m public.credit_movements; lot jsonb;
BEGIN
 PERFORM 1 FROM public.sourcing_requests WHERE id=_id FOR UPDATE;
 SELECT * INTO c FROM billing_private.sourcing_claims WHERE request_id=_id FOR UPDATE;
 IF c.token IS DISTINCT FROM _token OR c.status<>'processing' THEN RAISE EXCEPTION 'claim mismatch'; END IF;
 PERFORM 1 FROM public.user_credits WHERE user_id=c.user_id FOR UPDATE;
 IF NOT _success THEN
  SELECT * INTO m FROM public.credit_movements WHERE user_id=c.user_id AND kind='search' AND operation='sourcing:'||_token::text FOR UPDATE;
  IF NOT m.refunded THEN
   -- Never restore a previous month's included allowance into a new month.
   UPDATE public.user_credits SET search_credits=search_credits+m.monthly_units WHERE user_id=c.user_id AND next_reset_date=m.cycle_end;
   FOR lot IN SELECT * FROM jsonb_array_elements(m.lots) LOOP
    UPDATE public.credit_purchases SET remaining=least(units,remaining+(lot->>'units')::int)
    WHERE id=(lot->>'id')::uuid AND expires_at>now() AND refunded_amount=0;
   END LOOP;
   UPDATE public.credit_movements SET refunded=true WHERE id=m.id;
  END IF;
 END IF;
 IF NOT _success THEN
   UPDATE public.sourcing_requests SET status='pending',processing_started_at=NULL,error_message='Processing failed' WHERE id=_id AND status='in_progress';
 END IF;
 UPDATE billing_private.sourcing_claims SET status=CASE WHEN _success THEN 'completed' ELSE 'failed' END WHERE request_id=_id;
END $$;

-- Replace only the debit block: keep the complete campaign validation/guard contract.
CREATE OR REPLACE FUNCTION public.submit_campaign(_id uuid)
 RETURNS campaigns LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c public.campaigns; uid uuid := auth.uid(); is_admin boolean; has_html boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM public.campaigns WHERE id = _id FOR UPDATE;
  IF c.id IS NULL OR c.user_id <> uid THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
  IF c.status <> 'draft' THEN RAISE EXCEPTION 'Campaign is not a draft' USING ERRCODE='P0001'; END IF;
  has_html := length(trim(coalesce(c.message_html,''))) > 0;
  -- New path: anyone with editor access (admin, entitlement or general rollout) must submit a prepared email.
  IF public.has_campaign_editor_access(uid) AND NOT has_html THEN
    RAISE EXCEPTION 'Email must be prepared before submission' USING ERRCODE='P0001';
  END IF;
  IF has_html THEN
    IF coalesce((c.email_content->>'version')::int, 0) <> 2
       OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(c.email_content->'blocks','[]'::jsonb)) b
                      WHERE b->>'type' IN ('text','heading') AND length(trim(regexp_replace(coalesce(b->>'html',''),'<[^>]*>','','g'))) > 0) THEN
      RAISE EXCEPTION 'Email content is invalid' USING ERRCODE='P0001';
    END IF;
    IF NOT public.campaign_html_is_valid(c.message_html, c.id) THEN
      RAISE EXCEPTION 'Email is missing required Brevo tags or interest link' USING ERRCODE='P0001';
    END IF;
    IF position('{{ contact.COMPANY_NAME }}' in coalesce(c.subject_selected,'')) = 0 THEN
      RAISE EXCEPTION 'Subject must contain {{ contact.COMPANY_NAME }}' USING ERRCODE='P0001';
    END IF;
  END IF;
  is_admin := public.has_role(uid, 'admin');
  PERFORM set_config('app.campaign_rpc', 'on', true);
  IF c.credit_consumed_at IS NULL AND NOT is_admin THEN
    IF public.is_exportvins_trial_user(uid) THEN RAISE EXCEPTION 'No campaign credit' USING ERRCODE='P0002'; END IF;
    IF billing_private.debit(uid,'campaign',1,'campaign:'||_id::text)<0 THEN RAISE EXCEPTION 'No campaign credit' USING ERRCODE='P0002'; END IF;
    UPDATE public.campaigns SET credit_consumed_at = now() WHERE id = _id;
  END IF;
  UPDATE public.campaigns SET status = 'pending_validation', validation_requested_at = now()
   WHERE id = _id RETURNING * INTO c;
  PERFORM set_config('app.campaign_rpc', 'off', true);
  RETURN c;
END; $function$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA billing_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.credit_wallet() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.credit_wallet() TO authenticated;
REVOKE ALL ON FUNCTION public.fulfill_credit_order(uuid,text,text,timestamptz), public.refund_credit_purchase(text,integer),
 public.sync_billing_account(uuid,text,text,text,integer,text,timestamptz,timestamptz), public.claim_sourcing_credit(uuid), public.finish_sourcing_credit(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_credit_order(uuid,text,text,timestamptz), public.refund_credit_purchase(text,integer),
 public.sync_billing_account(uuid,text,text,text,integer,text,timestamptz,timestamptz), public.claim_sourcing_credit(uuid), public.finish_sourcing_credit(uuid,uuid,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.consume_campaign_credit(),public.consume_search_credit(),public.ensure_export_credits_reset() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.consume_campaign_credit(),public.consume_search_credit(),public.ensure_export_credits_reset() TO authenticated;
CREATE FUNCTION public.complete_sourcing_credit(_id uuid,_token uuid,_result jsonb,_summary text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.finish_sourcing_credit(_id,_token,true);
 UPDATE public.sourcing_requests SET status='validated',result_json=_result,result_summary=_summary,
 processing_completed_at=now(),validated_at=now() WHERE id=_id;
END $$;
REVOKE ALL ON FUNCTION public.complete_sourcing_credit(uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_sourcing_credit(uuid,uuid,jsonb,text) TO service_role;
-- A browser-owned profile must never become a writable Stripe identity or entitlement.
CREATE FUNCTION billing_private.guard_profile_billing() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user IN ('anon','authenticated') AND NOT public.has_role(auth.uid(),'admin') THEN
  IF TG_OP='INSERT' THEN
   IF to_jsonb(NEW)->>'stripe_customer_id' IS NOT NULL OR coalesce(to_jsonb(NEW)->>'subscription_plan','none')<>'none' THEN
    RAISE EXCEPTION 'billing fields are server managed' USING ERRCODE='42501';
   END IF;
  ELSIF to_jsonb(NEW)->'stripe_customer_id' IS DISTINCT FROM to_jsonb(OLD)->'stripe_customer_id'
   OR to_jsonb(NEW)->'subscription_plan' IS DISTINCT FROM to_jsonb(OLD)->'subscription_plan' THEN
   RAISE EXCEPTION 'billing fields are server managed' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION billing_private.guard_profile_billing() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wallet_profiles_billing_guard BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION billing_private.guard_profile_billing();
-- One subscription Checkout identity per account across tabs and transport retries.
CREATE TABLE billing_private.subscription_checkouts (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id), id uuid NOT NULL, expires_at timestamptz NOT NULL
);
ALTER TABLE billing_private.subscription_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON billing_private.subscription_checkouts FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.claim_subscription_checkout(_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE claim uuid;
BEGIN
 PERFORM 1 FROM public.user_credits WHERE user_id=_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'balance missing'; END IF;
 SELECT id INTO claim FROM billing_private.subscription_checkouts WHERE user_id=_user AND expires_at>now();
 IF claim IS NOT NULL THEN RETURN claim; END IF;
 claim:=gen_random_uuid();
 INSERT INTO billing_private.subscription_checkouts(user_id,id,expires_at) VALUES(_user,claim,now()+interval '24 hours')
 ON CONFLICT(user_id) DO UPDATE SET id=claim,expires_at=now()+interval '24 hours';
 RETURN claim;
END $$;
REVOKE ALL ON FUNCTION public.claim_subscription_checkout(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_subscription_checkout(uuid) TO service_role;
-- The deployed isolated MCP predates the repository migrations. Route only its
-- exact known renewal block through the same monthly wallet reset. Never rewrite
-- its discovery, token, scope, contact payload or extraction deduplication logic.
DO $patch$
DECLARE body text; old_block text := $old$
  select export_credits,next_reset_date into balance,reset_date from public.user_credits where user_id=uid for update;
  if not found or balance is null then raise exception 'balance unavailable'; end if;
  if reset_date is null or current_date>=reset_date then
   balance:=500; reset_date:=(current_date+interval '1 month')::date;
   update public.user_credits set export_credits=balance,next_reset_date=reset_date,updated_at=now() where user_id=uid;
  end if;
$old$;
BEGIN
 IF to_regprocedure('wine_mcp_private.discovery(uuid,text,jsonb)') IS NULL THEN RETURN; END IF;
 SELECT pg_get_functiondef(to_regprocedure('wine_mcp_private.discovery(uuid,text,jsonb)')) INTO body;
 IF position(old_block in body)=0 THEN RAISE EXCEPTION 'MCP renewal definition changed; review migration before applying'; END IF;
 EXECUTE replace(body,old_block,$new$
  perform billing_private.refresh_month(uid);
  select export_credits,next_reset_date into balance,reset_date from public.user_credits where user_id=uid for update;
  if not found or balance is null then raise exception 'balance unavailable'; end if;
$new$);
END $patch$;
