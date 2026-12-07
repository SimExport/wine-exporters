import { formatDate } from '@/lib/format'

/**
 * Formats a date-only database value (`YYYY-MM-DD`, e.g. `leads.next_action_at`)
 * as a calendar day. `new Date('2026-12-14')` is midnight UTC, which shows the
 * previous day west of Greenwich, so the parts are read as a local date instead.
 * Returns '' when the value is empty or not a real date.
 */
export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return ''
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return ''
  return formatDate(date)
}
