import { CreditPacks } from '@/components/billing/CreditPacks';
import { CountryFlag } from '@/components/CountryFlag';
import { BrandLoading } from '@/components/BrandLoading';
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { useCredits } from '@/hooks/useCredits';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ArrowLeft, ArrowRight, Save, CheckCircle, AlertCircle, FileText, Globe, Wine, Lightbulb, Check } from 'lucide-react';
import { validatePriceListFile, priceListStoragePath, PRICE_LIST_ACCEPT } from '@/lib/price-list-file';
import { Upload, Loader2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { useCampaignEditorAccess } from '@/hooks/useCampaignEditorAccess';
import { EmailPrepareStep, type EmailStepState } from '@/components/campaigns/email-editor/EmailPrepareStep';
import { EmailPreviewFrame } from '@/components/campaigns/email-editor/EmailPreviewFrame';
import { campaignMarketLabel, campaignMarketOptions, groupCampaignMarkets, unavailableSelectedMarkets, blockedSelectedMarkets, fetchCampaignMarketCounts, type CampaignMarketCount, type CampaignMarketRpc } from '@/lib/campaign-markets';
import { MIN_CAMPAIGN_MARKETS, MAX_CAMPAIGN_MARKETS, distinctCampaignMarkets, normalizeCampaignMarket, campaignMarketRangeValid } from '../../supabase/functions/_shared/campaign-markets';
interface Wine {
  id: string;
  name: string;
  color: string;
  appellation: string;
  exw_price_eur: number;
}
interface Document {
  id: string;
  title: string;
  category: string;
  file_name: string;
}
const MAX_MARKETS = MAX_CAMPAIGN_MARKETS;
const MIN_MARKETS = MIN_CAMPAIGN_MARKETS;
const CreateCampaign = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('id');
  const {
    user
  } = useAuth();
  const {
    isFreeUser,
    isAdmin,
    loading: subscriptionLoading
  } = useSubscription();
  const {
    campaignCredits,
    refetch: refetchCredits,
    noCreditsMessage,
    loading: creditsLoading,
  } = useCredits();
  // A campaign rejected after submission keeps its credit: resubmission is free.
  const [creditAlreadyConsumed, setCreditAlreadyConsumed] = useState(false);
  const canLaunchCampaign = isAdmin || creditAlreadyConsumed || campaignCredits > 0;
  const [step, setStep] = useState(1);
  // Lot B: email preparation step, restricted rollout until lot C (also enforced server-side).
  const { enabled: editorEnabled, loading: editorLoading } = useCampaignEditorAccess();
  const recapStep = editorEnabled ? 3 : 2;
  const [emailInfo, setEmailInfo] = useState<{ content: unknown; html: string | null; count: number; at?: string | null; updatedAt?: string | null }>({ content: null, html: null, count: 0 });
  // Email editor's flush (pending autosave), set while step 2 is mounted.
  const emailFlushRef = React.useRef<(() => Promise<boolean>) | null>(null);
  const registerEmailFlush = React.useCallback((fn: (() => Promise<boolean>) | null) => { emailFlushRef.current = fn; }, []);
  const onEmailSaved = React.useCallback((content: unknown, html: string) => {
    setEmailInfo((prev) => ({ ...prev, content, html, updatedAt: new Date().toISOString() }));
  }, []);
  const [emailState, setEmailState] = useState<EmailStepState>({ dirty: false, hasSavedEmail: false });
  const [wasRejected, setWasRejected] = useState(false);
  const [rejectReason, setRejectReason] = useState<string | null>(null);
  const onEmailState = React.useCallback((s: EmailStepState) => setEmailState(s), []);
  const loadEmail = async (id: string) => {
    const { data } = await supabase.from('campaigns').select('email_content,message_html,email_generation_count,email_generated_at,updated_at').eq('id', id).maybeSingle();
    if (data) {
      setEmailInfo({ content: data.email_content, html: data.message_html || null, count: data.email_generation_count ?? 0, at: data.email_generated_at, updatedAt: data.updated_at });
      setEmailState({ dirty: false, hasSavedEmail: !!(data.message_html && String(data.message_html).trim()) });
    }
  };
  const [loading, setLoading] = useState(false);
  const [wines, setWines] = useState<Wine[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);

  // Form data
  const [campaignName, setCampaignName] = useState('');
  const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);
  const [openToOtherMarkets, setOpenToOtherMarkets] = useState(false);
  const [selectedWines, setSelectedWines] = useState<string[]>([]);
  const [presentationDoc, setPresentationDoc] = useState('');
  const [pricelistDoc, setPricelistDoc] = useState('');
  const [uploadingPriceList, setUploadingPriceList] = useState(false);
  const priceListInputRef = React.useRef<HTMLInputElement>(null);
  const [techDocs, setTechDocs] = useState<string[]>([]);
  const [techsLink, setTechsLink] = useState('');
  const [clientNote, setClientNote] = useState('');
  const [campaignId, setCampaignId] = useState<string | null>(editId);
  const [loadingDraft, setLoadingDraft] = useState(!!editId);
  const [marketCounts, setMarketCounts] = useState<CampaignMarketCount[] | null>(null);
  const [marketsLoading, setMarketsLoading] = useState(true);
  const marketOptions = campaignMarketOptions(marketCounts, i18n.language);
  const unavailableMarkets = unavailableSelectedMarkets(selectedMarkets, marketOptions);
  const blockedMarkets = blockedSelectedMarkets(selectedMarkets, marketOptions);
  const refreshMarkets = async () => {
    setMarketsLoading(true);
    try { setMarketCounts(await fetchCampaignMarketCounts(supabase as unknown as CampaignMarketRpc)); }
    finally { setMarketsLoading(false); }
  };
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setMarketsLoading(true);
    void fetchCampaignMarketCounts(supabase as unknown as CampaignMarketRpc).then(counts => {
      if (!cancelled) { setMarketCounts(counts); setMarketsLoading(false); }
    });
    return () => { cancelled = true; };
  }, [user?.id]);
  useEffect(() => {
    if (user) {
      fetchWines();
      fetchDocuments();
    }
    // Only reload when the account really changes, not on session refresh (tab focus).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useEffect(() => {
    if (user && editId) loadCampaign(editId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, editId]);
  const loadCampaign = async (id: string) => {
    setLoadingDraft(true);
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select('*')
        .eq('id', id)
        .eq('user_id', user?.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        navigate('/campaigns');
        return;
      }
      if (data.status !== 'draft') {
        navigate(`/campaigns/${id}`);
        return;
      }
      setCampaignId(data.id);
      setCreditAlreadyConsumed(Boolean((data as any).credit_consumed_at));
      setCampaignName(data.name || '');
      setSelectedMarkets(distinctCampaignMarkets(data.target_markets || []));
      setOpenToOtherMarkets(!!data.open_to_other_markets);
      setSelectedWines(data.selected_wines || []);
      setPresentationDoc(data.doc_presentation || '');
      setPricelistDoc(data.doc_pricelist || '');
      setTechDocs(data.doc_techs || []);
      setTechsLink(data.techs_link || '');
      setClientNote(data.client_note || '');
      setEmailInfo({ content: (data as any).email_content ?? null, html: (data as any).message_html || null, count: (data as any).email_generation_count ?? 0, at: (data as any).email_generated_at ?? null });
      setEmailState({ dirty: false, hasSavedEmail: !!((data as any).message_html && String((data as any).message_html).trim()) });
      setWasRejected(Boolean((data as any).credit_consumed_at));
      const { data: ev } = await supabase.from('campaign_events').select('payload').eq('campaign_id', data.id).eq('type', 'rejected').order('created_at', { ascending: false }).limit(1).maybeSingle();
      setRejectReason(((ev?.payload as any)?.reason as string) ?? null);
    } catch (error) {
      console.error('Error loading campaign:', error);
      toast({
        title: t('createCampaign.toasts.draftError.title'),
        description: t('createCampaign.toasts.draftError.description'),
        variant: 'destructive',
      });
      navigate('/campaigns');
    } finally {
      setLoadingDraft(false);
    }
  };
  const fetchWines = async () => {
    try {
      const {
        data,
        error
      } = await supabase.from('wines').select('*').eq('user_id', user?.id).order('name');
      if (error) throw error;
      setWines(data || []);
    } catch (error) {
      console.error('Error fetching wines:', error);
    }
  };
  const handlePriceListUpload = async (file: File) => {
    if (!user || uploadingPriceList) return;
    const invalid = validatePriceListFile(file);
    if (invalid) {
      toast({
        title: t('createCampaign.step1.pricelistUpload.invalidTitle'),
        description: t(invalid === 'too_large' ? 'createCampaign.step1.pricelistUpload.tooLarge' : 'createCampaign.step1.pricelistUpload.wrongType'),
        variant: 'destructive'
      });
      return;
    }
    setUploadingPriceList(true);
    const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const filePath = priceListStoragePath(user.id, file.name, unique);
    let uploaded = false;
    try {
      const { error: uploadError } = await supabase.storage.from('documents').upload(filePath, file, { upsert: false });
      if (uploadError) throw uploadError;
      uploaded = true;
      const { data: { publicUrl } } = supabase.storage.from('documents').getPublicUrl(filePath);
      const { data: inserted, error: dbError } = await supabase.from('documents').insert({
        user_id: user.id,
        title: file.name,
        category: 'price_list',
        file_url: publicUrl,
        file_name: file.name,
        file_size: file.size
      }).select('id').single();
      if (dbError || !inserted) throw dbError ?? new Error('insert failed');
      await fetchDocuments();
      setPricelistDoc(inserted.id);
      toast({
        title: t('createCampaign.step1.pricelistUpload.successTitle'),
        description: t('createCampaign.step1.pricelistUpload.successDesc')
      });
    } catch (error: any) {
      console.error('Price list upload error:', error);
      if (uploaded) {
        const { error: removeError } = await supabase.storage.from('documents').remove([filePath]);
        if (removeError) console.error('Price list cleanup error:', removeError);
      }
      toast({
        title: t('createCampaign.step1.pricelistUpload.errorTitle'),
        description: error?.message || t('createCampaign.step1.pricelistUpload.errorDesc'),
        variant: 'destructive'
      });
    } finally {
      setUploadingPriceList(false);
      if (priceListInputRef.current) priceListInputRef.current.value = '';
    }
  };
  const fetchDocuments = async () => {
    try {
      const {
        data,
        error
      } = await supabase.from('documents').select('*').eq('user_id', user?.id).order('title');
      if (error) throw error;
      setDocuments(data || []);
    } catch (error) {
      console.error('Error fetching documents:', error);
    }
  };
  const handleMarketToggle = (market: string) => {
    setSelectedMarkets(prev => {
      if (prev.some(m => normalizeCampaignMarket(m) === normalizeCampaignMarket(market))) return prev.filter(m => normalizeCampaignMarket(m) !== normalizeCampaignMarket(market));
      if (prev.length >= MAX_MARKETS) {
        toast({ title: t('createCampaign.toasts.maxReached.title'), description: t('createCampaign.toasts.maxReached.description', { max: MAX_MARKETS }), variant: "destructive" });
        return prev;
      }
      return [...prev, market];
    });
  };
  const handleWineToggle = (wineId: string) => {
    setSelectedWines(prev => prev.includes(wineId) ? prev.filter(id => id !== wineId) : [...prev, wineId]);
  };
  const handleTechDocToggle = (docId: string) => {
    setTechDocs(prev => prev.includes(docId) ? prev.filter(id => id !== docId) : [...prev, docId]);
  };
  const validateStep1 = () => {
    if (!campaignName.trim()) {
      toast({ title: t('createCampaign.toasts.nameRequired.title'), description: t('createCampaign.toasts.nameRequired.description'), variant: "destructive" });
      return false;
    }
    if (!campaignMarketRangeValid(selectedMarkets)) {
      toast({ title: t('createCampaign.toasts.marketsInsufficient.title'), description: t('createCampaign.toasts.marketsRange', { min: MIN_MARKETS, max: MAX_MARKETS }), variant: "destructive" });
      return false;
    }
    if (marketsLoading || unavailableMarkets.length) {
      toast({ title: t('createCampaign.markets.unavailable'), variant: 'destructive' });
      return false;
    }
    if (selectedWines.length === 0) {
      toast({ title: t('createCampaign.toasts.winesRequired.title'), description: t('createCampaign.toasts.winesRequired.description'), variant: "destructive" });
      return false;
    }
    if (!presentationDoc) {
      toast({
        title: t('createCampaign.toasts.presentationRequired.title'),
        description: t('createCampaign.toasts.presentationRequired.description'),
        variant: "destructive"
      });
      return false;
    }
    if (!pricelistDoc) {
      toast({
        title: t('createCampaign.toasts.pricelistRequired.title'),
        description: t('createCampaign.toasts.pricelistRequired.description'),
        variant: "destructive"
      });
      return false;
    }
    return true;
  };
  const saveDraft = async () => {
    if (!campaignName.trim()) {
      toast({
        title: t('createCampaign.toasts.draftNameRequired.title'),
        description: t('createCampaign.toasts.draftNameRequired.description'),
        variant: "destructive"
      });
      return;
    }
    setLoading(true);
    try {
      // Save the email being edited first; never confirm a draft whose email did not reach the server.
      if (step === 2 && emailFlushRef.current) {
        const emailOk = await emailFlushRef.current();
        if (!emailOk && !window.confirm(t('emailEditor.flushFailed'))) return;
      }
      await persistDraft();
      toast({
        title: t('createCampaign.toasts.draftSaved.title'),
        description: t('createCampaign.toasts.draftSaved.description')
      });
      navigate('/campaigns');
    } catch (error) {
      console.error('Error saving draft:', error);
      toast({
        title: t('createCampaign.toasts.draftError.title'),
        description: t('createCampaign.toasts.draftError.description'),
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };
  /** Saves the configuration as a draft (never touches the email) and returns its id. */
  const persistDraft = async (): Promise<string> => {
    if (distinctCampaignMarkets(selectedMarkets).length > MAX_MARKETS) throw new Error('campaigns_markets_count_check');
    {
      const campaignData = {
        name: campaignName,
        user_id: user?.id,
        status: 'draft',
        target_markets: selectedMarkets,
        open_to_other_markets: openToOtherMarkets,
        selected_wines: selectedWines,
        doc_presentation: presentationDoc || null,
        doc_pricelist: pricelistDoc || null,
        doc_techs: techDocs.length > 0 ? techDocs : null,
        techs_link: techsLink || null,
        client_note: clientNote || null
      };
      if (campaignId) {
        const { error } = await supabase
          .from('campaigns')
          .update(campaignData)
          .eq('id', campaignId)
          .eq('user_id', user?.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('campaigns').insert(campaignData).select('id').single();
        if (error) throw error;
        setCampaignId(data.id);
        return data.id as string;
      }
      return campaignId as string;
    }
  };
  const goToEmailStep = async () => {
    if (!validateStep1()) return;
    if (!editorEnabled) { setStep(2); return; }
    setLoading(true);
    try {
      const id = await persistDraft();
      await loadEmail(id);
      setStep(2);
    } catch (error) {
      console.error('Error saving draft:', error);
      toast({ title: t('createCampaign.toasts.draftError.title'), description: t('createCampaign.toasts.draftError.description'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };
  const submitForValidation = async () => {
    // Block free users from submitting
    if (isFreeUser) {
      toast({
        title: t('createCampaign.toasts.subscriptionRequired.title'),
        description: t('createCampaign.toasts.subscriptionRequired.description'),
        variant: "destructive"
      });
      return;
    }

    // Check if user has campaigns remaining (admins bypass this check)
    if (!isAdmin && !creditAlreadyConsumed && campaignCredits <= 0) {
      toast({
        title: t('createCampaign.toasts.creditExhausted.title'),
        description: noCreditsMessage('campaign'),
        variant: "destructive"
      });
      return;
    }
    if (!validateStep1()) return;
    if (marketCounts === null || blockedMarkets.length) {
      toast({ title: t('createCampaign.markets.unavailable'), variant: 'destructive' });
      return;
    }
    if (editorEnabled && (emailState.dirty || !emailState.hasSavedEmail)) {
      toast({ title: t('emailEditor.mustHaveEmail'), variant: 'destructive' });
      setStep(2);
      return;
    }
    setLoading(true);
    try {
      // 1) Save the configuration as a draft (status stays 'draft').
      const campaignData = {
        name: campaignName,
        user_id: user?.id,
        status: 'draft',
        target_markets: selectedMarkets,
        open_to_other_markets: openToOtherMarkets,
        selected_wines: selectedWines,
        doc_presentation: presentationDoc || null,
        doc_pricelist: pricelistDoc || null,
        doc_techs: techDocs.length > 0 ? techDocs : null,
        techs_link: techsLink || null,
        client_note: clientNote || null,
      };
      let savedId = campaignId;
      if (campaignId) {
        const { error: campaignError } = await supabase
          .from('campaigns')
          .update(campaignData)
          .eq('id', campaignId)
          .eq('user_id', user?.id);
        if (campaignError) throw campaignError;
      } else {
        const { data: insertedCampaign, error: campaignError } = await supabase
          .from('campaigns')
          .insert(campaignData)
          .select('id')
          .single();
        if (campaignError) throw campaignError;
        savedId = insertedCampaign?.id ?? null;
        setCampaignId(savedId);
      }

      // 2) Server-side submission: status change + single credit debit in one transaction.
      const { error: submitError } = await (supabase.rpc as any)('submit_campaign', { _id: savedId });
      if (submitError) {
        if (String(submitError.message ?? '').includes('Email must be prepared')) {
          toast({ title: t('emailEditor.mustHaveEmail'), variant: 'destructive' });
          return;
        }
        if (String(submitError.message ?? '').includes('No campaign credit')) {
          toast({
            title: t('createCampaign.toasts.creditExhaustedShort.title'),
            description: noCreditsMessage('campaign'),
            variant: 'destructive',
          });
          return;
        }
        throw submitError;
      }
      if (!isAdmin) refetchCredits();


      // Send notification (silent - don't block on failure)
      try {
        await supabase.functions.invoke('notify-campaign-submission', {
          body: {
            campaignName,
            userEmail: user?.email || 'Unknown',
            markets: selectedMarkets,
            campaignId: savedId || '',
          },
        });
        console.log('Notification sent successfully');
      } catch (notifError) {
        console.error('Failed to send notification:', notifError);
      }

      toast({
        title: t('createCampaign.toasts.submitted.title'),
        description: t('createCampaign.toasts.submitted.description')
      });
      navigate('/campaigns');
    } catch (error: any) {
      console.error('Error submitting campaign:', error);
      const raw = String(error?.message || '');
      let friendly = error?.message || t('createCampaign.toasts.submitError.description');
      if (raw.includes('campaigns_markets_count_check')) {
        friendly = t('createCampaign.toasts.marketsRange', { min: MIN_MARKETS, max: MAX_MARKETS, defaultValue: `Sélectionnez entre ${MIN_MARKETS} et ${MAX_MARKETS} marchés.` });
      }
      toast({
        title: t('createCampaign.toasts.submitError.title'),
        description: friendly,
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };
  const getSelectedWineNames = () => {
    return wines.filter(wine => selectedWines.includes(wine.id)).map(wine => wine.name);
  };
  const getDocumentTitle = (docId: string) => {
    const doc = documents.find(d => d.id === docId);
    return doc ? doc.title : '';
  };
  if (loadingDraft || editorLoading) {
    return <BrandLoading compact />;
  }
  return <div className="min-h-screen bg-background">
      <div className={cn("mx-auto p-4 sm:p-6", editorEnabled && step === 2 ? "max-w-7xl" : "max-w-4xl")}>
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate('/campaigns')}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t('createCampaign.back')}
            </Button>
            <CreditPacks kind="campaign" />
            <h1 className="min-w-0 we-page-title">{t('createCampaign.title')}</h1>
          </div>
          
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={saveDraft} disabled={loading || uploadingPriceList}>
              <Save className="h-4 w-4 mr-2" />
              {t('createCampaign.saveDraft')}
            </Button>
            {step === recapStep && <Button onClick={submitForValidation} disabled={loading || uploadingPriceList}>
                <CheckCircle className="h-4 w-4 mr-2" />
                {t('createCampaign.submit')}
              </Button>}
          </div>
        </div>

        {editorEnabled && <div className="flex flex-wrap items-center gap-2 mb-6 text-[14px]">
            {[t('emailEditor.stepConfig'), t('emailEditor.stepEmail'), t('emailEditor.stepValidation')].map((label, i) => (
              <React.Fragment key={label}>
                {i > 0 && <span className="h-px w-6 bg-border" />}
                <span className={cn('rounded-full px-3 py-2 font-bold', step === i + 1 ? 'bg-[#C8F031] text-[#2A0D10]' : 'bg-white border border-border text-muted-foreground')}>{i + 1}. {label}</span>
              </React.Fragment>
            ))}
          </div>}
        {(wasRejected && (editorEnabled || rejectReason)) && <Alert className="mb-6"><AlertCircle className="h-4 w-4" /><AlertDescription>{t('emailEditor.status.rejected')}{rejectReason && <><br /><strong>{t('emailEditor.rejectedReason')}</strong> <span className="whitespace-pre-wrap">{rejectReason}</span></>}</AlertDescription></Alert>}

        {/* Step 1: Markets & Wines */}
        {step === 1 && <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  {t('createCampaign.step1.title')}
                </CardTitle>
                <CardDescription>{t('createCampaign.step1.description')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Campaign Name */}
                <div>
                  <Label htmlFor="campaignName">{t('createCampaign.step1.campaignName')}</Label>
                  <Input id="campaignName" value={campaignName} onChange={e => setCampaignName(e.target.value)} placeholder={t('createCampaign.step1.campaignNamePlaceholder')} className="mt-1" />
                </div>

                {/* Markets to target */}
                <div>
                  <Label>{t('createCampaign.step1.marketsLabel')}</Label>

                  {/* Counter + progress */}
                  <div className="mt-3 mb-4 p-4 rounded-[18px] bg-[#59191F] text-white">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-display text-[19px] font-bold">
                        {t('createCampaign.step1.marketsBadge', { count: selectedMarkets.length, max: MAX_MARKETS })}
                      </span>
                      <span className="text-[13px] text-white/90">min {MIN_MARKETS}</span>
                    </div>
                    <Progress
                      value={(selectedMarkets.length / MAX_MARKETS) * 100}
                      className={cn(
                        selectedMarkets.length >= MIN_MARKETS
                          ? 'bg-[#6E252C] [&>div]:bg-[#C8F031]'
                          : 'bg-[#6E252C] [&>div]:bg-[#FF7A3D]'
                      )}
                    />
                  </div>

                  <div className="space-y-4 mt-3">
                    {groupCampaignMarkets(marketOptions).filter(([, markets]) => markets.length > 0).map(([continentKey, markets]) => (
                      <div key={continentKey} className="rounded-[20px] border bg-card overflow-hidden">
                        <div className="bg-[#F6EFE4] px-4 py-3 border-b">
                          <p className="font-display text-[18px] font-bold text-primary">{t(`createCampaign.continents.${continentKey}`)}</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 p-3">
                          {markets.map(({ value: name, label, flag, sendBlockReason }) => {
                            const isSelected = selectedMarkets.some(m => normalizeCampaignMarket(m) === normalizeCampaignMarket(name));
                            const isDisabled = !isSelected && selectedMarkets.length >= MAX_MARKETS;
                            return (
                              <Button
                                variant="outline"
                                type="button"
                                key={name}
                                onClick={() => !isDisabled && handleMarketToggle(name)}
                                disabled={isDisabled}
                                aria-pressed={isSelected}
                                title={sendBlockReason ? `${label} — ${t(`createCampaign.markets.blockReasons.${sendBlockReason}`)}` : label}
                                className={cn(
                                  'flex h-auto min-h-12 items-center justify-between gap-2 px-3 py-3 rounded-[14px] border text-[14px] text-left transition-colors',
                                  isSelected
                                    ? 'border-[#9BBE1A] bg-[#EEF9C8] text-[#3E5406] font-bold'
                                    : 'border-border bg-card hover:bg-muted/50',
                                  isDisabled && 'opacity-50 cursor-not-allowed'
                                )}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <CountryFlag emoji={flag} />
                                  <span className="min-w-0 whitespace-normal break-words leading-snug">{label}{sendBlockReason && <span className="block text-[13px] font-normal text-muted-foreground">{t(`createCampaign.markets.blockReasons.${sendBlockReason}`)}</span>}</span>
                                </span>
                                {isSelected && <Check className="h-4 w-4 shrink-0" />}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {marketsLoading && <p className="mt-3 text-sm text-muted-foreground" role="status">{t('createCampaign.markets.loading')}</p>}
                  {!marketsLoading && marketCounts === null && <div className="mt-3 flex items-center gap-2"><p className="text-sm text-muted-foreground" role="alert">{t('createCampaign.markets.loadError')}</p><Button type="button" variant="ghost" size="sm" onClick={refreshMarkets}>{t('createCampaign.markets.retry')}</Button></div>}
                  {unavailableMarkets.length > 0 && <div className="mt-3 space-y-2"><p className="text-sm text-muted-foreground" role="alert">{t('createCampaign.markets.savedUnavailable')}</p><div className="flex flex-wrap gap-2">{unavailableMarkets.map(value => <Button key={value} type="button" variant="outline" size="sm" onClick={() => handleMarketToggle(value)} aria-label={t('createCampaign.markets.remove', { market: campaignMarketLabel(value, i18n.language) })}>{campaignMarketLabel(value, i18n.language)} <span aria-hidden>×</span></Button>)}</div></div>}
                  {blockedMarkets.length > 0 && <div className="mt-3 space-y-1 text-sm text-muted-foreground" role="status"><p>{t('createCampaign.markets.draftOnly')}</p><ul className="list-disc pl-5">{blockedMarkets.map(m => <li key={m.code}>{m.label} — {t(`createCampaign.markets.blockReasons.${m.sendBlockReason}`)}</li>)}</ul></div>}

                  {/* Open to other markets */}
                  <Separator className="my-4" />
                  <label
                    htmlFor="openToOthers"
                    className="flex items-start gap-3 p-4 rounded-lg border border-dashed bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
                  >
                    <Checkbox
                      id="openToOthers"
                      checked={openToOtherMarkets}
                      onCheckedChange={(c) => setOpenToOtherMarkets(c === true)}
                      className="mt-0.5"
                    />
                    <span className="text-sm leading-snug">
                      {t('createCampaign.step1.openToOthersLabel')}
                    </span>
                  </label>
                </div>

                {/* Dynamic helper */}
                <Alert className="bg-muted/50 border-primary/20">
                  <Lightbulb className="h-4 w-4 text-primary" />
                  <AlertDescription className="text-sm text-muted-foreground">
                    {selectedMarkets.length === 0 &&
                      t('createCampaign.step1.helperEmpty', { min: MIN_MARKETS })}
                    {selectedMarkets.length > 0 && selectedMarkets.length < MIN_MARKETS &&
                      t('createCampaign.step1.helperPartial', { remaining: MIN_MARKETS - selectedMarkets.length })}
                    {selectedMarkets.length >= MIN_MARKETS && selectedMarkets.length < MAX_MARKETS &&
                      t('createCampaign.step1.helperGood', { remaining: MAX_MARKETS - selectedMarkets.length })}
                    {selectedMarkets.length >= MAX_MARKETS &&
                      t('createCampaign.step1.helperFull', { max: MAX_MARKETS })}
                  </AlertDescription>
                </Alert>

                {/* Wines */}
                <div>
                  <div className="flex items-center justify-between">
                    <Label>{t('createCampaign.step1.winesLabel')}</Label>
                    {selectedWines.length > 0 && (
                      <span className="text-sm font-medium text-primary">
                        {selectedWines.length} sélectionnée{selectedWines.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                  {wines.length === 0 ? <Alert className="mt-2">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        {t('createCampaign.step1.noWines')}
                      </AlertDescription>
                    </Alert> : <div className="space-y-2 mt-2">
                      {wines.map(wine => {
                        const isSelected = selectedWines.includes(wine.id);
                        return <div
                          key={wine.id}
                          onClick={() => handleWineToggle(wine.id)}
                          className={cn(
                            "flex items-center space-x-2 p-3 border rounded-lg cursor-pointer transition-colors",
                            isSelected
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "hover:border-muted-foreground/40"
                          )}
                        >
                          <Checkbox id={wine.id} checked={isSelected} onCheckedChange={() => handleWineToggle(wine.id)} onClick={(e) => e.stopPropagation()} />
                          <Wine className="h-4 w-4 text-muted-foreground" />
                          <div className="flex-1">
                            <Label htmlFor={wine.id} className="font-medium">
                              {wine.name}
                            </Label>
                            <p className="text-sm text-muted-foreground">
                              {t('createCampaign.step1.wineDetails', { color: wine.color, appellation: wine.appellation, price: wine.exw_price_eur })}
                            </p>
                          </div>
                          {isSelected && <Check className="h-4 w-4 text-primary" />}
                        </div>;
                      })}
                    </div>}
                </div>

                {/* Documents */}
                <div className="space-y-4">
                  <h3 className="font-display text-[18px] font-bold">{t('createCampaign.step1.documentsRequired')}</h3>
                  
                  {/* Presentation */}
                  <div>
                    <Label htmlFor="presentation">{t('createCampaign.step1.presentationLabel')}</Label>
                    <Select value={presentationDoc} onValueChange={setPresentationDoc}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder={t('createCampaign.step1.presentationPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        {documents.filter(doc => doc.category === 'presentation').map(doc => <SelectItem key={doc.id} value={doc.id}>
                            {doc.title}
                          </SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Pricelist */}
                  <div>
                    <Label htmlFor="pricelist">{t('createCampaign.step1.pricelistLabel')}</Label>
                    <Select value={pricelistDoc} onValueChange={setPricelistDoc}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder={t('createCampaign.step1.pricelistPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        {documents.filter(doc => doc.category === 'price_list').map(doc => <SelectItem key={doc.id} value={doc.id}>
                            {doc.title}
                          </SelectItem>)}
                      </SelectContent>
                    </Select>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{t('createCampaign.step1.pricelistUpload.hint')}</p>
                    <input ref={priceListInputRef} type="file" accept={PRICE_LIST_ACCEPT} className="hidden" onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) handlePriceListUpload(f);
                    }} />
                    <Button type="button" variant="outline" size="sm" className="mt-2" disabled={uploadingPriceList} onClick={() => priceListInputRef.current?.click()}>
                      {uploadingPriceList ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                      {uploadingPriceList ? t('createCampaign.step1.pricelistUpload.uploading') : t('createCampaign.step1.pricelistUpload.button')}
                    </Button>
                  </div>

                  {/* Tech docs */}
                  <div>
                    <div className="flex items-center justify-between">
                      <Label>{t('createCampaign.step1.techDocsLabel')}</Label>
                      {techDocs.length > 0 && (
                        <span className="text-sm font-medium text-primary">
                          {techDocs.length} sélectionnée{techDocs.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const techSheets = documents.filter(doc => doc.category === 'tech_sheet');
                      if (techSheets.length === 0) {
                        return (
                          <Alert className="mt-2">
                            <AlertCircle className="h-4 w-4" />
                            <AlertDescription>
                              Aucune fiche technique disponible. Ajoutez-en depuis votre profil.
                            </AlertDescription>
                          </Alert>
                        );
                      }
                      return (
                        <div className="space-y-2 mt-2 max-h-72 overflow-y-auto pr-1">
                          {techSheets.map(doc => {
                            const isSelected = techDocs.includes(doc.id);
                            return (
                              <div
                                key={doc.id}
                                onClick={() => handleTechDocToggle(doc.id)}
                                className={cn(
                                  "flex items-center space-x-2 p-3 border rounded-lg cursor-pointer transition-colors",
                                  isSelected
                                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                                    : "hover:border-muted-foreground/40"
                                )}
                              >
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => handleTechDocToggle(doc.id)}
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <FileText className="h-4 w-4 text-muted-foreground" />
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm truncate">{doc.title}</p>
                                  {doc.file_name && doc.file_name !== doc.title && (
                                    <p className="text-xs text-muted-foreground truncate">{doc.file_name}</p>
                                  )}
                                </div>
                                {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Client note */}
                  <div>
                    <Label htmlFor="clientNote">{t('createCampaign.step1.clientNoteLabel')}</Label>
                    <Textarea id="clientNote" value={clientNote} onChange={e => setClientNote(e.target.value)} placeholder={t('createCampaign.step1.clientNotePlaceholder')} className="mt-1" rows={3} />
                  </div>
                </div>

                <Button onClick={goToEmailStep} disabled={loading || uploadingPriceList} className="w-full">
                  {t('createCampaign.step1.continueBtn')}
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </CardContent>
            </Card>
          </div>}

        {/* Step 2 (editor rollout): email preparation */}
        {editorEnabled && step === 2 && campaignId && <EmailPrepareStep
            campaignId={campaignId}
            initialContent={emailInfo.content}
            initialHtml={emailInfo.html}
            generationCount={emailInfo.count}
            generatedAt={emailInfo.at}
            userId={user?.id}
            serverUpdatedAt={emailInfo.updatedAt}
            onSaved={onEmailSaved}
            registerFlush={registerEmailFlush}
            onStateChange={onEmailState}
            onBack={() => { void loadEmail(campaignId); setStep(1); }}
            onContinue={async () => { await loadEmail(campaignId); setStep(3); }}
          />}

        {/* Recap & Submission */}
        {step === recapStep && <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t('createCampaign.step2.title')}</CardTitle>
                <CardDescription>
                  {t('createCampaign.step2.description')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Recap */}
                <div className="space-y-4">
                  <div>
                    <Label className="font-medium">{t('createCampaign.step2.campaignNameLabel')}</Label>
                    <p className="text-sm text-muted-foreground mt-1">{campaignName}</p>
                  </div>

                  <div>
                    <Label className="font-medium">{t('createCampaign.step2.marketsLabel', { count: selectedMarkets.length })}</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedMarkets.map(value => campaignMarketLabel(value, i18n.language)).join(', ')}
                    </p>
                  </div>

                  <div>
                    <Label className="font-medium">{t('createCampaign.step2.winesLabel', { count: selectedWines.length })}</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {getSelectedWineNames().join(', ')}
                    </p>
                  </div>

                  <div>
                    <Label className="font-medium">{t('createCampaign.step2.documentsLabel')}</Label>
                    <div className="text-sm text-muted-foreground mt-1 space-y-1">
                      <p>{t('createCampaign.step2.presentationItem', { title: getDocumentTitle(presentationDoc) })}</p>
                      <p>{t('createCampaign.step2.pricelistItem', { title: getDocumentTitle(pricelistDoc) })}</p>
                      {techDocs.length > 0 && <p>{t('createCampaign.step2.techDocsItem', { titles: techDocs.map(id => getDocumentTitle(id)).join(', ') })}</p>}
                      {techsLink && <p>{t('createCampaign.step2.techLinkItem', { link: techsLink })}</p>}
                    </div>
                  </div>

                  {clientNote && <div>
                      <Label className="font-medium">{t('createCampaign.step2.clientNoteLabel')}</Label>
                      <p className="text-sm text-muted-foreground mt-1">{clientNote}</p>
                    </div>}
                </div>

                {editorEnabled && emailInfo.html && <div className="space-y-2">
                    <Label className="font-medium">{t('emailEditor.savedEmail')}</Label>
                    <EmailPreviewFrame html={emailInfo.html} />
                  </div>}

                {/* Warning */}
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>{t('createCampaign.step2.warningTitle')}</strong><br />
                    {t('createCampaign.step2.warningBody')}
                  </AlertDescription>
                </Alert>

                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setStep(editorEnabled ? 2 : 1)}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    {t('createCampaign.step2.backToStep1')}
                  </Button>
                  <Button onClick={submitForValidation} disabled={loading || uploadingPriceList} className="flex-1">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {t('createCampaign.submit')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>}
      </div>
    </div>;
};
export default CreateCampaign;