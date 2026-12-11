import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  historyRequest, mergeHistory, parseHistoryPage, patchHistory, removeFromHistory, weekCounts,
  type WeeklyRecommendation,
} from './weekly-history';

const rec = (id: string, week: string, status = 'suggested'): WeeklyRecommendation => ({
  id, buyer_contact_id: `b-${id}`, reason: null, opportunity_id: null, status,
  email_subject: null, email_body: null, contact: null, week_start: week,
});
const today = '2026-12-11';

test('history request never carries a user id and only sends the cursor when paging', () => {
  assert.deepEqual(historyRequest(), { action: 'history', weeks: 8 });
  assert.deepEqual(historyRequest('2026-11-16'), { action: 'history', weeks: 8, before: '2026-11-16' });
});

test('weeks are grouped newest first with untreated and contacted rows kept', () => {
  const page = parseHistoryPage({
    recommendations: [rec('a', '2026-11-09'), rec('b', '2026-11-30', 'contacted'), rec('c', '2026-11-30')],
    next_before: null,
  }, { today });
  assert.deepEqual(page?.weeks.map((w) => w.weekStart), ['2026-11-30', '2026-11-09']);
  assert.deepEqual(weekCounts(page!.weeks[0].items), { contacted: 1, pending: 1 });
  assert.equal(page!.weeks[1].items[0].status, 'suggested');
});

test('ignored recommendations are never shown again', () => {
  const page = parseHistoryPage({ recommendations: [rec('a', '2026-11-30', 'dismissed')], next_before: null }, { today });
  assert.deepEqual(page?.weeks, []);
});

test('future weeks and rows of the current week list are excluded', () => {
  const page = parseHistoryPage({
    recommendations: [rec('future', '2026-12-14'), rec('current', '2026-12-07'), rec('old', '2026-11-30')],
    next_before: null,
  }, { today, currentIds: ['current'] });
  assert.deepEqual(page?.weeks.flatMap((w) => w.items.map((r) => r.id)), ['old']);
});

test('a function that does not know the history action is not read as history', () => {
  assert.equal(parseHistoryPage({ recommendations: [] }, { today }), null);
  assert.equal(parseHistoryPage({ recommendations: [{ ...rec('a', ''), week_start: undefined }], next_before: null }, { today }), null);
  assert.equal(parseHistoryPage(null, { today }), null);
  assert.equal(parseHistoryPage({ recommendations: [], next_before: 42 }, { today }), null);
});

test('an empty history is valid and has no further page', () => {
  assert.deepEqual(parseHistoryPage({ recommendations: [], next_before: null }, { today }), { weeks: [], nextBefore: null });
});

test('paging keeps old weeks reachable and stops on a cursor that does not move back', () => {
  const first = parseHistoryPage({ recommendations: [rec('a', '2026-11-30')], next_before: '2026-11-30' }, { today })!;
  assert.equal(first.nextBefore, '2026-11-30');
  const second = parseHistoryPage(
    { recommendations: [rec('b', '2026-11-09'), rec('late', '2026-11-30')], next_before: '2026-11-30' },
    { today, before: '2026-11-30' },
  )!;
  assert.equal(second.nextBefore, null);
  const merged = mergeHistory(first.weeks, second.weeks);
  assert.deepEqual(merged.map((w) => w.weekStart), ['2026-11-30', '2026-11-09']);
  assert.deepEqual(merged[0].items.map((r) => r.id), ['a']);
});

test('contacting updates the week counters and ignoring removes the row and an emptied week', () => {
  let weeks = parseHistoryPage({ recommendations: [rec('a', '2026-11-30'), rec('b', '2026-11-09')], next_before: null }, { today })!.weeks;
  weeks = patchHistory(weeks, 'a', { status: 'contacted' });
  assert.deepEqual(weekCounts(weeks[0].items), { contacted: 1, pending: 0 });
  weeks = removeFromHistory(weeks, 'b');
  assert.deepEqual(weeks.map((w) => w.weekStart), ['2026-11-30']);
});
