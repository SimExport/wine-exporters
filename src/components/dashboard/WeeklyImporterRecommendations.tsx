import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, Mail, Copy, CheckCircle2, Loader2, X, ChevronDown, History } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useGmailAccess } from '@/hooks/useGmailAccess';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { GmailComposer } from '@/components/mailbox/GmailComposer';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { addImporterToCrm } from '@/components/importers/importer-crm';
import { getOrCreateManualCampaign } from '@/lib/manual-campaign';
import { formatDateOnly } from '@/lib/crm-dates';
import {
  historyRequest, mergeHistory, parseHistoryPage, patchHistory, removeFromHistory, todayIso, weekCounts,
  type HistoryWeek, type WeeklyRecommendation,
} from '@/lib/weekly-history';

import { CountryFlag } from '@/components/CountryFlag';
import { getCountryFlag } from '@/lib/country-flag';
import { COUNTRIES } from '@/components/importers/country-data';

const FN = 'weekly-importer-recommendations';

type Recommendation = WeeklyRecommendation;

/** Dedicated weekly recommendations. Server owns selection, premium check and drafting. */
export function WeeklyImporterRecommendations({ profileIncomplete }: { profileIncomplete?: boolean }) {
  const { t, i18n } = useTranslation();
  const countryLabel = (name: string) => {
    const n = name.trim().toLowerCase();
    const c = COUNTRIES.find(c => [c.name, c.englishName, ...c.dbAliases].some(v => v.toLowerCase() === n));
    return c ? (i18n.language?.startsWith('en') ? c.englishName : c.name) : name;
  };
  const { user } = useAuth();
  const { hasPaidAccess: hasGmailPaidAccess, loading: gmailAccessLoading } = useGmailAccess();
  const canUseGmail = hasGmailPaidAccess && !gmailAccessLoading;
  const { toast } = useToast();
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Recommendation | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [busy, setBusy] = useState(false);
  // History of previous weeks: loaded only when opened, never generated.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [weeks, setWeeks] = useState<HistoryWeek[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [openWeeks, setOpenWeeks] = useState<Set<string>>(new Set());
  const historyRun = useRef(0);

  useEffect(() => {
    // Another account must never see the previous account's history.
    historyRun.current += 1;
    setHistoryOpen(false);
    setWeeks(null);
    setNextBefore(null);
    setHistoryLoading(false);
    setHistoryError(false);
    setOpenWeeks(new Set());
  }, [user?.id]);

  const loadHistory = async (before: string | null) => {
    if (historyLoading) return;
    const run = ++historyRun.current;
    setHistoryLoading(true);
    setHistoryError(false);
    const { data, error } = await supabase.functions.invoke(FN, { body: historyRequest(before) });
    if (run !== historyRun.current) return;
    setHistoryLoading(false);
    const page = error ? null : parseHistoryPage(data, { today: todayIso(), currentIds: (items ?? []).map((r) => r.id), before });
    if (!page) {
      setHistoryError(true);
      return;
    }
    setWeeks((prev) => {
      const merged = mergeHistory(before ? prev ?? [] : [], page.weeks);
      if (!before && merged.length) setOpenWeeks(new Set([merged[0].weekStart]));
      return merged;
    });
    setNextBefore(page.nextBefore);
  };

  const toggleHistory = () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && weeks === null) void loadHistory(null);
  };

  const toggleWeek = (weekStart: string) =>
    setOpenWeeks((prev) => {
      const next = new Set(prev);
      if (!next.delete(weekStart)) next.add(weekStart);
      return next;
    });

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase.functions.invoke(FN, { body: { action: 'list' } }).then(({ data, error }) => {
      if (cancelled) return;
      // Non-premium, no match or any error: show nothing (non-blocking).
      setItems(error ? null : ((data?.recommendations ?? []) as Recommendation[]));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [user]);

  const patch = (id: string, p: Partial<Recommendation>) => {
    setItems((prev) => prev?.map((r) => (r.id === id ? { ...r, ...p } : r)) ?? prev);
    setWeeks((prev) => (prev ? patchHistory(prev, id, p) : prev));
  };

  const openDraft = async (r: Recommendation) => {
    setOpen(r);
    setSubject(r.email_subject ?? '');
    setBody(r.email_body ?? '');
    if (r.email_subject || r.email_body) return;
    setDrafting(true);
    const { data, error } = await supabase.functions.invoke(FN, { body: { action: 'draft', recommendation_id: r.id } });
    setDrafting(false);
    if (error || !data) {
      toast({ title: t('dashboardPage.weekly.draftError'), variant: 'destructive' });
      return;
    }
    setSubject(data.subject ?? '');
    setBody(data.body ?? '');
    patch(r.id, { email_subject: data.subject ?? '', email_body: data.body ?? '' });
  };

  const dismiss = async (r: Recommendation) => {
    const { error } = await supabase.functions.invoke(FN, { body: { action: 'dismiss', recommendation_id: r.id } });
    if (error) toast({ title: t('dashboardPage.weekly.actionError'), variant: 'destructive' });
    else {
      setItems((prev) => prev?.filter((x) => x.id !== r.id) ?? prev);
      setWeeks((prev) => (prev ? removeFromHistory(prev, r.id) : prev));
    }
  };

  const email = open?.contact?.email?.trim() ?? '';
  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${email}\n\n${subject}\n\n${body}`);
      toast({ title: t('dashboardPage.weekly.copied') });
    } catch {
      toast({ title: t('dashboardPage.weekly.actionError'), variant: 'destructive' });
    }
  };

  const markSent = async () => {
    if (!open || !user || !open.contact) return;
    setBusy(true);
    try {
      await getOrCreateManualCampaign(user.id);
      const res = await addImporterToCrm(supabase, user.id, { ...open.contact, id: open.contact.id ?? open.buyer_contact_id });
      if (res !== 'added' && res !== 'duplicate') throw new Error(res);
      const { error } = await supabase.functions.invoke(FN, { body: { action: 'contacted', recommendation_id: open.id } });
      if (error) throw error;
      patch(open.id, { status: 'contacted', email_subject: subject, email_body: body });
      toast({ title: t(res === 'added' ? 'dashboardPage.weekly.crmAdded' : 'dashboardPage.weekly.crmDuplicate') });
      setOpen(null);
    } catch {
      toast({ title: t('dashboardPage.weekly.actionError'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="mb-6 flex items-center gap-2 rounded-[20px] border bg-white p-5 text-[14px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('dashboardPage.weekly.loading')}</p>;
  }
  // Non-premium or any error on the current list: show nothing (non-blocking).
  if (!items) return null;
  const visible = items.filter((r) => r.status !== 'dismissed');

  const card = (r: Recommendation) => {
    const contacted = r.status === 'contacted';
    return (
      <li key={r.id} className={`we-interactive-card flex min-w-0 flex-col gap-3 rounded-[20px] border p-4 sm:p-5 ${r.opportunity_id ? 'border-[#E8DACA] bg-[#FBF7F1]' : 'border-border bg-white'}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-display min-w-0 break-words text-[19px] font-bold leading-tight text-primary">{r.contact?.company_name ?? '—'}</h3>
          {r.opportunity_id && <span className="rounded-full bg-[#FBE3D4] px-2.5 py-1 text-[12px] font-bold text-[#9A2A08]">{t('dashboardPage.weekly.purchaseRequest')}</span>}
          {contacted && <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF9C8] px-2.5 py-1 text-[12px] font-bold text-[#3E5406]"><CheckCircle2 className="h-4 w-4" />{t('dashboardPage.weekly.contacted')}</span>}
        </div>
        {r.contact?.country && <p className="flex items-center gap-2 text-[14px] font-medium text-foreground"><CountryFlag emoji={getCountryFlag(r.contact.country)} />{countryLabel(r.contact.country)}</p>}
        {r.reason && <div className="rounded-[14px] bg-[#F6EFE4] p-3"><p className="mb-1 text-[12px] font-bold text-primary">{t('dashboardPage.weekly.why')}</p><p className="break-words text-[14px] leading-relaxed text-foreground">{r.reason}</p></div>}
        {!contacted && (
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <Button onClick={() => openDraft(r)} className="whitespace-normal text-left"><Mail className="h-4 w-4" />{t('dashboardPage.weekly.prepare')}</Button>
            <Button variant="ghost" onClick={() => dismiss(r)}><X className="h-4 w-4" />{t('dashboardPage.weekly.dismiss')}</Button>
          </div>
        )}
      </li>
    );
  };

  return (
    <>
    {!visible.length ? (profileIncomplete && (
      <p className="mb-6 rounded-[20px] border bg-white p-5 text-[14px] text-muted-foreground">
        {t('dashboardPage.weekly.completeProfile')} <Link to="/profile" className="font-medium text-primary">{t('dashboardPage.weekly.completeLink')}</Link>
      </p>
    )) : (
    <section className="mb-6 rounded-[24px] border border-border bg-card p-4 sm:p-5 lg:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-[#C8F031] text-[#2A0D10]"><Sparkles className="h-6 w-6" /></div>
          <div className="min-w-0">
            <h2 className="font-display text-[22px] sm:text-[24px] font-bold leading-tight text-primary">{t('dashboardPage.weekly.title')}</h2>
            <p className="mt-1 text-[14px] text-muted-foreground">{t('dashboardPage.weekly.subtitle')}</p>
          </div>
        </div>
        <span className="rounded-full bg-[#EEF9C8] px-3 py-1.5 text-[13px] font-bold text-[#3E5406]">{t('dashboardPage.weekly.count', { count: visible.length })}</span>
      </div>
      {profileIncomplete && (
        <p className="mb-4 rounded-[14px] bg-[#F6EFE4] p-3 text-[14px] text-muted-foreground">
          {t('dashboardPage.weekly.completeProfile')} <Link to="/profile" className="font-semibold text-primary underline">{t('dashboardPage.weekly.completeLink')}</Link>
        </p>
      )}
      <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {visible.map(card)}
      </ul>
    </section>
    )}

    <section className="mb-6 rounded-[24px] border border-border bg-card p-4 sm:p-5">
      <button type="button" onClick={toggleHistory} aria-expanded={historyOpen} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#F6EFE4] text-primary"><History className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block font-display text-[18px] font-bold leading-tight text-primary">{t('dashboardPage.weekly.history.title')}</span>
            <span className="block text-[14px] text-muted-foreground">{t('dashboardPage.weekly.history.toggle')}</span>
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
      </button>
      {historyOpen && (
        <div className="mt-4 space-y-3">
          {weeks?.length === 0 && !historyLoading && !historyError && (
            <p className="text-[14px] text-muted-foreground">{t('dashboardPage.weekly.history.empty')}</p>
          )}
          {weeks?.map((w) => {
            const expanded = openWeeks.has(w.weekStart);
            const counts = weekCounts(w.items);
            return (
              <div key={w.weekStart} className="rounded-[18px] border border-border bg-white">
                <button type="button" onClick={() => toggleWeek(w.weekStart)} aria-expanded={expanded} className="flex w-full flex-wrap items-center justify-between gap-2 p-3 sm:p-4 text-left">
                  <span className="text-[15px] font-bold text-primary">{t('dashboardPage.weekly.history.week', { date: formatDateOnly(w.weekStart) })}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EEF9C8] px-2.5 py-1 text-[12px] font-bold text-[#3E5406]">{t('dashboardPage.weekly.history.contactedCount', { count: counts.contacted })}</span>
                    <span className="rounded-full bg-[#F6EFE4] px-2.5 py-1 text-[12px] font-bold text-primary">{t('dashboardPage.weekly.history.pendingCount', { count: counts.pending })}</span>
                    <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </span>
                </button>
                {expanded && <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3 border-t border-border p-3 sm:p-4">{w.items.map(card)}</ul>}
              </div>
            );
          })}
          {historyLoading && <p className="flex items-center gap-2 text-[14px] text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('dashboardPage.weekly.history.loading')}</p>}
          {historyError && !historyLoading && (
            <p className="flex flex-wrap items-center gap-3 text-[14px] text-muted-foreground">
              {t('dashboardPage.weekly.history.error')}
              <Button variant="outline" size="sm" onClick={() => loadHistory(weeks?.length ? nextBefore : null)}>{t('dashboardPage.weekly.history.retry')}</Button>
            </p>
          )}
          {nextBefore && !historyLoading && !historyError && (
            <Button variant="outline" size="sm" onClick={() => loadHistory(nextBefore)}>{t('dashboardPage.weekly.history.more')}</Button>
          )}
        </div>
      )}
    </section>

      <Dialog open={!!open} onOpenChange={(o) => !o && !busy && setOpen(null)}>
        <DialogContent className="max-w-[680px] max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{open?.contact?.company_name ?? t('dashboardPage.weekly.title')}</DialogTitle>
            <DialogDescription>{t('dashboardPage.weekly.dialogDesc')}</DialogDescription>
          </DialogHeader>
          {drafting ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t('dashboardPage.weekly.drafting')}</p>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-[13px] font-semibold text-muted-foreground">{t('dashboardPage.weekly.to')}</p>
                <p className="text-[14px] break-all text-foreground">{email || t('dashboardPage.weekly.noEmail')}</p>
              </div>
              <div>
                <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t('dashboardPage.weekly.subject')}</p>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div>
                <p className="mb-1 text-[13px] font-semibold text-muted-foreground">{t('dashboardPage.weekly.body')}</p>
                <Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm" disabled={!email}>
                  <a href={email ? mailto : undefined}><Mail className="mr-1 h-3.5 w-3.5" />{t('dashboardPage.weekly.openMail')}</a>
                </Button>
                {canUseGmail && open && <GmailComposer key={open.id} source={{ kind: 'weekly', id: open.id }} email={email} initialSubject={subject} initialBody={body} onSent={() => { patch(open.id, { status: 'contacted' }); setOpen(null); }} />}
                <Button variant="outline" size="sm" onClick={copy}><Copy className="mr-1 h-3.5 w-3.5" />{t('dashboardPage.weekly.copy')}</Button>
              </div>
            </div>
          )}
          <DialogFooter className="flex-col items-stretch gap-2 sm:flex-col">
            <p className="text-xs text-muted-foreground">{t('dashboardPage.weekly.sentHint')}</p>
            <Button onClick={markSent} disabled={busy || drafting}>
              {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
              {t('dashboardPage.weekly.markSent')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
