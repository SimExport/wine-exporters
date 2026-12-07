/** Pure helpers for CRM reminders (leads.remind_at / remind_note). React-free. */

export interface ReminderPatch {
  remind_at: string | null
  remind_note: string | null
}

/** A note only exists alongside a date; clearing the date clears the note. */
export function buildReminderPatch(date: Date | null | undefined, note: string | null | undefined): ReminderPatch {
  if (!date || Number.isNaN(date.getTime())) return { remind_at: null, remind_note: null }
  const trimmed = (note ?? '').trim()
  return { remind_at: date.toISOString(), remind_note: trimmed || null }
}

/**
 * Supabase does not throw on failure: it returns `error`, and a write blocked by
 * row-level security returns no error and zero rows. Both are failures here.
 */
export function reminderWriteSucceeded(result: { error: unknown; data: unknown[] | null | undefined }): boolean {
  return !result.error && Array.isArray(result.data) && result.data.length > 0
}
