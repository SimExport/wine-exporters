-- Ownership policy for inserts on opportunity email drafts (rows are still created only by the server claim:
-- the authenticated role has no INSERT privilege on this table).
DROP POLICY IF EXISTS "Create own opportunity email drafts" ON public.opportunity_email_drafts;
CREATE POLICY "Create own opportunity email drafts" ON public.opportunity_email_drafts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));