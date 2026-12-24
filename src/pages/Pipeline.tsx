import { BrandLoading } from '@/components/BrandLoading';
import { useState, useEffect } from 'react'
import { getLeadOriginLabel, getLeadOriginKey } from '@/lib/lead-origin'
import { ProspectSourceFields } from '@/components/pipeline/ProspectSourceFields'
import { hasRequiredCampaign, resolveProspectCampaign, type ProspectSource } from '@/lib/prospect-source'
import { Link } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'
import { supabase } from '@/integrations/supabase/client'
import { getOrCreateManualCampaign, MANUAL_CAMPAIGN_NAME } from '@/lib/manual-campaign'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Plus, GripVertical, MapPin, AlertTriangle, Clock, Tag, Mail, Phone, Eye, StickyNote, Package, UsersRound, BellRing } from 'lucide-react'
import { formatDateOnly } from '@/lib/crm-dates'
import { ReminderPopover } from '@/components/ReminderPopover'
import { format, differenceInDays } from 'date-fns'
import { fr, enUS } from 'date-fns/locale'
import { useTranslation } from 'react-i18next'
import { StagesManagerDialog, type PipelineStage } from '@/components/pipeline/StagesManagerDialog'
import { Settings2 } from 'lucide-react'
import { DEFAULT_STAGE_COLORS, getStageDisplayColor } from '@/components/pipeline/stage-colors'
import { getCountryFlag } from '@/lib/country-flag'
import { CountryFlag } from '@/components/CountryFlag'
import { COUNTRIES } from '@/components/importers/country-data'

interface Prospect {
  id: string
  first_name?: string
  last_name?: string
  company_name?: string
  email?: string
  phone?: string
  country?: string
  address_line1?: string
  city?: string
  postal_code?: string
  requested_actions?: string[]
  prospect_status: string
  stage_id?: string | null
  last_activity_at?: string
  created_at: string
  campaign_id: string
  status?: string | null
  remind_at?: string | null
  remind_note?: string | null
  next_action?: string | null
  next_action_at?: string | null
  source?: string | null
  source_score?: number | null
  source_relevance?: string | null
  campaigns?: {
    name: string
  }
  last_note?: string | null
  samples_count?: number
  samples_sent_at?: string | null
  order_won?: boolean | null
}

const ORIGIN_TONES = {
  manual: 'bg-[#E9DFD2] text-[#59191F]',
  campaign: 'bg-[#DDEBFF] text-[#1B4A8A]',
  sourcing: 'bg-[#EEF9C8] text-[#3E5406]',
  opportunity: 'bg-[#F4DFE5] text-[#59191F]',
  buyerRequest: 'bg-[#F4DFE5] text-[#59191F]',
  tender: 'bg-[#FFF1C9] text-[#7A5300]',
} as const

function stageTextColor(color: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(color)
  if (!match) return '#2A0D10'
  const rgb = match[1].match(/../g)!.map(v => {
    const n = parseInt(v, 16) / 255
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4
  })
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] < .19 ? '#FFFFFF' : '#2A0D10'
}

const LEAD_TAG_KEYS = [
  { key: 'hot',  classes: 'bg-[#FFE1D6] text-[#9A2A08] border-transparent' },
  { key: 'warm', classes: 'bg-[#FFF1C9] text-[#7A5300] border-transparent' },
  { key: 'cold', classes: 'bg-[#DDEBFF] text-[#1B4A8A] border-transparent' },
] as const

interface Campaign {
  id: string
  name: string
}

const DEFAULT_STAGE_NAMES = [
  'À classer',
  'Échantillons à envoyer',
  'Échantillons envoyés',
  'Échantillons réceptionnés',
  'Échantillons dégustés',
  'Négociation',
  'Commande',
  'Archivé',
] as const

// Map legacy `prospect_status` enum -> default stage name. Used only at first-time seed
// to migrate existing leads into the new dynamic stage system.
const LEGACY_STATUS_TO_STAGE_NAME: Record<string, string> = {
  new: 'À classer',
  samples_requested: 'Échantillons à envoyer',
  samples_sent: 'Échantillons envoyés',
  received: 'Échantillons réceptionnés',
  tasted: 'Échantillons dégustés',
  negotiation: 'Négociation',
  won: 'Commande',
  lost: 'Archivé',
}

const REQUESTED_ACTION_KEYS = ['price_list', 'samples', 'video_call', 'tech_sheets', 'other'] as const

type CardField =
  | 'contactName'
  | 'email'
  | 'phone'
  | 'country'
  | 'source'
  | 'campaign'
  | 'actions'
  | 'tag'
  | 'inactivity'
  | 'createdAt'
  | 'reminder'
  | 'nextActionAt'
  | 'lastNote'
  | 'samples'
  | 'address'

const ALL_CARD_FIELDS: CardField[] = [
  'contactName', 'email', 'phone', 'country', 'source',
  'campaign', 'actions', 'tag', 'inactivity', 'createdAt', 'reminder', 'nextActionAt',
  'lastNote', 'samples', 'address',
]

const DEFAULT_CARD_FIELDS: CardField[] = [
  'contactName', 'email', 'phone', 'country', 'source',
  'campaign', 'actions', 'tag', 'inactivity', 'reminder', 'nextActionAt',
]

export default function Pipeline() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { toast } = useToast()

  const countryLabel = (name: string) => {
    const norm = name.trim().toLowerCase()
    const c = COUNTRIES.find(item => [item.name, item.englishName, ...(item.dbAliases || [])].some(v => v.toLowerCase() === norm))
    return c ? (i18n.language?.startsWith('en') ? c.englishName : c.name) : name
  }

  const getInactivityInfo = (lastActivityAt?: string): { label: string; isAlert: boolean } => {
    if (!lastActivityAt) return { label: t('crm.inactivity.none'), isAlert: false }
    const days = differenceInDays(new Date(), new Date(lastActivityAt))
    return {
      label: days === 0 ? t('crm.inactivity.today') : t('crm.inactivity.daysAgo', { count: days }),
      isAlert: days >= 15,
    }
  }

  const [prospects, setProspects] = useState<Prospect[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [draggedProspect, setDraggedProspect] = useState<string | null>(null)
  const [stages, setStages] = useState<PipelineStage[]>([])
  const [showStagesManager, setShowStagesManager] = useState(false)

  const storageKey = user ? `pipeline-card-fields:${user.id}` : null
  const [visibleFields, setVisibleFields] = useState<Set<CardField>>(new Set(DEFAULT_CARD_FIELDS))

  useEffect(() => {
    if (!storageKey) return
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as CardField[]
        setVisibleFields(new Set(parsed.filter(f => ALL_CARD_FIELDS.includes(f))))
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  const toggleField = (field: CardField) => {
    setVisibleFields(prev => {
      const next = new Set(prev)
      if (next.has(field)) next.delete(field)
      else next.add(field)
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify(Array.from(next))) } catch {}
      }
      return next
    })
  }

  const [newProspect, setNewProspect] = useState({
    source: 'manual' as ProspectSource,
    campaign_id: '',
    first_name: '',
    last_name: '',
    company_name: '',
    email: '',
    phone: '',
    website_url: '',
    address_line1: '',
    city: '',
    postal_code: '',
    country: '',
    requested_actions: [] as string[],
    requested_samples: [] as string[]
  })
  const [profileCuvees, setProfileCuvees] = useState<string[]>([])

  useEffect(() => {
    if (user) {
      loadData()
      loadProfileCuvees()
    }
  }, [user])

  const loadProfileCuvees = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('cuvees')
      .eq('user_id', user?.id)
      .single()
    
    if (data?.cuvees) {
      setProfileCuvees(data.cuvees)
    }
  }

  const loadData = async () => {
    try {
      setLoading(true)

      // 1. Load (and seed if necessary) pipeline stages for this user
      const loadedStages = await loadOrSeedStages()
      setStages(loadedStages)

      const { data: campaignsData } = await supabase
        .from('campaigns')
        .select('id, name')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })

      if (campaignsData) {
        try {
          const manualId = await getOrCreateManualCampaign(user!.id)
          const hasManual = campaignsData.some(c => c.id === manualId)
          setCampaigns(hasManual
            ? campaignsData
            : [{ id: manualId, name: MANUAL_CAMPAIGN_NAME } as any, ...campaignsData])
        } catch {
          setCampaigns(campaignsData)
        }
      }

      // Bound the IDs per URL and paginate rows independently of the REST cap.
      const leadsList: any[] = []
      const pageSize = 500
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from('leads')
          .select('*, campaigns!inner(name, user_id)').eq('campaigns.user_id', user?.id)
          .is('archived_at', null).order('last_activity_at', { ascending: false }).order('id')
          .range(offset, offset + pageSize - 1)
        if (error) throw error
        leadsList.push(...(data || []))
        if (!data || data.length < pageSize) break
      }
      const lastNoteByLead: Record<string, string> = {}
      const samplesCountByLead: Record<string, number> = {}
      const loadDetails = async (ids: string[]) => {
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await supabase.from('prospect_notes')
            .select('lead_id, body, created_at').in('lead_id', ids)
            .order('created_at', { ascending: false }).order('id')
            .range(offset, offset + pageSize - 1)
          if (error) throw error
          for (const note of data || []) lastNoteByLead[note.lead_id] ??= note.body
          if (!data || data.length < pageSize) break
        }
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await supabase.from('sample_items')
            .select('lead_id').in('lead_id', ids).order('id')
            .range(offset, offset + pageSize - 1)
          if (error) throw error
          for (const sample of data || []) {
            samplesCountByLead[sample.lead_id] = (samplesCountByLead[sample.lead_id] || 0) + 1
          }
          if (!data || data.length < pageSize) break
        }
      }
      for (let i = 0; i < leadsList.length; i += 300) {
        const batch = leadsList.slice(i, i + 300)
        const work = []
        for (let j = 0; j < batch.length; j += 100) {
          work.push(loadDetails(batch.slice(j, j + 100).map(row => row.id)))
        }
        await Promise.all(work)
      }
      setProspects(leadsList.map(row => ({
        ...row,
        last_note: lastNoteByLead[row.id] ?? null,
        samples_count: samplesCountByLead[row.id] ?? 0,
      })))
    } catch (error) {
      console.error('Error loading data:', error)
      toast({
        title: t('crm.toasts.loadError.title'),
        description: t('crm.toasts.loadError.description'),
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const loadOrSeedStages = async (): Promise<PipelineStage[]> => {
    const { data: existing, error } = await supabase
      .from('pipeline_stages' as any)
      .select('*')
      .eq('user_id', user!.id)
      .order('position', { ascending: true })

    if (error) {
      console.error('Error loading stages:', error)
      return []
    }

    if (existing && existing.length > 0) {
      return existing as any
    }

    // Seed defaults
    const rows = DEFAULT_STAGE_NAMES.map((name, idx) => ({
      user_id: user!.id,
      name,
      position: idx,
      color: DEFAULT_STAGE_COLORS[idx] ?? null,
    }))
    const { data: inserted, error: insertError } = await supabase
      .from('pipeline_stages' as any)
      .insert(rows)
      .select('*')
    if (insertError || !inserted) {
      console.error('Error seeding stages:', insertError)
      return []
    }
    const seeded = (inserted as any as PipelineStage[]).sort((a, b) => a.position - b.position)

    // One-time migration: assign existing leads' stage_id based on their legacy prospect_status
    try {
      const nameToId: Record<string, string> = {}
      seeded.forEach(s => { nameToId[s.name] = s.id })

      const { data: userLeads } = await supabase
        .from('leads')
        .select('id, prospect_status, campaigns!inner(user_id)')
        .eq('campaigns.user_id', user!.id)
        .is('stage_id', null)

      if (userLeads && userLeads.length > 0) {
        await Promise.all(userLeads.map((l: any) => {
          const targetName = LEGACY_STATUS_TO_STAGE_NAME[l.prospect_status] || DEFAULT_STAGE_NAMES[0]
          const stageId = nameToId[targetName]
          if (!stageId) return Promise.resolve()
          return supabase.from('leads').update({ stage_id: stageId } as any).eq('id', l.id)
        }))
      }
    } catch (e) {
      console.error('Legacy status migration failed:', e)
    }

    return seeded
  }

  const refreshStages = async () => {
    const { data } = await supabase
      .from('pipeline_stages' as any)
      .select('*')
      .eq('user_id', user!.id)
      .order('position', { ascending: true })
    setStages((data as any) || [])
  }

  const handleDragStart = (prospectId: string) => {
    setDraggedProspect(prospectId)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = async (newStageId: string) => {
    if (!draggedProspect) return

    try {
      const { error } = await supabase
        .from('leads')
        .update({
          stage_id: newStageId,
          last_activity_at: new Date().toISOString()
        } as any)
        .eq('id', draggedProspect)

      if (error) throw error

      setProspects(prev => prev.map(p =>
        p.id === draggedProspect
          ? { ...p, stage_id: newStageId }
          : p
      ))

      toast({
        title: t('crm.toasts.statusUpdated.title'),
        description: t('crm.toasts.statusUpdated.description'),
      })

    } catch (error) {
      console.error('Error updating status:', error)
      toast({
        title: t('crm.toasts.statusError.title'),
        description: t('crm.toasts.statusError.description'),
        variant: "destructive",
      })
    } finally {
      setDraggedProspect(null)
    }
  }

  const handleCreateProspect = async () => {
    if (!user || !hasRequiredCampaign(newProspect.source, newProspect.campaign_id)) return
    try {
      const campaignId = await resolveProspectCampaign(
        newProspect.source, newProspect.campaign_id, () => getOrCreateManualCampaign(user.id),
      )
      const { data: existing } = await supabase
        .from('leads')
        .select('id')
        .eq('campaign_id', campaignId)
        .eq('email', newProspect.email)
        .maybeSingle()

      if (existing) {
        toast({
          title: t('crm.toasts.duplicate.title'),
          description: t('crm.toasts.duplicate.description'),
          variant: "destructive",
        })
        return
      }

      const firstStageId = stages[0]?.id

      const { error } = await supabase
        .from('leads')
        .insert({
          campaign_id: campaignId,
          first_name: newProspect.first_name,
          last_name: newProspect.last_name,
          company_name: newProspect.company_name,
          email: newProspect.email,
          phone: newProspect.phone,
          website_url: newProspect.website_url,
          address_line1: newProspect.address_line1,
          city: newProspect.city,
          postal_code: newProspect.postal_code,
          country: newProspect.country,
          buyer_id: newProspect.email || 'unknown',
          market: newProspect.country || 'unknown',
          prospect_status: 'new' as any,
          stage_id: firstStageId,
          last_activity_at: new Date().toISOString(),
          created_by: user?.id,
          source: newProspect.source,
          requested_actions: newProspect.requested_actions as any,
          message_snippet: newProspect.requested_samples.length > 0 
            ? t('crm.createDialog.samplesRequestedSnippet', { list: newProspect.requested_samples.join(', ') })
            : null
        } as any)

      if (error) throw error

      toast({
        title: t('crm.toasts.created.title'),
        description: t('crm.toasts.created.description'),
      })

      setShowCreateModal(false)
      setNewProspect({
        source: 'manual',
        campaign_id: '',
        first_name: '',
        last_name: '',
        company_name: '',
        email: '',
        phone: '',
        website_url: '',
        address_line1: '',
        city: '',
        postal_code: '',
        country: '',
        requested_actions: [],
        requested_samples: []
      })
      loadData()

    } catch (error) {
      console.error('Error creating prospect:', error)
      toast({
        title: t('crm.toasts.createError.title'),
        description: t('crm.toasts.createError.description'),
        variant: "destructive",
      })
    }
  }

  const handleRequestedActionChange = (action: string, checked: boolean) => {
    setNewProspect(prev => ({
      ...prev,
      requested_actions: checked
        ? [...prev.requested_actions, action]
        : prev.requested_actions.filter(a => a !== action)
    }))
  }

  const getProspectsByStageId = (stageId: string, isFirst: boolean) => {
    return prospects.filter(p => p.stage_id === stageId || (isFirst && !p.stage_id))
  }

  const prospectsCountByStage: Record<string, number> = {}
  stages.forEach((s, idx) => {
    prospectsCountByStage[s.id] = getProspectsByStageId(s.id, idx === 0).length
  })

  const handleTagUpdate = async (prospectId: string, tag: string | null) => {
    try {
      await supabase.from('leads').update({ status: tag }).eq('id', prospectId)
      setProspects(prev => prev.map(p => p.id === prospectId ? { ...p, status: tag } : p))
    } catch (error) {
      console.error('Error updating tag:', error)
    }
  }

  if (loading) {
    return (
      <BrandLoading compact />
    )
  }

  return (
    <div className="we-page-shell we-crm-pipeline">
      <div className="space-y-3">
        {/* Header */}
        <div className="we-page-header we-crm-header">
          <div>
            <h1 className="we-page-title">{t('pipeline.title')}</h1>
            <p className="text-muted-foreground">{t('pipeline.subtitle')}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Eye className="w-4 h-4 mr-2" />
                  {t('pipeline.customize.button')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto">
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                  {t('pipeline.customize.title')}
                </div>
                {ALL_CARD_FIELDS.map(field => (
                  <DropdownMenuItem
                    key={field}
                    onSelect={(e) => { e.preventDefault(); toggleField(field) }}
                    className="gap-2"
                  >
                    <Checkbox checked={visibleFields.has(field)} />
                    <span className="text-sm">{t(`pipeline.customize.fields.${field}`)}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" size="sm" onClick={() => setShowStagesManager(true)}>
              <Settings2 className="w-4 h-4 mr-2" />
              {t('pipeline.manageStages.button')}
            </Button>
            <Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  {t('pipeline.addProspect')}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{t('crm.createDialog.title')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <ProspectSourceFields
                        source={newProspect.source}
                        campaignId={newProspect.campaign_id}
                        campaigns={campaigns}
                        onSourceChange={(source) => setNewProspect(prev => ({ ...prev, source, campaign_id: '' }))}
                        onCampaignChange={(campaign_id) => setNewProspect(prev => ({ ...prev, campaign_id }))}
                      />
                    </div>
                    <div>
                      <Label htmlFor="country">{t('crm.createDialog.country')}</Label>
                      <Input
                        value={newProspect.country}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, country: e.target.value }))}
                        placeholder={t('crm.createDialog.countryPlaceholder')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="first_name">{t('crm.createDialog.firstName')}</Label>
                      <Input
                        value={newProspect.first_name}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, first_name: e.target.value }))}
                        placeholder={t('crm.createDialog.firstNamePlaceholder')}
                      />
                    </div>
                    <div>
                      <Label htmlFor="last_name">{t('crm.createDialog.lastName')}</Label>
                      <Input
                        value={newProspect.last_name}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, last_name: e.target.value }))}
                        placeholder={t('crm.createDialog.lastNamePlaceholder')}
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="company_name">{t('crm.createDialog.company')}</Label>
                    <Input
                      value={newProspect.company_name}
                      onChange={(e) => setNewProspect(prev => ({ ...prev, company_name: e.target.value }))}
                      placeholder={t('crm.createDialog.companyPlaceholder')}
                    />
                  </div>

                  <div>
                    <Label htmlFor="email">{t('crm.createDialog.email')}</Label>
                    <Input
                      type="email"
                      value={newProspect.email}
                      onChange={(e) => setNewProspect(prev => ({ ...prev, email: e.target.value }))}
                      placeholder={t('crm.createDialog.emailPlaceholder')}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="phone">{t('crm.createDialog.phone')}</Label>
                      <Input
                        value={newProspect.phone}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder={t('crm.createDialog.phonePlaceholder')}
                      />
                    </div>
                    <div>
                      <Label htmlFor="website_url">{t('crm.createDialog.website')}</Label>
                      <Input
                        value={newProspect.website_url}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, website_url: e.target.value }))}
                        placeholder={t('crm.createDialog.websitePlaceholder')}
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="address">{t('crm.createDialog.address')}</Label>
                    <Input
                      value={newProspect.address_line1}
                      onChange={(e) => setNewProspect(prev => ({ ...prev, address_line1: e.target.value }))}
                      placeholder={t('crm.createDialog.addressPlaceholder')}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="city">{t('crm.createDialog.city')}</Label>
                      <Input
                        value={newProspect.city}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, city: e.target.value }))}
                        placeholder={t('crm.createDialog.cityPlaceholder')}
                      />
                    </div>
                    <div>
                      <Label htmlFor="postal_code">{t('crm.createDialog.postal')}</Label>
                      <Input
                        value={newProspect.postal_code}
                        onChange={(e) => setNewProspect(prev => ({ ...prev, postal_code: e.target.value }))}
                        placeholder={t('crm.createDialog.postalPlaceholder')}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>{t('crm.createDialog.requestedActions')}</Label>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      {REQUESTED_ACTION_KEYS.map((key) => (
                        <div key={key} className="flex items-center space-x-2">
                          <Checkbox
                            id={`pipeline-${key}`}
                            checked={newProspect.requested_actions.includes(key)}
                            onCheckedChange={(checked) => handleRequestedActionChange(key, !!checked)}
                          />
                          <Label htmlFor={`pipeline-${key}`} className="text-sm">{t(`crm.actions.${key}`)}</Label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <Label>{t('crm.createDialog.requestedSamples')}</Label>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      {profileCuvees.map((cuvee) => (
                        <div key={cuvee} className="flex items-center space-x-2">
                          <Checkbox
                            id={`pipeline-sample-${cuvee}`}
                            checked={newProspect.requested_samples.includes(cuvee)}
                            onCheckedChange={(checked) => {
                              setNewProspect(prev => ({
                                ...prev,
                                requested_samples: checked
                                  ? [...prev.requested_samples, cuvee]
                                  : prev.requested_samples.filter(c => c !== cuvee)
                              }))
                            }}
                          />
                          <Label htmlFor={`pipeline-sample-${cuvee}`} className="text-sm">{cuvee}</Label>
                        </div>
                      ))}
                      {profileCuvees.length === 0 && (
                        <p className="text-sm text-muted-foreground col-span-2">{t('crm.createDialog.noCuvees')}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setShowCreateModal(false)}>
                    {t('crm.createDialog.cancel')}
                  </Button>
                  <Button 
                    onClick={handleCreateProspect}
                    disabled={!hasRequiredCampaign(newProspect.source, newProspect.campaign_id) || !newProspect.first_name || !newProspect.last_name || !newProspect.company_name || !newProspect.email}
                  >
                    {t('crm.createDialog.create')}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Counts derived only from the loaded, non-archived leads. */}
        <section className="grid grid-cols-2 gap-2 xl:grid-cols-4" aria-label={t('pipeline.metrics.title')}>
          {[
            { label: t('pipeline.metrics.prospects'), value: prospects.length, tone: 'bg-white text-[#2A0D10] border border-border', Icon: UsersRound },
            { label: t('pipeline.metrics.reminders'), value: prospects.filter(p => p.remind_at && new Date(p.remind_at).getTime() <= Date.now()).length, tone: 'bg-[#FF7A3D] text-[#2A0D10]', Icon: BellRing },
            { label: t('pipeline.metrics.samples'), value: prospects.filter(p => !!p.samples_sent_at).length, tone: 'bg-[#8FD3C1] text-[#2A0D10]', Icon: Package },
            { label: t('pipeline.metrics.orders'), value: prospects.filter(p => p.order_won === true).length, tone: 'bg-[#59191F] text-white', Icon: Tag },
          ].map(({ label, value, tone, Icon }) => (
            <div key={label} className={`min-w-0 rounded-[16px] px-3 py-2.5 flex items-center gap-2.5 sm:gap-3 ${tone}`}>
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span className="font-display text-[28px] sm:text-[30px] font-extrabold leading-none shrink-0 tabular-nums">{value}</span>
              <span className="text-[12px] sm:text-[13px] leading-tight font-semibold min-w-0">{label}</span>
            </div>
          ))}
        </section>

        {/* Kanban Board */}
        <div className="flex gap-3 overflow-x-auto pb-3">
          {stages.map((stage, idx) => {
            const statusProspects = getProspectsByStageId(stage.id, idx === 0)
            
            return (
              <div
                key={stage.id}
                className="we-pipeline-column flex-shrink-0 w-[min(320px,85vw)] overflow-hidden"
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(stage.id)}
              >
                <div className="px-4 py-3" style={{ backgroundColor: getStageDisplayColor(stage.color), color: stageTextColor(getStageDisplayColor(stage.color)) }}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display font-bold text-[17px] leading-tight break-words min-w-0">{stage.name}</h3>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[13px] font-bold text-[#59191F]">{statusProspects.length}</span>
                  </div>
                </div>

                <ScrollArea className="we-kanban-scroll">
                  <div className="p-3 space-y-3">
                    {statusProspects.map(prospect => (
                      <Card
                        key={prospect.id}
                        draggable
                        onDragStart={() => handleDragStart(prospect.id)}
                        className="we-pipeline-card rounded-[16px] cursor-grab active:cursor-grabbing"
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start gap-2">
                            <GripVertical className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-1">
                                <Link 
                                  to={`/prospects/${prospect.id}`}
                                  className="font-display font-bold text-[18px] leading-tight text-primary hover:underline block min-w-0 break-words"
                                >
                                  {prospect.company_name || t('pipeline.noName')}
                                </Link>
                                {/* Temperature tag */}
                                {visibleFields.has('tag') && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button className="flex-shrink-0 focus:outline-none">
                                      {prospect.status && LEAD_TAG_KEYS.find(tg => tg.key === prospect.status) ? (
                                        <span className={`text-[11px] px-2 py-0.5 rounded-full border font-bold ${LEAD_TAG_KEYS.find(tg => tg.key === prospect.status)!.classes}`}>
                                          {t(`crm.tags.${prospect.status}`)}
                                        </span>
                                      ) : (
                                        <Tag className="w-4 h-4 text-muted-foreground hover:text-primary" />
                                      )}
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-32">
                                    {LEAD_TAG_KEYS.map(tag => (
                                      <DropdownMenuItem key={tag.key} onClick={() => handleTagUpdate(prospect.id, tag.key)}>
                                        <span className={`text-xs px-1.5 py-0.5 rounded-full border mr-2 ${tag.classes}`}>{t(`crm.tags.${tag.key}`)}</span>
                                      </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuItem onClick={() => handleTagUpdate(prospect.id, null)}>
                                      <span className="text-xs text-muted-foreground">{t('crm.tags.none')}</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                                )}
                              </div>
                              
                              {visibleFields.has('contactName') && (prospect.first_name || prospect.last_name) && (
                                <p className="text-[13px] text-muted-foreground break-words mt-1">
                                  {prospect.first_name} {prospect.last_name}
                                </p>
                              )}

                              {((visibleFields.has('email') && prospect.email) || (visibleFields.has('phone') && prospect.phone)) && (
                                <div className="mt-3 space-y-1.5">
                                  {visibleFields.has('email') && prospect.email && (
                                    <a
                                      href={`mailto:${prospect.email}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex items-start gap-2 text-[14px] leading-relaxed text-muted-foreground hover:text-primary min-w-0"
                                    >
                                      <Mail className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
                                      <span className="min-w-0 [overflow-wrap:anywhere]">{prospect.email}</span>
                                    </a>
                                  )}
                                  {visibleFields.has('phone') && prospect.phone && (
                                    <a
                                      href={`tel:${prospect.phone}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex items-start gap-2 text-[14px] leading-relaxed text-muted-foreground hover:text-primary min-w-0"
                                    >
                                      <Phone className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
                                      <span className="min-w-0 break-words">{prospect.phone}</span>
                                    </a>
                                  )}
                                </div>
                              )}

                              {((visibleFields.has('country') && prospect.country) || visibleFields.has('source')) && (
                                <div className="flex flex-wrap items-center gap-2 mt-3">
                                  {visibleFields.has('country') && prospect.country && (
                                    <span className="flex items-center gap-1.5 text-[13px] font-medium">
                                      <CountryFlag emoji={getCountryFlag(prospect.country)} />
                                      {countryLabel(prospect.country)}
                                    </span>
                                  )}
                                  {visibleFields.has('source') && (
                                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ORIGIN_TONES[getLeadOriginKey(prospect.source)]}`}>
                                      {t(`crm.origin.${getLeadOriginKey(prospect.source)}`)}
                                    </span>
                                  )}
                                  {visibleFields.has('source') && prospect.source === 'sourcing' && typeof prospect.source_score === 'number' && (
                                    <span className="rounded-full bg-[#EEF9C8] px-2 py-1 text-[12px] font-bold text-[#3E5406]">{prospect.source_score}/10</span>
                                  )}
                                </div>
                              )}

                              {visibleFields.has('actions') && prospect.requested_actions && prospect.requested_actions.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {prospect.requested_actions.slice(0, 2).map(action => (
                                    <Badge key={action} variant="outline" className="text-[11px] px-2 py-0.5">
                                      {t(`crm.actions.${action}`)}
                                    </Badge>
                                  ))}
                                  {prospect.requested_actions.length > 2 && (
                                    <Badge variant="outline" className="text-[11px] px-2 py-0.5">
                                      +{prospect.requested_actions.length - 2}
                                    </Badge>
                                  )}
                                </div>
                              )}

                              {visibleFields.has('campaign') && (!visibleFields.has('source') || getLeadOriginLabel(prospect, t) !== t(`crm.origin.${getLeadOriginKey(prospect.source)}`)) && (
                                <p className="text-[12px] text-muted-foreground mt-2 break-words">
                                  {getLeadOriginLabel(prospect, t)}
                                </p>
                              )}

                              {visibleFields.has('address') && (prospect.address_line1 || prospect.city || prospect.postal_code) && (
                                <p className="flex items-start gap-1 text-[12px] text-muted-foreground mt-2">
                                  <MapPin className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                  <span className="line-clamp-2">
                                    {[prospect.address_line1, [prospect.postal_code, prospect.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
                                  </span>
                                </p>
                              )}

                              {visibleFields.has('samples') && (prospect.samples_count ?? 0) > 0 && (
                                <p className="flex items-center gap-1 text-[12px] text-muted-foreground mt-2">
                                  <Package className="w-3 h-3 flex-shrink-0" />
                                  {t('crm.card.samplesCount', { count: prospect.samples_count!, defaultValue: '{{count}} échantillon(s) demandé(s)' })}
                                </p>
                              )}

                              {visibleFields.has('lastNote') && prospect.last_note && (
                                <p className="flex items-start gap-1 text-[12px] text-muted-foreground mt-2 italic">
                                  <StickyNote className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                  <span className="line-clamp-2">{prospect.last_note}</span>
                                </p>
                              )}

                              {visibleFields.has('createdAt') && prospect.created_at && (
                                <p className="text-[13px] leading-snug text-muted-foreground mt-2">
                                  {format(new Date(prospect.created_at), 'P', { locale: i18n.language?.startsWith('fr') ? fr : enUS })}
                                </p>
                              )}

                              {/* Inactivity, follow-up date (remind_at) and next action date (next_action_at) */}
                              {(() => {
                                const showReminder = visibleFields.has('reminder')
                                const showInactivity = visibleFields.has('inactivity')
                                const hasFollowUp = showReminder && !!prospect.remind_at
                                const nextActionDate = visibleFields.has('nextActionAt') ? formatDateOnly(prospect.next_action_at) : ''
                                if (!showReminder && !showInactivity && !nextActionDate) return null
                                const reminder = (
                                  <ReminderPopover
                                    leadId={prospect.id}
                                    remindAt={prospect.remind_at}
                                    remindNote={prospect.remind_note}
                                    onUpdate={(remindAt, remindNote) =>
                                      setProspects(prev => prev.map(p =>
                                        p.id === prospect.id ? { ...p, remind_at: remindAt, remind_note: remindNote } : p
                                      ))
                                    }
                                    size="sm"
                                    fullDate
                                  />
                                )
                                return (
                                  <div className="mt-3 pt-3 border-t border-border space-y-2">
                                    {(showInactivity || (showReminder && !hasFollowUp)) && (
                                      <div className="flex items-center justify-between gap-2">
                                        {showInactivity ? (() => {
                                          const info = getInactivityInfo(prospect.last_activity_at)
                                          return (
                                            <div className={`flex items-center gap-1.5 text-[12px] font-semibold ${info.isAlert ? 'rounded-lg bg-[#FBE3D4] px-2 py-1.5 text-[#9A2A08]' : 'text-muted-foreground'}`}>
                                              {info.isAlert ? <AlertTriangle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                              {info.label}
                                            </div>
                                          )
                                        })() : <span className="text-[12px] text-muted-foreground">{t('pipeline.customize.fields.reminder')}</span>}
                                        {showReminder && !hasFollowUp && reminder}
                                      </div>
                                    )}
                                    {hasFollowUp && (
                                      <div className="flex items-center justify-between gap-2" data-testid="card-follow-up-date">
                                        <span className="text-[12px] text-muted-foreground">{t('pipeline.customize.fields.reminder')}</span>
                                        {reminder}
                                      </div>
                                    )}
                                    {nextActionDate && (
                                      <div
                                        className="flex items-center justify-between gap-2"
                                        data-testid="card-next-action-date"
                                        title={prospect.next_action || undefined}
                                      >
                                        <span className="text-[12px] text-muted-foreground">{t('pipeline.card.nextAction')}</span>
                                        <span className="text-[12px] font-semibold text-foreground whitespace-nowrap">{nextActionDate}</span>
                                      </div>
                                    )}
                                  </div>
                                )
                              })()}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    
                    {statusProspects.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        {t('pipeline.noProspects')}
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </div>
            )
          })}
        </div>
      </div>

      {user && (
        <StagesManagerDialog
          open={showStagesManager}
          onOpenChange={setShowStagesManager}
          stages={stages}
          prospectsCountByStage={prospectsCountByStage}
          userId={user.id}
          onChanged={refreshStages}
        />
      )}
    </div>
  )
}
