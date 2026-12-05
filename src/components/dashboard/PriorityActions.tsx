import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { BellRing, CheckCircle2, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { leadDisplayName, type PriorityAction } from '@/lib/dashboard-actions';

/** actions === null means the CRM could not be loaded (shown as unavailable, never as "0"). */
export function PriorityActions({ actions }: { actions: PriorityAction[] | null }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? enUS : fr;
  const shown = actions?.slice(0, 3) ?? [];
  const extra = actions ? actions.length - shown.length : 0;

  return (
    <section className="mb-6 rounded-[24px] border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#FBE3D4] text-[#9A2A08]"><BellRing className="h-5 w-5" /></div>
        <h2 className="font-display text-[22px] font-bold text-foreground">{t('dashboardPage.priority.title')}</h2>
      </div>

      {actions === null ? (
        <p className="text-sm text-destructive">{t('dashboardPage.priority.unavailable')}</p>
      ) : actions.length === 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-primary" /> {t('dashboardPage.priority.empty')}
          </p>
          <Link to="/pipeline" className="text-sm font-medium text-primary">{t('dashboardPage.priority.openCrm')}</Link>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {shown.map((a) => {
              const name = leadDisplayName(a.lead) ?? t('dashboardPage.priority.unnamed');
              return (
                <li key={a.lead.id}>
                  <Link to={`/prospects/${a.lead.id}`} className="flex flex-col gap-2 rounded-[16px] border border-border bg-[#FBF7F1] p-4 sm:flex-row sm:items-center sm:gap-4 hover:border-primary/40">
                    <Badge variant="outline" className={a.when === 'overdue' ? 'w-fit border-transparent bg-[#FBE3D4] text-[#9A2A08]' : 'w-fit bg-[#FBE3D4] text-[#9A2A08] border-transparent'}>
                      {t(`dashboardPage.priority.${a.when}`)}
                    </Badge>
                    <span className="flex-1 min-w-0">
                      <span className="font-display text-[17px] font-bold text-primary">{name}</span>
                      {a.lead.country && <span className="text-muted-foreground"> · {a.lead.country}</span>}
                      <span className="mt-1 block break-words text-[14px] leading-relaxed text-muted-foreground">
                        {a.note ?? t(`dashboardPage.priority.kind.${a.kind}`)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13px] font-medium text-muted-foreground">{format(new Date(a.dueAt), 'd MMM yyyy', { locale })}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            {extra > 0 ? <span className="text-muted-foreground">{t('dashboardPage.priority.more', { count: extra })}</span> : <span />}
            <Link to="/pipeline" className="inline-flex items-center gap-1 font-medium text-primary">
              {t('dashboardPage.priority.openCrm')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
