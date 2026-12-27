-- Stripe is the single source of truth for subscriptions; the browser can only read its own row.
CREATE TABLE public.billing_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL UNIQUE,
  stripe_subscription_id text,
  status text NOT NULL DEFAULT 'unknown',
  price_id text, unit_amount integer, currency text,
  current_period_end timestamptz,
  paid_through timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  unpaid_invoice_id text, unpaid_since timestamptz, unpaid_amount integer, unpaid_invoice_url text,
  access_until date,               -- first Paris day WITHOUT access (pause or agreed free period)
  access_closed_at timestamptz, access_closed_reason text,
  closed_credits jsonb,            -- balance kept when access closes, restored on reopening
  synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.billing_credit_grants (
  invoice_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.billing_reminders (
  invoice_id text NOT NULL,
  step integer NOT NULL CHECK (step BETWEEN 1 AND 3),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','sent')),
  resend_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (invoice_id, step)
);
ALTER TABLE public.billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_credit_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_accounts, public.billing_credit_grants, public.billing_reminders FROM anon, authenticated;
GRANT SELECT ON public.billing_accounts, public.billing_credit_grants, public.billing_reminders TO authenticated;
GRANT ALL ON public.billing_accounts, public.billing_credit_grants, public.billing_reminders TO service_role;
CREATE POLICY billing_accounts_read ON public.billing_accounts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_role((SELECT auth.uid()), 'admin'));
CREATE POLICY billing_credit_grants_admin ON public.billing_credit_grants FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));
CREATE POLICY billing_reminders_admin ON public.billing_reminders FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));

CREATE FUNCTION public.billing_paris_today() RETURNS date LANGUAGE sql STABLE SET search_path = ''
AS $$ SELECT (now() AT TIME ZONE 'Europe/Paris')::date $$;

CREATE FUNCTION public.billing_close_access(_user_id uuid, _reason text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.has_role(_user_id, 'admin') THEN RETURN false; END IF;
  UPDATE billing_accounts SET access_closed_at = now(), access_closed_reason = _reason,
    closed_credits = (SELECT jsonb_build_object('campaign',campaign_credits,'search',search_credits,'export',export_credits)
                      FROM user_credits WHERE user_id = _user_id)
   WHERE user_id = _user_id AND access_closed_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE user_roles SET role = 'free' WHERE user_id = _user_id AND role <> 'admin';
  UPDATE profiles SET subscription_plan = 'none' WHERE user_id = _user_id;
  UPDATE user_credits SET campaign_credits = 0, search_credits = 0, export_credits = 0, updated_at = now()
   WHERE user_id = _user_id;
  RETURN true;
END $$;

CREATE FUNCTION public.billing_open_access(_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE saved jsonb;
BEGIN
  SELECT closed_credits INTO saved FROM billing_accounts WHERE user_id = _user_id FOR UPDATE;
  INSERT INTO user_roles(user_id, role) VALUES (_user_id, 'paid')
    ON CONFLICT (user_id) DO UPDATE SET role = 'paid' WHERE user_roles.role <> 'admin';
  UPDATE profiles SET subscription_plan = 'monthly'
   WHERE user_id = _user_id AND coalesce(subscription_plan,'none') = 'none';
  INSERT INTO user_credits(user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  IF saved IS NOT NULL THEN
    UPDATE user_credits SET campaign_credits = greatest(campaign_credits,(saved->>'campaign')::int),
      search_credits = greatest(search_credits,(saved->>'search')::int),
      export_credits = greatest(export_credits,(saved->>'export')::int), updated_at = now()
     WHERE user_id = _user_id;
  END IF;
  UPDATE billing_accounts SET access_closed_at = NULL, access_closed_reason = NULL, closed_credits = NULL, access_until = NULL
   WHERE user_id = _user_id;
END $$;

-- Applies a fresh Stripe snapshot. Access changes only on real transitions, so admin choices are preserved.
CREATE FUNCTION public.billing_sync(_user_id uuid, _s jsonb) RETURNS public.billing_accounts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o billing_accounts; r billing_accounts; st text := _s->>'status';
BEGIN
  IF st IS NULL OR _s->>'customer' IS NULL THEN RAISE EXCEPTION 'invalid_snapshot'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('billing:'||_user_id::text, 0));
  SELECT * INTO o FROM billing_accounts WHERE user_id = _user_id;
  INSERT INTO billing_accounts AS b (user_id, stripe_customer_id, stripe_subscription_id, status, price_id, unit_amount, currency,
      current_period_end, paid_through, cancel_at_period_end, unpaid_invoice_id, unpaid_since, unpaid_amount, unpaid_invoice_url, synced_at)
  VALUES (_user_id, _s->>'customer', _s->>'subscription', st, _s->>'price_id', (_s->>'unit_amount')::int, _s->>'currency',
      (_s->>'current_period_end')::timestamptz, (_s->>'paid_through')::timestamptz, coalesce((_s->>'cancel_at_period_end')::boolean,false),
      _s->>'unpaid_invoice_id', (_s->>'unpaid_since')::timestamptz, (_s->>'unpaid_amount')::int, _s->>'unpaid_invoice_url', now())
  ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id=excluded.stripe_customer_id, stripe_subscription_id=excluded.stripe_subscription_id,
      status=excluded.status, price_id=excluded.price_id, unit_amount=excluded.unit_amount, currency=excluded.currency,
      current_period_end=excluded.current_period_end, paid_through=coalesce(excluded.paid_through,b.paid_through),
      cancel_at_period_end=excluded.cancel_at_period_end, unpaid_invoice_id=excluded.unpaid_invoice_id, unpaid_since=excluded.unpaid_since,
      unpaid_amount=excluded.unpaid_amount, unpaid_invoice_url=excluded.unpaid_invoice_url, synced_at=now();
  UPDATE profiles SET stripe_customer_id = _s->>'customer'
   WHERE user_id = _user_id AND stripe_customer_id IS DISTINCT FROM _s->>'customer';

  IF st IN ('active','trialing') THEN
    IF o.user_id IS NULL OR o.access_closed_at IS NOT NULL OR o.status NOT IN ('active','trialing','past_due','unpaid') THEN
      PERFORM billing_open_access(_user_id);
    END IF;
  ELSIF st = 'paused' THEN
    UPDATE billing_accounts SET access_until = coalesce((paid_through AT TIME ZONE 'Europe/Paris')::date + 1, billing_paris_today())
     WHERE user_id = _user_id AND access_until IS NULL AND access_closed_at IS NULL;
  ELSIF st = 'canceled' AND o.status IS DISTINCT FROM 'canceled' THEN
    PERFORM billing_close_access(_user_id, 'canceled');
  END IF;
  IF st IN ('active','trialing','past_due','unpaid') AND _s->>'current_period_end' IS NOT NULL THEN
    UPDATE user_credits SET next_reset_date = ((_s->>'current_period_end')::timestamptz AT TIME ZONE 'Europe/Paris')::date
     WHERE user_id = _user_id;
  END IF;
  SELECT * INTO r FROM billing_accounts WHERE user_id = _user_id;
  IF r.status = 'paused' AND r.access_closed_at IS NULL AND r.access_until <= billing_paris_today() THEN
    PERFORM billing_close_access(_user_id, 'paused');
    SELECT * INTO r FROM billing_accounts WHERE user_id = _user_id;
  END IF;
  RETURN r;
END $$;

-- One grant per Stripe invoice. Unpaid renewals are granted too (business rule); closed accounts are not.
CREATE FUNCTION public.billing_grant_credits(_user_id uuid, _invoice_id text, _kind text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _kind NOT IN ('renewal','first') THEN RAISE EXCEPTION 'invalid_kind'; END IF;
  IF NOT EXISTS (SELECT 1 FROM billing_accounts WHERE user_id=_user_id AND access_closed_at IS NULL)
     OR NOT has_premium_access(_user_id) THEN RETURN false; END IF;
  INSERT INTO billing_credit_grants(invoice_id,user_id,kind) VALUES (_invoice_id,_user_id,_kind) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  IF _kind = 'renewal' THEN
    UPDATE user_credits SET campaign_credits=1, search_credits=1, export_credits=500, updated_at=now() WHERE user_id=_user_id;
  ELSE
    UPDATE user_credits SET campaign_credits=greatest(campaign_credits,1), search_credits=greatest(search_credits,1),
      export_credits=greatest(export_credits,500), updated_at=now() WHERE user_id=_user_id;
  END IF;
  RETURN true;
END $$;

-- Date-based refill, now only for accounts with access that Stripe does not bill (transfer, offered, internal).
CREATE FUNCTION public.billing_refill_manual(_only uuid DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE user_credits c SET campaign_credits=1, search_credits=1, export_credits=500, updated_at=now(),
    next_reset_date=(SELECT min((c.next_reset_date + g*interval '1 month')::date) FROM generate_series(1,240) g
                     WHERE (c.next_reset_date + g*interval '1 month')::date > current_date)
  WHERE c.next_reset_date <= current_date AND (_only IS NULL OR c.user_id=_only)
    AND has_premium_access(c.user_id)
    AND NOT EXISTS (SELECT 1 FROM billing_accounts b WHERE b.user_id=c.user_id
      AND (b.status IN ('active','trialing','past_due','unpaid') OR b.access_closed_at IS NOT NULL
        OR b.access_until <= c.next_reset_date + 1));
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.ensure_export_credits_reset() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN IF auth.uid() IS NULL THEN RETURN; END IF; PERFORM billing_refill_manual(auth.uid()); END $$;

CREATE FUNCTION public.billing_daily() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; closed integer := 0;
BEGIN
  FOR r IN SELECT user_id FROM billing_accounts WHERE access_until <= billing_paris_today() AND access_closed_at IS NULL
           AND status NOT IN ('active','trialing') LOOP
    IF billing_close_access(r.user_id,'paused') THEN closed := closed+1; END IF;
  END LOOP;
  RETURN jsonb_build_object('closed',closed,'refilled',billing_refill_manual());
END $$;

-- Producers can no longer change their own plan, Stripe link or legacy counters.
CREATE FUNCTION public.profiles_billing_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'role','')='service_role' OR has_role(auth.uid(),'admin') THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    NEW.subscription_plan:='none'; NEW.stripe_customer_id:=NULL; NEW.campaigns_remaining:=0; NEW.sourcing_requests_remaining:=1;
  ELSE
    NEW.subscription_plan:=OLD.subscription_plan; NEW.stripe_customer_id:=OLD.stripe_customer_id;
    NEW.campaigns_remaining:=OLD.campaigns_remaining; NEW.sourcing_requests_remaining:=OLD.sourcing_requests_remaining;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_billing_guard BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_billing_guard();

REVOKE ALL ON FUNCTION public.billing_paris_today(), public.billing_close_access(uuid,text), public.billing_open_access(uuid),
  public.billing_sync(uuid,jsonb), public.billing_grant_credits(uuid,text,text), public.billing_refill_manual(uuid),
  public.billing_daily(), public.profiles_billing_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_paris_today(), public.billing_close_access(uuid,text), public.billing_sync(uuid,jsonb),
  public.billing_grant_credits(uuid,text,text) TO service_role;
