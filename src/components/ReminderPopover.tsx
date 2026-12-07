import { useEffect, useState } from 'react'
import { addDays, isPast, isToday } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { Bell, BellOff, CalendarClock, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { useIsMobile } from '@/hooks/use-mobile'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { supabase } from '@/integrations/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { formatDate, formatDateLong, getDateFnsLocale } from '@/lib/format'
import { buildReminderPatch, reminderWriteSucceeded } from '@/lib/lead-reminder'

interface ReminderPopoverProps {
  leadId: string
  remindAt?: string | null
  remindNote?: string | null
  onUpdate?: (remindAt: string | null, remindNote: string | null) => void
  size?: 'sm' | 'default'
  /** Shows the reminder without any control that writes (read-only CRM access). */
  readOnly?: boolean
  /** Shows the whole date (with the year) in the badge instead of day and month only. */
  fullDate?: boolean
}

function getReminderStatus(remindAt?: string | null): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!remindAt) return 'none'
  const date = new Date(remindAt)
  if (isPast(date) && !isToday(date)) return 'overdue'
  if (isToday(date)) return 'today'
  return 'upcoming'
}

export function ReminderPopover({ leadId, remindAt, remindNote, onUpdate, size = 'sm', readOnly = false, fullDate = false }: ReminderPopoverProps) {
  const { t } = useTranslation()
  const dateLocale = getDateFnsLocale()
  const { toast } = useToast()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState<Date | undefined>(remindAt ? new Date(remindAt) : undefined)
  const [note, setNote] = useState(remindNote || '')
  const [saving, setSaving] = useState(false)

  const status = getReminderStatus(remindAt)

  // Re-align the form with the stored reminder each time the panel opens or the
  // lead changes, so a cancelled or failed edit never lingers.
  useEffect(() => {
    if (!open) return
    setDate(remindAt ? new Date(remindAt) : undefined)
    setNote(remindNote || '')
  }, [open, leadId, remindAt, remindNote])

  const handleSave = async (selectedDate: Date | null, selectedNote: string) => {
    setSaving(true)
    try {
      const patch = buildReminderPatch(selectedDate, selectedNote)
      const result = await supabase
        .from('leads')
        .update(patch)
        .eq('id', leadId)
        .select('id')

      if (!reminderWriteSucceeded(result)) {
        throw result.error ?? new Error('reminder not saved')
      }

      onUpdate?.(patch.remind_at, patch.remind_note)
      toast({
        title: selectedDate ? t('reminders.savedTitle') : t('reminders.removedTitle'),
        description: selectedDate
          ? t('reminders.savedDescription', { date: formatDateLong(selectedDate) })
          : t('reminders.removedDescription'),
      })
      setOpen(false)
    } catch (err) {
      console.error('Error saving reminder:', err)
      toast({ title: t('reminders.errorTitle'), description: t('reminders.errorDescription'), variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const handleQuickSet = (days: number) => {
    const d = addDays(new Date(), days)
    setDate(d)
    handleSave(d, note)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    setDate(undefined)
    setNote('')
    handleSave(null, '')
  }

  const iconClass = cn('flex-shrink-0', {
    'text-destructive': status === 'overdue',
    'text-amber-500': status === 'today',
    'text-primary': status === 'upcoming',
    'text-muted-foreground opacity-40 hover:opacity-80': status === 'none',
  })

  const triggerButton = (
    <button
      type="button"
      className={cn('focus:outline-none transition-opacity', iconClass)}
      title={remindAt
        ? t('reminders.tooltipSet', { date: formatDate(remindAt) })
        : t('reminders.tooltipAdd')}
    >
      <Bell className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    </button>
  )

  // Header and footer never shrink; only the middle scrolls when the window is short.
  const renderPanel = (Title: typeof DialogTitle | typeof DrawerTitle) => (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="reminder-panel">
      <div className="flex items-center gap-3 px-5 py-4 pr-12 shrink-0 bg-[#59191F] text-white">
        <CalendarClock className="w-5 h-5 shrink-0 text-white" />
        <Title className="font-display text-[20px] font-bold leading-tight tracking-normal text-white">
          {t('reminders.title')}
        </Title>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4 bg-[#FBF7F1]">
        {/* Quick buttons */}
        <div className="flex gap-2">
          {[
            { label: t('reminders.quick3'), days: 3 },
            { label: t('reminders.quick7'), days: 7 },
            { label: t('reminders.quick14'), days: 14 },
          ].map(({ label, days }) => (
            <Button
              key={days}
              variant="outline"
              size="sm"
              className="flex-1 text-[13px] font-semibold whitespace-normal h-auto min-h-10"
              onClick={() => handleQuickSet(days)}
              disabled={saving}
            >
              {label}
            </Button>
          ))}
        </div>

        {/* Date picker */}
        <div className="flex justify-center">
          <Calendar
            mode="single"
            selected={date}
            onSelect={(d) => setDate(d)}
            disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
            initialFocus
            className={cn('p-2 rounded-[16px] border border-border bg-white pointer-events-auto')}
            locale={dateLocale}
          />
        </div>

        {/* Note */}
        <Textarea
          placeholder={t('reminders.notePlaceholder')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="text-[14px] resize-none"
          rows={2}
        />
      </div>

      <div className="flex gap-2 border-t bg-background px-4 py-3 shrink-0" data-testid="reminder-footer">
        <Button
          className="flex-1"
          size="sm"
          onClick={() => date && handleSave(date, note)}
          disabled={!date || saving}
        >
          {t('reminders.save')}
        </Button>
        {remindAt && (
          <Button variant="ghost" size="sm" onClick={handleClear} disabled={saving}>
            <BellOff className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex items-center gap-1">
      {readOnly ? null : isMobile ? (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild>{triggerButton}</DrawerTrigger>
          <DrawerContent
            aria-describedby={undefined}
            className="max-h-[calc(100dvh-2rem)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex max-h-[calc(100dvh-3.5rem)] min-h-0 flex-col overflow-hidden">
              {renderPanel(DrawerTitle)}
            </div>
          </DrawerContent>
        </Drawer>
      ) : (
        // Centred in the window (portal), so the note and the save button never
        // fall below the fold whatever the position of the bell in the page.
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>{triggerButton}</DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[calc(100dvh-2rem)] w-[400px] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-[22px] border-0 p-0 [&>button]:text-white [&>button]:opacity-90"
          >
            {renderPanel(DialogTitle)}
          </DialogContent>
        </Dialog>
      )}

      {/* Inline badge */}
      {remindAt && status !== 'none' && (
        <span
          className={cn('text-[12px] font-semibold rounded-full px-2 py-1 leading-none flex items-center gap-1 whitespace-nowrap', {
            'bg-destructive/10 text-destructive': status === 'overdue',
            'bg-[#FFF1C9] text-[#7A5300]': status === 'today',
            'bg-[#EEF9C8] text-[#3E5406]': status === 'upcoming',
          })}
        >
          {status === 'overdue' && '⚠ '}
          {fullDate ? formatDate(remindAt) : formatDate(remindAt).slice(0, 5)}
          {!readOnly && (
            <button onClick={handleClear} disabled={saving} className="opacity-60 hover:opacity-100">
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </span>
      )}
    </div>
  )
}
