/**
 * History of the dashboard weekly importer recommendations (React-free).
 *
 * Contract of the read-only `history` action of the `weekly-importer-recommendations`
 * Edge Function (the function source is not in this repo):
 *   request  { action: 'history', weeks: number, before?: 'YYYY-MM-DD' }
 *   response { recommendations: Array<listSaved fields + week_start>, next_before: 'YYYY-MM-DD' | null }
 * The server returns published rows of the signed-in user only, for the `weeks` most
 * recent weeks strictly before the current public week (and strictly before `before`),
 * and `next_before` = oldest week returned when older weeks remain, else null.
 * `next_before` is required: a function that does not know the action must never be
 * mistaken for an empty history (or have the current week shown as history).
 */
import type { ImporterContact } from '@/lib/importer-profile';

export interface WeeklyRecommendation {
  id: string;
  buyer_contact_id: string;
  reason: string | null;
  opportunity_id: string | null;
  status: string | null;
  email_subject: string | null;
  email_body: string | null;
  contact: ImporterContact | null;
  week_start?: string | null;
}

export interface HistoryWeek { weekStart: string; items: WeeklyRecommendation[] }
export interface HistoryPage { weeks: HistoryWeek[]; nextBefore: string | null }

export const HISTORY_WEEKS_PER_PAGE = 8;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function historyRequest(before?: string | null) {
  return { action: 'history' as const, weeks: HISTORY_WEEKS_PER_PAGE, ...(before ? { before } : {}) };
}

/** Local calendar day as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function sortWeeks(weeks: HistoryWeek[]): HistoryWeek[] {
  return [...weeks].sort((a, b) => (a.weekStart < b.weekStart ? 1 : a.weekStart > b.weekStart ? -1 : 0));
}

/**
 * Validates a `history` response. Returns null when the response does not follow the
 * contract (unsupported action, malformed payload). Defensive display filters only —
 * the server stays the authority: ignored rows, rows of a future week, rows of the
 * current list and rows at or after the requested cursor are dropped.
 */
export function parseHistoryPage(
  data: unknown,
  opts: { today: string; currentIds?: Iterable<string>; before?: string | null },
): HistoryPage | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.recommendations) || !('next_before' in d)) return null;
  const next = d.next_before;
  if (next !== null && !(typeof next === 'string' && DAY.test(next))) return null;
  const cursor = next as string | null;

  const current = new Set(opts.currentIds ?? []);
  const byWeek = new Map<string, WeeklyRecommendation[]>();
  const seen = new Set<string>();
  let oldest: string | null = null;
  for (const raw of d.recommendations as unknown[]) {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as WeeklyRecommendation;
    const week = typeof r.week_start === 'string' ? r.week_start.slice(0, 10) : '';
    if (typeof r.id !== 'string' || !r.id || !DAY.test(week)) return null;
    if (oldest === null || week < oldest) oldest = week;
    if (week > opts.today || (opts.before && week >= opts.before)) continue;
    if (r.status === 'dismissed' || current.has(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    const list = byWeek.get(week) ?? [];
    list.push({ ...r, week_start: week });
    byWeek.set(week, list);
  }
  // A cursor that does not move back would loop forever on "load more".
  const limit = oldest ?? opts.before ?? null;
  const nextBefore = cursor && (!limit || cursor <= limit) && (!opts.before || cursor < opts.before) ? cursor : null;
  return { weeks: sortWeeks([...byWeek].map(([weekStart, items]) => ({ weekStart, items }))), nextBefore };
}

/** Appends a page to the loaded weeks, newest week first, without duplicates. */
export function mergeHistory(prev: HistoryWeek[], page: HistoryWeek[]): HistoryWeek[] {
  const ids = new Set(prev.flatMap((w) => w.items.map((r) => r.id)));
  const map = new Map<string, WeeklyRecommendation[]>(prev.map((w) => [w.weekStart, [...w.items]]));
  for (const w of page) {
    const list = map.get(w.weekStart) ?? [];
    for (const r of w.items) if (!ids.has(r.id)) { ids.add(r.id); list.push(r); }
    if (list.length) map.set(w.weekStart, list);
  }
  return sortWeeks([...map].map(([weekStart, items]) => ({ weekStart, items })));
}

export function patchHistory(weeks: HistoryWeek[], id: string, p: Partial<WeeklyRecommendation>): HistoryWeek[] {
  return weeks.map((w) => ({ ...w, items: w.items.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
}

/** Removes an ignored recommendation; a week left empty disappears. */
export function removeFromHistory(weeks: HistoryWeek[], id: string): HistoryWeek[] {
  return weeks.map((w) => ({ ...w, items: w.items.filter((r) => r.id !== id) })).filter((w) => w.items.length);
}

export function weekCounts(items: WeeklyRecommendation[]): { contacted: number; pending: number } {
  const contacted = items.filter((r) => r.status === 'contacted').length;
  return { contacted, pending: items.filter((r) => r.status !== 'contacted' && r.status !== 'dismissed').length };
}
