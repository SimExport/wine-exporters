-- P2 foundation. Neither entitlement is activated until the isolated end-to-end checks pass.
CREATE TABLE billing_private.phase2_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 annual_flexible boolean NOT NULL DEFAULT false,
 persistent_importer_unlocks boolean NOT NULL DEFAULT false
);
INSERT INTO billing_private.phase2_settings DEFAULT VALUES;
CREATE TABLE billing_private.annual_allowances (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id),
 subscription_id text NOT NULL,
 period_end timestamptz NOT NULL,
 campaign_remaining integer NOT NULL DEFAULT 12 CHECK(campaign_remaining BETWEEN 0 AND 12),
 search_remaining integer NOT NULL DEFAULT 12 CHECK(search_remaining BETWEEN 0 AND 12)
);
CREATE TABLE billing_private.importer_unlocks (
 user_id uuid NOT NULL REFERENCES auth.users(id),
 buyer_contact_id uuid NOT NULL REFERENCES public.buyer_contacts(id) ON DELETE CASCADE,
 source text NOT NULL CHECK(source IN ('export','mcp','legacy_mcp','included')),
 unlocked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,buyer_contact_id)
);
ALTER TABLE billing_private.phase2_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_private.annual_allowances ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_private.importer_unlocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON billing_private.phase2_settings,billing_private.annual_allowances,billing_private.importer_unlocks FROM PUBLIC,anon,authenticated;
ALTER TABLE public.credit_movements ADD COLUMN annual_units integer NOT NULL DEFAULT 0 CHECK(annual_units>=0);
ALTER TABLE public.credit_movements ADD COLUMN annual_period_end timestamptz;

-- Copy historical MCP unlocks only when the legacy relation is available. Preserve oldest grant.
DO $$ BEGIN
 IF to_regclass('wine_mcp_private.contact_unlocks') IS NOT NULL THEN
  EXECUTE 'INSERT INTO billing_private.importer_unlocks(user_id,buyer_contact_id,source,unlocked_at)
  SELECT u.user_id,u.buyer_contact_id,''legacy_mcp'',min(u.unlocked_at)
  FROM wine_mcp_private.contact_unlocks u JOIN public.buyer_contacts b ON b.id=u.buyer_contact_id
  JOIN auth.users a ON a.id=u.user_id GROUP BY u.user_id,u.buyer_contact_id ON CONFLICT DO NOTHING';
 END IF;
END $$;

CREATE FUNCTION billing_private.refresh_annual(uid uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.credit_subscription_state; p billing_private.annual_allowances;
BEGIN
 IF NOT (SELECT annual_flexible FROM billing_private.phase2_settings WHERE singleton) THEN RETURN; END IF;
 PERFORM 1 FROM public.user_credits WHERE user_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'balance missing'; END IF;
 SELECT * INTO a FROM public.credit_subscription_state WHERE user_id=uid;
 IF a.billing_interval IS DISTINCT FROM 'year' OR a.status IS DISTINCT FROM 'active' OR a.period_end<=now() THEN RETURN; END IF;
 SELECT * INTO p FROM billing_private.annual_allowances WHERE user_id=uid FOR UPDATE;
 IF p.user_id IS NULL THEN
  INSERT INTO billing_private.annual_allowances(user_id,subscription_id,period_end) VALUES(uid,a.subscription_id,a.period_end);
 ELSIF p.period_end<=now() AND a.period_end>p.period_end THEN
  UPDATE billing_private.annual_allowances SET subscription_id=a.subscription_id,period_end=a.period_end,
   campaign_remaining=12,search_remaining=12 WHERE user_id=uid;
 END IF;
 -- A replacement or extension within an existing annual period cannot grant another twelve credits.
END $$;

CREATE FUNCTION billing_private.active_annual(uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM billing_private.phase2_settings s JOIN public.credit_subscription_state a ON true
 WHERE s.singleton AND s.annual_flexible AND a.user_id=uid AND a.billing_interval='year')
$$;
CREATE FUNCTION billing_private.annual_balance(uid uuid, category text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE category WHEN 'campaign' THEN p.campaign_remaining WHEN 'search' THEN p.search_remaining ELSE 0 END
 FROM billing_private.annual_allowances p JOIN public.credit_subscription_state a ON a.user_id=p.user_id
 WHERE p.user_id=uid AND a.billing_interval='year' AND a.status='active' AND a.period_end>now()
 AND p.period_end>now()),0)
$$;
CREATE OR REPLACE FUNCTION billing_private.balance(uid uuid,category text) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE included integer; purchased integer;
BEGIN
 IF category IN ('campaign','search') AND billing_private.active_annual(uid) THEN
  included:=billing_private.annual_balance(uid,category);
 ELSE
  SELECT CASE category WHEN 'campaign' THEN campaign_credits WHEN 'search' THEN search_credits WHEN 'export' THEN export_credits END
  INTO included FROM public.user_credits WHERE user_id=uid;
 END IF;
 SELECT coalesce(sum(remaining),0)::integer INTO purchased FROM public.credit_purchases
 WHERE user_id=uid AND kind=category AND expires_at>now() AND billing_private.purchased_allowed(uid);
 RETURN coalesce(included,0)+purchased;
END $$;

CREATE OR REPLACE FUNCTION billing_private.debit(uid uuid,category text,units integer,operation_id text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE included integer; used integer; needed integer; take integer; lot record; allocations jsonb:='[]';
 cycle date; annual_end timestamptz; annual_mode boolean;
BEGIN
 IF category NOT IN ('campaign','search','export') OR units IS NULL OR units<=0 OR units>1000 OR operation_id IS NULL THEN RAISE EXCEPTION 'invalid debit'; END IF;
 IF uid IS NULL OR public.is_exportvins_trial_user(uid) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM billing_private.refresh_month(uid);
 PERFORM billing_private.refresh_annual(uid);
 IF EXISTS(SELECT 1 FROM public.credit_movements WHERE user_id=uid AND kind=category AND operation=operation_id AND NOT refunded) THEN
  RETURN billing_private.balance(uid,category);
 END IF;
 IF billing_private.balance(uid,category)<units THEN RETURN -1; END IF;
 annual_mode:=category IN ('campaign','search') AND billing_private.active_annual(uid);
 SELECT next_reset_date INTO cycle FROM public.user_credits WHERE user_id=uid;
 IF annual_mode THEN
  included:=billing_private.annual_balance(uid,category);
  SELECT period_end INTO annual_end FROM billing_private.annual_allowances WHERE user_id=uid;
 ELSE
  SELECT CASE category WHEN 'campaign' THEN campaign_credits WHEN 'search' THEN search_credits ELSE export_credits END
  INTO included FROM public.user_credits WHERE user_id=uid;
 END IF;
 used:=least(coalesce(included,0),units); needed:=units-used;
 IF annual_mode THEN
  UPDATE billing_private.annual_allowances SET
   campaign_remaining=campaign_remaining-CASE WHEN category='campaign' THEN used ELSE 0 END,
   search_remaining=search_remaining-CASE WHEN category='search' THEN used ELSE 0 END WHERE user_id=uid;
 ELSE
  UPDATE public.user_credits SET campaign_credits=campaign_credits-CASE WHEN category='campaign' THEN used ELSE 0 END,
   search_credits=search_credits-CASE WHEN category='search' THEN used ELSE 0 END,
   export_credits=export_credits-CASE WHEN category='export' THEN used ELSE 0 END,updated_at=now() WHERE user_id=uid;
 END IF;
 IF needed>0 THEN
  FOR lot IN SELECT * FROM public.credit_purchases WHERE user_id=uid AND kind=category AND remaining>0 AND expires_at>now()
   ORDER BY expires_at,id FOR UPDATE LOOP
   take:=least(needed,lot.remaining);
   UPDATE public.credit_purchases SET remaining=remaining-take WHERE id=lot.id;
   allocations:=allocations||jsonb_build_array(jsonb_build_object('id',lot.id,'units',take));
   needed:=needed-take; EXIT WHEN needed=0;
  END LOOP;
  IF needed<>0 THEN RAISE EXCEPTION 'credit allocation changed'; END IF;
 END IF;
 INSERT INTO public.credit_movements(user_id,kind,operation,monthly_units,lots,cycle_end,annual_units,annual_period_end)
 VALUES(uid,category,operation_id,CASE WHEN annual_mode THEN 0 ELSE used END,allocations,cycle,
 CASE WHEN annual_mode THEN used ELSE 0 END,annual_end);
 RETURN billing_private.balance(uid,category);
END $$;

-- Existing claim refund logic already restores monthly and purchased sources. Restore annual units
-- exactly once as part of the same transaction, only within the original paid period.
CREATE FUNCTION billing_private.restore_annual_on_refund() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.refunded AND NOT OLD.refunded AND OLD.annual_units>0 AND OLD.kind='search' THEN
  UPDATE billing_private.annual_allowances SET search_remaining=least(12,search_remaining+OLD.annual_units)
  WHERE user_id=OLD.user_id AND period_end=OLD.annual_period_end AND period_end>now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER credit_movement_annual_refund AFTER UPDATE OF refunded ON public.credit_movements
 FOR EACH ROW EXECUTE FUNCTION billing_private.restore_annual_on_refund();

-- Preserve the existing wallet contract and add explicit annual balances without counting monthly twice.
CREATE OR REPLACE FUNCTION public.credit_wallet() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); c public.user_credits; bought jsonb; annual_mode boolean; p billing_private.annual_allowances;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthenticated' USING ERRCODE='42501'; END IF;
 PERFORM billing_private.refresh_month(uid); PERFORM billing_private.refresh_annual(uid);
 SELECT * INTO c FROM public.user_credits WHERE user_id=uid;
 annual_mode:=billing_private.active_annual(uid);
 SELECT * INTO p FROM billing_private.annual_allowances WHERE user_id=uid;
 SELECT coalesce(jsonb_object_agg(kind,n),'{}') INTO bought FROM (
  SELECT kind,sum(remaining) n FROM public.credit_purchases WHERE user_id=uid AND expires_at>now()
  AND billing_private.purchased_allowed(uid) GROUP BY kind) b;
 RETURN jsonb_build_object('campaign_credits',billing_private.balance(uid,'campaign'),'search_credits',billing_private.balance(uid,'search'),
  'export_credits',billing_private.balance(uid,'export'),'next_reset_date',c.next_reset_date,
  'monthly',jsonb_build_object('campaign',CASE WHEN annual_mode THEN 0 ELSE c.campaign_credits END,
  'search',CASE WHEN annual_mode THEN 0 ELSE c.search_credits END,'export',c.export_credits),
  'annual',CASE WHEN annual_mode THEN jsonb_build_object('campaign',billing_private.annual_balance(uid,'campaign'),'search',billing_private.annual_balance(uid,'search'),'period_end',p.period_end) ELSE NULL END,
  'purchased',bought);
END $$;

-- Registry writer for verified IDs. Caller must be a trusted server path, not browser-supplied grants.
-- Paid export/MCP adapters are not connected in this foundation; sales remain refused.
CREATE FUNCTION billing_private.grant_importer_unlocks(uid uuid,ids uuid[],grant_source text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE inserted integer;
BEGIN
 IF uid IS NULL OR ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 500
 OR array_position(ids,NULL) IS NOT NULL OR grant_source IS NULL OR grant_source NOT IN ('export','mcp','included') THEN
  RAISE EXCEPTION 'invalid unlock grant';
 END IF;
 PERFORM 1 FROM public.user_credits WHERE user_id=uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'balance missing'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ids) i(id) WHERE NOT EXISTS(SELECT 1 FROM public.buyer_contacts b WHERE b.id=i.id)) THEN
  RAISE EXCEPTION 'unknown importer';
 END IF;
 INSERT INTO billing_private.importer_unlocks(user_id,buyer_contact_id,source)
 SELECT uid,i.id,grant_source FROM (SELECT DISTINCT unnest(ids) id) i ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 RETURN inserted;
END $$;

-- Single transactional debit + persistent grant for trusted adapters. Never expose a free-grant RPC to users.
CREATE FUNCTION billing_private.charge_importer_unlocks(uid uuid,ids uuid[],grant_source text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE missing uuid[]; cost integer; remaining integer;
BEGIN
 IF NOT (SELECT persistent_importer_unlocks FROM billing_private.phase2_settings WHERE singleton) THEN RAISE EXCEPTION 'phase_two_disabled'; END IF;
 IF uid IS NULL OR ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 500 OR array_position(ids,NULL) IS NOT NULL
 OR grant_source IS NULL OR grant_source NOT IN ('export','mcp') THEN RAISE EXCEPTION 'invalid unlock'; END IF;
 IF public.is_exportvins_trial_user(uid) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM billing_private.refresh_month(uid);
 IF NOT billing_private.purchased_allowed(uid) THEN RAISE EXCEPTION 'active_subscription_required'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ids) i(id) WHERE NOT EXISTS(SELECT 1 FROM public.buyer_contacts b WHERE b.id=i.id)) THEN RAISE EXCEPTION 'unknown importer'; END IF;
 SELECT coalesce(array_agg(DISTINCT i.id),'{}') INTO missing FROM unnest(ids) i(id)
 WHERE NOT EXISTS(SELECT 1 FROM billing_private.importer_unlocks u WHERE u.user_id=uid AND u.buyer_contact_id=i.id);
 cost:=cardinality(missing);
 IF cost>0 THEN
  remaining:=billing_private.debit(uid,'export',cost,'importer-unlock:'||gen_random_uuid()::text);
  IF remaining<0 THEN RAISE EXCEPTION 'insufficient credits'; END IF;
  PERFORM billing_private.grant_importer_unlocks(uid,missing,grant_source);
 ELSE remaining:=billing_private.balance(uid,'export'); END IF;
 RETURN jsonb_build_object('credits_used',cost,'credits_remaining',remaining,'new_ids',missing);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA billing_private FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.annual_checkout_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT annual_flexible FROM billing_private.phase2_settings WHERE singleton),false);
$$;
REVOKE ALL ON FUNCTION public.annual_checkout_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.annual_checkout_ready() TO service_role;

-- Annual invoicing does not move the monthly contact allowance to next year.
DO $guard$
DECLARE body text; prev text := $prev$IF st IN ('active','trialing','past_due','unpaid') AND _s->>'current_period_end' IS NOT NULL THEN
    UPDATE user_credits SET next_reset_date = ((_s->>'current_period_end')::timestamptz AT TIME ZONE 'Europe/Paris')::date
     WHERE user_id = _user_id;$prev$;
BEGIN
 SELECT pg_get_functiondef('public.billing_sync(uuid,jsonb)'::regprocedure) INTO body;
 IF position(prev in body)=0 THEN RAISE EXCEPTION 'Review billing_sync before changing the renewal date'; END IF;
 EXECUTE replace(body,prev,$new$IF _s->>'billing_interval' = 'year' THEN
    UPDATE user_credits SET next_reset_date=(current_date+interval '1 month')::date
    WHERE user_id=_user_id AND (next_reset_date IS NULL OR next_reset_date > current_date + interval '1 month');
  ELSIF st IN ('active','trialing','past_due','unpaid') AND _s->>'current_period_end' IS NOT NULL THEN
    UPDATE user_credits SET next_reset_date = ((_s->>'current_period_end')::timestamptz AT TIME ZONE 'Europe/Paris')::date
     WHERE user_id = _user_id;$new$);
END $guard$;
