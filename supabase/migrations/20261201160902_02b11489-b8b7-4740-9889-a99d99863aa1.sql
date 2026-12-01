-- Opportunities: one persistent AI email draft per user + opportunity type + id (additive, isolated).
CREATE TABLE public.opportunity_email_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  opportunity_type text NOT NULL CHECK (opportunity_type IN ('importer', 'tender')),
  opportunity_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'generating' CHECK (status IN ('generating', 'ready', 'failed')),
  claim_token uuid,
  claimed_at timestamptz,
  locale text CHECK (locale IN ('fr', 'en')),
  email_subject text NOT NULL DEFAULT '' CHECK (char_length(email_subject) <= 300),
  email_body text NOT NULL DEFAULT '' CHECK (char_length(email_body) <= 8000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT opportunity_email_drafts_owner_opportunity_key UNIQUE (user_id, opportunity_type, opportunity_id)
);

-- Browsers read their drafts and edit only the two text columns; rows are created and their
-- generation state is changed only by the server claim, so a client cannot re-trigger AI generation.
GRANT SELECT ON public.opportunity_email_drafts TO authenticated;
GRANT UPDATE (email_subject, email_body) ON public.opportunity_email_drafts TO authenticated;
GRANT ALL ON public.opportunity_email_drafts TO service_role;

ALTER TABLE public.opportunity_email_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read own opportunity email drafts" ON public.opportunity_email_drafts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Create own opportunity email drafts" ON public.opportunity_email_drafts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Edit own ready opportunity email drafts" ON public.opportunity_email_drafts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status = 'ready')
  WITH CHECK (user_id = (SELECT auth.uid()) AND status = 'ready');

CREATE TRIGGER opportunity_email_drafts_set_updated_at
  BEFORE UPDATE ON public.opportunity_email_drafts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Atomic claim taken before any AI call. Exactly one caller gets 'claimed' for a given
-- user + type + id; a failed or stale (> 3 minutes) claim can be taken again on an explicit request.
CREATE FUNCTION public.claim_opportunity_email_draft(_user_id uuid, _type text, _id uuid, _locale text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _token uuid := gen_random_uuid();
  _row public.opportunity_email_drafts;
BEGIN
  IF _user_id IS NULL OR _id IS NULL OR _type NOT IN ('importer', 'tender') OR _locale NOT IN ('fr', 'en') THEN
    RAISE EXCEPTION 'invalid_claim' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.opportunity_email_drafts AS d
    (user_id, opportunity_type, opportunity_id, status, claim_token, claimed_at, locale)
  VALUES (_user_id, _type, _id, 'generating', _token, now(), _locale)
  ON CONFLICT (user_id, opportunity_type, opportunity_id) DO UPDATE
    SET status = 'generating', claim_token = _token, claimed_at = now(), locale = _locale
    WHERE d.status = 'failed'
       OR (d.status = 'generating' AND d.claimed_at < now() - interval '3 minutes')
  RETURNING d.* INTO _row;

  IF FOUND THEN
    RETURN jsonb_build_object('outcome', 'claimed', 'draft_id', _row.id, 'claim_token', _token);
  END IF;

  SELECT * INTO _row FROM public.opportunity_email_drafts
   WHERE user_id = _user_id AND opportunity_type = _type AND opportunity_id = _id;
  IF FOUND AND _row.status = 'ready' THEN
    RETURN jsonb_build_object('outcome', 'ready', 'draft_id', _row.id,
      'subject', _row.email_subject, 'body', _row.email_body);
  END IF;
  RETURN jsonb_build_object('outcome', 'in_progress');
END;
$$;

REVOKE ALL ON FUNCTION public.claim_opportunity_email_draft(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_opportunity_email_draft(uuid, text, uuid, text) TO service_role;