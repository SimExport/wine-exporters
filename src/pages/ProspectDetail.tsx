import { BrandLoading } from '@/components/BrandLoading';
import { safeWebsiteUrl } from '@/lib/website-url';
import { useState, useEffect } from 'react'
import { getLeadOriginLabel } from '@/lib/lead-origin'
import ImporterInsights from '@/components/prospect/ImporterInsights'
import ImporterRequestNeeds from '@/components/prospect/ImporterRequestNeeds'
import { GmailComposer } from '@/components/mailbox/GmailComposer';
import { GmailHistory, useGmailHistory } from '@/components/mailbox/GmailHistory';
import { useGmailAccess } from '@/hooks/useGmailAccess';
import { sentGmailHistory } from '@/lib/gmail-mailbox';
import { ReminderPopover } from '@/components/ReminderPopover'
import { useCrmAccess } from '@/hooks/useCrmAccess'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'
import { supabase } from '@/integrations/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { getStageDisplayColor } from '@/components/pipeline/stage-colors'
import { 
  ArrowLeft, 
  Mail, 
  Phone, 
  Globe, 
  MapPin, 
  Plus, 
  Edit, 
  Trash2,
  ExternalLink,
  MessageSquare,
  MoreVertical,
  Archive,
  Building2, BellRing, Package, Handshake, Target, History, Copy, CalendarClock, Euro, UserRound, ListChecks,
} from 'lucide-react'
import { formatDateTime, formatCurrency, formatDateLong } from '@/lib/format'
import { formatDateOnly } from '@/lib/crm-dates'
import { isBefore, startOfDay } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { getCountryFlag } from '@/lib/country-flag'
import { CountryFlag } from '@/components/CountryFlag'

interface Prospect {
  id: string
  first_name?: string
  last_name?: string
  company_name?: string
  email?: string
  phone?: string
  website_url?: string
  address_line1?: string
  address_line2?: string
  city?: string
  postal_code?: string
  country?: string
  requested_actions?: string[]
  requested_other?: string
  prospect_status: string
  stage_id?: string | null
  estimated_amount?: number
  samples_sent_at?: string | null
  order_won?: boolean | null
  order_amount?: number | null
  order_details?: string | null
  next_action?: string | null
  next_action_at?: string | null
  remind_at?: string | null
  remind_note?: string | null
  lost_reason?: string
  last_activity_at?: string
  tally_response_id?: string
  tally_response_url?: string
  created_at: string
  campaign_id: string
  source?: string | null
  source_score?: number | null
  source_relevance?: string | null
  campaigns?: {
    name: string
  }
}

interface SampleItem {
  id: string
  wine_id?: string
  quantity: number
  comment?: string
  wines?: {
    name: string
  }
}

interface Note {
  id: string
  body: string
  created_at: string
  updated_at?: string
  user_id: string
}

interface Wine {
  id: string
  name: string
}

const PROSPECT_STATUS_KEYS = ['new','samples_requested','samples_sent','received','tasted','negotiation','won','lost'] as const
const REQUESTED_ACTION_KEYS = ['price_list','samples','video_call','tech_sheets','other'] as const

interface PipelineStageLite {
  id: string
  name: string
  position: number
  color?: string | null
}

export default function ProspectDetail() {
  const { t, i18n } = useTranslation()
  const { id } = useParams()
  const { user } = useAuth()
  const crmAccess = useCrmAccess()
  const crmWriteLocked = crmAccess.isReadonly || crmAccess.isClosed
  const { hasPaidAccess: hasGmailPaidAccess, loading: gmailAccessLoading } = useGmailAccess()
  const canUseGmail = hasGmailPaidAccess && !gmailAccessLoading
  const { toast } = useToast()
  const navigate = useNavigate()

  const [prospect, setProspect] = useState<Prospect | null>(null)
  const [sampleItems, setSampleItems] = useState<SampleItem[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [wines, setWines] = useState<Wine[]>([])
  const [stages, setStages] = useState<PipelineStageLite[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [savingChanges, setSavingChanges] = useState(false)
  const [showAddSample, setShowAddSample] = useState(false)
  const [editingSampleId, setEditingSampleId] = useState<string | null>(null)
  const [deletingSample, setDeletingSample] = useState<SampleItem | null>(null)
  const [confirmAction, setConfirmAction] = useState<null | 'archive' | 'delete'>(null)
  const [statusDialog, setStatusDialog] = useState<null | 'won' | 'lost'>(null)
  const [statusDialogValue, setStatusDialogValue] = useState('')
  const [statusDialogSaving, setStatusDialogSaving] = useState(false)
  const [processingAction, setProcessingAction] = useState(false)
  const [newNote, setNewNote] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editingNoteBody, setEditingNoteBody] = useState('')
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null)
  const [newSample, setNewSample] = useState({
    wine_id: '',
    quantity: 1,
    comment: ''
  })
  const { items: gmailHistoryItems, error: gmailHistoryError, refresh: refreshGmailHistory } = useGmailHistory(prospect?.id, canUseGmail)

  useEffect(() => {
    if (user && id) {
      loadData()
    }
  }, [user, id])

  const loadData = async () => {
    try {
      setLoading(true)

      // Load prospect with campaign
      const { data: prospectData, error: prospectError } = await supabase
        .from('leads')
        .select(`
          *,
          campaigns!inner(name, user_id)
        `)
        .eq('id', id)
        .eq('campaigns.user_id', user?.id)
        .single()

      if (prospectError) throw prospectError
      setProspect(prospectData)

      // Load sample items with wines
      const { data: samplesData } = await supabase
        .from('sample_items')
        .select(`
          *,
          wines(name)
        `)
        .eq('lead_id', id)
        .order('created_at', { ascending: false })

      setSampleItems(samplesData || [])

      // Load notes
      const { data: notesData } = await supabase
        .from('prospect_notes')
        .select('*')
        .eq('lead_id', id)
        .order('created_at', { ascending: false })

      setNotes(notesData || [])

      // Load user's pipeline stages
      const { data: stagesData } = await supabase
        .from('pipeline_stages' as any)
        .select('id, name, position, color')
        .eq('user_id', user?.id)
        .order('position', { ascending: true })
      setStages((stagesData as any) || [])

      // Load user's wines for sample selection
      const { data: winesData } = await supabase
        .from('wines')
        .select('id, name')
        .eq('user_id', user?.id)
        .eq('is_active', true)
        .order('name')

      setWines(winesData || [])

      // Also load cuvées from profile as fallback
      const { data: profileData } = await supabase
        .from('profiles')
        .select('cuvees')
        .eq('user_id', user?.id)
        .single()

      // If no wines but has cuvées in profile, use those
      if ((!winesData || winesData.length === 0) && profileData?.cuvees?.length > 0) {
        // Create pseudo-wines from cuvées for the dropdown
        setWines(profileData.cuvees.map((cuvee: string, index: number) => ({
          id: `cuvee-${index}`,
          name: cuvee
        })))
      }

    } catch (error) {
      console.error('Error loading prospect:', error)
      toast({
        title: t('prospectDetail.toasts.loadError.title'),
        description: t('prospectDetail.toasts.loadError.description'),
        variant: "destructive",
      })
      navigate('/prospects')
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateStatus = async (newStatus: string) => {
    if (!prospect) return

    // won/lost require a value: ask for it in a dialog instead of blocking.
    if (newStatus === 'won' || newStatus === 'lost') {
      setStatusDialogValue(
        newStatus === 'won'
          ? (prospect.estimated_amount ? String(prospect.estimated_amount) : '')
          : (prospect.lost_reason ?? '')
      )
      setStatusDialog(newStatus)
      return
    }

    await commitStatus(newStatus, {})
  }

  const handleConfirmStatusDialog = async () => {
    if (!statusDialog) return
    const raw = statusDialogValue.trim()
    let extra: { lost_reason?: string; estimated_amount?: number } = {}
    if (statusDialog === 'lost') {
      if (!raw) return
      extra = { lost_reason: raw }
    } else {
      const amount = Number(raw.replace(',', '.'))
      if (!Number.isFinite(amount) || amount <= 0) return
      extra = { estimated_amount: amount }
    }
    setStatusDialogSaving(true)
    const ok = await commitStatus(statusDialog, extra)
    setStatusDialogSaving(false)
    if (ok) setStatusDialog(null)
  }

  const commitStatus = async (
    newStatus: string,
    extra: { lost_reason?: string; estimated_amount?: number },
  ): Promise<boolean> => {
    if (!prospect) return false
    const now = new Date().toISOString()
    try {
      const { error } = await supabase
        .from('leads')
        .update({ 
          prospect_status: newStatus as any,
          last_activity_at: now,
          ...extra,
        })
        .eq('id', prospect.id)


      if (error) throw error

      setProspect(prev => prev ? { 
        ...prev, 
        prospect_status: newStatus as any,
        last_activity_at: now,
        ...extra,
      } : null)

      toast({
        title: t('prospectDetail.toasts.statusUpdated.title'),
        description: t('prospectDetail.toasts.statusUpdated.description', { label: t(`crm.statuses.${newStatus}`) }),
      })
      return true
    } catch (error) {
      console.error('Error updating status:', error)
      toast({
        title: t('prospectDetail.toasts.statusError.title'),
        description: t('prospectDetail.toasts.statusError.description'),
        variant: "destructive",
      })
      return false
    }
  }

  const handleUpdateStageId = async (newStageId: string) => {
    if (!prospect) return
    const previous = prospect.stage_id
    // optimistic
    setProspect(prev => prev ? { ...prev, stage_id: newStageId } : null)
    const { error } = await supabase
      .from('leads')
      .update({ stage_id: newStageId, last_activity_at: new Date().toISOString() } as any)
      .eq('id', prospect.id)
    if (error) {
      setProspect(prev => prev ? { ...prev, stage_id: previous ?? null } : null)
      toast({
        title: t('common.error'),
        description: error.message,
        variant: 'destructive',
      })
      return
    }
    toast({ title: t('prospectDetail.stageSelect.updated') })
  }

  const handleAddNote = async () => {
    if (!newNote.trim() || !prospect) return

    try {
      const { data, error } = await supabase
        .from('prospect_notes')
        .insert({
          lead_id: prospect.id,
          user_id: user?.id,
          body: newNote.trim()
        })
        .select()
        .single()

      if (error) throw error

      setNotes(prev => [data, ...prev])
      setNewNote('')

      toast({
        title: t('prospectDetail.toasts.noteAdded.title'),
        description: t('prospectDetail.toasts.noteAdded.description'),
      })

    } catch (error) {
      console.error('Error adding note:', error)
      toast({
        title: t('prospectDetail.toasts.noteError.title'),
        description: t('prospectDetail.toasts.noteError.description'),
        variant: "destructive",
      })
    }
  }

  const resetSampleForm = () => {
    setNewSample({ wine_id: '', quantity: 1, comment: '' })
    setEditingSampleId(null)
  }

  const handleStartEditNote = (note: Note) => {
    setEditingNoteId(note.id)
    setEditingNoteBody(note.body)
  }

  const handleCancelEditNote = () => {
    setEditingNoteId(null)
    setEditingNoteBody('')
  }

  const handleUpdateNote = async (noteId: string) => {
    if (!editingNoteBody.trim()) return
    try {
      const { data, error } = await supabase
        .from('prospect_notes')
        .update({ body: editingNoteBody.trim() })
        .eq('id', noteId)
        .select()
        .single()
      if (error) throw error
      setNotes(prev => prev.map(n => (n.id === noteId ? { ...n, ...data } : n)))
      setEditingNoteId(null)
      setEditingNoteBody('')
      toast({
        title: t('prospectDetail.toasts.noteUpdated.title'),
        description: t('prospectDetail.toasts.noteUpdated.description'),
      })
    } catch (error) {
      console.error('Error updating note:', error)
      toast({
        title: t('prospectDetail.toasts.noteError.title'),
        description: t('prospectDetail.toasts.noteError.description'),
        variant: 'destructive',
      })
    }
  }

  const handleDeleteNote = async (noteId: string) => {
    try {
      const { error } = await supabase
        .from('prospect_notes')
        .delete()
        .eq('id', noteId)
      if (error) throw error
      setNotes(prev => prev.filter(n => n.id !== noteId))
      setDeletingNoteId(null)
      toast({
        title: t('prospectDetail.toasts.noteDeleted.title'),
        description: t('prospectDetail.toasts.noteDeleted.description'),
      })
    } catch (error) {
      console.error('Error deleting note:', error)
      toast({
        title: t('prospectDetail.toasts.noteError.title'),
        description: t('prospectDetail.toasts.noteError.description'),
        variant: 'destructive',
      })
    }
  }

  const handleOpenEditSample = (item: SampleItem) => {
    // Resolve wine_id for the Select: real wine id, or matching "cuvee-…" option by name
    let wineId = item.wine_id || ''
    if (!wineId && item.wines?.name) {
      const match = wines.find(w => w.id.startsWith('cuvee-') && w.name === item.wines!.name)
      if (match) wineId = match.id
    }
    // Strip the auto-prepended cuvée prefix from the comment so it's not duplicated on save
    let comment = item.comment || ''
    if (!item.wine_id && item.wines?.name) {
      const prefix = t('prospectDetail.samples.cuveePrefix', { name: item.wines.name })
      if (comment.startsWith(prefix)) {
        comment = comment.slice(prefix.length)
        if (comment.startsWith(' - ')) comment = comment.slice(3)
      }
    }
    setNewSample({ wine_id: wineId, quantity: item.quantity, comment })
    setEditingSampleId(item.id)
    setShowAddSample(true)
  }

  const handleSaveSample = async () => {
    if (!newSample.wine_id || !prospect) return

    try {
      const isCuveeFromProfile = newSample.wine_id.startsWith('cuvee-')
      const selectedWine = wines.find(w => w.id === newSample.wine_id)
      const payload = {
        wine_id: isCuveeFromProfile ? null : newSample.wine_id,
        quantity: newSample.quantity,
        comment: isCuveeFromProfile
          ? `${t('prospectDetail.samples.cuveePrefix', { name: selectedWine?.name })}${newSample.comment ? ` - ${newSample.comment}` : ''}`
          : newSample.comment,
      }

      if (editingSampleId) {
        const { data, error } = await supabase
          .from('sample_items')
          .update(payload)
          .eq('id', editingSampleId)
          .select(`*, wines(name)`)
          .single()
        if (error) throw error

        const updated: SampleItem = {
          ...data,
          wines: isCuveeFromProfile
            ? { name: selectedWine?.name || t('prospectDetail.samples.cuveeFallback') }
            : data.wines,
        }
        setSampleItems(prev => prev.map(s => (s.id === editingSampleId ? updated : s)))
        toast({
          title: t('prospectDetail.toasts.sampleUpdated.title'),
          description: t('prospectDetail.toasts.sampleUpdated.description'),
        })
      } else {
        const { data, error } = await supabase
          .from('sample_items')
          .insert({ lead_id: prospect.id, ...payload })
          .select(`*, wines(name)`)
          .single()
        if (error) throw error

        const itemToAdd = {
          ...data,
          wines: isCuveeFromProfile
            ? { name: selectedWine?.name || t('prospectDetail.samples.cuveeFallback') }
            : data.wines,
        }
        setSampleItems(prev => [itemToAdd, ...prev])
        toast({
          title: t('prospectDetail.toasts.sampleAdded.title'),
          description: t('prospectDetail.toasts.sampleAdded.description'),
        })
      }

      resetSampleForm()
      setShowAddSample(false)
    } catch (error) {
      console.error('Error saving sample:', error)
      toast({
        title: t('prospectDetail.toasts.sampleError.title'),
        description: t('prospectDetail.toasts.sampleError.description'),
        variant: 'destructive',
      })
    }
  }

  const handleDeleteSample = async () => {
    if (!deletingSample) return
    try {
      const { error } = await supabase
        .from('sample_items')
        .delete()
        .eq('id', deletingSample.id)
      if (error) throw error
      setSampleItems(prev => prev.filter(s => s.id !== deletingSample.id))
      toast({
        title: t('prospectDetail.toasts.sampleDeleted.title'),
        description: t('prospectDetail.toasts.sampleDeleted.description'),
      })
    } catch (error) {
      console.error('Error deleting sample:', error)
      toast({
        title: t('prospectDetail.toasts.sampleError.title'),
        description: t('prospectDetail.toasts.sampleError.description'),
        variant: 'destructive',
      })
    } finally {
      setDeletingSample(null)
    }
  }

  const handleMarkSamplesSent = async () => {
    if (!sampleItems.length || !prospect) return
    const today = new Date().toISOString().slice(0, 10)
    if (!prospect.samples_sent_at) {
      const { error } = await supabase.from('leads').update({ samples_sent_at: today } as any).eq('id', prospect.id)
      if (!error) setProspect(prev => prev ? { ...prev, samples_sent_at: today } : null)
    }
    await handleUpdateStatus('samples_sent')
  }

  const handleRequestedActionChange = (action: string, checked: boolean) => {
    if (!prospect) return

    const newActions = checked
      ? [...(prospect.requested_actions || []), action]
      : (prospect.requested_actions || []).filter(a => a !== action)

    setProspect(prev => prev ? { ...prev, requested_actions: newActions as any } : null)
  }

  const handleSaveChanges = async () => {
    if (!prospect || crmWriteLocked || savingChanges) return
    setSavingChanges(true)

    try {
      const { error } = await supabase
        .from('leads')
        .update({
          first_name: prospect.first_name,
          last_name: prospect.last_name,
          company_name: prospect.company_name,
          email: prospect.email,
          phone: prospect.phone,
          website_url: prospect.website_url,
          address_line1: prospect.address_line1,
          address_line2: prospect.address_line2,
          city: prospect.city,
          postal_code: prospect.postal_code,
          country: prospect.country,
          requested_actions: prospect.requested_actions as any,
          requested_other: prospect.requested_other,
          estimated_amount: prospect.estimated_amount,
          lost_reason: prospect.lost_reason,
          samples_sent_at: prospect.samples_sent_at || null,
          order_won: prospect.order_won ?? null,
          order_amount: prospect.order_amount ?? null,
          order_details: prospect.order_details || null,
          next_action: prospect.next_action || null,
          next_action_at: prospect.next_action_at || null,
          last_activity_at: new Date().toISOString()
        })
        .eq('id', prospect.id)

      if (error) throw error

      setEditing(false)
      toast({
        title: t('prospectDetail.toasts.saved.title'),
        description: t('prospectDetail.toasts.saved.description'),
      })

    } catch (error) {
      console.error('Error saving changes:', error)
      toast({
        title: t('prospectDetail.toasts.saveError.title'),
        description: t('prospectDetail.toasts.saveError.description'),
        variant: "destructive",
      })
    } finally {
      setSavingChanges(false)
    }
  }

  const handleArchive = async () => {
    if (!prospect) return
    setProcessingAction(true)
    try {
      const { error } = await supabase
        .from('leads')
        .update({ archived_at: new Date().toISOString() } as any)
        .eq('id', prospect.id)
      if (error) throw error
      toast({
        title: t('prospectDetail.toasts.archived.title'),
        description: t('prospectDetail.toasts.archived.description'),
      })
      navigate('/pipeline')
    } catch (error: any) {
      console.error('Error archiving prospect:', error)
      toast({
        title: t('common.error'),
        description: error?.message || t('prospectDetail.toasts.archiveError.description'),
        variant: 'destructive',
      })
    } finally {
      setProcessingAction(false)
      setConfirmAction(null)
    }
  }

  const handleDelete = async () => {
    if (!prospect) return
    setProcessingAction(true)
    try {
      const { error } = await supabase.from('leads').delete().eq('id', prospect.id)
      if (error) throw error
      toast({
        title: t('prospectDetail.toasts.deleted.title'),
        description: t('prospectDetail.toasts.deleted.description'),
      })
      navigate('/pipeline')
    } catch (error: any) {
      console.error('Error deleting prospect:', error)
      toast({
        title: t('common.error'),
        description: error?.message || t('prospectDetail.toasts.deleteError.description'),
        variant: 'destructive',
      })
    } finally {
      setProcessingAction(false)
      setConfirmAction(null)
    }
  }

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'won': return 'default'
      case 'lost': return 'destructive'
      case 'negotiation': return 'secondary'
      default: return 'outline'
    }
  }

  if (loading) {
    return (
      <BrandLoading compact />
    )
  }

  if (!prospect) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="text-center">
          <h1 className="we-page-title mb-4">{t('prospectDetail.notFound')}</h1>
          <Link to="/prospects">
            <Button variant="outline">
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('prospectDetail.backToProspects')}
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  const timelineEvents = [
    { id: 'created', at: prospect.created_at, kind: 'created' as const, subject: '' },
    ...sentGmailHistory(gmailHistoryItems).map((message) => ({
      id: `gmail-${message.id}`,
      at: message.sent_at,
      kind: 'email' as const,
      subject: message.subject,
    })),
    ...(prospect.last_activity_at && prospect.last_activity_at !== prospect.created_at
      ? [{ id: 'last-update', at: prospect.last_activity_at, kind: 'lastUpdate' as const, subject: '' }]
      : []),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id))

  const contactName = [prospect.first_name, prospect.last_name].filter(Boolean).join(' ').trim()
  const companyName = prospect.company_name?.trim() || contactName || t('prospectDetail.contact.company')
  const currentStageId = prospect.stage_id || stages[0]?.id
  const reminderOverdue = !!prospect.remind_at && isBefore(new Date(prospect.remind_at), startOfDay(new Date()))
  const copyContact = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast({ title: t('common.copied') })
    } catch {
      toast({ title: t('common.error'), variant: 'destructive' })
    }
  }

  return (
    <div className="we-page-shell we-prospect-detail space-y-4">
      {/* Header */}
      <Link to="/prospects" className="inline-flex items-center gap-2 text-[14px] font-semibold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" />{t('prospectDetail.back')}
      </Link>
      <header className="we-prospect-hero rounded-[26px] bg-[#59191F] p-5 text-white sm:p-6">
        <div className="flex min-w-0 items-start gap-4">
          <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-[#6E252C] sm:flex"><Building2 className="h-7 w-7" /></div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[30px] font-extrabold leading-tight tracking-tight break-words sm:text-[40px]">{companyName}</h1>
            {contactName && contactName !== companyName && <p className="mt-1 text-[15px] text-[#F6EFE4] break-words">{contactName}</p>}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {stages.length > 0 ? (
                <Select
                  value={currentStageId}
                  onValueChange={handleUpdateStageId}
                  disabled={crmWriteLocked}
                >
                  <SelectTrigger className="w-56 max-w-full h-9 bg-white text-[#2A0D10]">
                    <SelectValue placeholder={t('prospectDetail.stageSelect.placeholder')}>
                      {(() => {
                        const current = stages.find(s => s.id === (prospect.stage_id || stages[0]?.id))
                        if (!current) return null
                        return (
                          <span className="flex items-center gap-2">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full border border-[#59191F]/20"
                              style={{ backgroundColor: getStageDisplayColor(current.color) }}
                            />
                            {current.name}
                          </span>
                        )
                      })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {stages.map(s => (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="flex items-center gap-2">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full border border-[#59191F]/20"
                            style={{ backgroundColor: getStageDisplayColor(s.color) }}
                          />
                          {s.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant={getStatusBadgeVariant(prospect.prospect_status)}>
                  {t(`crm.statuses.${prospect.prospect_status}`)}
                </Badge>
              )}
              <Badge className="bg-[#F4DFE5] text-[#59191F] border-0 text-[12px] py-1">
                {getLeadOriginLabel(prospect, t)}
              </Badge>
              {prospect.country && (
                <Badge className="bg-[#F6EFE4] text-[#2A0D10] border-0 text-[12px] py-1 gap-1.5">
                  {getCountryFlag(prospect.country) && (
                    <CountryFlag emoji={getCountryFlag(prospect.country)} />
                  )}
                  {prospect.country}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#6E252C] pt-4">
          <Button disabled={!prospect.email} onClick={() => {
            if (prospect.email) window.location.href = `mailto:${prospect.email}?subject=${encodeURIComponent(t('prospectDetail.contact.emailSubject', { company: prospect.company_name || '' }))}`
          }}><Mail className="h-4 w-4" />{t('prospectDetail.contact.sendEmail')}</Button>
                {canUseGmail && prospect.email && <GmailComposer key={prospect.id} source={{ kind: 'lead', id: prospect.id }} email={prospect.email} initialSubject={t('prospectDetail.contact.emailSubject', { company: prospect.company_name || '' })} onSent={() => { refreshGmailHistory(); void loadData(); }} />}
          <Select value={prospect.prospect_status} onValueChange={handleUpdateStatus} disabled={crmWriteLocked}>
            <SelectTrigger className="w-48 max-w-full bg-white text-[#2A0D10]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROSPECT_STATUS_KEYS.map((key) => (
                <SelectItem key={key} value={key}>{t(`crm.statuses.${key}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" disabled={crmWriteLocked || savingChanges} onClick={() => setEditing(!editing)}>
            <Edit className="w-4 h-4 mr-2" />
            {editing ? t('prospectDetail.cancel') : t('prospectDetail.edit')}
          </Button>

          {editing && (
            <Button type="button" disabled={crmWriteLocked || savingChanges} onClick={handleSaveChanges}>
              {savingChanges ? t('common.loading') : t('prospectDetail.save')}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" disabled={crmWriteLocked} aria-label={t('common.actions')}>
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setConfirmAction('archive')}>
                <Archive className="w-4 h-4 mr-2" />
                {t('prospectDetail.menu.archive')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setConfirmAction('delete')}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                {t('prospectDetail.menu.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {stages.length > 0 && (
        <Card className="p-4 sm:p-5" data-testid="prospect-stage-strip">
          <p className="mb-3 text-[13px] font-bold text-muted-foreground">{t('prospectDetail.stageSelect.placeholder')}</p>
          <div className="flex gap-2 overflow-x-auto pb-2" aria-label={t('prospectDetail.stageSelect.placeholder')}>
            {stages.map(stage => {
              const active = stage.id === currentStageId
              return <div key={stage.id} aria-current={active ? 'step' : undefined} className={`min-w-[112px] flex-1 rounded-[12px] border p-2.5 ${active ? 'bg-[#EEF9C8] border-[#9BBE1A]' : 'bg-[#FBF7F1] border-border'}`}>
                <div className="mb-2 h-1.5 rounded-full" style={{ backgroundColor: active ? '#4F6B0A' : getStageDisplayColor(stage.color) }} />
                <p className={`text-[12px] leading-snug break-words ${active ? 'font-bold text-[#3E5406]' : 'font-medium text-muted-foreground'}`}>{stage.name}</p>
              </div>
            })}
          </div>
        </Card>
      )}

      <Dialog open={statusDialog !== null} onOpenChange={(open) => { if (!open && !statusDialogSaving) setStatusDialog(null) }}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {statusDialog === 'won' ? t('prospectDetail.statusDialog.wonTitle') : t('prospectDetail.statusDialog.lostTitle')}
            </DialogTitle>
            <DialogDescription>
              {statusDialog === 'won' ? t('prospectDetail.statusDialog.wonDescription') : t('prospectDetail.statusDialog.lostDescription')}
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const raw = statusDialogValue.trim()
            const n = Number(raw.replace(',', '.'))
            const valid = statusDialog === 'won' ? raw !== '' && Number.isFinite(n) && n > 0 : raw !== ''
            return (
              <>
                <div className="space-y-2">
                  <Label htmlFor="status-dialog-value">
                    {statusDialog === 'won' ? t('prospectDetail.statusDialog.wonLabel') : t('prospectDetail.statusDialog.lostLabel')}
                  </Label>
                  {statusDialog === 'won' ? (
                    <Input id="status-dialog-value" type="number" inputMode="decimal" min="0" step="0.01" autoFocus
                      value={statusDialogValue} onChange={(e) => setStatusDialogValue(e.target.value)} />
                  ) : (
                    <Textarea id="status-dialog-value" rows={4} autoFocus
                      value={statusDialogValue} onChange={(e) => setStatusDialogValue(e.target.value)} />
                  )}
                  {!valid && statusDialogValue !== '' && (
                    <p className="text-sm text-destructive">{t('prospectDetail.statusDialog.invalid')}</p>
                  )}
                </div>
                <DialogFooter className="gap-2">
                  <Button variant="outline" disabled={statusDialogSaving} onClick={() => setStatusDialog(null)}>
                    {t('common.cancel')}
                  </Button>
                  <Button disabled={!valid || statusDialogSaving} onClick={handleConfirmStatusDialog}>
                    {t('prospectDetail.statusDialog.confirm')}
                  </Button>
                </DialogFooter>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmAction !== null} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === 'delete'
                ? t('prospectDetail.confirmDelete.title')
                : t('prospectDetail.confirmArchive.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'delete'
                ? t('prospectDetail.confirmDelete.description')
                : t('prospectDetail.confirmArchive.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={processingAction}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={processingAction}
              onClick={(e) => {
                e.preventDefault()
                if (confirmAction === 'delete') handleDelete()
                else if (confirmAction === 'archive') handleArchive()
              }}
              className={confirmAction === 'delete' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : ''}
            >
              {confirmAction === 'delete' ? t('prospectDetail.menu.delete') : t('prospectDetail.menu.archive')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

              {/* Reminder: saved on its own, never through the edit form */}
              <div className={`rounded-[20px] border p-4 sm:p-5 ${reminderOverdue ? "bg-[#FBE3D4] text-[#9A2A08] border-[#FF7A3D]/40" : prospect.remind_at ? "bg-[#EEF9C8] text-[#3E5406] border-[#9BBE1A]/40" : "bg-white border-border text-primary"}`} data-testid="prospect-reminder">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><BellRing className="h-5 w-5" /><span className="text-[13px] font-bold">{t('prospectDetail.followUp.reminderLabel')}</span></div>
                  <ReminderPopover
                    leadId={prospect.id}
                    remindAt={prospect.remind_at}
                    remindNote={prospect.remind_note}
                    readOnly={crmWriteLocked}
                    size="default"
                    fullDate
                    onUpdate={(remindAt, remindNote) =>
                      setProspect(prev => prev ? { ...prev, remind_at: remindAt, remind_note: remindNote } : null)
                    }
                  />
                </div>
                <p className="mt-2 font-display text-[24px] font-bold leading-tight break-words">
                  {prospect.remind_at ? formatDateLong(prospect.remind_at) : t('prospectDetail.followUp.reminderNone')}
                </p>
                {prospect.remind_at && prospect.remind_note && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{prospect.remind_note}</p>
                )}
              </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4">
        {/* Left Column */}
        <div className="min-w-0 space-y-4">
          {/* Contact Info */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><UserRound /></span>{t('prospectDetail.contact.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {editing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('prospectDetail.contact.firstName')}</Label>
                    <Input
                      value={prospect.first_name || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, first_name: e.target.value } : null)}
                    />
                  </div>
                  <div>
                    <Label>{t('prospectDetail.contact.lastName')}</Label>
                    <Input
                      value={prospect.last_name || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, last_name: e.target.value } : null)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>{t('prospectDetail.contact.company')}</Label>
                    <Input
                      value={prospect.company_name || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, company_name: e.target.value } : null)}
                    />
                  </div>
                  <div>
                    <Label>{t('prospectDetail.contact.email')}</Label>
                    <Input
                      type="email"
                      value={prospect.email || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, email: e.target.value } : null)}
                    />
                  </div>
                  <div>
                    <Label>{t('prospectDetail.contact.phone')}</Label>
                    <Input
                      value={prospect.phone || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, phone: e.target.value } : null)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>{t('prospectDetail.contact.website')}</Label>
                    <Input
                      value={prospect.website_url || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, website_url: e.target.value } : null)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>{t('prospectDetail.contact.address')}</Label>
                    <Input
                      value={prospect.address_line1 || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, address_line1: e.target.value } : null)}
                      placeholder={t('prospectDetail.contact.addressLine1')}
                      className="mb-2"
                    />
                    <Input
                      value={prospect.address_line2 || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, address_line2: e.target.value } : null)}
                      placeholder={t('prospectDetail.contact.addressLine2')}
                    />
                  </div>
                  <div>
                    <Label>{t('prospectDetail.contact.city')}</Label>
                    <Input
                      value={prospect.city || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, city: e.target.value } : null)}
                    />
                  </div>
                  <div>
                    <Label>{t('prospectDetail.contact.postal')}</Label>
                    <Input
                      value={prospect.postal_code || ''}
                      onChange={(e) => setProspect(prev => prev ? { ...prev, postal_code: e.target.value } : null)}
                    />
                  </div>
                </div>
              ) : (
                <div className="we-prospect-contact grid gap-2">
                  {contactName && contactName !== companyName && <div className="flex items-center gap-2"><UserRound className="h-5 w-5 shrink-0 text-primary" /><span className="font-semibold break-words">{contactName}</span></div>}
                  {prospect.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4" />
                      <a href={`mailto:${prospect.email}?subject=${encodeURIComponent(t('prospectDetail.contact.emailSubject', { company: prospect.company_name || '' }))}`}
                         className="text-primary hover:underline">
                        {prospect.email}
                      </a>
                      <Button variant="ghost" size="icon" className="ml-auto shrink-0" aria-label={t('common.copy') + ' — ' + t('prospectDetail.contact.email')} onClick={() => copyContact(prospect.email!)}><Copy className="h-4 w-4" /></Button>
                    </div>
                  )}
                  {prospect.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4" />
                      <a href={`tel:${prospect.phone}`} className="text-primary hover:underline">
                        {prospect.phone}
                      </a>
                      <Button variant="ghost" size="icon" className="ml-auto shrink-0" aria-label={t('common.copy') + ' — ' + t('prospectDetail.contact.phone')} onClick={() => copyContact(prospect.phone!)}><Copy className="h-4 w-4" /></Button>
                    </div>
                  )}
                  {prospect.website_url && (
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4" />
                      <a href={safeWebsiteUrl(prospect.website_url) ?? undefined} target="_blank" rel="noopener noreferrer" 
                         className="text-primary hover:underline">
                        {prospect.website_url}
                      </a>
                    </div>
                  )}
                  {(prospect.address_line1 || prospect.address_line2 || prospect.city || prospect.country) && (
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 mt-0.5" />
                      <div>
                        {prospect.address_line1 && <div>{prospect.address_line1}</div>}
                        {prospect.address_line2 && <div>{prospect.address_line2}</div>}
                        {prospect.city && (
                          <div>
                            {prospect.postal_code && `${prospect.postal_code} `}
                            {prospect.city}
                          </div>
                        )}
                        {prospect.country && (
                          <div>
                            {getCountryFlag(prospect.country) && (
                              <CountryFlag emoji={getCountryFlag(prospect.country)} />
                            )}
                            {prospect.country}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

            </CardContent>
          </Card>

          <Card className="we-prospect-opportunity">
            <CardHeader><CardTitle className="flex items-center gap-3"><span className="we-prospect-icon bg-[#EEF9C8]"><Target /></span>{t('prospectDetail.opportunityTitle')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
          {/* Provenance (Recherche sur-mesure) */}
          {prospect.source === 'sourcing' && (
            <Card>
              <CardHeader>
                <CardTitle>{t('prospectDetail.source.title', { defaultValue: 'Provenance' })}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="default">
                    {t('prospectDetail.source.sourcing', { defaultValue: 'Recherche sur-mesure' })}
                  </Badge>
                  {typeof prospect.source_score === 'number' && (
                    <Badge
                      variant={prospect.source_score >= 8 ? 'default' : prospect.source_score >= 5 ? 'secondary' : 'outline'}
                    >
                      {t('prospectDetail.source.score', { defaultValue: 'Score' })} : {prospect.source_score}/10
                    </Badge>
                  )}
                </div>
                {prospect.source_relevance && (
                  <div>
                    <Label className="text-xs text-muted-foreground">
                      {t('prospectDetail.source.relevance', { defaultValue: 'Pertinence' })}
                    </Label>
                    <p className="text-sm mt-1 whitespace-pre-wrap">{prospect.source_relevance}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {(prospect as any).source === 'opportunity_direct' && (
            <ImporterRequestNeeds embedded sourceRef={(prospect as any).source_ref} snippet={(prospect as any).message_snippet} />
          )}

          <ImporterInsights embedded lead={prospect} onChange={(p) => setProspect(prev => prev ? { ...prev, ...p } : null)} />
            </CardContent>
          </Card>

          {/* Requested Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><ListChecks /></span>{t('prospectDetail.requested.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {REQUESTED_ACTION_KEYS.map(key => {
                    const checked = prospect.requested_actions?.includes(key) || false
                    return <label key={key} className={`flex items-center gap-2 rounded-full border px-3 py-2 text-[13px] font-semibold ${checked ? 'bg-[#EEF9C8] border-[#9BBE1A] text-[#3E5406]' : 'bg-[#FBF7F1] border-border text-muted-foreground'} ${editing && !crmWriteLocked ? 'cursor-pointer' : 'cursor-default'}`}>
                      <Checkbox checked={checked} onCheckedChange={v => editing && !crmWriteLocked && handleRequestedActionChange(key, !!v)} disabled={!editing || crmWriteLocked} />
                      {t(`prospectDetail.actions.${key}`)}
                    </label>
                  })}
                </div>
                {prospect.requested_other && (
                  <div className="pt-2">
                    <Label>{t('prospectDetail.requested.otherLabel')}</Label>
                    {editing ? (
                      <Textarea
                        value={prospect.requested_other}
                        onChange={(e) => setProspect(prev => prev ? { ...prev, requested_other: e.target.value } : null)}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground mt-1">{prospect.requested_other}</p>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Samples */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><Package /></span>{t('prospectDetail.samples.title')}</CardTitle>
                <Dialog
                  open={showAddSample}
                  onOpenChange={(open) => {
                    setShowAddSample(open)
                    if (!open) resetSampleForm()
                  }}
                >
                  <DialogTrigger asChild>
                    <Button size="sm" disabled={crmWriteLocked} onClick={() => resetSampleForm()}>
                      <Plus className="w-4 h-4 mr-2" />
                      {t('prospectDetail.samples.addWine')}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {editingSampleId
                          ? t('prospectDetail.samples.dialogEditTitle', { defaultValue: 'Modifier un échantillon' })
                          : t('prospectDetail.samples.dialogTitle')}
                      </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div>
                        <Label>{t('prospectDetail.samples.wineLabel')}</Label>
                        <Select value={newSample.wine_id} onValueChange={(value) => setNewSample(prev => ({ ...prev, wine_id: value }))}>
                          <SelectTrigger>
                            <SelectValue placeholder={t('prospectDetail.samples.winePlaceholder')} />
                          </SelectTrigger>
                          <SelectContent>
                            {wines.map(wine => (
                              <SelectItem key={wine.id} value={wine.id}>
                                {wine.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>{t('prospectDetail.samples.quantity')}</Label>
                        <Input
                          type="number"
                          min="1"
                          value={newSample.quantity}
                          onChange={(e) => setNewSample(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
                        />
                      </div>
                      <div>
                        <Label>{t('prospectDetail.samples.comment')}</Label>
                        <Textarea
                          value={newSample.comment}
                          onChange={(e) => setNewSample(prev => ({ ...prev, comment: e.target.value }))}
                          placeholder={t('prospectDetail.samples.commentPlaceholder')}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setShowAddSample(false)
                          resetSampleForm()
                        }}
                      >
                        {t('prospectDetail.samples.cancel')}
                      </Button>
                      <Button onClick={handleSaveSample} disabled={!newSample.wine_id}>
                        {editingSampleId
                          ? t('prospectDetail.samples.save', { defaultValue: 'Enregistrer' })
                          : t('prospectDetail.samples.add')}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent>
              {sampleItems.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">
                  {t('prospectDetail.samples.empty')}
                </p>
              ) : (
                <div className="space-y-3">
                  {sampleItems.map(item => (
                    <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-4 border border-border rounded-[18px] bg-[#FBF7F1]">
                      <div className="min-w-0">
                        <div className="font-display text-[18px] font-bold text-primary break-words">{item.wines?.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {t('prospectDetail.samples.quantityLabel', { q: item.quantity })}
                          {item.comment && ` • ${item.comment}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEditSample(item)}
                          aria-label={t('prospectDetail.samples.edit', { defaultValue: 'Modifier' })}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingSample(item)}
                          aria-label={t('prospectDetail.samples.delete', { defaultValue: 'Supprimer' })}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sampleItems.length > 0 && prospect.prospect_status !== 'samples_sent' && (
                <div className="pt-4">
                  <Button onClick={handleMarkSamplesSent} disabled={crmWriteLocked} className="w-full">
                    {t('prospectDetail.samples.markSent')}
                  </Button>
                </div>
              )}

              <AlertDialog
                open={deletingSample !== null}
                onOpenChange={(open) => !open && setDeletingSample(null)}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t('prospectDetail.samples.deleteConfirm.title', { defaultValue: 'Supprimer cet échantillon ?' })}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('prospectDetail.samples.deleteConfirm.description', { defaultValue: 'Cette action est irréversible.' })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={(e) => {
                        e.preventDefault()
                        handleDeleteSample()
                      }}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t('prospectDetail.samples.delete', { defaultValue: 'Supprimer' })}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="min-w-0 space-y-4">
          {/* Commercial follow-up (always editable by owner) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><Handshake /></span>{t('prospectDetail.followUp.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {(() => {
                const set = (patch: Partial<Prospect>) => setProspect(prev => prev ? { ...prev, ...patch } : null)
                const fmtDate = (d?: string | null) => formatDateOnly(d) || t('prospectDetail.commercial.notSet')
                return (
                  <>
                    {!editing && <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: t('prospectDetail.followUp.samplesSentAt'), value: formatDateOnly(prospect.samples_sent_at) || '—', Icon: Package, tone: 'bg-[#DDF1EA] text-[#2A0D10]' },
                        { label: t('prospectDetail.followUp.orderWon'), value: prospect.order_won == null ? '—' : t(prospect.order_won ? 'prospectDetail.followUp.yes' : 'prospectDetail.followUp.no'), Icon: Handshake, tone: 'bg-[#F6EFE4] text-[#59191F]' },
                        { label: t('prospectDetail.followUp.orderAmount'), value: prospect.order_amount != null ? formatCurrency(prospect.order_amount, 'EUR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '—', Icon: Euro, tone: 'bg-[#59191F] text-white' },
                        { label: t('prospectDetail.followUp.nextActionAt'), value: formatDateOnly(prospect.next_action_at) || '—', Icon: CalendarClock, tone: 'bg-[#F6EFE4] text-[#59191F]' }
                      ].map(({ label, value, Icon, tone }) => <div key={label} className={`min-w-0 rounded-[14px] p-3 ${tone}`}><Icon className="mb-2 h-5 w-5" /><p className="font-display text-[19px] font-extrabold leading-tight break-words">{value}</p><p className="mt-2 text-[12px] font-semibold leading-snug">{label}</p></div>)}
                    </div>}
                    <div className={editing ? '' : 'hidden'}>
                      <Label>{t('prospectDetail.followUp.samplesSentAt')}</Label>
                      {editing ? (
                        <Input type="date" value={prospect.samples_sent_at || ''} onChange={(e) => set({ samples_sent_at: e.target.value || null })} />
                      ) : <p className="text-sm">{fmtDate(prospect.samples_sent_at)}</p>}
                    </div>
                    <div className={editing ? '' : 'hidden'}>
                      <Label>{t('prospectDetail.followUp.orderWon')}</Label>
                      {editing ? (
                        <Select value={prospect.order_won == null ? 'unset' : prospect.order_won ? 'yes' : 'no'} onValueChange={(v) => set({ order_won: v === 'unset' ? null : v === 'yes' })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unset">{t('prospectDetail.followUp.unset')}</SelectItem>
                            <SelectItem value="yes">{t('prospectDetail.followUp.yes')}</SelectItem>
                            <SelectItem value="no">{t('prospectDetail.followUp.no')}</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : <p className="text-sm">{prospect.order_won == null ? t('prospectDetail.followUp.unset') : prospect.order_won ? t('prospectDetail.followUp.yes') : t('prospectDetail.followUp.no')}</p>}
                    </div>
                    <div className={editing ? '' : 'hidden'}>
                      <Label>{t('prospectDetail.followUp.orderAmount')}</Label>
                      {editing ? (
                        <Input type="number" min={0} value={prospect.order_amount ?? ''} onChange={(e) => set({ order_amount: e.target.value === '' ? null : parseFloat(e.target.value) })} />
                      ) : <p className="text-sm">{prospect.order_amount != null ? formatCurrency(prospect.order_amount, 'EUR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : t('prospectDetail.commercial.notSet')}</p>}
                    </div>
                    <div>
                      <Label>{t('prospectDetail.followUp.orderDetails')}</Label>
                      {editing ? (
                        <Textarea value={prospect.order_details || ''} onChange={(e) => set({ order_details: e.target.value })} placeholder={t('prospectDetail.followUp.orderDetailsPlaceholder')} />
                      ) : <p className="text-sm whitespace-pre-wrap text-muted-foreground">{prospect.order_details || t('prospectDetail.commercial.notSet')}</p>}
                    </div>
                    <div>
                      <Label>{t('prospectDetail.followUp.nextAction')}</Label>
                      {editing ? (
                        <Input value={prospect.next_action || ''} onChange={(e) => set({ next_action: e.target.value })} placeholder={t('prospectDetail.followUp.nextActionPlaceholder')} />
                      ) : <p className="text-sm">{prospect.next_action || t('prospectDetail.commercial.notSet')}</p>}
                    </div>
                    <div className={editing ? '' : 'hidden'}>
                      <Label>{t('prospectDetail.followUp.nextActionAt')}</Label>
                      {editing ? (
                        <Input type="date" value={prospect.next_action_at || ''} onChange={(e) => set({ next_action_at: e.target.value || null })} />
                      ) : <p className="text-sm">{fmtDate(prospect.next_action_at)}</p>}
                    </div>
                    {editing ? (
                      <div className="border-t border-border pt-3">
                        <Button type="button" className="w-full" disabled={crmWriteLocked || savingChanges} onClick={handleSaveChanges}>
                          {savingChanges ? t('common.loading') : t('prospectDetail.save')}
                        </Button>
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" disabled={crmWriteLocked} onClick={() => setEditing(true)}>{t('prospectDetail.followUp.edit')}</Button>
                    )}
                  </>
                )
              })()}
            </CardContent>
          </Card>

          {/* Status Management */}
          {(prospect.prospect_status === 'won' || prospect.prospect_status === 'lost') && (
            <Card>
              <CardHeader>
                <CardTitle>{t('prospectDetail.commercial.title')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {prospect.prospect_status === 'won' && (
                  <div>
                    <Label>{t('prospectDetail.commercial.estimatedAmount')}</Label>
                    {editing ? (
                      <Input
                        type="number"
                        value={prospect.estimated_amount || ''}
                        onChange={(e) => setProspect(prev => prev ? { ...prev, estimated_amount: parseFloat(e.target.value) || 0 } : null)}
                      />
                    ) : (
                      <p className="we-stat-number text-[#4F6B0A]">
                        {prospect.estimated_amount ? formatCurrency(prospect.estimated_amount, 'EUR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : t('prospectDetail.commercial.notSet')}
                      </p>
                    )}
                  </div>
                )}

                {prospect.prospect_status === 'lost' && (
                  <div>
                    <Label>{t('prospectDetail.commercial.lostReason')}</Label>
                    {editing ? (
                      <Textarea
                        value={prospect.lost_reason || ''}
                        onChange={(e) => setProspect(prev => prev ? { ...prev, lost_reason: e.target.value } : null)}
                        placeholder={t('prospectDetail.commercial.lostPlaceholder')}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {prospect.lost_reason || t('prospectDetail.commercial.noReason')}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Notes */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><MessageSquare /></span>{t('prospectDetail.notes.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Textarea
                  placeholder={t('prospectDetail.notes.placeholder')}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <Button 
                  className="w-full mt-2" 
                  onClick={handleAddNote}
                  disabled={crmWriteLocked || !newNote.trim()}
                >
                  <MessageSquare className="w-4 h-4 mr-2" />
                  {t('prospectDetail.notes.addBtn')}
                </Button>
              </div>

              <div className="space-y-3 max-h-[480px] overflow-y-auto">
                {notes.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4 text-sm">
                    {t('prospectDetail.notes.empty')}
                  </p>
                ) : (
                  notes.map(note => (
                    <div key={note.id} className="p-4 bg-[#FBF7F1] border border-border rounded-[16px]">
                      {editingNoteId === note.id ? (
                        <div className="space-y-2">
                          <Textarea
                            value={editingNoteBody}
                            onChange={(e) => setEditingNoteBody(e.target.value)}
                            rows={3}
                            className="text-sm"
                          />
                          <div className="flex gap-2 justify-end">
                            <Button size="sm" variant="ghost" onClick={handleCancelEditNote}>
                              {t('prospectDetail.notes.cancelBtn')}
                            </Button>
                            <Button size="sm" onClick={() => handleUpdateNote(note.id)} disabled={!editingNoteBody.trim()}>
                              {t('prospectDetail.notes.saveBtn')}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words flex-1 min-w-0">{note.body}</p>
                            <div className="flex gap-1 shrink-0">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => handleStartEditNote(note)}
                                aria-label={t('prospectDetail.notes.editBtn')}
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() => setDeletingNoteId(note.id)}
                                aria-label={t('prospectDetail.notes.deleteBtn')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">
                            {formatDateTime(note.created_at)}
                            {note.updated_at && note.updated_at !== note.created_at && (
                              <span className="ml-1 italic">({t('prospectDetail.notes.edited')})</span>
                            )}
                          </p>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tally Reference */}
          {(prospect.tally_response_id || prospect.tally_response_url) && (
            <Card>
              <CardHeader>
                <CardTitle>{t('prospectDetail.tally.title')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {prospect.tally_response_id && (
                  <div>
                    <Label>{t('prospectDetail.tally.responseId')}</Label>
                    <p className="text-sm font-mono">{prospect.tally_response_id}</p>
                  </div>
                )}
                {prospect.tally_response_url && (
                  <div>
                    <a 
                      href={prospect.tally_response_url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-primary hover:underline"
                    >
                      <ExternalLink className="w-4 h-4" />
                      {t('prospectDetail.tally.viewResponse')}
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {canUseGmail && <GmailHistory items={gmailHistoryItems} error={gmailHistoryError} onRefresh={refreshGmailHistory} />}

          {/* Timeline/History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3"><span className="we-prospect-icon"><History /></span>{t('prospectDetail.history.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="we-prospect-timeline space-y-4 border-l-2 border-border ml-2 pl-4 text-[14px]">
                {timelineEvents.map((event) => (
                  <div key={event.id} className="relative flex items-start gap-2">
                    <div className={`absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-white ${event.kind === 'lastUpdate' ? 'bg-[#4F6B0A]' : event.kind === 'email' ? 'bg-[#C8F031]' : 'bg-[#59191F]'}`}></div>
                    <div>
                      <div>{event.kind === 'created' ? t('prospectDetail.history.created') : event.kind === 'lastUpdate' ? t('prospectDetail.history.lastUpdate') : t('gmailMailbox.emailSent')}</div>
                      {event.kind === 'email' && <div className="font-medium break-words">{event.subject}</div>}
                      <div className="text-xs text-muted-foreground"><time dateTime={event.at}>{formatDateTime(event.at)}</time></div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={!!deletingNoteId} onOpenChange={(open) => !open && setDeletingNoteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('prospectDetail.notes.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('prospectDetail.notes.deleteConfirmDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('prospectDetail.notes.cancelBtn')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingNoteId && handleDeleteNote(deletingNoteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('prospectDetail.notes.deleteBtn')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}