import { sharedImporterCredits } from '@/lib/monetization';
import { CreditPacks, useBillingCopy } from '@/components/billing/CreditPacks';
import { CountryFlag } from '@/components/CountryFlag';
import { getCountryFlag } from '@/lib/country-flag';
import { BrandLoading } from '@/components/BrandLoading';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { CountrySelector, COUNTRIES as COUNTRY_LIST } from '@/components/importers/CountrySelector';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ExternalLink, Mail, ChevronLeft, ChevronRight, Target, Loader2, Copy, Check, Download, ChevronDown, Search, Sparkles, UserPlus, Phone, Building2, Eye, CalendarDays } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useAddImporterToCrm } from '@/components/importers/use-add-importer-to-crm';
import { Input } from '@/components/ui/input';
import { ImporterCountryPicker } from '@/components/importers/ImporterCountryPicker';
import { exportCap, exportCount, boundedSelection, updateSelection, firstResultIds } from '@/components/importers/importer-selection';
import * as XLSX from 'xlsx';
import { buildExportEmailColumns, isUuid, splitEmails } from '@/lib/contact-emails';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { useCredits } from '@/hooks/useCredits';
import { useTranslation } from 'react-i18next';
import { safeWebsiteUrl } from '@/lib/website-url';
import { ImporterProfileSheet } from '@/components/importers/ImporterProfileSheet';
import { EnrichmentActivityCard } from '@/components/importers/EnrichmentActivityCard';
import { EMPTY_WINE_PARIS_FILTERS, hasWineParis2027, wineParisFilterPayload, type WineParisFilters } from '@/lib/wine-paris-2027';
const CopyButton = ({ value }: { value: string }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      onClick={handleCopy}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:border-border hover:bg-[#F6EFE4] hover:text-primary transition-colors"
      title={t('importers.table.copy')}
    >
      {copied ? <Check className="h-4 w-4 text-[#4F6B0A]" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};

interface BuyerContact {
  id: string;
  company_name: string;
  country: string;
  trade_shows?: string[] | null;
  email: string;
  website_url?: string;
  street?: string;
  city?: string;
  postal_code?: string;
  phone?: string;
  state?: string;
  Address?: string;
  Facebook?: string;
  Instagram?: string;
  LinkedIn?: string;
  created_at: string;
  updated_at: string;
  profile_highlights?: string[];
}


const COUNTRY_EN_TO_FR: Record<string, string> = {};
// Built lazily after COUNTRIES is defined below
const translateCountry = (englishName: string): string => {
  if (Object.keys(COUNTRY_EN_TO_FR).length === 0) {
    COUNTRIES.forEach(c => { COUNTRY_EN_TO_FR[c.englishName] = c.name; });
  }
  return COUNTRY_EN_TO_FR[englishName] || englishName;
};
const COUNTRIES = COUNTRY_LIST;
const ALL_WINE_PARIS_FILTER = '__all__';

function WineParisFilterSelect({ label, value, allLabel, options, onChange }: {
  label: string;
  value: string;
  allLabel: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return <div className="space-y-1.5">
    <label className="text-sm font-medium text-foreground">{label}</label>
    <Select value={value || ALL_WINE_PARIS_FILTER} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-10 bg-background">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_WINE_PARIS_FILTER}>{allLabel}</SelectItem>
        {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

const Importers = () => {
  const { t, i18n } = useTranslation();
  const billingCopy = useBillingCopy();
  const localeCode = i18n.language.startsWith('en') ? 'en-US' : 'fr-FR';
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const contactsSectionRef = useRef<HTMLDivElement>(null);
  const [totalDbContacts, setTotalDbContacts] = useState<number>(0);
  const [contacts, setContacts] = useState<BuyerContact[]>([]);
  const [activeContact, setActiveContact] = useState<BuyerContact | null>(null);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [wineParisOnly, setWineParisOnly] = useState(false);
  const [wineParisFilters, setWineParisFilters] = useState<WineParisFilters>({ ...EMPTY_WINE_PARIS_FILTERS });
  const wineParisFiltersKey = JSON.stringify(wineParisFilters);
  useEffect(() => {
    const h = setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => clearTimeout(h);
  }, [searchInput]);
  useEffect(() => { setSearchInput(''); setSearchQuery(''); }, [selectedCountry]);
  const [sourcingOpen, setSourcingOpen] = useState(false);
  const [sourcingMarket, setSourcingMarket] = useState('');
  const [sourcingLoading, setSourcingLoading] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const {
    hasPaidAccess,
    loading: subscriptionLoading
  } = useSubscription();
  const {
    searchCredits,
    consumeSearchCredit,
    noCreditsMessage,
    exportCredits,
    consumeExportCredits,
    refetch: refreshCredits,
    resetDateLabel,
  } = useCredits();

  const cap = sharedImporterCredits ? 500 : exportCap(exportCredits);
  const [partialOpen, setPartialOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const operationRef = useRef(false);
  const filterRef = useRef('');
  filterRef.current = `${selectedCountry}|${searchQuery}|${wineParisOnly}|${wineParisFiltersKey}`;
  const capRef = useRef(cap);
  capRef.current = cap;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  useEffect(() => { setSelectedIds(new Set()); }, [selectedCountry, searchQuery, wineParisOnly, wineParisFiltersKey]);
  useEffect(() => { setSelectedIds(prev => boundedSelection(prev, cap)); }, [cap]);
  const boundedIds = boundedSelection(selectedIds, cap);
  const effectiveSelectionCount = boundedIds.size;
  const pageIds = contacts.map(c => c.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every(id => boundedIds.has(id));
  const somePageSelected = pageIds.some(id => boundedIds.has(id));
  const toggleRow = (id: string, checked: boolean) => {
    if (operationRef.current) return;
    setSelectedIds(prev => updateSelection(prev, [id], checked, cap));
  };
  const togglePage = (checked: boolean) => {
    if (operationRef.current) return;
    setSelectedIds(prev => updateSelection(prev, pageIds, checked, cap));
  };
  const clearSelection = () => setSelectedIds(new Set());
  const selectFirstContacts = async () => {
    const country = COUNTRIES.find(c => c.code === selectedCountry);
    const count = exportCount(cap, totalCount);
    if ((!country && !wineParisOnly) || !count || operationRef.current) return;
    operationRef.current = true;
    setSelecting(true);
    const filter = filterRef.current;
    try {
      const ids = await firstResultIds(count, async (offset, limit) => {
        if (filterRef.current !== filter) throw new Error('Filters changed');
        const res = await (supabase.rpc as any)(wineParisOnly ? 'filter_wp27_contacts' : 'search_buyer_contacts', {
          _countries: country?.dbAliases ?? [], _q: searchQuery || '', _offset: offset, _limit: limit,
          ...(wineParisOnly ? { _filters: wineParisFilterPayload(wineParisFilters) } : {}),
        }).select('row_data->>id');
        if (res.error) throw res.error;
        return (res.data ?? []).map((row: {id: string}) => row.id);
      });
      if (filterRef.current === filter) setSelectedIds(boundedSelection(ids, capRef.current));
    } catch (error) {
      toast({ title: t('common.error'), description: t('importers.loadError'), variant: 'destructive' });
    } finally { operationRef.current = false; setSelecting(false); }
  };

  const handleSourcingSubmit = async () => {
    if (!user || !sourcingMarket) return;
    if (searchCredits <= 0) {
      toast({
        title: t('importers.sourcing.creditExhausted'),
        description: noCreditsMessage('search'),
        variant: 'destructive',
      });
      return;
    }
    setSourcingLoading(true);
    try {
      const selected = COUNTRY_LIST.find((c) => c.code === sourcingMarket);
      // Always store the English canonical name so it matches buyer_contacts.country
      // (which is in English). Display layer translates back to FR if needed.
      const canonicalMarket =
        selected?.englishName || selected?.name || sourcingMarket;
      const { data: inserted, error: insertError } = await supabase
        .from('sourcing_requests')
        .insert({
          user_id: user.id,
          target_market: canonicalMarket,
        })
        .select('id')
        .single();
      if (insertError) throw insertError;

      // Fire admin notification (non-blocking)
      try {
        await supabase.functions.invoke('notify-sourcing-submission', {
          body: {
            requestId: inserted?.id,
            userEmail: user.email,
            targetMarket: canonicalMarket,
          },
        });
      } catch (e) {
        console.error('notify-sourcing-submission failed', e);
      }
      // Trigger automatic processing (non-blocking — function decrements credit itself)
      supabase.functions.invoke('process-sourcing-request', {
        body: { sourcing_request_id: inserted?.id },
      }).catch((e) => console.error('process-sourcing-request failed', e));
      setSourcingOpen(false);
      setSourcingMarket('');
      toast({ title: t('importers.sourcing.successTitle'), description: t('importers.sourcing.successDescription') });
    } catch (error) {
      console.error('Sourcing request error:', error);
      toast({ title: t('common.error'), description: t('importers.sourcing.errorSubmit'), variant: 'destructive' });
    } finally {
      setSourcingLoading(false);
    }
  };
  const fetchContacts = async (countryCode: string, page = 1, limit = 20) => {
    if (!countryCode && !wineParisOnly) {
      setContacts([]);
      setTotalCount(0);
      return;
    }
    setLoading(true);
    try {
      const from = (page - 1) * limit;
      const to = from + limit - 1;

      // Find the English name from the country code
      const country = COUNTRIES.find(c => c.code === countryCode);
      if (!country && !wineParisOnly) {
        setContacts([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }
      let data: any[] | null = null;
      let error: any = null;
      let count: number | null = null;
      {
        // Server-side ordering: enriched profiles first, then alphabetical.
        const res = await (supabase.rpc as any)(wineParisOnly ? 'filter_wp27_contacts' : 'search_buyer_contacts', {
          _countries: country?.dbAliases ?? [], _q: searchQuery || '', _offset: from, _limit: limit,
          ...(wineParisOnly ? { _filters: wineParisFilterPayload(wineParisFilters) } : {}),
        });
        error = res.error;
        const rows = (res.data ?? []) as Array<{ row_data: any; total_count: number }>;
        data = rows.map(r => r.row_data);
        count = rows[0]?.total_count ?? 0;
      }
      if (error) {
        console.error('Error fetching contacts:', error);
        toast({
          title: t('common.error'),
          description: t('importers.loadError'),
          variant: 'destructive'
        });
        return;
      }
      setContacts(data || []);
      setTotalCount(count || 0);
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: t('common.error'),
        description: t('importers.genericError'),
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    setCurrentPage(1);
    fetchContacts(selectedCountry, 1, itemsPerPage);
  }, [selectedCountry, itemsPerPage, searchQuery, wineParisOnly, wineParisFiltersKey]);
  useEffect(() => {
    fetchContacts(selectedCountry, currentPage, itemsPerPage);
  }, [currentPage]);
  useEffect(() => {
    if (selectedCountry && contactsSectionRef.current) {
      // Defer to next frame so the section is rendered before scrolling.
      requestAnimationFrame(() => {
        contactsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [selectedCountry]);
  const performExport = async (limit: number, mode: 'country' | 'selection' = 'country', format: 'csv' | 'xlsx' = 'xlsx') => {
    limit = exportCount(cap, Math.min(limit, mode === 'selection' ? boundedIds.size : totalCount));
    if ((!selectedCountry && !wineParisOnly) || limit <= 0 || operationRef.current) return;
    const country = COUNTRIES.find(c => c.code === selectedCountry);
    if (!country && !wineParisOnly) return;
    operationRef.current = true;
    setExporting(true);
    try {
      let data: any[] | null = null;
      if (mode === 'selection') {
        // Fetch only selected ids (cap to `limit` after sort for partial case)
        const ids = Array.from(boundedIds).slice(0, limit);
        const chunks: string[][] = [];
        for (let i = 0; i < ids.length; i += 500) chunks.push(ids.slice(i, i + 500));
        const results: any[] = [];
        for (const chunk of chunks) {
          const { data: rows, error } = await supabase
            .from('buyer_contacts')
            .select('*')
            .in('id', chunk);
          if (error) {
            console.error('Error fetching selected contacts:', error);
            toast({ title: t('common.error'), description: t('importers.exportError'), variant: 'destructive' });
            return;
          }
          if (rows) results.push(...rows);
        }
        results.sort((a, b) => (a.company_name || '').localeCompare(b.company_name || ''));
        data = results.slice(0, limit);
      } else {
        let rows: any[] | null = null;
        let error: any = null;
        {
          // Same order as the list (enriched first, then alphabetical).
          // The RPC caps at 100 rows per call, so page through it.
          const PAGE = 100;
          const collected: any[] = [];
          let offset = 0;
          while (collected.length < limit) {
            const res = await (supabase.rpc as any)(wineParisOnly ? 'filter_wp27_contacts' : 'search_buyer_contacts', {
              _countries: country?.dbAliases ?? [], _q: searchQuery || '', _offset: offset, _limit: Math.min(PAGE, limit - collected.length),
              ...(wineParisOnly ? { _filters: wineParisFilterPayload(wineParisFilters) } : {}),
            });
            if (res.error) { error = res.error; break; }
            const pageRows = (res.data ?? []).map((r: any) => r.row_data);
            collected.push(...pageRows);
            if (pageRows.length < PAGE) break;
            offset += PAGE;
          }
          rows = collected;
        }
        if (error) {
          console.error('Error fetching data for export:', error);
          toast({ title: t('common.error'), description: t('importers.exportError'), variant: 'destructive' });
          return;
        }
        data = rows;
      }

      // One batch RPC (max 500 ids per call) for enrichment emails; never per-contact profile calls.
      const exportIds = Array.from(new Set<string>((data || []).map(c => c?.id).filter(isUuid)));
      if (!exportIds.length || exportIds.length !== data?.length) throw Error('Invalid export rows');
      const enrichmentById = new Map<string, any>();
      for (let i = 0; i < exportIds.length; i += 500) {
        const { data: extra, error: extraError } = await (supabase.rpc as any)('get_importer_export_contacts', { _ids: exportIds.slice(i, i + 500) });
        if (extraError) {
          console.error('Error fetching export enrichment:', extraError);
          toast({ title: t('common.error'), description: t('importers.exportError'), variant: 'destructive' });
          return;
        }
        for (const row of extra ?? []) enrichmentById.set(row.buyer_contact_id, row);
      }
      data = (data || []).map(c => ({ ...c, ...buildExportEmailColumns(c?.email, enrichmentById.get(c?.id)) }));
      const headers = ['company_name', 'country', 'city', 'email', 'emails_additionnels', 'decideurs', 'emails_decideurs', 'phone', 'website_url', 'street', 'postal_code', 'state'];
      const fileBase = `contacts_${selectedCountry || 'wine_paris_2027'}_${new Date().toISOString().split('T')[0]}`;

      let blob: Blob;
      if (format === 'xlsx') {
        const rows = (data || []).map(contact =>
          headers.map(header => ((contact as any)[header] ?? '').toString())
        );
        const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        worksheet['!cols'] = headers.map(h => ({ wch: Math.max(h.length + 2, 18) }));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Contacts');
        blob = new Blob([XLSX.write(workbook, {type: 'array', bookType: 'xlsx'})], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      } else {
        const DELIM = ';';
        const csvContent = [
          'sep=;',
          headers.join(DELIM),
          ...(data || []).map(contact =>
            headers.map(header => {
              const value = (contact as any)[header] || '';
              return `"${value.toString().replace(/"/g, '""')}"`;
            }).join(DELIM)
          ),
        ].join('\r\n');

        blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' });
      }

      // Prepare the entire file before billing. A retry of the same IDs is free on the shared ledger.
      let remaining: number;
      if (sharedImporterCredits) {
        const {data: receipt, error} = await (supabase.rpc as any)('charge_importer_export', {_ids: exportIds});
        if (error?.message?.includes('insufficient credits')) {
          toast({ title: t('common.error'), description: i18n.language.startsWith('fr')
            ? 'Solde insuffisant pour les nouveaux contacts. Réduisez la sélection ou rechargez vos crédits.'
            : 'Not enough credits for new contacts. Select fewer contacts or add credits.', variant:'destructive' });
          return;
        }
        if (error || !Number.isInteger(receipt?.credits_remaining)) throw error ?? Error('Missing receipt');
        remaining = receipt.credits_remaining;
        void refreshCredits();
      } else {
        const consume = await consumeExportCredits(exportIds.length);
        if (!consume.ok) {
          toast({ title: t('common.error'), description: t('importers.exportCredits.quotaExhausted', {date:resetDateLabel}), variant:'destructive' });
          return;
        }
        remaining = consume.remaining;
      }
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = `${fileBase}.${format}`;
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }

      toast({
        title: t('common.success'),
        description: t('importers.exportCredits.successWithRemaining', {
          exported: data?.length ?? limit,
          remaining,
        }),
      });
      clearSelection();
    } catch (error) {
      console.error('Error during export:', error);
      toast({ title: t('common.error'), description: t('importers.exportFailure'), variant: 'destructive' });
    } finally {
      operationRef.current = false;
      setExporting(false);
    }
  };

  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const { add: addToCrm, stateFor: crmStateFor } = useAddImporterToCrm();

  const handleDownloadClick = () => {
    if (!hasPaidAccess) {
      toast({ title: t('common.error'), description: t('importers.exportCredits.paidOnly'), variant: 'destructive' });
      return;
    }
    if (!sharedImporterCredits && exportCredits <= 0) {
      toast({
        title: t('common.error'),
        description: t('importers.exportCredits.quotaExhausted', { date: resetDateLabel }),
        variant: 'destructive',
      });
      return;
    }
    const count = effectiveSelectionCount;
    if (count > 0) {
      if (count > cap) {
        setPartialOpen(true);
        return;
      }
      // Export only the bounded explicit selection
      performExport(count, 'selection', exportFormat);
      return;
    }
    // No selection: bounded export of the current country results
    if (totalCount > cap) {
      setPartialOpen(true);
      return;
    }
    performExport(totalCount, 'country', exportFormat);
  };
  const totalPages = Math.ceil(totalCount / itemsPerPage);
  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalCount);
  const updateWineParisFilter = (key: keyof WineParisFilters, value: string) => {
    setWineParisFilters(prev => ({ ...prev, [key]: value === ALL_WINE_PARIS_FILTER ? '' : value }));
  };

  // Show loading state while checking subscription
  if (subscriptionLoading) {
    return <BrandLoading compact />;
  }

  return <div className="we-page-shell we-importer-directory">
      {/* Header */}
      <div className="we-page-header">
        <div>
          <h1 className="we-page-title text-foreground">{t('importers.title')}</h1>
          <p className="text-muted-foreground mt-2">
            {totalDbContacts > 0
              ? t('importers.subtitleWithCount', { count: totalDbContacts.toLocaleString(localeCode) })
              : t('importers.subtitleEmpty')}
          </p>
        </div>

        <Dialog open={sourcingOpen} onOpenChange={setSourcingOpen}>
            <DialogTrigger asChild>
              <Button variant="default" className="shrink-0">
                <Target className="h-4 w-4 mr-2" />
                {t('importers.sourcing.cta')}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t('importers.sourcing.title')}</DialogTitle>
                <DialogDescription>
                  {t('importers.sourcing.description')}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div>
                  <label className="text-sm font-medium mb-1.5 block">{t('importers.sourcing.marketLabel')}</label>
                  <Select value={sourcingMarket} onValueChange={setSourcingMarket}>
                    <SelectTrigger>
                      <SelectValue placeholder={t('importers.sourcing.marketPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRIES.map(c => (
                        <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('importers.sourcing.creditRemaining')}</span>
      <CreditPacks kind="search" />
                  <Badge variant={searchCredits > 0 ? 'default' : 'secondary'}>
                    {searchCredits}
                  </Badge>
                </div>
                {searchCredits <= 0 && (
                  <p className="text-sm text-destructive">{noCreditsMessage('search')}</p>
                )}
                <Button
                  className="w-full"
                  disabled={!sourcingMarket || searchCredits <= 0 || sourcingLoading}
                  onClick={handleSourcingSubmit}
                >
                  {sourcingLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Target className="h-4 w-4 mr-2" />}
                  {t('importers.sourcing.submit')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
      </div>

      {/* Compact market picker + search first */}
      <div className="we-filter-panel we-importer-search flex flex-col gap-3 sm:flex-row sm:items-center">
        <ImporterCountryPicker value={selectedCountry} onChange={setSelectedCountry} />
        <div className="relative flex-1 min-w-0 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('importers.search.placeholder')}
            aria-label={t('importers.search.placeholder')}
            disabled={!selectedCountry}
            className="pl-10 h-12 text-[15px]"
          />
        </div>
        <div className="flex items-center gap-2 self-center whitespace-nowrap">
          <Switch
            id="wine-paris-2027-filter"
            checked={wineParisOnly}
            onCheckedChange={setWineParisOnly}
            aria-label={t('importers.wineParis2027.filter')}
          />
          <label htmlFor="wine-paris-2027-filter" className="text-sm font-medium text-foreground">
            {t('importers.wineParis2027.filter')}
          </label>
        </div>
      </div>
      {wineParisOnly && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <WineParisFilterSelect
            label={t('importers.wineParis2027.region')}
            value={wineParisFilters.region}
            allLabel={t('importers.wineParis2027.allRegions')}
            options={['Languedoc', 'Roussillon', 'Loire', 'Bordeaux', 'Bourgogne', 'Vallée du Rhône', 'Provence', 'Champagne', 'Alsace', 'Sud Ouest', 'Beaujolais', 'Jura', 'Savoie', 'Corse'].map(value => ({ value, label: value }))}
            onChange={value => updateWineParisFilter('region', value)}
          />
          <WineParisFilterSelect
            label={t('importers.wineParis2027.product')}
            value={wineParisFilters.product}
            allLabel={t('importers.wineParis2027.allProducts')}
            options={[
              { value: 'Still wine - Red', label: t('importers.wineParis2027.products.stillRed') },
              { value: 'Still wine - Dry white', label: t('importers.wineParis2027.products.stillDryWhite') },
              { value: 'Still wine - Rosé', label: t('importers.wineParis2027.products.stillRose') },
              { value: 'Sparkling wine', label: t('importers.wineParis2027.products.sparkling') },
            ]}
            onChange={value => updateWineParisFilter('product', value)}
          />
          <WineParisFilterSelect
            label={t('importers.wineParis2027.culture')}
            value={wineParisFilters.culture}
            allLabel={t('importers.wineParis2027.allCultures')}
            options={[
              { value: 'Organic agriculture', label: t('importers.wineParis2027.cultures.organic') },
              { value: 'Biodynamic agriculture', label: t('importers.wineParis2027.cultures.biodynamic') },
              { value: 'Conventional agriculture', label: t('importers.wineParis2027.cultures.conventional') },
              { value: 'Sustainable agriculture', label: t('importers.wineParis2027.cultures.sustainable') },
              { value: 'Plain or natural', label: t('importers.wineParis2027.cultures.plain') },
            ]}
            onChange={value => updateWineParisFilter('culture', value)}
          />
          <WineParisFilterSelect
            label={t('importers.wineParis2027.price')}
            value={wineParisFilters.price}
            allLabel={t('importers.wineParis2027.allPrices')}
            options={[
              { value: 'Entry-level', label: t('importers.wineParis2027.prices.entry') },
              { value: 'Mid-range', label: t('importers.wineParis2027.prices.mid') },
              { value: 'Premium', label: t('importers.wineParis2027.prices.premium') },
              { value: 'Super Premium', label: t('importers.wineParis2027.prices.superPremium') },
            ]}
            onChange={value => updateWineParisFilter('price', value)}
          />
        </div>
      )}
      {!selectedCountry && !wineParisOnly && (
        <p className="mt-2 text-sm text-muted-foreground">{t('importerProfile.searchDisabledHint')}</p>
      )}
      {(selectedCountry || wineParisOnly) && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{t('importers.search.coverageHint')}</p>
      )}

      {/* Selected country info */}
      {(selectedCountry || wineParisOnly) && hasPaidAccess && <p className="mt-4 text-sm text-muted-foreground">{billingCopy.importerUsage}</p>}
      {(selectedCountry || wineParisOnly) && (
        <div ref={contactsSectionRef} className="we-importer-market flex items-center justify-between gap-3 mt-5 mb-3 scroll-mt-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-2 font-display text-[22px] leading-tight font-bold text-white">
              {selectedCountry ? <>
                <CountryFlag code={COUNTRIES.find(c => c.code === selectedCountry)?.isoA2} />
                {i18n.language.startsWith('en') ? COUNTRIES.find(c => c.code === selectedCountry)?.englishName : COUNTRIES.find(c => c.code === selectedCountry)?.name}
              </> : <>
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
                {t('importers.wineParis2027.allCountries')}
              </>}
            </span>
            <span className="rounded-full bg-[#6E252C] px-3 py-1.5 text-[13px] font-semibold text-white">
              {t('importers.selected.contactsCount', { count: totalCount })}
            </span>
            {selectedCountry && <Button variant="ghost" size="sm" onClick={() => setSelectedCountry('')} className="text-[12px] h-8 px-2 text-white hover:bg-[#6E252C] hover:text-white">
              {t('importers.selected.clearFilter')}
            </Button>}
          </div>
          {hasPaidAccess && contacts.length > 0 && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[12px] font-medium text-white">
                {t('importers.exportCredits.balance', { remaining: exportCredits })}
              </span>
              <div className="flex items-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadClick}
                  disabled={exporting || selecting || cap <= 0}
                  title={!sharedImporterCredits && exportCredits <= 0 ? t('importers.exportCredits.quotaExhausted', { date: resetDateLabel }) : undefined}
                  className="rounded-r-none bg-white text-primary"
                >
                  {exporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                  {(effectiveSelectionCount > 0
                    ? t('importers.exportCredits.downloadWithCount', { count: effectiveSelectionCount })
                    : t('importers.exportCredits.download'))} ({exportFormat.toUpperCase()})
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={exporting || selecting || cap <= 0}
                      className="rounded-l-none border-l-0 px-2 bg-white text-primary"
                      aria-label={t('importers.exportCredits.chooseFormat')}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setExportFormat('xlsx')}>
                      {t('importers.exportCredits.formatXlsx')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setExportFormat('csv')}>
                      {t('importers.exportCredits.formatCsv')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <Card className="we-importer-list overflow-hidden">
        {!selectedCountry && !wineParisOnly ? <div className="p-12 text-center text-muted-foreground">
            {t('importers.table.selectMarketHint')}
          </div> : loading ? <BrandLoading compact label={t('importers.loadingProtected')} /> : contacts.length === 0 ? <div className="p-12 text-center text-muted-foreground">
            {searchQuery ? t('importers.search.noResults') : wineParisOnly ? t('importers.wineParis2027.noResults') : t('importers.table.noResultsForCountry')}
          </div> : <>
            {/* Selection banner */}
            {hasPaidAccess && (
              <div className="we-importer-selection-bar bg-[#FBF7F1] border-b px-4 py-2.5 text-[13px] font-medium flex items-center justify-start gap-2 flex-wrap">
                {effectiveSelectionCount > 0 && <span>{t('importerProfile.selectedCount', {count: effectiveSelectionCount})}</span>}
                <Button variant="link" size="sm" disabled={selecting || exporting || cap === 0} onClick={selectFirstContacts}>
                  {selecting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t('importerProfile.selectUpTo', {count: exportCount(cap, totalCount)})}
                </Button>
                {effectiveSelectionCount > 0 && <Button variant="link" size="sm" disabled={selecting || exporting} onClick={clearSelection}>{t('importers.exportCredits.clearSelection')}</Button>}
              </div>
            )}
            {/* Table */}
            <div className="we-importer-table-wrap">
               <Table className="we-importer-table">
                <TableHeader>
                  <TableRow>
                    {hasPaidAccess && (
                      <TableHead className="we-importer-select w-10">
                        <Checkbox
                          checked={allPageSelected ? true : (somePageSelected ? 'indeterminate' : false)}
                          onCheckedChange={(v) => togglePage(v === true)}
                          disabled={selecting || exporting || (!allPageSelected && effectiveSelectionCount >= cap)}
                          aria-label="Select page"
                        />
                      </TableHead>
                    )}
                    <TableHead className="we-importer-company">{t('importers.table.company')}</TableHead>
                    <TableHead className="we-importer-location">{t('importerProfile.tableLocation')}</TableHead>
                    <TableHead className="we-importer-contact">{t('importerProfile.tableContact')}</TableHead>
                    <TableHead className="we-importer-website">{t('importers.table.website')}</TableHead>
                    <TableHead className="we-importer-actions">{t('importerProfile.tableActions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contacts.map(contact => {
                    const formattedPhone = contact.phone ? (contact.phone.startsWith('+') ? contact.phone : `+${contact.phone}`) : '-';
                    const rowChecked = boundedIds.has(contact.id);
                    return (
                      <TableRow key={contact.id} data-selected={rowChecked ? "true" : undefined} className="we-importer-row cursor-pointer" onClick={(event) => {
                        const target = event.target;
                        if (target instanceof Element && target.closest('button, a, input, [role="checkbox"]')) return;
                        setActiveContact(contact);
                      }}>
                        {hasPaidAccess && (
                          <TableCell className="we-importer-select w-10">
                            <Checkbox
                              checked={rowChecked}
                              disabled={selecting || exporting || (!rowChecked && effectiveSelectionCount >= cap)}
                              onCheckedChange={(v) => toggleRow(contact.id, v === true)}
                              aria-label={`Select ${contact.company_name}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="we-importer-company"><div className="flex min-w-0 items-start gap-2.5"><span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6EFE4] text-primary"><Building2 className="h-5 w-5" /></span><div className="min-w-0 flex-1">
                          <Button variant="link" className="h-auto max-w-full justify-start whitespace-normal p-0 text-left font-display text-[18px] leading-tight font-bold break-words" onClick={() => setActiveContact(contact)} aria-label={t('importerProfile.open', { name: contact.company_name || t('importerProfile.unnamed') })}>
                            {contact.company_name || t('importerProfile.unnamed')}
                          </Button>
                          {contact.profile_highlights?.length ? <p className="mt-1.5 text-[13px] leading-relaxed font-normal text-muted-foreground break-words" title={contact.profile_highlights.slice(0,3).join(' · ')}>{contact.profile_highlights.slice(0,3).join(' · ')}</p> : null}
                          {(contact as any).is_enriched && (
                            <span className="mt-2 flex w-fit items-center gap-1.5 rounded-full bg-[#EEF9C8] px-2.5 py-1 text-[12px] font-bold text-[#3E5406]">
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              {t('importerProfile.enrichedBadge')}
                            </span>
                          )}
                          {hasWineParis2027(contact.trade_shows) && (
                            <span className="mt-2 flex w-fit items-center gap-1.5 rounded-full bg-[#F6EFE4] px-2.5 py-1 text-[12px] font-semibold text-primary">
                              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                              {t('importerProfile.wineParis2027.badge')}
                            </span>
                          )}
                        </div></div></TableCell>
                         <TableCell className="we-importer-location"><div className="flex items-start gap-2"><CountryFlag emoji={getCountryFlag(contact.country)} /><div className="min-w-0"><div className="text-[14px] font-semibold text-foreground break-words">{i18n.language.startsWith("en") ? contact.country : translateCountry(contact.country)}</div>{contact.city && <div className="mt-1 text-[13px] text-muted-foreground break-words">{contact.city}</div>}</div></div>
                         </TableCell>
                        <TableCell className="we-importer-contact"><div className="space-y-1.5">
                            {splitEmails(contact.email).map(email => (
                              <div key={email} className="flex min-w-0 items-center gap-1">
                                <a href={`mailto:${email}`} className="flex min-w-0 items-start gap-2 text-[14px] leading-snug text-primary hover:underline">
                                  <Mail className="h-4 w-4 shrink-0 mt-0.5" />
                                  <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
                                </a>
                                <CopyButton value={email} />
                              </div>
                            ))}
                            {contact.phone && (
                              <div className="flex min-w-0 items-center gap-1">
                                <Phone className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 text-[14px] leading-snug text-foreground [overflow-wrap:anywhere]">{formattedPhone}</span>
                                <CopyButton value={formattedPhone} />
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="we-importer-website">
                          {safeWebsiteUrl(contact.website_url) ? (
                            <a href={safeWebsiteUrl(contact.website_url)!} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-start gap-1.5 text-[13px] leading-snug text-primary hover:underline">
                              <ExternalLink className="h-4 w-4 shrink-0 mt-0.5" />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{contact.website_url.replace(/^https?:\/\/(www\.)?/, '')}</span>
                            </a>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="we-importer-actions"><div className="we-importer-action-group flex items-center gap-2 flex-wrap"><Button variant="outline" size="sm" className="font-semibold" onClick={() => setActiveContact(contact)} aria-label={t('importerProfile.open', { name: contact.company_name || t('importerProfile.unnamed') })}>
                              <Eye className="h-4 w-4" />{t('importerProfile.viewProfile')}
                            </Button>
                            {(() => {
                              const crmState = crmStateFor(contact.id);
                              return (
                                <Button
                                  variant={crmState === 'added' ? 'secondary' : 'default'}
                                  size="sm"
                                  className={crmState === 'added' ? 'bg-[#EEF9C8] text-[#3E5406]' : 'font-semibold'}
                                  disabled={crmState !== 'idle'}
                                  onClick={() => addToCrm(contact)}
                                >
                                  {crmState === 'adding' ? <Loader2 className="h-4 w-4 animate-spin" /> : crmState === 'added' ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                                  <span className="text-[13px]">{crmState === 'added' ? t('importerProfile.crmAdded') : t('importerProfile.crmAdd')}</span>
                                </Button>
                              );
                            })()}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t">
              <div className="text-sm text-muted-foreground">
                {t('importers.pagination.rangeOf', { start: startItem, end: endItem, total: totalCount })}
              </div>
              
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))} disabled={currentPage === 1}>
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  {t('importers.pagination.previous')}
                </Button>
                <span className="text-sm text-muted-foreground px-2">
                  {t('importers.pagination.pageOf', { current: currentPage, total: totalPages })}
                </span>
                <Button variant="outline" size="sm" onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))} disabled={currentPage === totalPages}>
                  {t('importers.pagination.next')}
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          </>}
      </Card>

      {/* Secondary: enrichment activity banner + full country exploration, collapsed by default */}
      <div className="mt-6">
        <EnrichmentActivityCard variant="banner" onSelectCountry={setSelectedCountry} />
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              {t('importerProfile.exploreTitle')}
              <ChevronDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent forceMount className="mt-4 data-[state=closed]:hidden">
            <CountrySelector
              selectedCountry={selectedCountry}
              onSelectCountry={setSelectedCountry}
              onTotalCountChange={setTotalDbContacts}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>

      <ImporterProfileSheet
        contact={activeContact}
        onClose={() => setActiveContact(null)}
        crmAction={activeContact ? { state: crmStateFor(activeContact.id), onAdd: () => addToCrm(activeContact) } : undefined}
      />
      <AlertDialog open={partialOpen} onOpenChange={setPartialOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('importers.exportCredits.partialTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {sharedImporterCredits ? (i18n.language.startsWith('fr') ? 'Limite de 500 lignes par fichier. Seuls les nouveaux contacts seront décomptés.' : 'Up to 500 rows per file. Only new contacts will be charged.') : effectiveSelectionCount > 0
                ? t('importers.exportCredits.partialDescriptionSelection', { total: effectiveSelectionCount, remaining: cap })
                : t('importers.exportCredits.partialDescription', { total: totalCount, remaining: cap })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('importers.exportCredits.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setPartialOpen(false);
                const mode = effectiveSelectionCount > 0 ? 'selection' : 'country';
                performExport(cap, mode, exportFormat);
              }}
            >
              {t('importers.exportCredits.partialConfirm', { remaining: cap })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>;
};
export default Importers;
