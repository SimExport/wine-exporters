import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { dedupeGmailHistory, isGmailAccessAllowed, sentGmailHistory, type GmailHistoryItem } from './gmail-mailbox';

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
