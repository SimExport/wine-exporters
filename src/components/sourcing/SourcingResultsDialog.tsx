import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { addSourcingProspects, sourcingSelectionIndices, formatSourcingSummary, buyerContactId, buildSourcingLead, channelsOf, EXPORT_HEADERS, exportRow, hasConfirmedDirectImport, portfolioOf, primaryPerson, reasonOf, safeWebsiteUrl, scoreOf, text, toCsv, toProfileContact, websiteOf, type SourcingContactRow, type SourcingShortlistItem } from '@/lib/sourcing-results';
import { ImporterProfileSheet } from '@/components/importers/ImporterProfileSheet';
import { CountryFlag } from '@/components/CountryFlag';
import { getCountryFlag } from '@/lib/country-flag';
import { Download, ExternalLink, Mail, Phone, UserPlus, Check, ChevronDown, ChevronLeft, ChevronRight, UsersRound, Loader2, FileText, Eye, User } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getOrCreateManualCampaign } from '@/lib/manual-campaign';

type ShortlistItem = SourcingShortlistItem;

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  summary: string | null;
  resultJson: { shortlist?: ShortlistItem[] } | null;
  marketLabel: string;
  requestId?: string | null;
}

export function SourcingResultsDialog({ open, onOpenChange, summary, resultJson, marketLabel, requestId }: Props) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [addedIdx, setAddedIdx] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);
  const busy = useRef(false);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(0);
  const [profileIdx, setProfileIdx] = useState<number | null>(null);
  const shortlist = useMemo(() => resultJson?.shortlist ?? [], [resultJson]);

  useEffect(() => {
    setAddedIdx(new Set());
    setSelectedIdx(new Set());
    setPage(0);
    setProfileIdx(null);
  }, [requestId, resultJson, user?.id]);

  const available = sourcingSelectionIndices(shortlist.length, addedIdx);
  const selected = sourcingSelectionIndices(shortlist.length, addedIdx, selectedIdx);
  const pageCount = Math.max(1, Math.ceil(shortlist.length / 10));
  const visible = shortlist.slice(page * 10, page * 10 + 10);
  const toggleSelection = (index: number, checked: boolean) => {
    setSelectedIdx(previous => {
      const next = new Set(previous);
      if (checked) next.add(index); else next.delete(index);
      return next;
    });
  };

  const addToCrm = async (item: ShortlistItem, campaignId: string) => {
    if (!user) throw new Error(t('common.error'));
    const contactId = buyerContactId(item);
    const email = text(item.email);
    const duplicateQuery = supabase.from('leads').select('id').eq('campaign_id', campaignId);
    const { data: existing, error: duplicateError } = await (contactId
      ? duplicateQuery.eq('buyer_contact_id', contactId)
      : email ? duplicateQuery.eq('email', email) : duplicateQuery.eq('buyer_id', item.company_name)).limit(1);
    if (duplicateError) throw duplicateError;
    if (existing?.length) return 'existing' as const;
    const contactCols = 'street, city, postal_code, country, phone, website_url, email, state, full_address, Address';
    let contact: SourcingContactRow | null = null;
    if (contactId) {
      // Same buyer_contacts row only: no ambiguous name/email lookup.
      const { data } = await supabase.from('buyer_contacts').select(contactCols).eq('id', contactId).maybeSingle();
      contact = (data as SourcingContactRow | null) ?? null;
    } else {
      if (email) {
        const { data } = await supabase.from('buyer_contacts').select(contactCols).eq('email', email).maybeSingle();
        contact = (data as SourcingContactRow | null) ?? null;
      }
      if (!contact && item.company_name) {
        const { data } = await supabase.from('buyer_contacts').select(contactCols).eq('company_name', item.company_name).limit(1).maybeSingle();
        contact = (data as SourcingContactRow | null) ?? null;
      }
    }
    const lead = buildSourcingLead({ item, contact, campaignId, marketLabel, requestId: requestId ?? null, userId: user.id, now: new Date().toISOString() });
    const { error } = await supabase.from('leads').insert(lead as any);
    if (error) throw error;
    return 'added' as const;
  };

  const addMultiple = async (indices: number[]) => {
    if (!user || busy.current || !indices.length) return;
    busy.current = true;
    setAdding(true);
    try {
      const campaignId = await getOrCreateManualCampaign(user.id);
      const result = await addSourcingProspects(indices, async index => {
        const item = shortlist[index];
        if (!item) throw new Error('Missing prospect');
        const outcome = await addToCrm(item, campaignId);
        setAddedIdx(previous => new Set(previous).add(index));
        toggleSelection(index, false);
        return outcome;
      });
      toast({
        title: t('sourcing.results.bulkComplete'),
        description: t('sourcing.results.bulkResult', { added: result.added, existing: result.existing, failed: result.failed.length }),
        variant: result.failed.length ? 'destructive' : 'default',
      });
    } catch {
      toast({ title: t('common.error'), description: t('sourcing.results.addError'), variant: 'destructive' });
    } finally {
      busy.current = false;
      setAdding(false);
    }
  };

  const exportAoa = () => [
    [...EXPORT_HEADERS] as string[],
    ...shortlist.map(r => exportRow(r, i18n.language, t('sourcing.results.directImport'))),
  ];

  const exportXlsx = () => {
    const aoa = exportAoa();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = aoa[0].map((h, i) => ({
      wch: Math.min(60, Math.max(h.length + 2, ...aoa.slice(1).map(row => String(row[i] ?? '').length + 2))),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Shortlist');
    XLSX.writeFile(wb, `shortlist-${marketLabel}.xlsx`);
  };

  const exportCsv = () => {
    const delimiter = ';';
    const content = `sep=${delimiter}\r\n` + toCsv(exportAoa(), delimiter);
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shortlist-${marketLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const profileContact = profileIdx === null ? null : toProfileContact(shortlist[profileIdx] ?? { company_name: '' }, marketLabel);
  const scoreBadge = (r: ShortlistItem) => {
    const score = scoreOf(r);
    if (score === null) return null;
    return <span aria-label={`${t('sourcing.results.score')}: ${score}/10`} className={`shrink-0 rounded-[14px] px-3 py-2 font-display text-[22px] leading-none font-extrabold ${score >= 8 ? 'bg-[#EEF9C8] text-[#3E5406]' : score >= 5 ? 'bg-[#FFF1C9] text-[#7A5300]' : 'bg-[#FBE3D4] text-[#9A2A08]'}`}>{score}<span className="text-[13px]">/10</span></span>;
  };
  const actions = (r: ShortlistItem, i: number) => (
    <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-3">
      {buyerContactId(r) && <Button size="sm" variant="outline" onClick={() => setProfileIdx(i)}><Eye className="h-3 w-3 mr-1" />{t('sourcing.results.viewProfile')}</Button>}
      {addedIdx.has(i) ? (
        <Badge variant="secondary" className="gap-1"><Check className="h-3 w-3" />{t('sourcing.results.added')}</Badge>
      ) : (
        <Button size="sm" disabled={adding || !user} onClick={() => addMultiple([i])}>
          <UserPlus className="h-3 w-3 mr-1" />{t('sourcing.results.addToCrm')}
        </Button>
      )}
    </div>
  );
  const contactBlock = (r: ShortlistItem) => {
    const p = primaryPerson(r);
    const email = p?.business_email || text(r.email);
    const rawSite = websiteOf(r);
    const site = safeWebsiteUrl(rawSite);
    const phones = text(r.phone).split(/[,;\n]+/).map(v => v.trim()).filter(Boolean);
    if (!p?.full_name && !p?.job_title && !email && !phones.length && !site) return null;
    return (
      <div className="grid gap-2 rounded-[14px] bg-[#FBF7F1] p-3 text-[13px] leading-snug min-w-0">
        {(p?.full_name || p?.job_title) && (
          <div className="flex items-start gap-2">
            <User className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0 break-words">
              {p?.full_name && <p className="font-semibold">{p.full_name}</p>}
              {p?.job_title && <p className="text-muted-foreground">{p.job_title}</p>}
            </div>
          </div>
        )}
        {email && <a href={`mailto:${email}`} className="flex items-start gap-2 text-primary hover:underline min-w-0"><Mail className="h-4 w-4 mt-0.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{email}</span></a>}
        {phones.length > 0 && <div className="flex items-start gap-2"><Phone className="h-4 w-4 mt-0.5 shrink-0 text-primary" /><div className="min-w-0 flex flex-col gap-1">{phones.map((phone, index) => <a key={index} href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="break-words hover:text-primary hover:underline">{phone}</a>)}</div></div>}
        {site && <a href={site} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 text-primary hover:underline min-w-0"><ExternalLink className="h-4 w-4 mt-0.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{(rawSite || site).replace(/^https?:\/\//i, '').replace(/\/$/, '')}</span></a>}
      </div>
    );
  };
  const companyBlock = (r: ShortlistItem) => (
    <div className="min-w-0">
      <h3 className="font-display font-bold text-[19px] leading-tight text-primary break-words">{r.company_name}</h3>
      <p className="flex items-center flex-wrap gap-1.5 mt-1 text-[13px] text-muted-foreground">
        <CountryFlag emoji={getCountryFlag(text(r.country) || marketLabel)} />
        {[text(r.country) || marketLabel, text(r.city), text(r.company_type)].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
  const tags = (values: string[], extra?: string) => values.length || extra ? (
    <div className="flex flex-wrap gap-1.5">
      {values.map(v => <span key={v} className="max-w-full break-words rounded-full bg-[#F6EFE4] px-2.5 py-1 text-[11px] font-semibold text-primary">{v}</span>)}
      {extra && <span className="max-w-full break-words rounded-full bg-[#EEF9C8] px-2.5 py-1 text-[11px] font-bold text-[#3E5406]">{extra}</span>}
    </div>
  ) : null;
  const directLabel = (r: ShortlistItem) => hasConfirmedDirectImport(r) ? t('sourcing.results.directImport') : undefined;

  return (
    <Dialog open={open} onOpenChange={value => { if (!busy.current) onOpenChange(value); }}>
      <DialogContent className="we-sourcing-results w-[calc(100%-24px)] max-w-[1320px] h-[min(90dvh,1000px)] overflow-hidden flex flex-col p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-display text-[22px] sm:text-[28px] font-extrabold pr-8 leading-tight">{t('sourcing.results.title', { market: marketLabel })}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="contacts" className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="contacts">
                {t('sourcing.results.contactsTab')} ({shortlist.length})
              </TabsTrigger>
              <TabsTrigger value="summary">{t('sourcing.results.summaryTab')}</TabsTrigger>
            </TabsList>
            <div className="flex items-center">
              <Button
                variant="outline"
                size="sm"
                className="rounded-r-none"
                onClick={exportXlsx}
                disabled={!shortlist.length}
              >
                <Download className="h-4 w-4 mr-2" />
                {t('importers.exportCredits.formatXlsx')}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-l-none border-l-0 px-2"
                    disabled={!shortlist.length}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={exportXlsx}>
                    {t('importers.exportCredits.formatXlsx')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={exportCsv}>
                    {t('importers.exportCredits.formatCsv')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <TabsContent value="contacts" className="flex-1 min-h-0 overflow-hidden flex flex-col data-[state=inactive]:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 mb-3">
              <div className="flex items-center gap-2 text-sm">
                <Checkbox
                  id="select-all-sourcing"
                  aria-label={t('sourcing.results.selectAll')}
                  checked={available.length > 0 && selected.length === available.length ? true : selected.length ? 'indeterminate' : false}
                  disabled={adding || !available.length}
                  onCheckedChange={checked => setSelectedIdx(checked === true ? new Set(available) : new Set())}
                />
                <label htmlFor="select-all-sourcing" className="cursor-pointer">{t('sourcing.results.selectAll')}</label>
                {selected.length > 0 && <Badge variant="secondary">{t('sourcing.results.selected', { count: selected.length })}</Badge>}
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.length > 0 && <Button size="sm" variant="outline" disabled={adding || !user} onClick={() => addMultiple(selected)}>
                  <UserPlus className="h-4 w-4 mr-2" />{t('sourcing.results.addSelected', { count: selected.length })}
                </Button>}
                <Button size="sm" disabled={adding || !available.length || !user} onClick={() => addMultiple(available)}>
                  {adding ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UsersRound className="h-4 w-4 mr-2" />}
                  {adding ? t('sourcing.results.adding') : t('sourcing.results.addAll', { count: available.length })}
                </Button>
              </div>
            </div>
            <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden pr-1">
              <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {visible.map((r, offset) => {
                  const i = page * 10 + offset;
                  return (
                    <li key={i} className={`flex min-w-0 flex-col gap-3 rounded-[22px] border bg-white p-4 sm:p-5 ${selectedIdx.has(i) ? 'border-[#59191F] ring-1 ring-[#59191F]' : 'border-border'}`}>
                      <div className="flex items-start gap-3">
                        <Checkbox className="mt-1 shrink-0" aria-label={t('sourcing.results.selectProspect', { name: r.company_name })} checked={selectedIdx.has(i)} disabled={adding || addedIdx.has(i)} onCheckedChange={checked => toggleSelection(i, checked === true)} />
                        <div className="flex-1 min-w-0">{companyBlock(r)}</div>
                        {scoreBadge(r)}
                      </div>
                      {portfolioOf(r).length > 0 && <div><p className="mb-1.5 text-[11px] font-bold text-muted-foreground">{t('sourcing.results.col.portfolio')}</p>{tags(portfolioOf(r))}</div>}
                      {(channelsOf(r).length > 0 || directLabel(r)) && <div><p className="mb-1.5 text-[11px] font-bold text-muted-foreground">{t('sourcing.results.col.distribution')}</p>{tags(channelsOf(r), directLabel(r))}</div>}
                      {reasonOf(r) && <div className="rounded-[14px] bg-[#F6EFE4] p-3"><p className="mb-1 text-[11px] font-bold text-primary">{t('sourcing.results.col.justification')}</p><p className="text-[13px] leading-relaxed text-foreground whitespace-pre-line break-words">{reasonOf(r)}</p></div>}
                      {contactBlock(r)}
                      {actions(r, i)}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="flex items-center justify-between border-t pt-3 mt-3 gap-2">
              <p className="text-xs text-muted-foreground">{t('sourcing.results.page', { current: page + 1, total: pageCount })}</p>
              <div className="flex gap-1">
                <Button size="icon" variant="outline" disabled={page === 0} aria-label={t('sourcing.results.previous')} onClick={() => setPage(value => value - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <Button size="icon" variant="outline" disabled={page + 1 >= pageCount} aria-label={t('sourcing.results.next')} onClick={() => setPage(value => value + 1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="summary" className="flex-1 min-h-0 overflow-auto">
            <section className="mx-auto max-w-4xl px-1 py-3 sm:px-6">
              <header className="flex items-start gap-3 border-b pb-5 mb-6">
                <FileText className="h-6 w-6 text-primary shrink-0 mt-1" />
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">{t('sourcing.results.summaryTab')}</p>
                  <h2 className="font-display text-[24px] font-bold text-foreground">{t('sourcing.results.summaryTitle', { market: marketLabel })}</h2>
                </div>
              </header>
              {summary ? <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                h1: ({ children }) => <h3 className="font-display text-xl font-bold text-foreground mt-8 mb-4">{children}</h3>,
                h2: ({ children }) => <h3 className="text-base font-semibold text-primary border-l-2 border-primary pl-3 mt-7 mb-3">{children}</h3>,
                h3: ({ children }) => <h4 className="text-base font-semibold text-foreground mt-6 mb-3">{children}</h4>,
                p: ({ children }) => <p className="text-[15px] leading-7 text-foreground mb-5 break-words">{children}</p>,
                ul: ({ children }) => <ul className="list-disc pl-5 space-y-2 mb-5 text-sm leading-7">{children}</ul>,
                ol: ({ children }) => <ol className="list-decimal pl-5 space-y-2 mb-5 text-sm leading-7">{children}</ol>,
                a: ({ children, href }) => <a href={href} className="text-primary underline break-all" target="_blank" rel="noreferrer">{children}</a>,
              }}>{formatSourcingSummary(summary)}</ReactMarkdown> : <p className="text-sm text-muted-foreground">{t('sourcing.results.emptySummary')}</p>}
            </section>
          </TabsContent>
        </Tabs>
      </DialogContent>
      <ImporterProfileSheet
        contact={profileContact}
        onClose={() => setProfileIdx(null)}
        crmAction={profileIdx === null ? undefined : {
          state: addedIdx.has(profileIdx) ? 'added' : adding ? 'adding' : 'idle',
          onAdd: () => addMultiple([profileIdx]),
        }}
      />
    </Dialog>
  );
}