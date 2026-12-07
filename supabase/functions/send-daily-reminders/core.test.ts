import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReminderEmail, runDailyReminders, type ClaimedReminder, type Deps, type SendOutcome } from './core';

/** In-memory stand-in for leads + lead_reminder_notifications with the same rules as the SQL claim and trigger. */
function server() {
  let seq = 0;
  const leads = new Map<string, { user: string; remind_at: string | null; remind_note: string | null }>();
  const markers = new Map<string, { claim_id: string; remind_at: string; remind_note: string | null; state: string }>();
  const mails: { to: string; html: string; idempotencyKey: string }[] = [];
  let outcome: SendOutcome | 'throw' = 'accepted';
  let duringSend: (() => void) | null = null;
  const byClaim = (ids: string[]) => [...markers.entries()].filter(([, m]) => ids.includes(m.claim_id) && m.state === 'claimed');
  const deps: Deps = {
    claimDue: async () => {
      const out: ClaimedReminder[] = [];
      for (const [id, l] of leads) {
        if (!l.remind_at || new Date(l.remind_at).getTime() > Date.now()) continue;
        const m = markers.get(id);
        if (m && m.remind_at === l.remind_at && m.remind_note === l.remind_note) continue;
        const claim_id = `claim-${++seq}`;
        markers.set(id, { claim_id, remind_at: l.remind_at, remind_note: l.remind_note, state: 'claimed' });
        out.push({ claim_id, lead_id: id, user_id: l.user, first_name: null, last_name: null, company_name: `Co ${id}`, campaign_name: 'Camp', remind_at: l.remind_at, remind_note: l.remind_note });
      }
      return out;
    },
    emailOf: async (u) => (u === 'nomail' ? null : `${u}@example.test`),
    send: async (m) => {
      duringSend?.();
      if (outcome === 'throw') throw new Error('network');
      if (outcome === 'accepted') mails.push(m);
      return outcome;
    },
    markSent: async (ids) => { for (const [, m] of byClaim(ids)) m.state = 'sent'; },
    markUncertain: async (ids) => { for (const [, m] of byClaim(ids)) m.state = 'uncertain'; },
    release: async (ids) => { for (const [id] of byClaim(ids)) markers.delete(id); },
  };
  return {
    deps, leads, markers, mails,
    setOutcome: (o: SendOutcome | 'throw') => { outcome = o; },
    onSend: (f: (() => void) | null) => { duringSend = f; },
    /** Same effect as the leads trigger: any date/note change drops the marker. */
    setReminder(id: string, remind_at: string | null, remind_note: string | null = null) {
      const l = leads.get(id)!;
      if (l.remind_at !== remind_at || l.remind_note !== remind_note) markers.delete(id);
      l.remind_at = remind_at; l.remind_note = remind_note;
    },
  };
}
const past = (d = 1) => new Date(Date.now() - d * 86400000).toISOString();
const future = (d = 3) => new Date(Date.now() + d * 86400000).toISOString();

test('accepted email: sent once, date and note kept, never emailed again', async () => {
  const s = server();
  const at = past();
  s.leads.set('L1', { user: 'u1', remind_at: at, remind_note: 'call back' });
  assert.deepEqual(await runDailyReminders(s.deps), { claimed: 1, sent: 1, released: 0, uncertain: 0 });
  assert.equal((await runDailyReminders(s.deps)).claimed, 0);
  assert.equal((await runDailyReminders(s.deps)).sent, 0);
  assert.equal(s.mails.length, 1);
  assert.deepEqual(s.leads.get('L1'), { user: 'u1', remind_at: at, remind_note: 'call back' });
  assert.equal(s.markers.get('L1')!.state, 'sent');
});

test('refused email: claim released, retried and sent on the next run', async () => {
  const s = server();
  s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: null });
  s.setOutcome('refused');
  assert.deepEqual(await runDailyReminders(s.deps), { claimed: 1, sent: 0, released: 1, uncertain: 0 });
  assert.equal(s.markers.size, 0);
  assert.notEqual(s.leads.get('L1')!.remind_at, null);
  s.setOutcome('accepted');
  assert.equal((await runDailyReminders(s.deps)).sent, 1);
  assert.equal(s.mails.length, 1);
});

test('uncertain outcome (thrown or 5xx): never retried blindly, reminder kept', async () => {
  for (const o of ['throw', 'uncertain'] as const) {
    const s = server();
    s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: null });
    s.setOutcome(o);
    assert.equal((await runDailyReminders(s.deps)).uncertain, 1);
    s.setOutcome('accepted');
    assert.equal((await runDailyReminders(s.deps)).claimed, 0);
    assert.equal(s.mails.length, 0);
    assert.equal(s.markers.get('L1')!.state, 'uncertain');
    assert.notEqual(s.leads.get('L1')!.remind_at, null);
  }
});

test('rescheduling resets the marker: the new reminder is emailed when due', async () => {
  const s = server();
  s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: 'a' });
  await runDailyReminders(s.deps);
  s.setReminder('L1', future(), 'a');
  assert.equal((await runDailyReminders(s.deps)).claimed, 0); // not due yet
  s.setReminder('L1', past(0.5), 'a');
  assert.equal((await runDailyReminders(s.deps)).sent, 1);
  assert.equal(s.mails.length, 2);
});

test('deleting a reminder: nothing sent, and setting it again later notifies', async () => {
  const s = server();
  const at = past();
  s.leads.set('L1', { user: 'u1', remind_at: at, remind_note: null });
  await runDailyReminders(s.deps);
  s.setReminder('L1', null);
  assert.equal(s.markers.size, 0);
  assert.equal((await runDailyReminders(s.deps)).claimed, 0);
  s.setReminder('L1', at);
  assert.equal((await runDailyReminders(s.deps)).sent, 1);
});

test('concurrent runs: one email only', async () => {
  const s = server();
  s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: null });
  s.leads.set('L2', { user: 'u1', remind_at: past(2), remind_note: null });
  const [a, b] = await Promise.all([runDailyReminders(s.deps), runDailyReminders(s.deps)]);
  assert.equal(a.sent + b.sent, 1);
  assert.equal(a.claimed + b.claimed, 2);
  assert.equal(s.mails.length, 1);
});

test('reschedule during the send is not overwritten by the sent marker', async () => {
  const s = server();
  s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: null });
  const next = past(0.1);
  s.onSend(() => s.setReminder('L1', next, 'new'));
  await runDailyReminders(s.deps);
  s.onSend(null);
  assert.equal(s.markers.has('L1'), false); // old claim gone, no "sent" marker on the new reminder
  assert.deepEqual(s.leads.get('L1'), { user: 'u1', remind_at: next, remind_note: 'new' });
  assert.equal((await runDailyReminders(s.deps)).sent, 1);
});

test('accounts are emailed separately; no address releases the claim', async () => {
  const s = server();
  s.leads.set('L1', { user: 'u1', remind_at: past(), remind_note: 'note-u1' });
  s.leads.set('L2', { user: 'u2', remind_at: past(), remind_note: 'note-u2' });
  s.leads.set('L3', { user: 'nomail', remind_at: past(), remind_note: null });
  assert.deepEqual(await runDailyReminders(s.deps), { claimed: 3, sent: 2, released: 1, uncertain: 0 });
  const u1 = s.mails.find((m) => m.to === 'u1@example.test')!;
  assert.ok(u1.html.includes('note-u1') && !u1.html.includes('note-u2'));
  assert.equal(s.markers.has('L3'), false);
});

test('email escapes producer text', () => {
  const { html } = buildReminderEmail([{ claim_id: 'c', lead_id: 'l', user_id: 'u', first_name: null, last_name: null,
    company_name: '<b>X</b>', campaign_name: null, remind_at: past(), remind_note: '<script>1</script>' }]);
  assert.ok(!html.includes('<script>') && !html.includes('<b>X</b>'));
});
