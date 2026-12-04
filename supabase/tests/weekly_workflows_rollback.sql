BEGIN;
-- Fixtures live only inside this transaction. No HTTP or email call is made.
DO $$
DECLARE u uuid; c uuid; w date:=date_trunc('week',now() AT TIME ZONE 'Europe/Paris')::date;
 j public.weekly_workflow_jobs; claimed public.weekly_workflow_jobs; n integer;
BEGIN
 SELECT p.user_id INTO u FROM public.profiles p WHERE p.subscription_plan IS NOT NULL AND p.subscription_plan<>'none'
 AND NOT public.has_role(p.user_id,'admin') AND NOT public.is_exportvins_trial_user(p.user_id) LIMIT 1;
 IF u IS NULL THEN RAISE EXCEPTION 'Missing paid test subject'; END IF;
 PERFORM set_config('weekly.test_uid',u::text,true);
 SELECT b.id INTO c FROM public.buyer_contacts b WHERE NOT EXISTS(SELECT 1 FROM public.weekly_importer_recommendations r WHERE r.user_id=u AND r.buyer_contact_id=b.id) LIMIT 1;
 INSERT INTO public.weekly_importer_recommendations(user_id,buyer_contact_id,week_start,reason) VALUES(u,c,w+7,'rollback access fixture');
 INSERT INTO public.weekly_workflow_jobs(kind,user_id,week_start,status,lease_token,lease_until)
 SELECT 'importer_generate',p.user_id,w+7,'running',gen_random_uuid(),now()+interval '3 minutes'
 FROM public.profiles p WHERE NOT EXISTS(SELECT 1 FROM public.weekly_workflow_jobs existing WHERE existing.user_id=p.user_id AND existing.week_start=w+7) ORDER BY p.user_id LIMIT 3;
 INSERT INTO public.weekly_workflow_jobs(kind,user_id,week_start)
 SELECT 'importer_generate',p.user_id,w+7 FROM public.profiles p
 WHERE NOT EXISTS(SELECT 1 FROM public.weekly_workflow_jobs existing WHERE existing.user_id=p.user_id AND existing.week_start=w+7)
 ORDER BY p.user_id LIMIT 1;
 SELECT count(*) INTO n FROM public.claim_weekly_work('importer_generate');
 IF n<>0 THEN RAISE EXCEPTION 'Global 3-slot limit bypassed'; END IF;
 SELECT * INTO j FROM public.weekly_workflow_jobs WHERE status='running' LIMIT 1;
 UPDATE public.weekly_workflow_jobs SET lease_until=now()-interval '1 second' WHERE id=j.id;
 SELECT * INTO claimed FROM public.claim_weekly_work('importer_generate');
 IF claimed.id IS NULL THEN RAISE EXCEPTION 'Expired lease not recovered'; END IF;
 IF public.finish_weekly_work(claimed.id,gen_random_uuid(),'done','{}',null,1) THEN RAISE EXCEPTION 'Wrong lease could finish'; END IF;
 IF NOT public.finish_weekly_work(claimed.id,claimed.lease_token,'done','{"count":5}',null,1) THEN RAISE EXCEPTION 'Owner could not finish'; END IF;
 IF public.claim_weekly_email('importer_notify',u,w+7,'{}') IS NOT NULL THEN RAISE EXCEPTION 'Future email claim allowed'; END IF;
 IF has_function_privilege('authenticated','public.claim_weekly_work(text,uuid,date)','EXECUTE')
 OR has_function_privilege('anon','public.claim_weekly_email(text,uuid,date,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public workflow execution grant'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('weekly.test_uid'),true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.weekly_importer_recommendations WHERE week_start>current_date) THEN RAISE EXCEPTION 'RLS exposed future results'; END IF;
 IF EXISTS(SELECT 1 FROM public.weekly_importer_recommendations WHERE user_id<>auth.uid()) THEN RAISE EXCEPTION 'RLS exposed other users'; END IF;
 IF EXISTS(SELECT 1 FROM public.weekly_workflow_jobs) THEN RAISE EXCEPTION 'Non-admin can inspect jobs'; END IF;
END $$;
RESET ROLE;
DO $$ DECLARE col record; BEGIN
 IF has_table_privilege('anon','public.weekly_importer_recommendations','SELECT') THEN RAISE EXCEPTION 'Anonymous read granted'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.weekly_importer_recommendations WHERE user_id=current_setting('weekly.test_uid')::uuid AND week_start>current_date) THEN RAISE EXCEPTION 'Future fixture missing'; END IF;
END $$;
ROLLBACK;
SELECT 'weekly workflow rights, global concurrency, lease recovery and future-email tests passed; all fixtures rolled back' AS result;
