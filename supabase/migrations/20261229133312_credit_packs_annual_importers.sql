-- Shared export and MCP ledger. Profile reads never invoke the debit function.
CREATE FUNCTION public.importer_credit_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT persistent_importer_unlocks FROM billing_private.phase2_settings WHERE singleton),false)
 AND to_regprocedure('wine_mcp_private.discovery(uuid,text,jsonb)') IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.importer_credit_ready() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.importer_credit_ready() TO authenticated,service_role;

CREATE FUNCTION public.charge_importer_export(_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.importer_credit_ready() THEN RAISE EXCEPTION 'export unavailable'; END IF;
 RETURN billing_private.charge_importer_unlocks(auth.uid(),_ids,'export');
END $$;
REVOKE ALL ON FUNCTION public.charge_importer_export(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.charge_importer_export(uuid[]) TO authenticated;

-- Patch only the metering blocks of discovery. Preserve identity, replay and contact availability checks.
DO $patch$
DECLARE body text; prev text; replacement text;
BEGIN
 SELECT pg_get_functiondef('wine_mcp_private.discovery(uuid,text,jsonb)'::regprocedure) INTO body;
 prev:=$a$  if op='get_account_credits' then return jsonb_build_object$a$;
 IF position(prev in body)=0 THEN RAISE EXCEPTION 'Review MCP account credits'; END IF;
 body:=replace(body,prev,$b$  if public.importer_credit_ready() then
   balance:=billing_private.balance(uid,'export');
   if op='get_account_credits' then return jsonb_build_object('export_credits',balance,'next_reset_date',reset_date,
    'credit_rule','One credit per new importer shared with exports. Repeat retrieval, searches and profile views are free.'); end if;
  end if;
$b$||prev);
 prev:=$a$   exists_unlock:=exists(select 1 from wine_mcp_private.contact_unlocks where user_id=uid and buyer_contact_id=b_id and cycle_end=reset_date);$a$;
 IF position(prev in body)=0 THEN RAISE EXCEPTION 'Review MCP grants'; END IF;
 body:=replace(body,prev,$b$   if public.importer_credit_ready() then
    exists_unlock:=exists(select 1 from billing_private.importer_unlocks where user_id=uid and buyer_contact_id=b_id);
   else
$b$||prev||$b$
   end if;$b$);
 prev:=$a$     insert into wine_mcp_private.contact_unlocks(user_id,buyer_contact_id,cycle_end) values(uid,b_id,reset_date);$a$;
 IF position(prev in body)=0 THEN RAISE EXCEPTION 'Review MCP contact insert'; END IF;
 body:=replace(body,prev,$b$     if public.importer_credit_ready() then
      perform billing_private.charge_importer_unlocks(uid,array[b_id],'mcp');
     else
$b$||prev||$b$
     end if;$b$);
 prev:=$a$   update public.user_credits set export_credits=export_credits-cost,updated_at=now() where user_id=uid;$a$;
 IF position(prev in body)=0 THEN RAISE EXCEPTION 'Review MCP debit'; END IF;
 body:=replace(body,prev,$b$   if not public.importer_credit_ready() then
$b$||prev||$b$
   end if;$b$);
 EXECUTE body;
END $patch$;


-- Capture any legacy AI grants between migration and rollout.
CREATE FUNCTION billing_private.mirror_legacy_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO billing_private.importer_unlocks(user_id,buyer_contact_id,source,unlocked_at)
 VALUES(NEW.user_id,NEW.buyer_contact_id,'legacy_mcp',coalesce(NEW.unlocked_at,now()))
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION billing_private.mirror_legacy_contact() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER mirror_legacy_contact AFTER INSERT ON wine_mcp_private.contact_unlocks
FOR EACH ROW EXECUTE FUNCTION billing_private.mirror_legacy_contact();

INSERT INTO billing_private.importer_unlocks(user_id,buyer_contact_id,source,unlocked_at)
SELECT u.user_id,u.buyer_contact_id,'legacy_mcp',min(u.unlocked_at)
FROM wine_mcp_private.contact_unlocks u JOIN public.buyer_contacts b ON b.id=u.buyer_contact_id
JOIN auth.users a ON a.id=u.user_id GROUP BY u.user_id,u.buyer_contact_id ON CONFLICT DO NOTHING;

-- Existing monthly accounts should not wait until their next invoice to use included credits.
INSERT INTO public.credit_subscription_state(user_id,customer_id,subscription_id,billing_interval,amount,status,period_end)
SELECT user_id,stripe_customer_id,stripe_subscription_id,'month',unit_amount,status,current_period_end
FROM public.billing_accounts WHERE status='active' AND current_period_end>now() AND access_closed_at IS NULL
 AND price_id IN ('price_1TI7IsK7E7uiZKC0vIcHojGh','price_1T17dgK7E7uiZKC0kOXpLP7Y','price_1SjHFEK7E7uiZKC06cBOE57l','price_1Sq9gaK7E7uiZKC0BGj4MIjI')
ON CONFLICT (user_id) DO NOTHING;
