-- Extend the existing incident inbox. Never send directly from this job.
CREATE OR REPLACE FUNCTION public.we_check_service_health()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  item record;
  active_keys text[] := '{}';
  cutoff timestamptz := (date_trunc('day',now() AT TIME ZONE 'UTC') + interval '08:00') AT TIME ZONE 'UTC';
  first_run constant timestamptz := '2026-12-25 08:00:00+00';
BEGIN
  IF now()<cutoff+interval '15 minutes' THEN cutoff:=cutoff-interval '1 day'; END IF;
  FOR item IN
    WITH issues AS (
      SELECT 'preview:'||r.id k, 'Analyse gratuite' category,
        'Analyse de marché interrompue' title,
        'Vérifier la demande dans les analyses de marché avant de la reprendre.' msg,
        CASE WHEN r.status='failed' THEN 'provider_or_processing_error' ELSE 'over_15_minutes' END detail
      FROM public.prospect_market_searches r
      WHERE r.status='failed' OR (r.status IN ('new','processing') AND coalesce(r.processed_at,r.created_at)<now()-interval '15 minutes')
      UNION ALL
      SELECT 'search:'||s.id,'Recherche sur mesure',
        coalesce(nullif(btrim(p.domain_name),''),'Domaine')||' — recherche interrompue',
        'Vérifier la recherche sur '||s.target_market||' et les résultats plus récents avant toute reprise.',
        CASE WHEN s.error_message IS NULL THEN 'over_15_minutes' ELSE 'processing_error' END
      FROM public.sourcing_requests s LEFT JOIN public.profiles p USING(user_id)
      WHERE s.status IN ('pending','in_progress') AND s.archived_at IS NULL
        AND greatest(s.created_at,s.processing_started_at,s.updated_at)>='2026-12-24 12:38:00+00'
        AND (s.error_message IS NOT NULL OR coalesce(s.processing_started_at,s.created_at)<now()-interval '15 minutes')
        AND coalesce(s.error_message,'') NOT ILIKE 'Crédit%'
        AND NOT EXISTS (SELECT 1 FROM public.sourcing_requests newer
          WHERE newer.user_id=s.user_id AND newer.status='validated' AND newer.created_at>s.created_at
            AND lower(btrim(newer.target_market))=lower(btrim(s.target_market))
            AND newer.states_filter IS NOT DISTINCT FROM s.states_filter
            AND (newer.result_file_url IS NOT NULL OR jsonb_array_length(newer.result_json->'shortlist')>0))
      UNION ALL
      SELECT 'forms:'||i.campaign_id,'Qualification des acheteurs','Réponse acheteur sans qualification',
        'Vérifier les réponses au formulaire et la disponibilité du service IA avant de recalculer la note.',
        'unscored='||count(*)
      FROM public.campaign_interested_contacts i WHERE i.origin='form' AND i.created_at>='2026-12-24'
        AND (i.score IS NULL OR nullif(btrim(i.description),'') IS NULL OR (i.score=7 AND i.description LIKE '%a rempli le formulaire d''intérêt de la campagne%'))
      GROUP BY i.campaign_id
      UNION ALL
      SELECT 'reminders','Rappels CRM','Rappels CRM à vérifier',
        count(*)||' rappels échus sans confirmation. Vérifier les envois chez Resend avant toute reprise.',
        'missing_or_uncertain='||count(*)
      FROM public.leads l JOIN public.campaigns c ON c.id=l.campaign_id
      LEFT JOIN public.lead_reminder_notifications n ON n.lead_id=l.id
      WHERE cutoff>=first_run AND l.archived_at IS NULL AND l.remind_at<=cutoff
        AND public.crm_access_level(c.user_id) NOT IN ('readonly','none')
        AND (n.lead_id IS NULL OR n.state IS DISTINCT FROM 'sent' OR n.notified_at IS NULL
          OR n.remind_at IS DISTINCT FROM l.remind_at OR n.remind_note IS DISTINCT FROM l.remind_note)
      HAVING count(*)>0
    ) SELECT * FROM issues
  LOOP
    active_keys:=array_append(active_keys,'we_health:'||item.k);
    PERFORM public.record_system_incident('we_health:'||item.k,'we_health',item.category,'blocking',item.title,item.msg,item.detail,NULL,NULL,NULL);
  END LOOP;
  UPDATE public.system_incidents SET status='resolved',resolved_at=now(),updated_at=now(),
    resolved_alert_state=CASE WHEN alert_state='sent' THEN 'pending' ELSE 'none' END,
    alert_state=CASE WHEN alert_state IN ('pending','failed') THEN 'none' ELSE alert_state END
  WHERE source='we_health' AND status='open' AND NOT (dedupe_key=ANY(active_keys));
  RETURN cardinality(active_keys);
END $$;
REVOKE ALL ON FUNCTION public.we_check_service_health() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('we-service-health','9,19,29,39,49,59 * * * *','select public.we_check_service_health()');
