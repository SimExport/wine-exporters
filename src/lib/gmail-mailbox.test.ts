import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { dedupeGmailHistory, isGmailAccessAllowed, isGmailOnly, normalizeMailStatus, sendFromMailbox, sentGmailHistory, type GmailHistoryItem, type MailApi } from './gmail-mailbox';

const message = (overrides: Partial<GmailHistoryItem> = {}): GmailHistoryItem => ({
  id: 'message-1',
  status: 'sent',
  subject: 'Bonjour',
  created_at: '2026-12-01T09:00:00Z',
  sent_at: '2026-12-01T09:05:00Z',
  ...overrides,
});

describe('Gmail paid access', () => {
  test('allows only an explicit true response', () => {
    assert.equal(isGmailAccessAllowed(true), true);
    assert.equal([false, null, undefined, 'true', 1].some(isGmailAccessAllowed), false);
  });
});

describe('Gmail history', () => {
  test('deduplicates messages by id', () => {
    assert.equal(dedupeGmailHistory([message(), message({ subject: 'Duplicate' })]).length, 1);
  });

  test('keeps only sent messages with a valid sent_at', () => {
    const items = sentGmailHistory([
      message(),
      message({ id: 'failed', status: 'needs_review', sent_at: '2026-12-01T10:00:00Z' }),
      message({ id: 'simulated', status: 'simulated', sent_at: '2026-12-01T10:00:00Z' }),
      message({ id: 'missing-date', sent_at: null }),
      message({ id: 'invalid-date', sent_at: 'not-a-date' }),
    ]);
    assert.deepEqual(items.map((item) => item.id), ['message-1']);
    assert.equal(items[0].sent_at, '2026-12-01T09:05:00Z');
  });
});

const connected = { connected: true, email: 'domaine@example.com', mode: 'send' as const, provider: 'microsoft' };
const fakeApi = (answer: (action: string) => unknown) => {
  const calls: Record<string, unknown>[] = [];
  const api = (async (body: Record<string, unknown>) => {
    calls.push(body);
    return answer(body.action as string);
  }) as unknown as MailApi;
  return { api, calls };
};

describe('mailbox providers', () => {
  test('missing fields mean Gmail only', () => {
    const status = normalizeMailStatus({ connected: true, email: 'a@example.com', mode: 'send' });
    assert.equal(status.provider, 'gmail');
    assert.equal(status.microsoftAvailable, false);
    assert.deepEqual(status.smtpHosts, []);
    assert.equal(isGmailOnly(status), true);
  });

  test('Microsoft and SMTP are offered only when the service says so', () => {
    const off = normalizeMailStatus({ connected: false, email: null, mode: 'send', provider: null, microsoftAvailable: false, smtpHosts: [] });
    assert.equal(isGmailOnly(off), true);
    const on = normalizeMailStatus({ connected: false, email: null, mode: 'send', provider: null, microsoftAvailable: true, smtpHosts: ['ssl0.ovh.net'] });
    assert.equal(on.microsoftAvailable, true);
    assert.deepEqual(on.smtpHosts, ['ssl0.ovh.net']);
  });
});

describe('individual sending', () => {
  const shown = normalizeMailStatus(connected);
  const message = () => ({ key: 'k1' });

  test('sends once, with the provider and address just verified', async () => {
    const { api, calls } = fakeApi((action) => (action === 'status' ? connected : { id: 'm1', status: 'sent' }));
    await sendFromMailbox(shown, message, api);
    assert.deepEqual(calls, [
      { action: 'status' },
      { action: 'send', expectedProvider: 'microsoft', expectedEmail: 'domaine@example.com', message: { key: 'k1' } },
    ]);
  });

  test('sends nothing when the mailbox changed', async () => {
    for (const change of [{ email: 'autre@example.com' }, { provider: 'smtp' }, { connected: false }, { mode: 'simulate' }]) {
      const { api, calls } = fakeApi(() => ({ ...connected, ...change }));
      let built = false;
      const outcome = await sendFromMailbox(shown, () => { built = true; return {}; }, api);
      assert.equal('changed' in outcome, true);
      assert.equal(built, false);
      assert.deepEqual(calls.map((call) => call.action), ['status']);
    }
  });

  test('never retries a failed send', async () => {
    const { api, calls } = fakeApi((action) => {
      if (action === 'status') return connected;
      throw new Error('unavailable');
    });
    await assert.rejects(sendFromMailbox(shown, message, api));
    assert.equal(calls.filter((call) => call.action === 'send').length, 1);
  });
});
