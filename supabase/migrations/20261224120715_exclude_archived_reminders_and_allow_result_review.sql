CREATE OR REPLACE FUNCTION public.claim_due_lead_reminders()
 RETURNS TABLE(out_claim_id uuid, out_lead_id uuid, out_user_id uuid, out_first_name text, out_last_name text, out_company_name text, out_campaign_name text, out_remind_at timestamp with time zone, out_remind_note text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH due AS (
    SELECT l.id, l.remind_at, l.remind_note, l.first_name, l.last_name, l.company_name,
           c.name AS campaign_name, c.user_id
    FROM public.leads l
    JOIN public.campaigns c ON c.id = l.campaign_id
    WHERE l.archived_at IS NULL AND l.remind_at IS NOT NULL
      AND l.remind_at <= now()
      AND c.user_id IS NOT NULL
      AND public.crm_access_level(c.user_id) NOT IN ('readonly', 'none')
  ), claimed AS (
    INSERT INTO public.lead_reminder_notifications AS n (lead_id, remind_at, remind_note)
    SELECT d.id, d.remind_at, d.remind_note FROM due d
    ON CONFLICT (lead_id) DO UPDATE
      SET claim_id = gen_random_uuid(), remind_at = EXCLUDED.remind_at, remind_note = EXCLUDED.remind_note,
          state = 'claimed', claimed_at = now(), notified_at = NULL
      WHERE n.remind_at IS DISTINCT FROM EXCLUDED.remind_at
         OR n.remind_note IS DISTINCT FROM EXCLUDED.remind_note
    RETURNING n.claim_id, n.lead_id
  )
  SELECT k.claim_id, k.lead_id, d.user_id, d.first_name::text, d.last_name::text, d.company_name::text,
         d.campaign_name::text, d.remind_at, d.remind_note::text
  FROM claimed k JOIN due d ON d.id = k.lead_id;
$function$
;
ALTER TABLE public.campaign_result_jobs ADD COLUMN IF NOT EXISTS hold_notification boolean NOT NULL DEFAULT false;
