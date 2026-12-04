-- Weekly preparation, time-based publication and independent delivery.
-- No backfill sends. The dispatcher only creates notifications for prepared current-week jobs.
ALTER TABLE public.weekly_importer_recommendations ADD COLUMN publish_at timestamptz
 GENERATED ALWAYS AS ((week_start::timestamp + interval '8 hours 30 minutes') AT TIME ZONE 'Europe/Paris') STORED;
ALTER POLICY weekly_importer_owner_select ON public.weekly_importer_recommendations
 USING ((select auth.uid())=user_id AND public.has_paid_access((select auth.uid()))
 AND NOT public.is_exportvins_trial_user((select auth.uid())) AND publish_at<=now());

CREATE TABLE public.weekly_workflow_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('importer_generate','opportunity_match','importer_notify','opportunity_notify')),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 week_start date NOT NULL CHECK(extract(isodow from week_start)=1),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','done','retry','needs_review')),
 attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_token uuid, lease_until timestamptz, result jsonb, last_error text, duration_ms integer,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(kind,user_id,week_start)
);
ALTER TABLE public.weekly_workflow_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_workflow_jobs FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.weekly_workflow_jobs TO service_role;
GRANT SELECT ON public.weekly_workflow_jobs TO authenticated;
CREATE POLICY weekly_jobs_admin_read ON public.weekly_workflow_jobs FOR SELECT TO authenticated
 USING(public.has_role((select auth.uid()),'admin'));
CREATE INDEX weekly_jobs_pending ON public.weekly_workflow_jobs(kind,status,next_attempt_at);

-- Shared slots also cover authenticated on-demand importer generation.
CREATE FUNCTION public.claim_weekly_work(_kind text DEFAULT NULL,_user uuid DEFAULT NULL,_week date DEFAULT NULL)
RETURNS SETOF public.weekly_workflow_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
END $$;

CREATE FUNCTION public.finish_weekly_work(_id uuid,_token uuid,_status text,_result jsonb,_error text,_duration integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF _status NOT IN ('done','retry','needs_review') THEN RAISE EXCEPTION 'Invalid state'; END IF;
 UPDATE public.weekly_workflow_jobs SET status=_status,result=_result,last_error=left(_error,500),
 duration_ms=_duration,lease_token=null,lease_until=null,updated_at=now(),
 next_attempt_at=now()+CASE WHEN kind='importer_generate' AND coalesce((_result->>'count')::int,0)<5
   AND _error IS NULL THEN interval '6 hours' ELSE interval '30 minutes' END
 WHERE id=_id AND lease_token=_token AND status='running' AND lease_until>now();
 RETURN FOUND;
END $$;

-- Freeze the exact email before the first provider call. No automatic retry of ambiguous outcomes.
ALTER TABLE public.weekly_importer_notification_logs
 ADD COLUMN payload jsonb, ADD COLUMN attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN lease_token uuid, ADD COLUMN first_attempt_at timestamptz;
ALTER TABLE public.weekly_opportunity_digest_logs
 ADD COLUMN payload jsonb, ADD COLUMN attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN lease_token uuid, ADD COLUMN first_attempt_at timestamptz;
ALTER TABLE public.weekly_importer_notification_logs DROP CONSTRAINT weekly_importer_notification_logs_status_check;
ALTER TABLE public.weekly_importer_notification_logs ADD CHECK(status IN ('sending','sent','failed','needs_review'));
ALTER TABLE public.weekly_opportunity_digest_logs DROP CONSTRAINT weekly_opportunity_digest_logs_status_check;
ALTER TABLE public.weekly_opportunity_digest_logs ADD CHECK(status IN ('sending','sent','failed','needs_review'));

CREATE FUNCTION public.claim_weekly_email(_kind text,_user uuid,_week date,_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE tbl text; r record; t uuid:=gen_random_uuid(); local_now timestamp:=now() AT TIME ZONE 'Europe/Paris'; due timestamp;
BEGIN
 tbl:=CASE _kind WHEN 'importer_notify' THEN 'weekly_importer_notification_logs'
 WHEN 'opportunity_notify' THEN 'weekly_opportunity_digest_logs' END;
 IF tbl IS NULL THEN RAISE EXCEPTION 'Invalid mail kind'; END IF;
 due:=_week::timestamp+interval '8 hours 30 minutes'+CASE WHEN _kind='opportunity_notify' THEN interval '3 days' ELSE interval '0' END;
 IF _week<>date_trunc('week',local_now)::date OR local_now<due OR local_now>=due+interval '23 hours' THEN RETURN NULL; END IF;
 EXECUTE format('INSERT INTO public.%I(user_id,week_start,status,payload,attempts,lease_token,first_attempt_at)
 VALUES($1,$2,''sending'',$3,1,$4,now()) ON CONFLICT(user_id,week_start) DO NOTHING RETURNING *',tbl)
 INTO r USING _user,_week,_payload,t;
 IF r.id IS NOT NULL THEN RETURN to_jsonb(r); END IF;
 EXECUTE format('SELECT * FROM public.%I WHERE user_id=$1 AND week_start=$2 FOR UPDATE',tbl) INTO r USING _user,_week;
 IF r.status='sent' OR r.status='needs_review' THEN RETURN NULL; END IF;
 IF r.status='sending' THEN
   IF r.updated_at<now()-interval '3 minutes' THEN
     EXECUTE format('UPDATE public.%I SET status=''needs_review'',error_message=''stale_send_reconcile_provider'' WHERE id=$1',tbl) USING r.id;
   END IF;
   RETURN NULL;
 END IF;
 -- Legacy failures have no immutable payload: reconcile, never blindly resend them.
 IF r.payload IS NULL OR r.first_attempt_at IS NULL OR r.first_attempt_at<now()-interval '23 hours' OR r.attempts>=5 THEN RETURN NULL; END IF;
 EXECUTE format('UPDATE public.%I SET status=''sending'',attempts=attempts+1,lease_token=$2,updated_at=now() WHERE id=$1 RETURNING *',tbl)
 INTO r USING r.id,t;
 RETURN to_jsonb(r);
END $$;

CREATE FUNCTION public.finish_weekly_email(_kind text,_id uuid,_token uuid,_status text,_resend_id text,_error text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE tbl text; n integer;
BEGIN
 tbl:=CASE _kind WHEN 'importer_notify' THEN 'weekly_importer_notification_logs' WHEN 'opportunity_notify' THEN 'weekly_opportunity_digest_logs' END;
 IF tbl IS NULL OR _status NOT IN ('sent','failed','needs_review') THEN RAISE EXCEPTION 'Invalid finish'; END IF;
 EXECUTE format('UPDATE public.%I SET status=$3,resend_id=$4,error_message=$5,updated_at=now() WHERE id=$1 AND lease_token=$2 AND status=''sending''',tbl)
 USING _id,_token,_status,_resend_id,left(_error,500);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END $$;

-- Claim/result helpers are never public APIs.
REVOKE ALL ON FUNCTION public.claim_weekly_work(text,uuid,date), public.finish_weekly_work(uuid,uuid,text,jsonb,text,integer),
 public.claim_weekly_email(text,uuid,date,jsonb),public.finish_weekly_email(text,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_weekly_work(text,uuid,date), public.finish_weekly_work(uuid,uuid,text,jsonb,text,integer),
 public.claim_weekly_email(text,uuid,date,jsonb),public.finish_weekly_email(text,uuid,uuid,text,text,text) TO service_role;

-- Restrict and materialize the small recent catalogue before evaluating matching signals.
-- The interactive preview and its matching rules remain unchanged.
CREATE OR REPLACE FUNCTION public.we_opportunity_digest_candidates(p_user_id uuid)
RETURNS TABLE(opportunity_type text,opportunity_id uuid,opportunity_title text,market text,match_category text,priority_score integer,reasons text[],cautions text[],deadline date,published_at timestamptz)
LANGUAGE sql STABLE SET search_path='' SET statement_timeout='20s' AS $digest$
WITH matches AS MATERIALIZED (with catalog as materialized (
 select c.* from we_matching.opportunity_catalog c
 where c.published_at>now()-interval '7 days' and not c.upcoming_announcement
 and (c.opportunity_type='request' or (c.deadline is not null and c.deadline>=(date_trunc('week',now() at time zone 'Europe/Paris')::date+3)+5))
 and not exists(select 1 from public.weekly_opportunity_digest_items i where i.user_id=p_user_id and i.opportunity_type=c.opportunity_type and i.opportunity_id=c.opportunity_id)
 and not exists(select 1 from public.opportunity_archives a where a.user_id=p_user_id and a.opportunity_type=case when c.opportunity_type='request' then 'importer' else 'tender' end and a.opportunity_id=c.opportunity_id)
 and not exists(select 1 from public.leads l where l.created_by=p_user_id and l.source_ref=c.opportunity_id and l.source in ('opportunity_direct','opportunity_tender'))
), e as materialized (
 select p.*,
   we_matching.countries(concat_ws(' ',p.location,p.aoc,
     (select string_agg(w.appellation,' ') from public.wines w where w.user_id=p.user_id and w.is_active))) as estate_origins,
   we_matching.regions(concat_ws(' ',p.location,p.aoc,
     (select string_agg(w.appellation,' ') from public.wines w where w.user_id=p.user_id and w.is_active))) as estate_regions,
   we_matching.colors(
     (select string_agg(w.color,' ') from public.wines w where w.user_id=p.user_id and w.is_active)
   ) as estate_colors,
   exists(select 1 from public.wines w where w.user_id=p.user_id and w.is_active) as has_wines
 from public.profiles p where p.user_id=p_user_id
),
signals as materialized (
 select c.*, e.estate_origins, e.estate_regions, e.estate_colors, e.has_wines,
   (cardinality(c.origin_countries)=0 or c.scope='ouverte' or c.origin_countries && e.estate_origins) as origin_match,
   (cardinality(c.region_codes)=0 or c.region_codes && e.estate_regions) as region_match,
   (cardinality(c.style_colors)=0 or c.style_colors && e.estate_colors) as color_match,
   exists(select 1 from regexp_split_to_table(coalesce(e.priority_markets,''),'[,;]+') m
           where we_matching.market(btrim(m))=we_matching.market(c.market)) as preferred_market,
   exists(select 1 from regexp_split_to_table(coalesce(e.avoid_markets,''),'[,;]+') m
           where we_matching.market(btrim(m))=we_matching.market(c.market)) as avoided_market,
   (c.opportunity_type='tender' and c.scope<>'ouverte' and cardinality(c.origin_countries)>0
      and cardinality(e.estate_origins)>0
      and not (c.origin_countries && e.estate_origins)) as country_contradiction,
   (c.opportunity_type='tender' and c.style_colors <> array[]::text[]
      and e.estate_colors <> array[]::text[]
      and not (c.style_colors && e.estate_colors)) as color_contradiction,
   (c.opportunity_type='tender' and we_matching.norm(c.origin_text) ~ 'hors bordeaux'
      and 'bordeaux'=any(e.estate_regions)) as excluded_bordeaux,
   (c.opportunity_type='request' and we_matching.norm(c.requirements_text) ~
      '(potential interest only|not an immediate buying need|current requirement must be re.confirmed|interest is unconfirmed)') as weak_signal
 from catalog c cross join e
),
labels as (
 select s.*,
  case
   when opportunity_type='tender' and deadline < current_date then 'hors_delai'
   when country_contradiction or color_contradiction or excluded_bordeaux then 'non_compatible'
   when upcoming_announcement then 'a_explorer'
   when opportunity_type='tender' and deadline is null then 'a_explorer'
   when avoided_market then 'a_explorer'
   when weak_signal then 'a_explorer'
   when scope='ouverte' then 'ouverte'
   when scope='a_qualifier' then 'a_explorer'
   when not has_wines then 'a_explorer'
   when not origin_match or not region_match or not color_match then 'a_explorer'
   when cardinality(origin_countries)=0 and cardinality(region_codes)=0 and cardinality(style_colors)=0 then 'a_explorer'
   else 'forte'
  end as category
 from signals s
)
select
 l.opportunity_type,l.opportunity_id,l.title as opportunity_title,l.market,l.scope,l.category as match_category,
 case l.category
   when 'forte' then 80
   when 'ouverte' then 55
   when 'a_explorer' then 25
   when 'non_compatible' then 5
   else 0
 end
 +case when l.preferred_market then 10 else 0 end
 +case when cardinality(l.region_codes)>0 and l.region_match then 8 else 0 end
 +case when cardinality(l.style_colors)>0 and l.color_match then 5 else 0 end
 +case when cardinality(l.origin_countries)>0 and l.origin_match then 5 else 0 end
 -case when l.avoided_market then 10 else 0 end
 as priority_score,
 array_remove(array[
   case when l.scope='ouverte' then 'Demande ouverte a plusieurs types de domaines' end,
   case when cardinality(l.origin_countries)>0 and l.origin_match then 'Origine du domaine compatible' end,
   case when cardinality(l.region_codes)>0 and l.region_match then 'Region ou appellation compatible' end,
   case when cardinality(l.style_colors)>0 and l.color_match then 'Style de vin compatible' end,
   case when l.preferred_market then 'Marche prioritaire du domaine' end,
   case when l.scope='a_qualifier' then 'Criteres acheteur peu detailles' end
 ],null)::text[] as reasons,
 array_remove(array[
   case when l.category='hors_delai' then 'Date limite de candidature depassee' end,
   case when l.upcoming_announcement then 'Annonce de calendrier futur : ouverture non confirmee' end,
   case when l.opportunity_type='tender' and l.deadline is null then 'Date limite de reponse non renseignee' end,
   case when l.country_contradiction then 'Origine obligatoire differente de celle du domaine' end,
   case when l.color_contradiction then 'Couleur du vin incompatible avec l offre actuelle' end,
   case when l.excluded_bordeaux then 'Bordeaux explicitement exclu de cet appel' end,
   case when cardinality(l.origin_countries)>0 and not l.origin_match and l.scope<>'ouverte' then 'Origine demandee a verifier' end,
   case when cardinality(l.region_codes)>0 and not l.region_match then 'Region ou appellation precise a verifier' end,
   case when cardinality(l.style_colors)>0 and not l.color_match then 'Style de vin demande a verifier' end,
   case when not l.has_wines then 'Vins du domaine absents ou incomplets' end,
   case when l.avoided_market then 'Marche indique comme a eviter par le domaine' end,
   case when l.weak_signal then 'Besoin actuel de l acheteur non confirme' end,
   case when l.opportunity_type='tender' then 'Prix, volumes et exigences administratives a confirmer' end
 ],null)::text[] as cautions,
 l.deadline,l.upcoming_announcement,l.published_at,
 null::uuid as matching_wine_id
from labels l
order by priority_score desc, l.published_at desc
limit greatest(1,least(1000,1000)))
SELECT m.opportunity_type,m.opportunity_id,m.opportunity_title,m.market,m.match_category,m.priority_score,m.reasons,m.cautions,m.deadline,m.published_at
FROM matches m WHERE m.match_category IN ('forte','ouverte')
ORDER BY CASE WHEN m.match_category='forte' THEN 0 ELSE 1 END,m.priority_score DESC,m.published_at DESC,m.opportunity_id LIMIT 30;
$digest$;

CREATE FUNCTION public.validate_weekly_digest_items(_user uuid,_items jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(x.item ORDER BY x.ord),'[]'::jsonb)
 FROM jsonb_array_elements(_items) WITH ORDINALITY x(item,ord)
 WHERE EXISTS(SELECT 1 FROM we_matching.opportunity_catalog c
   WHERE c.opportunity_id=(x.item->>'opportunity_id')::uuid AND c.opportunity_type=x.item->>'opportunity_type'
   AND NOT c.upcoming_announcement
   AND c.published_at>now()-interval '7 days'
   AND (c.opportunity_type='request' OR c.deadline>=(now() AT TIME ZONE 'Europe/Paris')::date+5)
   AND (c.deadline IS NOT DISTINCT FROM (x.item->>'deadline')::date))
 AND NOT EXISTS(SELECT 1 FROM public.opportunity_archives a WHERE a.user_id=_user
   AND a.opportunity_id=(x.item->>'opportunity_id')::uuid
   AND a.opportunity_type=CASE WHEN x.item->>'opportunity_type'='request' THEN 'importer' ELSE 'tender' END)
 AND NOT EXISTS(SELECT 1 FROM public.leads l WHERE l.created_by=_user AND l.source_ref=(x.item->>'opportunity_id')::uuid
   AND l.source IN ('opportunity_direct','opportunity_tender'))
 AND NOT EXISTS(SELECT 1 FROM public.weekly_opportunity_digest_items s WHERE s.user_id=_user
   AND s.opportunity_type=x.item->>'opportunity_type' AND s.opportunity_id=(x.item->>'opportunity_id')::uuid)
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_items) WITH ORDINALITY prior(item,ord)
   WHERE prior.ord<x.ord AND prior.item->>'opportunity_type'=x.item->>'opportunity_type'
   AND prior.item->>'opportunity_id'=x.item->>'opportunity_id');
$$;
REVOKE ALL ON FUNCTION public.validate_weekly_digest_items(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.validate_weekly_digest_items(uuid,jsonb) TO service_role;
