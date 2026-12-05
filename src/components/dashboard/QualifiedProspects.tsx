import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { Users, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { CountryFlag } from '@/components/CountryFlag';
import { getCountryFlag } from '@/lib/country-flag';
import { COUNTRIES } from '@/components/importers/country-data';
import type { InterestedContact } from '@/lib/dashboard-actions';

/** prospects === null means loading failed (unavailable, never "0"). */
export function QualifiedProspects({ prospects, campaignNames }: { prospects: InterestedContact[] | null; campaignNames: Record<string, string> }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? enUS : fr;
  const countryLabel = (name: string) => {
    const n = name.trim().toLowerCase();
    const c = COUNTRIES.find(c => [c.name, c.englishName, ...c.dbAliases].some(v => v.toLowerCase() === n));
    return c ? (i18n.language?.startsWith('en') ? c.englishName : c.name) : name;
  };

  return (
    <section className="mb-6 rounded-[24px] border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#EEF9C8] text-[#3E5406]"><Users className="h-5 w-5" /></div>
        <h2 className="font-display text-[22px] font-bold text-foreground">{t('dashboardPage.qualified.title')}</h2>
      </div>
      {prospects === null ? (
        <p className="text-sm text-destructive">{t('dashboardPage.qualified.unavailable')}</p>
      ) : prospects.length === 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{t('dashboardPage.qualified.empty')}</p>
          <Link to="/campaigns" className="text-sm font-medium text-primary">{t('dashboardPage.qualified.cta')}</Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {prospects.map((p) => (
            <li key={p.id}>
              <Link to={`/campaigns/${p.campaign_id}`} className="we-interactive-card flex h-full min-w-0 flex-col gap-3 rounded-[20px] border border-border bg-[#FBF7F1] p-4 sm:p-5 hover:border-primary/40">
                <span className="flex-1 min-w-0">
                  <span className="block font-display text-[18px] font-bold leading-tight text-primary break-words">{p.company_name?.trim() || t('dashboardPage.priority.unnamed')}</span>
                  {p.country && <span className="mt-2 flex items-center gap-2 text-[14px] font-medium text-foreground"><CountryFlag emoji={getCountryFlag(p.country)} />{countryLabel(p.country)}</span>}
                  <span className="mt-2 block break-words text-[13px] leading-relaxed text-muted-foreground">
                    {campaignNames[p.campaign_id] ? `${campaignNames[p.campaign_id]} · ` : ''}
                    {t('dashboardPage.qualified.addedOn', { date: format(new Date(p.created_at), 'd MMM yyyy', { locale }) })}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Badge variant="outline" className="bg-white text-primary text-[12px]">
                    {t(p.origin === 'form' ? 'dashboardPage.qualified.form' : 'dashboardPage.qualified.click')}
                  </Badge>
                  <span className="rounded-[12px] bg-[#EEF9C8] px-3 py-1.5 font-display text-[19px] font-extrabold text-[#3E5406]">{p.score}/10</span>
                  <ArrowRight className="ml-auto h-5 w-5 text-primary" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
