-- Preparation and delivery have separate clocks. All calendar decisions are Paris-local.
CREATE FUNCTION public.weekly_workflow_tick(_mode text DEFAULT 'prepare')
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE local_now timestamp:=now() AT TIME ZONE 'Europe/Paris'; mon date; target date; k text; ct integer:=0;
 r record; missing integer;
BEGIN
 mon:=date_trunc('week',local_now)::date;
 IF _mode='prepare' THEN
   IF extract(isodow from local_now) BETWEEN 4 AND 7 THEN
     target:=mon+7;
     INSERT INTO public.weekly_workflow_jobs(kind,user_id,week_start)
     SELECT 'importer_generate',p.user_id,target FROM public.profiles p
     WHERE p.subscription_plan IS NOT NULL AND p.subscription_plan<>'none' AND public.has_paid_access(p.user_id) AND NOT public.is_exportvins_trial_user(p.user_id)
       AND length(btrim(coalesce(p.priority_markets,'')))>0
       AND EXISTS(SELECT 1 FROM public.wines w WHERE w.user_id=p.user_id AND w.is_active)
     ON CONFLICT(kind,user_id,week_start) DO NOTHING;
   END IF;
   IF local_now>=mon::timestamp+interval '2 days 20 hours' AND local_now<mon::timestamp+interval '3 days 8 hours 30 minutes' THEN
     INSERT INTO public.weekly_workflow_jobs(kind,user_id,week_start)
     SELECT 'opportunity_match',p.user_id,mon FROM public.profiles p JOIN auth.users u ON u.id=p.user_id
     WHERE p.subscription_plan IS NOT NULL AND p.subscription_plan<>'none' AND public.has_paid_access(p.user_id) AND NOT public.is_exportvins_trial_user(p.user_id)
       AND u.email IS NOT NULL AND u.email<>''
       AND NOT EXISTS(SELECT 1 FROM public.user_settings s WHERE s.user_id=p.user_id AND s.weekly_opportunity_emails_enabled=false)
     ON CONFLICT(kind,user_id,week_start) DO NOTHING;
     -- One final refresh from 04:00 Thursday, leaving >4 hours for the 10-domain batches.
     UPDATE public.weekly_workflow_jobs SET status='pending',attempts=0,next_attempt_at=now()
     WHERE kind='opportunity_match' AND week_start=mon AND status IN ('done','retry')
       AND local_now>=mon::timestamp+interval '3 days 4 hours'
       AND updated_at<(mon::timestamp+interval '3 days 4 hours') AT TIME ZONE 'Europe/Paris';
   END IF;
 ELSIF _mode='delivery' THEN
   INSERT INTO public.weekly_workflow_jobs(kind,user_id,week_start)
   SELECT CASE j.kind WHEN 'importer_generate' THEN 'importer_notify' ELSE 'opportunity_notify' END,j.user_id,j.week_start
   FROM public.weekly_workflow_jobs j JOIN public.profiles p ON p.user_id=j.user_id WHERE p.subscription_plan IS NOT NULL AND p.subscription_plan<>'none' AND public.has_paid_access(p.user_id) AND NOT public.is_exportvins_trial_user(p.user_id) AND j.week_start=mon AND j.status='done'
   AND ((j.kind='importer_generate' AND coalesce((j.result->>'count')::int,0)>=5
       AND local_now>=mon::timestamp+interval '8 hours 30 minutes' AND local_now<mon::timestamp+interval '31 hours 30 minutes')
    OR (j.kind='opportunity_match' AND coalesce((j.result->>'count')::int,0)>0
       AND local_now>=mon::timestamp+interval '3 days 8 hours 30 minutes' AND local_now<mon::timestamp+interval '4 days 7 hours 30 minutes'))
   ON CONFLICT(kind,user_id,week_start) DO NOTHING;
 ELSE RAISE EXCEPTION 'Invalid tick mode'; END IF;

 IF _mode='prepare' THEN
   -- Sunday readiness report: incomplete selections are actionable, not silently published as complete.
   IF extract(isodow from local_now)=7 AND local_now::time>=time '18:00' THEN
     FOR r IN SELECT p.user_id,p.domain_name,(SELECT count(*) FROM public.weekly_importer_recommendations w WHERE w.user_id=p.user_id AND w.week_start=mon+7) AS ready
       FROM public.profiles p WHERE p.subscription_plan IS NOT NULL AND p.subscription_plan<>'none' AND public.has_paid_access(p.user_id) AND NOT public.is_exportvins_trial_user(p.user_id)
       AND length(btrim(coalesce(p.priority_markets,'')))>0
       AND EXISTS(SELECT 1 FROM public.wines w WHERE w.user_id=p.user_id AND w.is_active)
     LOOP
       IF r.ready<5 THEN
         PERFORM public.record_system_incident('weekly:importers:'||(mon+7)||':'||r.user_id,'weekly_workflows','Sélection hebdomadaire','blocking',
         coalesce(r.domain_name,'Domaine')||' — sélection hebdomadaire incomplète',
         r.ready||' importateurs préparés sur 5 pour le lundi '||(mon+7)||'. Vérifier le profil et les tentatives avant publication.',
         'week_start='||(mon+7),'user',r.user_id,r.domain_name);
       END IF;
     END LOOP;
   END IF;
   FOR r IN SELECT j.*,p.domain_name FROM public.weekly_workflow_jobs j JOIN public.profiles p ON p.user_id=j.user_id
     WHERE j.week_start>=mon AND (j.status='needs_review' OR (j.status IN ('retry','pending') AND j.attempts>=12)
       OR (j.kind='opportunity_match' AND j.week_start=mon AND j.status<>'done' AND local_now>=mon::timestamp+interval '3 days 8 hours 30 minutes'))
   LOOP
     PERFORM public.record_system_incident('weekly:job:'||r.id,'weekly_workflows','Traitement hebdomadaire','blocking',
       coalesce(r.domain_name,'Domaine')||' — traitement hebdomadaire à vérifier',
       'La préparation ou la notification hebdomadaire nécessite une vérification. Aucun envoi de rattrapage massif n’a été lancé.',
       r.kind||' '||coalesce(r.last_error,''),'user',r.user_id,r.domain_name);
   END LOOP;
   -- Resolve readiness incidents only when the actual five saved recommendations exist.
   UPDATE public.system_incidents s SET status='resolved',resolved_at=now(),
     resolved_alert_state=CASE WHEN alert_state='sent' THEN 'pending' ELSE 'none' END,
     alert_state=CASE WHEN alert_state IN ('pending','failed') THEN 'none' ELSE alert_state END
   WHERE s.status='open' AND s.source='weekly_workflows' AND s.dedupe_key LIKE 'weekly:importers:%'
     AND (SELECT count(*) FROM public.weekly_importer_recommendations w WHERE w.user_id=s.resource_id
       AND w.week_start=split_part(s.dedupe_key,':',3)::date)>=5;
 END IF;

 IF EXISTS(SELECT 1 FROM public.weekly_workflow_jobs j WHERE j.status IN ('pending','retry','running')
   AND j.next_attempt_at<=now() AND j.week_start BETWEEN mon AND mon+7
   AND ((_mode='prepare' AND j.kind IN ('importer_generate','opportunity_match')) OR (_mode='delivery' AND j.kind IN ('importer_notify','opportunity_notify')))) THEN
   SELECT decrypted_secret INTO k FROM vault.decrypted_secrets WHERE name='weekly_importers_internal';
   IF k IS NULL THEN RAISE EXCEPTION 'Weekly secret unavailable'; END IF;
   PERFORM net.http_post(url:='https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/weekly-workflows',
     headers:=jsonb_build_object('Content-Type','application/json','x-weekly-importer-secret',k),
     body:=jsonb_build_object('action','batch','mode',_mode),timeout_milliseconds:=240000);
   ct:=1;
 END IF;
 RETURN ct;
END $$;
REVOKE ALL ON FUNCTION public.weekly_workflow_tick(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.weekly_workflow_tick(text) TO service_role;

-- Retire both fan-out entry points, including accidental manual calls of the old dispatchers.
CREATE OR REPLACE FUNCTION public.dispatch_weekly_importer_notifications() RETURNS integer LANGUAGE sql SET search_path='' AS $$ SELECT 0 $$;
CREATE OR REPLACE FUNCTION we_matching.dispatch_weekly_opportunity_digest() RETURNS integer LANGUAGE sql SET search_path='' AS $$ SELECT 0 $$;
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('wineexporters-weekly-importer-notifications','wineexporters-weekly-opportunities');
SELECT cron.schedule('wineexporters-weekly-prepare','*/30 * * * *',$cron$SELECT public.weekly_workflow_tick('prepare');$cron$);
SELECT cron.schedule('wineexporters-weekly-delivery','* * * * *',$cron$SELECT public.weekly_workflow_tick('delivery');$cron$);
