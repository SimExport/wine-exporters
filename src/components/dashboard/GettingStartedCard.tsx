import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, ChevronRight } from 'lucide-react';

interface Props {
  /** null = could not be loaded: shown as unknown, never as done, and the card stays visible. */
  done: { profile: boolean | null; opportunities: boolean | null; search: boolean | null; campaign: boolean | null; crm: boolean | null };
}

/** Steps are computed by the dashboard from data it already loads; the card hides once all five are done. */
export function GettingStartedCard({ done }: Props) {
  const { t } = useTranslation();

  const items: { key: string; to: string; done: boolean | null }[] = [
    { key: 's1', to: '/profile', done: done.profile },
    { key: 's2', to: '/opportunites', done: done.opportunities },
    { key: 's3', to: '/recherches', done: done.search },
    { key: 's4', to: '/campaigns', done: done.campaign },
    { key: 's5', to: '/pipeline', done: done.crm },
  ];

  if (items.every((it) => it.done === true)) return null;
  const anyUnknown = items.some((it) => it.done === null);

  return (
    <div className="rounded-[24px] bg-[#59191F] text-white p-5 mb-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-white">{t('gettingStarted.dashboard.title')}</h2>
        <Link to="/ressources/bien-demarrer" className="text-xs font-semibold text-white underline underline-offset-4">
          {t('gettingStarted.dashboard.guide')}
        </Link>
      </div>
      <div className="mb-4 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-[#6E252C]"><div className="h-full rounded-full bg-[#C8F031] transition-all" style={{ width: `${items.filter(it => it.done === true).length / items.length * 100}%` }} /></div><span className="font-bold text-white text-sm">{items.filter(it => it.done === true).length}/{items.length}</span></div>
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={it.key}>
            <Link to={it.to} className="flex items-center gap-3 rounded-[14px] bg-[#6E252C] p-3 text-sm hover:bg-[#803139]">
              {it.done
                ? <CheckCircle2 className="h-4 w-4 shrink-0 text-white" aria-label={t('gettingStarted.dashboard.done')} />
                : <Circle className="h-4 w-4 shrink-0 text-[#F6EFE4]/80" />}
              <span className={`flex-1 ${it.done ? 'text-[#F6EFE4]/80 line-through' : 'text-white'}`}>
                {i + 1}. {t(`gettingStarted.dashboard.${it.key}`)}
              </span>
              <ChevronRight className="h-4 w-4 text-[#F6EFE4]/80" />
            </Link>
          </li>
        ))}
      </ol>
      {anyUnknown && <p className="mt-2 text-xs text-[#F6EFE4]/80">{t('gettingStarted.dashboard.unavailable')}</p>}
    </div>
  );
}
