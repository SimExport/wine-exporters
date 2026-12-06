import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Users, User, UserPlus, Check, Mail, Search, ChevronDown, Sparkles, ExternalLink, RotateCcw,
} from 'lucide-react';
import { getCountryFlag } from '@/lib/country-flag';
import { CountryFlag } from '@/components/CountryFlag';
import { prospectDisplayText } from '@/lib/campaign-prospect-display';

export interface InterestedContact {
  id: string;
  company_name: string;
  email: string | null;
  contact_name: string | null;
  country: string | null;
  score: number | null;
  description: string | null;
  recommended_actions: string | null;
  /** Free-text message submitted by the prospect via the interest form. */
  message?: string | null;
  added_to_crm_by: string[] | null;
  /** 'form' = interest form respondent (default). 'click' = imported clicker via Brevo sync. */
  origin?: 'form' | 'click';
}

interface Props {
  contacts: InterestedContact[];
  currentUserId: string | undefined;
  addingId: string | null;
  onAdd: (c: InterestedContact) => void;
  /** Returns the id of an existing CRM lead for this contact, if any. */
  getLeadId?: (c: InterestedContact) => string | null;
  onAddAgain?: (c: InterestedContact) => void;
  onOpenLead?: (leadId: string) => void;
}

type SortKey = 'score' | 'name' | 'country';
type ScoreFilter = 'all' | '8' | '6';

export function InterestedContactsSection({
  contacts, currentUserId, addingId, onAdd, getLeadId, onAddAgain, onOpenLead,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>('all');

  // Prefer the real CRM state (lead still exists) over the stored flag.
  const leadIdOf = (c: InterestedContact) => (getLeadId ? getLeadId(c) : null);
  const isAdded = (c: InterestedContact) =>
    getLeadId
      ? !!leadIdOf(c)
      : !!currentUserId && (c.added_to_crm_by || []).includes(currentUserId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = contacts.filter((c) => {
      if (scoreFilter !== 'all') {
        const min = parseInt(scoreFilter, 10);
        if ((c.score ?? 0) < min) return false;
      }
      if (!q) return true;
      return [c.company_name, c.contact_name, c.email, c.country, c.description, c.message]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q));
    });
    list = [...list].sort((a, b) => {
      if (sortBy === 'name') return a.company_name.localeCompare(b.company_name);
      if (sortBy === 'country') return (a.country || '').localeCompare(b.country || '');
      return (b.score ?? -1) - (a.score ?? -1);
    });
    return list;
  }, [contacts, query, sortBy, scoreFilter]);

  const addedCount = contacts.filter(isAdded).length;
  const total = contacts.length;
  const progress = total > 0 ? Math.round((addedCount / total) * 100) : 0;

  return (
    <section className="lg:col-span-2 min-w-0 rounded-[26px] border border-border bg-[#FBF7F1] p-4 sm:p-6">
      <div className="pb-5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex flex-wrap items-center gap-2 font-display text-[22px] font-bold">
            <Users className="h-5 w-5" />
            {t('campaigns.detail.interestedContactsCard')}
            <Badge variant="secondary" className="ml-2">{total}</Badge>
          </h2>
          <div className="flex items-center gap-3 min-w-[220px]">
            <span className="text-[13px] text-muted-foreground whitespace-nowrap">
              {t('campaigns.detail.interestedContacts.progress', {
                added: addedCount, total, defaultValue: `${addedCount} / ${total} ajoutés`,
              })}
            </span>
            <Progress value={progress} className="h-2 flex-1 [&>div]:bg-[#C8F031] bg-[#E8DACA]" />
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          {t('campaigns.detail.qualificationNote')}
        </p>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center pt-3">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('campaigns.detail.interestedContacts.searchPlaceholder', {
                defaultValue: 'Rechercher société, contact, email…',
              })}
              className="pl-8"
            />
          </div>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="score">{t('campaigns.detail.interestedContacts.sort.score', { defaultValue: 'Score décroissant' })}</SelectItem>
              <SelectItem value="name">{t('campaigns.detail.interestedContacts.sort.name', { defaultValue: 'Nom' })}</SelectItem>
              <SelectItem value="country">{t('campaigns.detail.interestedContacts.sort.country', { defaultValue: 'Pays' })}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={scoreFilter} onValueChange={(v) => setScoreFilter(v as ScoreFilter)}>
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('campaigns.detail.interestedContacts.filter.all', { defaultValue: 'Tous les scores' })}</SelectItem>
              <SelectItem value="8">{t('campaigns.detail.interestedContacts.filter.gte8', { defaultValue: 'Score ≥ 8' })}</SelectItem>
              <SelectItem value="6">{t('campaigns.detail.interestedContacts.filter.gte6', { defaultValue: 'Score ≥ 6' })}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            {t('campaigns.detail.interestedContacts.noResults', { defaultValue: 'Aucun prospect ne correspond à votre recherche.' })}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filtered.map((c) => (
              <ProspectCard
                key={c.id}
                c={c}
                added={isAdded(c)}
                leadId={leadIdOf(c)}
                adding={addingId === c.id}
                onAdd={onAdd}
                onAddAgain={onAddAgain}
                onOpenLead={onOpenLead}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ProspectCard({
  c, added, adding, onAdd, leadId, onAddAgain, onOpenLead,
}: {
  c: InterestedContact; added: boolean; adding: boolean; onAdd: (c: InterestedContact) => void;
  leadId?: string | null;
  onAddAgain?: (c: InterestedContact) => void;
  onOpenLead?: (leadId: string) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const flag = getCountryFlag(c.country);
  const description = prospectDisplayText(c.description);
  const actions = prospectDisplayText(c.recommended_actions);

  const scoreVariant: 'default' | 'secondary' | 'outline' = c.score != null
    ? (c.score >= 8 ? 'default' : c.score >= 6 ? 'secondary' : 'outline')
    : 'outline';

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-[22px] border border-border bg-card p-5 transition-colors hover:border-primary/40">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="font-display font-bold text-[19px] text-primary break-words min-w-0">{c.company_name}</h3>
          </div>
          {(c.contact_name || c.email) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              {c.contact_name && <span className="flex items-center gap-1.5"><User className="h-4 w-4 shrink-0" />{c.contact_name}</span>}
              {c.email && (
                <a
                  href={`mailto:${c.email}`}
                  className="flex items-center gap-1 text-primary hover:underline min-w-0"
                >
                  <Mail className="h-3 w-3 shrink-0" />
                  <span className="break-all">{c.email}</span>
                </a>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:max-w-[40%]">
          {c.score != null && (
            <Badge variant={scoreVariant}>{c.score}/10</Badge>
          )}
          {c.country && (
            <Badge variant="outline" className="gap-1 font-normal">
              {flag && <CountryFlag emoji={flag} />}
              <span className="whitespace-normal">{c.country}</span>
            </Badge>
          )}
        </div>
      </div>

      {c.message && (
        <div className="rounded-[14px] border-l-4 border-[#FF7A3D] bg-[#FBE3D4] px-4 py-3">
          <p className="text-[12px] font-bold text-[#9A2A08]">
            {t('campaigns.detail.interestedContacts.prospectMessage', { defaultValue: 'Message du prospect' })}
          </p>
          <p className="mt-1 text-sm text-foreground/80 whitespace-pre-wrap">{c.message}</p>
        </div>
      )}

      {description && (
        <div className="text-sm text-foreground/80">
          <p className={expanded ? 'whitespace-pre-wrap' : 'whitespace-pre-wrap line-clamp-3'}>
            {description}
          </p>
          {description.length > 180 && (
            <Button variant="link" size="sm"
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 h-auto p-0 text-[13px]"
            >
              {expanded
                ? t('campaigns.detail.interestedContacts.seeLess', { defaultValue: 'Voir moins' })
                : t('campaigns.detail.interestedContacts.seeMore', { defaultValue: 'Voir plus' })}
            </Button>
          )}
        </div>
      )}

      {actions && (
        <Collapsible defaultOpen>
          <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="flex h-auto items-center gap-2 p-0 text-sm font-medium text-primary group">
            <Sparkles className="h-3.5 w-3.5" />
            {t('campaigns.detail.interestedContacts.actions')}
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" />
          </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <div className="rounded-[14px] bg-muted p-4 text-[15px] leading-relaxed whitespace-pre-wrap">
              {actions}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      <div className="mt-auto flex justify-end border-t pt-3">
        {added ? (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="secondary" className="gap-1" disabled={adding}>
                  <Check className="h-3 w-3" />
                  {t('campaigns.detail.interestedContacts.added')}
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {leadId && onOpenLead && (
                  <DropdownMenuItem onClick={() => onOpenLead(leadId)}>
                    <ExternalLink className="h-3.5 w-3.5 mr-2" />
                    {t('campaigns.detail.interestedContacts.viewInCrm', { defaultValue: 'Voir dans le CRM' })}
                  </DropdownMenuItem>
                )}
                {onAddAgain && (
                  <DropdownMenuItem onClick={() => setConfirmOpen(true)}>
                    <RotateCcw className="h-3.5 w-3.5 mr-2" />
                    {t('campaigns.detail.interestedContacts.addAgain', { defaultValue: 'Ajouter à nouveau' })}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t('campaigns.detail.interestedContacts.addAgain', { defaultValue: 'Ajouter à nouveau' })}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('campaigns.detail.interestedContacts.addAgainConfirm', {
                      company: c.company_name,
                      defaultValue: `Une fiche existe déjà pour ${c.company_name}. Créer une nouvelle fiche dans le CRM ?`,
                    })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('common.cancel', { defaultValue: 'Annuler' })}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onAddAgain?.(c)}>
                    {t('campaigns.detail.interestedContacts.addToCrm')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        ) : (
          <Button size="sm" variant="outline" disabled={adding} onClick={() => onAdd(c)}>
            <UserPlus className="h-3.5 w-3.5 mr-1" />
            {t('campaigns.detail.interestedContacts.addToCrm')}
          </Button>
        )}
      </div>
    </article>
  );
}
