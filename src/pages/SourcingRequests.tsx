import { CreditPacks } from '@/components/billing/CreditPacks';
import { BrandLoading } from '@/components/BrandLoading';
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCredits } from '@/hooks/useCredits';
import { useSubscription } from '@/hooks/useSubscription';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Target, Loader2, Clock, CheckCircle2, Archive, FileSearch, Eye, Check, ChevronsUpDown } from 'lucide-react';
import { StatesMultiSelect } from '@/components/sourcing/StatesMultiSelect';
import { SourcingResultsDialog } from '@/components/sourcing/SourcingResultsDialog';
import { PremiumOnlyState } from '@/components/PremiumOnlyState';
import { formatDateLong } from '@/lib/format';
import { COUNTRIES } from '@/components/importers/country-data';

// Build a lookup: lowercased DB country name/alias -> { fr, en } display label
const COUNTRY_LABELS: Record<string, { fr: string; en: string }> = (() => {
  const map: Record<string, { fr: string; en: string }> = {};
  for (const c of COUNTRIES) {
    const labels = { fr: c.name, en: c.englishName };
    const keys = new Set<string>([c.name, c.englishName, ...(c.dbAliases || [])]);
    for (const k of keys) {
      if (!k) continue;
      map[k.trim().toLowerCase()] = labels;
    }
  }
  return map;
})();

// Build a lookup: lowercased DB country name/alias -> canonical group key.
// Used to merge DB rows that point to the same real-world country (e.g.
// "United States" + "USA" → one "États-Unis" entry).
const COUNTRY_GROUP_KEY: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const c of COUNTRIES) {
    const group = (c.englishName || c.name).trim();
    const keys = new Set<string>([c.name, c.englishName, ...(c.dbAliases || [])]);
    for (const k of keys) {
      if (!k) continue;
      map[k.trim().toLowerCase()] = group;
    }
  }
  return map;
})();

function translateCountry(raw: string, lang: string): string {
  if (!raw) return raw;
  const entry = COUNTRY_LABELS[raw.trim().toLowerCase()];
  if (!entry) return raw;
  return lang.startsWith('en') ? entry.en : entry.fr;
}

/** Minimum enriched importer profiles for a market to be offered. */
const MIN_ENRICHED_PER_COUNTRY = 50;

interface SourcingRequest {
  id: string;
  target_market: string;
  status: 'pending' | 'in_progress' | 'validated' | 'archived';
  admin_note: string | null;
  result_file_url: string | null;
  result_file_name: string | null;
  result_file_format: string | null;
  validated_at: string | null;
  created_at: string;
  result_json: any | null;
  result_summary: string | null;
  states_filter: string[] | null;
  error_message: string | null;
}

// Country names (as stored in buyer_contacts, lowercased) that require a state filter.
// Only the United States are split by state — every other market is searched at the
// country level.
const STATES_REQUIRED_NAMES = new Set([
  'united states', 'usa',
]);

const STATUS_VARIANTS: Record<string, 'default' | 'secondary' | 'outline'> = {
  pending: 'secondary',
  in_progress: 'outline',
  validated: 'default',
  archived: 'secondary',
};

export default function SourcingRequests() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const { hasPaidAccess, loading: subLoading } = useSubscription();
  const { searchCredits, consumeSearchCredit, noCreditsMessage, resetDateLabel } = useCredits();
  const [requests, setRequests] = useState<SourcingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [market, setMarket] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [activeReq, setActiveReq] = useState<SourcingRequest | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [countryOptions, setCountryOptions] = useState<{ canonical: string; variants: string[] }[]>([]);

  // Only markets with at least MIN_ENRICHED_PER_COUNTRY enriched importer
  // profiles are offered; new markets appear automatically once they qualify.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await (supabase.rpc as any)('get_enriched_country_counts');
      if (cancelled || error || !data) return;
      const groups = new Map<string, { canonical: string; variants: Set<string>; count: number }>();
      for (const row of data as { country: string; enriched_count: number }[]) {
        const raw = row.country;
        const trimmed = raw?.trim();
        if (!trimmed) continue;
        const canonical = COUNTRY_GROUP_KEY[trimmed.toLowerCase()] ?? trimmed;
        const key = canonical.toLowerCase();
        if (!groups.has(key)) groups.set(key, { canonical, variants: new Set(), count: 0 });
        const g = groups.get(key)!;
        g.variants.add(raw);
        g.count += Number(row.enriched_count) || 0;
      }
      setCountryOptions(
        Array.from(groups.values())
          .filter(g => g.count >= MIN_ENRICHED_PER_COUNTRY)
          .map(g => ({ canonical: g.canonical, variants: Array.from(g.variants) })),
      );
    })();
    return () => { cancelled = true; };
  }, []);

  const fetchRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('sourcing_requests')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) console.error(error);
    setRequests((data as any) || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  // Realtime refresh on status changes
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`sourcing-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sourcing_requests', filter: `user_id=eq.${user.id}` }, () => {
        fetchRequests();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, fetchRequests]);

  const selectedOption = countryOptions.find(c => c.canonical === market);
  const needsStates = !!selectedOption && STATES_REQUIRED_NAMES.has(selectedOption.canonical.toLowerCase());
  const countryDbNames = selectedOption ? selectedOption.variants : [];

  const en = i18n.language.startsWith('en');
  const retryMessage = en ? 'Processing failed. Check your credits before retrying.' : 'Traitement interrompu. Vérifiez vos crédits avant de réessayer.';
  const processRequest = async (id: string) => {
    try {
      const { error, data } = await supabase.functions.invoke('process-sourcing-request', {
        body: { sourcing_request_id: id },
      });
      if (error || !data?.ok) throw error || new Error('Processing failed');
      toast({ title: en ? 'Search ready' : 'Recherche disponible' });
    } catch {
      toast({ title: t('common.error'), description: retryMessage, variant: 'destructive' });
    } finally {
      await fetchRequests();
    }
  };

  const handleSubmit = async () => {
    if (!user || !market) return;
    if (needsStates && states.length === 0) {
      toast({ title: t('common.error'), description: t('sourcing.states.required'), variant: 'destructive' });
      return;
    }
    if (searchCredits <= 0) {
      toast({ title: t('sourcing.toast.noCredit'), description: noCreditsMessage('search'), variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      const { data: inserted, error } = await supabase
        .from('sourcing_requests')
        .insert({
          user_id: user.id,
          target_market: market,
          states_filter: needsStates ? states : null,
        })
        .select('id')
        .single();
      if (error) throw error;
      try {
        await supabase.functions.invoke('notify-sourcing-submission', {
          body: { requestId: inserted?.id, userEmail: user.email, targetMarket: market },
        });
      } catch (e) { console.error(e); }
      setOpen(false);
      setMarket('');
      setStates([]);
      toast({ title: t('sourcing.processing.label') });
      await processRequest(inserted.id);
    } catch (e) {
      console.error(e);
      toast({ title: t('common.error'), description: t('sourcing.toast.error'), variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (req: SourcingRequest) => {
    if (!req.result_file_url) return;
    setDownloadingId(req.id);
    try {
      const { data, error } = await supabase
        .storage
        .from('sourcing-results')
        .createSignedUrl(req.result_file_url, 60 * 10);
      if (error || !data?.signedUrl) throw error;
      window.open(data.signedUrl, '_blank');
    } catch (e) {
      console.error(e);
      toast({ title: t('common.error'), description: t('sourcing.toast.downloadError'), variant: 'destructive' });
    } finally {
      setDownloadingId(null);
    }
  };

  const marketLabel = (value: string) => translateCountry(value, i18n.language);

  if (subLoading) {
    return (
      <BrandLoading compact />
    );
  }

  if (!hasPaidAccess) {
    return (
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <PremiumOnlyState />
      </div>
    );
  }

  return (
    <div className="we-page-shell">
      <div className="we-page-header">
        <div>
          <h1 className="we-page-title text-foreground">{t('sourcing.title')}</h1>
          <p className="text-muted-foreground mt-2">{t('sourcing.subtitle')}</p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Target className="h-4 w-4 mr-2" />
              {t('sourcing.cta')}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t('sourcing.dialog.title')}</DialogTitle>
              <DialogDescription>{t('sourcing.dialog.description')}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <label className="text-sm font-medium mb-1.5 block">{t('sourcing.dialog.marketLabel')}</label>
                <Popover modal open={marketOpen} onOpenChange={setMarketOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" aria-expanded={marketOpen} className="w-full justify-between font-normal">
                      <span className={market ? '' : 'text-muted-foreground'}>
                        {market ? translateCountry(market, i18n.language) : t('sourcing.dialog.marketPlaceholder')}
                      </span>
                      <ChevronsUpDown className="h-4 w-4 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder={t('sourcing.dialog.marketSearch')} />
                      <CommandList className="max-h-[280px]" onWheel={(e) => e.stopPropagation()}>
                        <CommandEmpty>{t('sourcing.dialog.marketNoResult')}</CommandEmpty>
                        <CommandGroup>
                          {[...countryOptions]
                            .sort((a, b) =>
                              translateCountry(a.canonical, i18n.language).localeCompare(
                                translateCountry(b.canonical, i18n.language),
                                i18n.language
                              )
                            )
                            .map(c => (
                              <CommandItem
                                key={c.canonical}
                                value={translateCountry(c.canonical, i18n.language)}
                                onSelect={() => { setMarket(c.canonical); setStates([]); setMarketOpen(false); }}
                              >
                                <Check className={`mr-2 h-4 w-4 ${market === c.canonical ? 'opacity-100' : 'opacity-0'}`} />
                                {translateCountry(c.canonical, i18n.language)}
                              </CommandItem>
                            ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              {needsStates && (
                <div>
                  <label className="text-sm font-medium mb-1.5 block">
                    {t('sourcing.states.label')} <span className="text-destructive">*</span>
                  </label>
                  <StatesMultiSelect
                    countryNames={countryDbNames}
                    value={states}
                    onChange={setStates}
                    max={3}
                  />
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t('sourcing.dialog.creditRemaining')}</span>
                <Badge variant={searchCredits > 0 ? 'default' : 'secondary'}>{searchCredits}</Badge>
              </div>
              {searchCredits <= 0 && <p className="text-sm text-destructive">{noCreditsMessage('search')}</p>}
              {searchCredits > 0 && !market && (
                <p className="text-sm text-muted-foreground text-center">{t('sourcing.dialog.selectMarketHint')}</p>
              )}
              {searchCredits <= 0 && <CreditPacks kind="search" />}
              <Button className="w-full" disabled={!market || searchCredits <= 0 || submitting || (needsStates && states.length === 0)} onClick={handleSubmit}>
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Target className="h-4 w-4 mr-2" />}
                {t('sourcing.dialog.submit')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <CreditPacks kind="search" />
      <Card className="we-credit-panel mb-6">
        <CardContent className="py-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">{t('sourcing.monthlyCredit')}</p>
            <p className="text-xs text-muted-foreground">{t('sourcing.resetOn', { date: resetDateLabel })}</p>
          </div>
          <span className="we-credit-number">{searchCredits}</span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('sourcing.history')}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileSearch className="h-12 w-12 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">{t('sourcing.empty')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map(req => (
                <div key={req.id} className="border rounded-2xl bg-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{marketLabel(req.target_market)}</span>
                      {req.states_filter && req.states_filter.length > 0 && (
                        <span className="text-xs text-muted-foreground">
                          ({req.states_filter.join(', ')})
                        </span>
                      )}
                      <Badge variant={STATUS_VARIANTS[req.status]}>
                        {req.status === 'pending' && !req.error_message && <Clock className="h-3 w-3 mr-1" />}
                        {req.status === 'in_progress' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                        {req.status === 'validated' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                        {req.status === 'archived' && <Archive className="h-3 w-3 mr-1" />}
                        {req.status === 'pending' && req.error_message
                          ? (en ? 'Stopped' : 'Interrompue')
                          : t(`sourcing.status.${req.status}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('sourcing.requestedOn', { date: formatDateLong(req.created_at) })}
                    </p>
                    {req.status === 'pending' && !req.error_message && (
                      <p className="text-xs text-muted-foreground mt-1 italic">{t('sourcing.waitingMessage')}</p>
                    )}
                    {req.status === 'in_progress' && (
                      <p className="text-xs text-muted-foreground mt-1 italic">{t('sourcing.processing.label')}</p>
                    )}
                    {req.status === 'pending' && req.error_message && (
                      <div className="mt-2">
                        <p className="text-xs text-destructive">
                          {req.error_message.includes('Crédit') ? noCreditsMessage('search') : retryMessage}
                        </p>
                        {searchCredits > 0 && <Button variant="outline" size="sm" className="mt-2" disabled={submitting}
                          onClick={async () => {
                            setSubmitting(true);
                            try { await processRequest(req.id); } finally { setSubmitting(false); }
                          }}>
                          {en ? 'Retry (1 credit)' : 'Réessayer (1 crédit)'}
                        </Button>}
                      </div>
                    )}
                    {req.admin_note && (
                      <p className="text-xs mt-2 p-2 bg-muted rounded">{req.admin_note}</p>
                    )}
                  </div>
                  {req.status === 'validated' && (req.result_json || req.result_file_url) && (
                    <Button
                      size="sm"
                      disabled={downloadingId === req.id}
                      onClick={() => {
                        if (req.result_json) {
                          setActiveReq(req);
                          setResultsOpen(true);
                        } else {
                          handleDownload(req);
                        }
                      }}
                    >
                      {downloadingId === req.id
                        ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        : <Eye className="h-4 w-4 mr-2" />}
                      {t('sourcing.results.viewBtn')}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <SourcingResultsDialog
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        summary={activeReq?.result_summary ?? null}
        resultJson={activeReq?.result_json ?? null}
        marketLabel={activeReq ? marketLabel(activeReq.target_market) : ''}
        requestId={activeReq?.id ?? null}
      />
    </div>
  );
}