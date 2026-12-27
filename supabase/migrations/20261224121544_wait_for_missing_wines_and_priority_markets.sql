CREATE OR REPLACE FUNCTION public.claim_weekly_work(_kind text DEFAULT NULL::text, _user uuid DEFAULT NULL::uuid, _week date DEFAULT NULL::date)
 RETURNS SETOF weekly_workflow_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE j public.weekly_workflow_jobs; slots integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('weekly_workflow_slots',0));
 UPDATE public.weekly_workflow_jobs SET status='retry',lease_token=null,lease_until=null,
 last_error='worker_lease_expired',updated_at=now()
 WHERE status='running' AND lease_until<now();
 SELECT count(*) INTO slots FROM public.weekly_workflow_jobs WHERE status='running';
 IF slots>=3 THEN RETURN; END IF;
 SELECT * INTO j FROM public.weekly_workflow_jobs q
 WHERE q.status IN ('pending','retry') AND q.next_attempt_at<=now() AND q.attempts<32
 -- Wait for the missing profile data, without burning retries. A profile change
 -- makes the job eligible again on the next tick.
 AND NOT (q.kind='importer_generate' AND q.status='retry' AND (
   (coalesce(q.result->>'message','')='Add your wines to your profile'
    AND NOT EXISTS (SELECT 1 FROM public.wines w WHERE w.user_id=q.user_id AND w.is_active))
   OR (coalesce(q.result->>'message','')='Set your priority markets in the estate profile'
    AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=q.user_id
      AND (nullif(btrim(p.priority_markets),'') IS NOT NULL AND p.updated_at>q.updated_at)))
 ))
 AND (_kind IS NULL OR q.kind=_kind OR (_kind='prepare' AND q.kind IN ('importer_generate','opportunity_match')) OR (_kind='delivery' AND q.kind IN ('importer_notify','opportunity_notify'))) AND (_user IS NULL OR q.user_id=_user)
 AND (_week IS NULL OR q.week_start=_week)
 AND NOT EXISTS(SELECT 1 FROM public.weekly_workflow_jobs r WHERE r.status='running'
   AND r.user_id=q.user_id AND r.kind=q.kind)
 -- Never execute old queued work in another week, nor prepare arbitrary future weeks.
 AND q.week_start BETWEEN date_trunc('week',now() AT TIME ZONE 'Europe/Paris')::date
   AND date_trunc('week',now() AT TIME ZONE 'Europe/Paris')::date+7
 AND (q.kind='importer_generate'
 OR (q.kind='opportunity_match' AND (now() AT TIME ZONE 'Europe/Paris')>=q.week_start::timestamp+interval '2 days 20 hours'
   AND (now() AT TIME ZONE 'Europe/Paris')<q.week_start::timestamp+interval '3 days 8 hours 30 minutes')
 OR (q.kind='importer_notify' AND (now() AT TIME ZONE 'Europe/Paris')>=q.week_start::timestamp+interval '8 hours 30 minutes'
   AND (now() AT TIME ZONE 'Europe/Paris')<q.week_start::timestamp+interval '31 hours 30 minutes')
 OR (q.kind='opportunity_notify' AND (now() AT TIME ZONE 'Europe/Paris')>=q.week_start::timestamp+interval '3 days 8 hours 30 minutes'
   AND (now() AT TIME ZONE 'Europe/Paris')<q.week_start::timestamp+interval '4 days 7 hours 30 minutes'))
 ORDER BY q.next_attempt_at,q.created_at,q.id FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN; END IF;
 RETURN QUERY UPDATE public.weekly_workflow_jobs SET status='running',attempts=attempts+1,
 lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes',updated_at=now()
 WHERE id=j.id RETURNING *;
END $function$
;
