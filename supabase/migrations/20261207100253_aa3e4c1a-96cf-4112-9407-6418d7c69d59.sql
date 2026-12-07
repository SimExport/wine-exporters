CREATE TABLE public.lead_reminder_notifications (
  lead_id uuid PRIMARY KEY REFERENCES public.leads(id) ON DELETE CASCADE,
  claim_id uuid NOT NULL DEFAULT gen_random_uuid(),
  remind_at timestamptz NOT NULL,
  remind_note text,
  state text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed','sent','uncertain')),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz
);
CREATE UNIQUE INDEX lead_reminder_notifications_claim_id_idx ON public.lead_reminder_notifications (claim_id);

REVOKE ALL ON TABLE public.lead_reminder_notifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.lead_reminder_notifications TO service_role;
ALTER TABLE public.lead_reminder_notifications ENABLE ROW LEVEL SECURITY;
-- No policy on purpose: server-only table (service_role bypasses RLS).

COMMENT ON TABLE public.lead_reminder_notifications IS
  'Email notification marker for CRM reminders (leads.remind_at/remind_note). One row per lead, identified by the reminder snapshot. leads.remind_at/remind_note are never cleared by the email job.';

-- Any change of the reminder date or note (any write path) drops the marker,
-- so a rescheduled reminder is notified again and a deleted one leaves no trace.
CREATE OR REPLACE FUNCTION public.lead_reminder_reset_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.lead_reminder_notifications WHERE lead_id = NEW.id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.lead_reminder_reset_notification() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER leads_reminder_reset_notification
AFTER UPDATE OF remind_at, remind_note ON public.leads
FOR EACH ROW
WHEN (OLD.remind_at IS DISTINCT FROM NEW.remind_at OR OLD.remind_note IS DISTINCT FROM NEW.remind_note)
EXECUTE FUNCTION public.lead_reminder_reset_notification();

-- Atomic claim of due reminders that have no marker for their current date + note.
-- A concurrent caller gets no row for a reminder already claimed.
CREATE OR REPLACE FUNCTION public.claim_due_lead_reminders()
RETURNS TABLE (
  out_claim_id uuid, out_lead_id uuid, out_user_id uuid,
  out_first_name text, out_last_name text, out_company_name text,
  out_campaign_name text, out_remind_at timestamptz, out_remind_note text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH due AS (
    SELECT l.id, l.remind_at, l.remind_note, l.first_name, l.last_name, l.company_name,
           c.name AS campaign_name, c.user_id
    FROM public.leads l
    JOIN public.campaigns c ON c.id = l.campaign_id
    WHERE l.remind_at IS NOT NULL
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
$$;
REVOKE ALL ON FUNCTION public.claim_due_lead_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_lead_reminders() TO service_role;