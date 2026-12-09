import { WalletSummary } from '@/components/billing/WalletSummary';
import { useEffect, useState } from 'react';
import { BrandLoading } from '@/components/BrandLoading';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Send, Store, Kanban, ArrowRight, AlertCircle, Sparkles, BellRing } from 'lucide-react';
import { useCredits } from '@/hooks/useCredits';
import { GettingStartedCard } from '@/components/dashboard/GettingStartedCard';
import { PriorityActions } from '@/components/dashboard/PriorityActions';
import { WeeklyImporterRecommendations } from '@/components/dashboard/WeeklyImporterRecommendations';
import { QualifiedProspects } from '@/components/dashboard/QualifiedProspects';
import { getPriorityActions, pickQualifiedProspects, type ActionLead, type InterestedContact, type PriorityAction } from '@/lib/dashboard-actions';
import { EnrichmentActivityCard } from '@/components/importers/EnrichmentActivityCard';
import { fetchMySendSlots, displayCampaignStatus } from '@/lib/producer-campaign-status';
import { pickCampaignCard, isSubmittedCampaign, summarizePipeline, countActiveOpportunities, isProfileComplete, type DashboardCampaign, type PipelineSummary } from '@/lib/dashboard-summary';

interface Profile {
  domain_name: string | null;
  contact_name: string | null;
  location: string | null;
  priority_markets: string | null;
}

interface Campaign {
  id: string;
  name: string;
  status: string;
  target_markets: string[];
}

const Dashboard = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { searchCredits, campaignCredits } = useCredits();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [campaignCard, setCampaignCard] = useState<ReturnType<typeof pickCampaignCard>>({ state: 'none', campaign: null });
  const [pipeline, setPipeline] = useState<PipelineSummary>({ newProspects: 0, samples: 0, negotiation: 0, won: 0, open: 0 });
  const [opportunitiesCount, setOpportunitiesCount] = useState(0);
  const [errors, setErrors] = useState({ campaigns: false, pipeline: false, opportunities: false });
  const [steps, setSteps] = useState<Record<'opportunities' | 'search' | 'campaign' | 'crm', boolean | null>>({ opportunities: false, search: false, campaign: false, crm: false });
  const [profileError, setProfileError] = useState(false);
  const [priorityActions, setPriorityActions] = useState<PriorityAction[] | null>([]);
  const [qualified, setQualified] = useState<InterestedContact[] | null>([]);
  const [campaignNames, setCampaignNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [profileRes, allCampaignsRes, importerCountRes, tendersRes, viewsRes, searchRes] = await Promise.all([
          supabase.from('profiles').select('domain_name,contact_name,location,priority_markets').eq('user_id', user.id).maybeSingle(),
          supabase.from('campaigns').select('id,name,status,target_markets,launched_at,created_at,validation_requested_at').eq('user_id', user.id),
          supabase.from('importer_requests').select('id', { count: 'exact', head: true }).eq('status', 'published'),
          supabase.from('tender_requests').select('deadline_answer').eq('status', 'published'),
          supabase.from('opportunity_views').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
          supabase.from('sourcing_requests').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
        ]);
        setProfile(profileRes.data as Profile);
        setProfileError(!!profileRes.error);
        const oppError = !!(importerCountRes.error || tendersRes.error);
        setOpportunitiesCount(oppError ? 0 : countActiveOpportunities(importerCountRes.count ?? 0, (tendersRes.data ?? []).map(t => t.deadline_answer)));

        const allCampaigns = (allCampaignsRes.data ?? []) as DashboardCampaign[];
        const slots = allCampaignsRes.error ? new Map() : await fetchMySendSlots(supabase as any);
        setCampaignCard(pickCampaignCard(allCampaigns.map(c => ({ ...c, status: displayCampaignStatus(c.status, slots.get(c.id)) }))));

        const campaignIds = allCampaigns.map(c => c.id);
        let statuses: Array<string | null> = [];
        let leadsError = !!allCampaignsRes.error;
        let leadRows: ActionLead[] = [];
        // Explicit filter on the producer's own campaigns (incl. manual CRM containers): RLS alone would let admins see everyone's leads.
        const resultsIds = allCampaigns.filter(c => c.status === 'results').map(c => c.id);
        const [leadsRes, interestedRes] = await Promise.all([
          campaignIds.length
            ? supabase.from('leads').select('id,company_name,first_name,last_name,country,prospect_status,archived_at,remind_at,remind_note,next_action,next_action_at').in('campaign_id', campaignIds)
            : Promise.resolve({ data: [], error: null }),
          resultsIds.length
            ? supabase.from('campaign_interested_contacts').select('id,campaign_id,company_name,country,score,origin,description,created_at')
                .in('campaign_id', resultsIds).gte('score', 6).in('origin', ['click', 'form']).not('description', 'is', null).neq('description', '').order('created_at', { ascending: false }).limit(50)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (leadsRes.error) leadsError = true;
        leadRows = (leadsRes.data ?? []) as ActionLead[];
        statuses = leadRows.map(l => l.prospect_status as string | null);
        setPriorityActions(leadsError ? null : getPriorityActions(leadRows));
        setQualified(allCampaignsRes.error || interestedRes.error ? null : pickQualifiedProspects((interestedRes.data ?? []) as InterestedContact[], new Set(resultsIds)));
        setCampaignNames(Object.fromEntries(allCampaigns.map(c => [c.id, c.name])));
        setPipeline(summarizePipeline(statuses));
        setErrors({ campaigns: !!allCampaignsRes.error, pipeline: leadsError, opportunities: oppError });
        setSteps({
          opportunities: viewsRes.error ? null : (viewsRes.count ?? 0) > 0,
          search: searchRes.error ? null : (searchRes.count ?? 0) > 0,
          campaign: allCampaignsRes.error ? null : allCampaigns.some(isSubmittedCampaign),
          crm: leadsError ? null : statuses.length > 0,
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  if (loading) {
    return (
      <BrandLoading label={t('dashboardPage.loading')} />
    );
  }

  const isProfileIncomplete = !profileError && !isProfileComplete(profile);
  const { state: campaignState, campaign: shownCampaign } = campaignCard;
  const unavailable = t('dashboardPage.hub.unavailable');

  const firstName = profile?.contact_name?.split(' ')[0] ?? t('dashboardPage.welcomeFallback');

  const cards = [
    {
      key: 'search',
      icon: Search,
      title: t('dashboardPage.hub.search.title'),
      desc: t('dashboardPage.hub.search.desc'),
      badge: t('dashboardPage.hub.search.available', { count: searchCredits }),
      badgeVariant: 'info' as const,
      cta: t('dashboardPage.hub.search.cta'),
      to: '/recherches',
    },
    {
      key: 'campaign',
      icon: Send,
      title: t('dashboardPage.hub.campaign.title'),
      desc: errors.campaigns
        ? t('dashboardPage.hub.loadError')
        : shownCampaign
        ? `${shownCampaign.name}${(shownCampaign.target_markets ?? []).length ? ` — ${(shownCampaign.target_markets ?? []).join(', ')}` : ''}. ${t(`dashboardPage.hub.campaign.hints.${campaignState}`)}`
        : t('dashboardPage.hub.campaign.emptyDesc'),
      badge: errors.campaigns
        ? unavailable
        : shownCampaign
        ? t(`dashboardPage.hub.campaign.states.${campaignState}`)
        : campaignCredits > 0
          ? t('dashboardPage.hub.search.available', { count: campaignCredits })
          : t('dashboardPage.hub.campaign.none'),
      badgeVariant: shownCampaign ? ('success' as const) : campaignCredits > 0 ? ('info' as const) : ('muted' as const),
      cta: !shownCampaign ? t('dashboardPage.hub.campaign.ctaCreate') : campaignState === 'results' ? t('dashboardPage.hub.campaign.ctaResults') : t('dashboardPage.hub.campaign.ctaView'),
      to: shownCampaign ? `/campaigns/${shownCampaign.id}` : errors.campaigns ? '/campaigns' : '/create-campaign',
    },
    {
      key: 'importers',
      icon: Store,
      title: t('dashboardPage.hub.importers.title'),
      desc: t('dashboardPage.hub.importers.desc'),
      badge: t('dashboardPage.hub.importers.badge'),
      badgeVariant: 'muted' as const,
      cta: t('dashboardPage.hub.importers.cta'),
      to: '/importers',
    },
    {
      key: 'pipeline',
      icon: Kanban,
      title: t('dashboardPage.hub.pipeline.title'),
      desc: t('dashboardPage.hub.pipeline.desc'),
      badge: errors.pipeline ? unavailable : t('dashboardPage.hub.pipeline.opportunities', { count: pipeline.open }),
      badgeVariant: 'muted' as const,
      cta: t('dashboardPage.hub.pipeline.cta'),
      to: '/pipeline',
    },
  ];

  const badgeClass = (v: 'success' | 'info' | 'muted') =>
    v === 'success'
      ? 'bg-[#EEF9C8] text-[#3E5406] border-transparent'
      : v === 'info'
      ? 'bg-secondary text-primary border-border'
      : 'bg-muted text-muted-foreground border-transparent';

  return (
    <div className="min-h-screen bg-background">
      <main className="we-page-shell">
        {/* Greeting */}
        <h1 className="we-page-title text-foreground mb-6">
          {t('dashboardPage.hub.hello')}, <span className="text-primary">{firstName}</span>
        </h1>

        {/* Existing live data, presented as three prominent action panels. */}
        <section className="grid grid-cols-1 gap-4 mb-6 lg:grid-cols-3">
          <Link to="/pipeline" className={`we-interactive-card flex min-w-0 flex-col gap-2 rounded-[24px] p-5 ${priorityActions?.length ? 'bg-[#FF7A3D] text-[#2A0D10]' : 'bg-white border border-border text-foreground'}`}>
            <BellRing className="h-5 w-5" />
            <span className="we-stat-number">{priorityActions === null ? '—' : priorityActions.length}</span>
            <h2 className="text-xl font-bold">{t('dashboardPage.priority.title')}</h2>
            <p className="text-sm leading-snug">{priorityActions === null ? t('dashboardPage.priority.unavailable') : priorityActions.length === 0 ? t('dashboardPage.priority.empty') : t('dashboardPage.hub.pipeline.desc')}</p>
            <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-bold">{t('dashboardPage.priority.openCrm')} <ArrowRight className="h-4 w-4" /></span>
          </Link>
          <Link to="/opportunites" className="we-interactive-card flex min-w-0 flex-col gap-2 rounded-[24px] bg-[#C8F031] p-5 text-[#2A0D10]">
            <Sparkles className="h-5 w-5" />
            <span className="we-stat-number">{errors.opportunities ? '—' : opportunitiesCount}</span>
            <h2 className="text-xl font-bold">{t('dashboardPage.hub.opportunities.title')}</h2>
            <p className="text-sm leading-snug">{errors.opportunities ? t('dashboardPage.hub.loadError') : t('dashboardPage.hub.opportunities.desc')}</p>
            <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-bold">{t('dashboardPage.hub.opportunities.cta')} <ArrowRight className="h-4 w-4" /></span>
          </Link>
          <Link to={cards[1].to} className="we-interactive-card flex min-w-0 flex-col gap-2 rounded-[24px] bg-[#59191F] p-5 text-white">
            <Send className="h-5 w-5" />
            <h2 className="font-display text-[26px] font-bold leading-tight">{cards[1].badge}</h2>
            <p className="font-semibold">{cards[1].title}</p>
            <p className="text-sm leading-snug text-[#F6EFE4] break-words">{errors.campaigns ? t('dashboardPage.hub.loadError') : shownCampaign ? shownCampaign.name : cards[1].desc}</p>
            <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-bold">{cards[1].cta} <ArrowRight className="h-4 w-4" /></span>
          </Link>
        </section>

        {/* Profile incomplete banner */}
        {isProfileIncomplete && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-border bg-secondary/40 p-5">
            <div className="flex items-start gap-3 flex-1">
              <div className="bg-background rounded-lg p-2.5 border">
                <AlertCircle className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground">{t('dashboardPage.hub.profileIncompleteTitle')}</p>
                <p className="text-sm text-muted-foreground">{t('dashboardPage.hub.profileIncompleteDesc')}</p>
              </div>
            </div>
            <Button asChild variant="outline" className="bg-background">
              <Link to="/profile">{t('dashboardPage.hub.completeProfile')}</Link>
            </Button>
          </div>
        )}

        <div className={`grid grid-cols-1 gap-4 items-start ${!profileError && !isProfileIncomplete && Object.values(steps).every(step => step === true) ? "" : "xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"}`}>
          <PriorityActions actions={priorityActions} />
          <WalletSummary />
      <GettingStartedCard done={{ profile: profileError ? null : !isProfileIncomplete, ...steps }} />
        </div>

        <WeeklyImporterRecommendations profileIncomplete={isProfileIncomplete} />

        <EnrichmentActivityCard />

        {/* Remaining shortcuts — campaign and CRM already have a prominent panel. */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {cards.filter(c => c.key !== 'campaign' && c.key !== 'pipeline').map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.key} className="we-interactive-card rounded-[22px] border border-border bg-card p-5 flex flex-col">
                <div className="flex items-start justify-between mb-4">
                  <div className="bg-secondary/60 rounded-lg p-2.5">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <Badge className={`${badgeClass(c.badgeVariant)} font-medium`} variant="outline">
                    {c.badge}
                  </Badge>
                </div>
                <h3 className="font-display text-[20px] font-bold text-primary mb-2">{c.title}</h3>
                <p className="text-[15px] leading-relaxed text-muted-foreground mb-4 flex-1">{c.desc}</p>
                <Link to={c.to} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:gap-2 transition-all">
                  <ArrowRight className="h-4 w-4" />
                  {c.cta}
                </Link>
              </div>
            );
          })}
        </div>

        <QualifiedProspects prospects={qualified} campaignNames={campaignNames} />

        {/* Pipeline strip */}
        <div className="rounded-[22px] border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-[22px] font-bold text-foreground">{t('dashboardPage.hub.pipelineStrip.title')}</h3>
            <Link to="/pipeline" className="inline-flex items-center gap-1 text-sm font-medium text-primary">
              {t('dashboardPage.hub.pipelineStrip.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: t('dashboardPage.hub.pipelineStrip.newProspects'), sub: t('dashboardPage.hub.pipelineStrip.newProspectsSub'), value: pipeline.newProspects, tone: 'bg-[#FBF7F1] text-[#2A0D10] border border-border' },
              { label: t('dashboardPage.hub.pipelineStrip.samples'), sub: t('dashboardPage.hub.pipelineStrip.samplesSub'), value: pipeline.samples, tone: 'bg-[#8FD3C1] text-[#2A0D10]' },
              { label: t('dashboardPage.hub.pipelineStrip.negotiation'), sub: t('dashboardPage.hub.pipelineStrip.negotiationSub'), value: pipeline.negotiation, tone: 'bg-[#E7A6B8] text-[#2A0D10]' },
              { label: t('dashboardPage.hub.pipelineStrip.won'), sub: t('dashboardPage.hub.pipelineStrip.wonSub'), value: pipeline.won, tone: 'bg-[#59191F] text-white' },
            ].map((col) => (
              <div key={col.label} className={`rounded-[18px] p-4 min-w-0 ${col.tone}`}>
                <p className="text-[13px] font-bold mb-2">{col.label}</p>
                <p className="we-stat-number">{errors.pipeline ? '—' : col.value}</p>
                <p className="text-[13px] leading-snug mt-2">{col.sub}</p>
              </div>
            ))}
          </div>
          {errors.pipeline && <p className="mt-3 text-sm text-destructive">{t('dashboardPage.hub.loadError')}</p>}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
