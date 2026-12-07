import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { buildReminderPatch, reminderWriteSucceeded } from './lead-reminder'

test('reminder patch stores the date and the trimmed note', () => {
  const d = new Date('2026-12-15T09:00:00.000Z')
  assert.deepEqual(buildReminderPatch(d, '  Rappeler après dégustation '), {
    remind_at: '2026-12-15T09:00:00.000Z',
    remind_note: 'Rappeler après dégustation',
  })
})

test('removing the date clears the note', () => {
  assert.deepEqual(buildReminderPatch(null, 'note'), { remind_at: null, remind_note: null })
})

test('an empty note is stored as null', () => {
  assert.equal(buildReminderPatch(new Date('2026-12-15T09:00:00.000Z'), '   ').remind_note, null)
})

test('a Supabase error is a failed reminder save', () => {
  assert.equal(reminderWriteSucceeded({ error: { message: 'boom' }, data: null }), false)
})

test('zero updated rows (blocked by access rules) is a failed reminder save', () => {
  assert.equal(reminderWriteSucceeded({ error: null, data: [] }), false)
})

test('a returned row is a successful reminder save', () => {
  assert.equal(reminderWriteSucceeded({ error: null, data: [{ id: 'x' }] }), true)
})
