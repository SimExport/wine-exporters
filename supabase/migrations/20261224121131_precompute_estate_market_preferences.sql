CREATE OR REPLACE FUNCTION public.we_opportunity_matches_preview(p_user_id uuid, p_limit integer DEFAULT 400)
 RETURNS TABLE(opportunity_type text, opportunity_id uuid, opportunity_title text, market text, source_scope text, match_category text, priority_score integer, reasons text[], cautions text[], deadline date, announced_upcoming boolean, matching_wine_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with active_wines as materialized (
  select id,appellation,color,we_matching.regions(appellation) regions,we_matching.colors(color) colors
  from public.wines where user_id=p_user_id and is_active
), catalog as materialized (select * from we_matching.opportunity_catalog),
e as materialized (
 select p.*,
   array(select we_matching.market(btrim(m)) from regexp_split_to_table(coalesce(p.priority_markets,''),'[,;]+') m) as preferred_keys,
   array(select we_matching.market(btrim(m)) from regexp_split_to_table(coalesce(p.avoid_markets,''),'[,;]+') m) as avoided_keys,
   we_matching.countries(concat_ws(' ',p.location,p.aoc,
     (select string_agg(w.appellation,' ') from active_wines w))) as estate_origins,
   we_matching.regions(concat_ws(' ',p.location,p.aoc,
     (select string_agg(w.appellation,' ') from active_wines w))) as estate_regions,
   we_matching.colors(
     (select string_agg(w.color,' ') from active_wines w)
   ) as estate_colors,
   exists(select 1 from active_wines w) as has_wines
 from public.profiles p where p.user_id=p_user_id
),
signals as materialized (
 select c.*, e.estate_origins, e.estate_regions, e.estate_colors, e.has_wines,
   (cardinality(c.origin_countries)=0 or c.scope='ouverte' or c.origin_countries && e.estate_origins) as origin_match,
   (cardinality(c.region_codes)=0 or c.region_codes && e.estate_regions) as region_match,
   (cardinality(c.style_colors)=0 or c.style_colors && e.estate_colors) as color_match,
   coalesce(we_matching.market(c.market)=any(e.preferred_keys),false) as preferred_market,
   coalesce(we_matching.market(c.market)=any(e.avoided_keys),false) as avoided_market,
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
labels as materialized (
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
 l.opportunity_type,l.opportunity_id,l.title,l.market,l.scope,l.category,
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
 l.deadline,l.upcoming_announcement,
 (select w.id from active_wines w where ((cardinality(l.style_colors)>0 and w.colors && l.style_colors)
       or (cardinality(l.region_codes)>0 and w.regions && l.region_codes))
   order by
     (case when cardinality(l.region_codes)>0 and w.regions && l.region_codes then 10 else 0 end)
     +(case when cardinality(l.style_colors)>0 and w.colors && l.style_colors then 2 else 0 end) desc
   limit 1
 ) as matching_wine_id
from labels l
order by priority_score desc, l.published_at desc
limit greatest(1,least(coalesce(p_limit,400),1000));
$function$
;
