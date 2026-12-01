REVOKE ALL ON TABLE public.opportunity_email_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.opportunity_email_drafts TO authenticated;
GRANT UPDATE (email_subject, email_body) ON TABLE public.opportunity_email_drafts TO authenticated;
GRANT ALL ON TABLE public.opportunity_email_drafts TO service_role;
DROP POLICY IF EXISTS "Create own opportunity email drafts" ON public.opportunity_email_drafts;
