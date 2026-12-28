-- Wine Paris directory filter. Keep participant data in the admin-only staging table.
ALTER TABLE public.buyer_contacts ADD COLUMN IF NOT EXISTS trade_shows text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS buyer_contacts_trade_shows_idx ON public.buyer_contacts USING gin (trade_shows);
CREATE OR REPLACE FUNCTION public.search_wine_paris_2027_contacts(_countries text[], _q text, _offset integer, _limit integer)
 RETURNS TABLE(row_data jsonb, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF public.is_exportvins_trial_user(auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  RETURN QUERY
  WITH params AS (
    SELECT NULLIF(extensions.unaccent(lower(trim(coalesce(_q, '')))), '') AS needle
  ),
  synonyms AS (
    SELECT
      needle IS NULL AS no_search,
      CASE
        WHEN needle IN ('bourgogne', 'burgundy') THEN ARRAY['bourgogne', 'burgundy']
        WHEN needle IN ('bio', 'organic', 'biologique') THEN ARRAY['bio', 'organic', 'biologique']
        WHEN needle IN ('vin naturel', 'vins naturels', 'natural wine', 'natural wines') THEN ARRAY['vin naturel', 'vins naturels', 'natural wine', 'natural wines']
        WHEN needle IN ('caviste', 'cavistes', 'wine shop', 'wine shops') THEN ARRAY['caviste', 'cavistes', 'wine shop', 'wine shops']
        WHEN needle IN ('grossiste', 'grossistes', 'wholesaler', 'wholesale') THEN ARRAY['grossiste', 'grossistes', 'wholesaler', 'wholesale']
        WHEN needle IN ('restauration', 'horeca', 'chr') THEN ARRAY['restauration', 'horeca', 'chr']
        ELSE CASE WHEN needle IS NULL THEN ARRAY[]::text[] ELSE ARRAY[needle] END
      END AS needles
    FROM params
  ),
  filtered AS (
    SELECT
      b.*,
      (e.buyer_contact_id IS NOT NULL) AS is_enriched,
      hits.relevance,
      (
        case when length(coalesce(nullif(btrim(e.description_fr),''),e.description_en,'')) >= 100 and coalesce(e.description_fr,e.description_en,'') !~* 'Catégories visibles dans l.annuaire' then 10 when length(coalesce(nullif(btrim(e.description_fr),''),e.description_en,'')) >= 30 then 5 else 0 end
        + case when nullif(btrim(e.company_type), '') is not null then 5 else 0 end
        + case when exists(select 1 from unnest(e.wine_origins) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.wine_regions) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.wine_appellations) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.wine_styles) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.wine_specialties) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.featured_producers) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when exists(select 1 from unnest(e.distribution_channels) item(value) where nullif(btrim(item.value),'') is not null and lower(btrim(item.value)) not in ('unknown','inconnu','non renseigné','non renseigne','n/a','à confirmer')) then 5 else 0 end
        + case when lower(btrim(coalesce(e.price_positioning,''))) not in ('','unknown','inconnu','non renseigné','n/a','à confirmer') then 5 else 0 end
        + case when lower(btrim(coalesce(e.direct_import_status,''))) not in ('','unknown','unconfirmed','not_confirmed','non_confirmé','not_applicable','import_activity_to_confirm','not_specified','not_established') then 5 else 0 end
        + case when exists(select 1 from public.buyer_contact_enrichment_people pe where pe.buyer_contact_id=b.id and nullif(btrim(pe.full_name), '') is not null and nullif(btrim(pe.job_title), '') is not null and pe.source_url ~ '^https?://[^/@[:space:]]+([/?#]|$)') then 10 else 0 end
        + case when exists(select 1 from public.buyer_contact_enrichment_people pe where pe.buyer_contact_id=b.id and pe.business_email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' and pe.source_url ~ '^https?://[^/@[:space:]]+([/?#]|$)') then 5 else 0 end
        + case when ((b.email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$') and coalesce(b.email_status,'') !~* '(invalid|bounce|undeliverable|disposable|rejected)') or exists(select 1 from public.buyer_contact_enrichment_emails em where em.buyer_contact_id=b.id and em.email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' and em.source_url ~ '^https?://[^/@[:space:]]+([/?#]|$)') then 5 else 0 end
        + case when length(regexp_replace(coalesce(b.phone,''),'[^0-9]','','g'))>=7 then 5 else 0 end
        + case when b.website_url ~* '^(https?://)?(www[.])?[^/@[:space:]]+[.][^/@[:space:]]+' then 5 else 0 end
        + case when nullif(btrim(b.full_address), '') is not null or (nullif(btrim(b.street), '') is not null and nullif(btrim(b.city), '') is not null) then 5 else 0 end
        + case when exists(select 1 from unnest(e.source_urls) src(url) where src.url ~ '^https?://[^/@[:space:]]+([/?#]|$)' and src.url !~* '(bestwineimporters[.]com|google[.]|bing[.]com|duckduckgo[.]com|search[.]yahoo[.]com)') then 5 else 0 end
      )::integer AS completeness_score
    FROM public.buyer_contacts b
    LEFT JOIN public.buyer_contact_enrichments e ON e.buyer_contact_id = b.id
    CROSS JOIN synonyms s
    CROSS JOIN LATERAL (
      SELECT coalesce(max(greatest(
        CASE
          WHEN extensions.unaccent(lower(coalesce(b.company_name, ''))) = t.needle THEN 120
          WHEN strpos(extensions.unaccent(lower(coalesce(b.company_name, ''))), t.needle) > 0 THEN 90
          ELSE 0
        END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(b.city, ''))), t.needle) > 0 THEN 65 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(b.email, ''))), t.needle) > 0 THEN 55 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(b.full_address, ''))), t.needle) > 0 THEN 45 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.wine_appellations, ' '))), t.needle) > 0 THEN 85 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.wine_regions, ' '))), t.needle) > 0 THEN 85 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.wine_specialties, ' '))), t.needle) > 0 THEN 80 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.wine_origins, ' '))), t.needle) > 0 THEN 75 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.wine_styles, ' '))), t.needle) > 0 THEN 75 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.featured_producers, ' '))), t.needle) > 0 THEN 65 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(array_to_string(e.distribution_channels, ' '))), t.needle) > 0 THEN 65 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(e.company_type, ''))), t.needle) > 0 THEN 65 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(e.description_fr, ''))), t.needle) > 0 THEN 35 ELSE 0 END,
        CASE WHEN strpos(extensions.unaccent(lower(coalesce(e.description_en, ''))), t.needle) > 0 THEN 35 ELSE 0 END
      )), 0)::integer AS relevance
      FROM unnest(s.needles) AS t(needle)
    ) hits
    WHERE (cardinality(_countries) = 0 OR b.country = ANY(_countries))
      AND b.trade_shows @> ARRAY['wine_paris_2027']::text[]
      AND (s.no_search OR hits.relevance > 0)
  ),
  paged AS (
    SELECT
      to_jsonb(f.*) - 'relevance' - 'completeness_score' AS payload,
      f.id,
      f.company_name,
      f.is_enriched,
      f.relevance,
      f.completeness_score,
      count(*) OVER () AS total
    FROM filtered f
    ORDER BY
      f.relevance DESC,
      f.completeness_score DESC,
      f.is_enriched DESC,
      f.company_name ASC NULLS LAST,
      f.id ASC
    OFFSET greatest(coalesce(_offset, 0), 0)
    LIMIT least(greatest(coalesce(_limit, 10), 1), 100)
  )
  SELECT
    p.payload || jsonb_build_object(
      'profile_highlights',
      coalesce((
        SELECT jsonb_agg(labels.label ORDER BY labels.first_position)
        FROM (
          SELECT trim(v.label) AS label, min(v.position) AS first_position
          FROM public.buyer_contact_enrichments e,
               LATERAL unnest(e.wine_specialties || e.wine_origins || e.distribution_channels)
                 WITH ORDINALITY AS v(label, position)
          WHERE e.buyer_contact_id = p.id
            AND e.status IN ('enriched', 'review_needed', 'partial', 'verified', 'validated')
            AND e.confidence = 'high'
            AND EXISTS (
              SELECT 1 FROM unnest(e.source_urls) AS src(url)
              WHERE src.url ~ '^https?://[^/@[:space:]]+([/?#]|$)'
            )
            AND length(trim(v.label)) > 0
          GROUP BY trim(v.label)
          ORDER BY min(v.position)
          LIMIT 3
        ) labels
      ), '[]'::jsonb)
    ),
    p.total
  FROM paged p
  ORDER BY p.relevance DESC, p.completeness_score DESC, p.is_enriched DESC, p.company_name ASC NULLS LAST, p.id ASC;
END;
$function$
;
REVOKE ALL ON FUNCTION public.search_wine_paris_2027_contacts(text[],text,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_wine_paris_2027_contacts(text[],text,integer,integer) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';