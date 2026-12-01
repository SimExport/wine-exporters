// @ts-ignore -- provided by the bun test runner, like the other suites' node:test
import { beforeEach, describe, expect, test } from 'bun:test';
import { DraftController, copyDraft, draftClipboardText, parseGenerateResponse, resetDraftInflightForTests, supabaseDraftRepo, type Draft, type DraftKey, type DraftRepo, type DraftState, type GenerateResult } from './opportunity-email-draft';
import { buildMailto } from './opportunity-filters';
import { opportunitiesUiFr as FR, opportunitiesUiEn as EN } from '../i18n/locales/opportunities-ui';

const A: DraftKey = { userId: '11111111-1111-4111-8111-111111111111', type: 'importer', id: '33333333-3333-4333-8333-333333333333' };
const tick = () => new Promise<void>(r => setTimeout(r, 0));

function fakeRepo(initial: Record<string, Draft> = {}) {
  const store = new Map(Object.entries(initial));
  const calls = { load: 0, generate: 0, save: [] as string[] };
  const control = { generate: (async (key: DraftKey): Promise<GenerateResult> => {
    const draft = { id: 'd1', subject: 'Objet', body: 'Corps' }; store.set(k(key), draft); return { status: 'ready', draft };
  }) as (key: DraftKey, locale: string) => Promise<GenerateResult>, saveFails: false, loadFails: false, locales: [] as string[] };
  const k = (key: DraftKey) => `${key.userId}:${key.type}:${key.id}`;
  const repo: DraftRepo = {
    async load(key) { calls.load++; if (control.loadFails) throw new Error('offline'); const d = store.get(k(key)); return d ? { ...d } : null; },
    async generate(key, locale) { calls.generate++; control.locales.push(locale); return control.generate(key, locale); },
    async save(key, id, subject, body) { calls.save.push(body); await tick(); if (control.saveFails) throw new Error('rls'); store.set(k(key), { id, subject, body }); },
  };
  return { repo, calls, control, store, k };
}
const make = (repo: DraftRepo, key = A) => {
  const states: DraftState[] = []; const timers: (() => void)[] = [];
  const c = new DraftController(repo, key, s => states.push(s), { schedule: (fn) => { timers.push(fn); return () => { const i = timers.indexOf(fn); if (i >= 0) timers.splice(i, 1); }; }, wait: async () => {}, pollAttempts: 3 });
  return { c, states, timers };
};

beforeEach(() => resetDraftInflightForTests());

describe('opportunity email draft', () => {
  test('opening without a saved draft makes zero AI calls', async () => {
    const f = fakeRepo(); const { c } = make(f.repo);
    await c.start();
    expect(c.state.phase).toBe('empty'); expect(f.calls.generate).toBe(0); expect(f.calls.load).toBe(1);
  });

  test('first explicit click generates once and shows an editable draft', async () => {
    const f = fakeRepo(); const { c } = make(f.repo);
    await c.start(); await c.generate('fr');
    expect(c.state).toMatchObject({ phase: 'ready', subject: 'Objet', body: 'Corps', save: 'idle' });
    expect(f.calls.generate).toBe(1); expect(f.control.locales).toEqual(['fr']);
  });

  test('reload, remount and language switch reuse the saved draft without AI', async () => {
    const f = fakeRepo(); const first = make(f.repo);
    await first.c.start(); await first.c.generate('fr'); first.c.dispose();
    const second = make(f.repo); await second.c.start();
    expect(second.c.state).toMatchObject({ phase: 'ready', body: 'Corps' });
    await second.c.generate('en'); // a ready draft is never regenerated, whatever the locale
    expect(f.calls.generate).toBe(1); expect(second.c.state.body).toBe('Corps');
  });

  test('copy, open in mail app and manual edits never call AI; edits are saved', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } }); const { c, timers } = make(f.repo);
    await c.start();
    c.edit({ body: 'B modifié' }); expect(c.state.save).toBe('dirty'); expect(timers.length).toBe(1);
    timers[0](); await tick(); await tick();
    expect(c.state.save).toBe('saved'); expect(f.store.get(f.k(A))?.body).toBe('B modifié');
    const written: string[] = [];
    expect(await copyDraft({ writeText: async (t) => { written.push(t); } }, 'contact@exportvins.fr', c.state.subject, c.state.body)).toBe(true);
    expect(written[0]).toBe('contact@exportvins.fr\n\nS\n\nB modifié');
    expect(buildMailto('contact@exportvins.fr', c.state.subject, c.state.body)).toBe('mailto:contact@exportvins.fr?subject=S&body=B%20modifi%C3%A9');
    expect(f.calls.generate).toBe(0);
  });

  test('rapid double click and several mounted instances share one request', async () => {
    const f = fakeRepo(); let release!: (r: GenerateResult) => void;
    f.control.generate = () => new Promise<GenerateResult>(r => { release = r; });
    const one = make(f.repo); const two = make(f.repo);
    await one.c.start(); await two.c.start();
    const p = [one.c.generate('fr'), one.c.generate('fr'), two.c.generate('fr')];
    const remounted = make(f.repo); const following = remounted.c.start();
    expect(remounted.c.state.phase).toBe('generating');
    release({ status: 'ready', draft: { id: 'd1', subject: 'Objet', body: 'Corps' } });
    await Promise.all([...p, following]);
    expect(f.calls.generate).toBe(1);
    for (const x of [one, two, remounted]) expect(x.c.state.phase).toBe('ready');
  });

  test('another tab holds the claim: wait by reading only, then show its draft', async () => {
    const f = fakeRepo(); const { c } = make(f.repo);
    f.control.generate = async (key) => { setTimeout(() => f.store.set(f.k(key), { id: 'd9', subject: 'Autre onglet', body: 'X' }), 0); await tick(); return { status: 'in_progress' }; };
    await c.start(); await c.generate('fr'); await tick();
    expect(c.state).toMatchObject({ phase: 'ready', subject: 'Autre onglet' }); expect(f.calls.generate).toBe(1);
    const g = fakeRepo(); const h = make(g.repo); g.control.generate = async () => ({ status: 'in_progress' });
    await h.c.start(); await h.c.generate('fr');
    expect(h.c.state).toMatchObject({ phase: 'empty', error: 'busy' }); expect(g.calls.generate).toBe(1); expect(g.calls.load).toBe(4);
  });

  test('failed generation is shown and never retried automatically', async () => {
    const f = fakeRepo(); const { c } = make(f.repo);
    f.control.generate = async () => ({ status: 'error', code: 'generation_failed' });
    await c.start(); await c.generate('fr');
    expect(c.state).toMatchObject({ phase: 'empty', error: 'generation_failed' }); expect(f.calls.generate).toBe(1);
    f.control.generate = async () => { throw new Error('network'); };
    await c.generate('fr');
    expect(c.state.error).toBe('unknown'); expect(f.calls.generate).toBe(2);
  });

  test('a failed load offers a retry and does not generate', async () => {
    const f = fakeRepo(); f.control.loadFails = true; const { c } = make(f.repo);
    await c.start(); expect(c.state.phase).toBe('loadError');
    await c.generate('fr'); expect(f.calls.generate).toBe(0);
  });

  test('a save error is reported, blocks a clean close and keeps the text', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } }); const { c } = make(f.repo);
    await c.start(); f.control.saveFails = true;
    c.edit({ subject: 'Nouveau' });
    expect(await c.flush()).toBe(false);
    expect(c.state).toMatchObject({ save: 'error', subject: 'Nouveau' }); expect(c.hasUnsavedChanges).toBe(true);
    f.control.saveFails = false;
    expect(await c.flush()).toBe(true); expect(f.store.get(f.k(A))?.subject).toBe('Nouveau');
  });

  test('edits typed while a save is running are saved last', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } }); const { c } = make(f.repo);
    await c.start();
    c.edit({ body: 'un' }); const p = c.flush(); c.edit({ body: 'deux' });
    expect(await p).toBe(true); expect(await c.flush()).toBe(true);
    expect(f.calls.save.at(-1)).toBe('deux'); expect(f.store.get(f.k(A))?.body).toBe('deux');
  });

  test('stale answers after an account or opportunity switch are ignored', async () => {
    const f = fakeRepo(); let release!: (r: GenerateResult) => void;
    f.control.generate = () => new Promise<GenerateResult>(r => { release = r; });
    const old = make(f.repo); await old.c.start(); const p = old.c.generate('fr');
    old.c.dispose();
    const B: DraftKey = { ...A, userId: '22222222-2222-4222-8222-222222222222' };
    const next = make(f.repo, B); await next.c.start();
    release({ status: 'ready', draft: { id: 'dA', subject: 'Compte A', body: 'privé' } }); await p;
    expect(next.c.state.phase).toBe('empty'); expect(next.states.some(s => s.subject === 'Compte A')).toBe(false);
    expect(old.c.state.phase).toBe('generating'); // disposed: no further state
    const lateLoad = fakeRepo(); let done!: (d: Draft | null) => void;
    lateLoad.repo.load = () => new Promise(r => { done = r; });
    const l = make(lateLoad.repo); const s = l.c.start(); l.c.dispose(); done({ id: 'x', subject: 'tard', body: '' }); await s;
    expect(l.c.state.phase).toBe('loading');
  });

  test('closing with pending edits still writes them to that draft only', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } }); const { c } = make(f.repo);
    await c.start(); c.edit({ body: 'dernier mot' }); c.dispose(); await tick(); await tick();
    expect(f.store.get(f.k(A))?.body).toBe('dernier mot'); expect(f.calls.generate).toBe(0);
  });

  test('closing while an older save is still running writes the newest edit last, one write at a time', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } });
    const gates: (() => void)[] = []; let active = 0; let maxActive = 0;
    f.repo.save = async (key, id, subject, body) => {
      f.calls.save.push(body); active++; maxActive = Math.max(maxActive, active);
      await new Promise<void>(r => gates.push(r));
      active--; f.store.set(f.k(key), { id, subject, body });
    };
    const { c, states } = make(f.repo);
    await c.start();
    c.edit({ body: 'ancien' }); void c.flush();          // older write starts and stays pending
    c.edit({ body: 'plus récent' });                     // newer edit while it runs
    const seen = states.length;
    c.dispose();
    expect(f.calls.save).toEqual(['ancien']);            // no second write started alongside the first
    gates.shift()!(); await tick(); await tick();
    expect(f.calls.save).toEqual(['ancien', 'plus récent']);
    gates.shift()!(); await tick(); await tick();
    expect(f.store.get(f.k(A))?.body).toBe('plus récent');
    expect(maxActive).toBe(1); expect(gates.length).toBe(0);
    expect(states.length).toBe(seen);                    // disposed: no further notifications
  });

  test('closing after the older save fails still attempts the newest edit once', async () => {
    const f = fakeRepo({ [`${A.userId}:importer:${A.id}`]: { id: 'd1', subject: 'S', body: 'B' } });
    let fail!: (e: Error) => void; let n = 0;
    f.repo.save = async (key, id, subject, body) => {
      f.calls.save.push(body);
      if (++n === 1) await new Promise<void>((_, rej) => { fail = rej; });
      f.store.set(f.k(key), { id, subject, body });
    };
    const { c } = make(f.repo);
    await c.start(); c.edit({ body: 'ancien' }); void c.flush(); c.edit({ body: 'plus récent' }); c.dispose();
    fail(new Error('offline')); await tick(); await tick();
    expect(f.calls.save).toEqual(['ancien', 'plus récent']); expect(f.store.get(f.k(A))?.body).toBe('plus récent');
  });

  test('invalid ids or types never reach the server', async () => {
    const f = fakeRepo();
    for (const bad of [{ ...A, id: 'nope' }, { ...A, type: 'campaign' as never }, { ...A, userId: '' }]) {
      const { c } = make(f.repo, bad); await c.start(); await c.generate('fr');
      expect(c.state.error).toBe('not_available');
    }
    expect(f.calls).toMatchObject({ load: 0, generate: 0 });
  });

  test('missing recipient and clipboard failure are handled', async () => {
    expect(draftClipboardText('  ', 'S', 'B')).toBe('S\n\nB');
    expect(await copyDraft({ writeText: async () => { throw new Error('denied'); } }, 'a@b.co', 'S', 'B')).toBe(false);
    expect(await copyDraft(undefined, 'a@b.co', 'S', 'B')).toBe(false);
  });

  test('server answers are parsed strictly', () => {
    expect(parseGenerateResponse({ status: 'ready', draft: { id: 'd', subject: 's', body: 'b' } })).toEqual({ status: 'ready', draft: { id: 'd', subject: 's', body: 'b' } });
    expect(parseGenerateResponse({ status: 'in_progress' })).toEqual({ status: 'in_progress' });
    expect(parseGenerateResponse({ status: 'ready', draft: { id: 'd' } })).toEqual({ status: 'error', code: 'unknown' });
    expect(parseGenerateResponse({ error: 'no_recipient' })).toEqual({ status: 'error', code: 'no_recipient' });
    expect(parseGenerateResponse(null)).toEqual({ status: 'error', code: 'unknown' });
  });

  test('repository reads and saves by owner, type and id; saving zero rows is an error', async () => {
    const filters: [string, unknown][] = []; let updated: unknown[] = [{ id: 'd1' }];
    const q: any = { select: () => q, update: () => q, eq: (c: string, v: unknown) => { filters.push([c, v]); return q; }, maybeSingle: async () => ({ data: null, error: null }), then: (r: any) => r({ data: updated, error: null }) };
    const invoked: unknown[] = [];
    const client = { from: (t: string) => { filters.push(['table', t]); return q; }, functions: { invoke: async (...a: unknown[]) => { invoked.push(a); return { data: null, error: { context: { json: async () => ({ error: 'not_available' }) } } }; } } };
    const repo = supabaseDraftRepo(client);
    expect(await repo.load(A)).toBeNull();
    expect(filters).toEqual([['table', 'opportunity_email_drafts'], ['user_id', A.userId], ['opportunity_type', 'importer'], ['opportunity_id', A.id], ['status', 'ready']]);
    expect(invoked.length).toBe(0);
    await repo.save(A, 'd1', 's', 'b'); updated = [];
    await expect(repo.save(A, 'd1', 's', 'b')).rejects.toThrow();
    expect(await repo.generate(A, 'en')).toEqual({ status: 'error', code: 'not_available' });
    expect(invoked[0]).toEqual(['opportunity-email-draft', { body: { opportunity_type: 'importer', opportunity_id: A.id, locale: 'en' } }]);
  });

  test('FR and EN labels are complete and use the requested wording', () => {
    const flat = (o: any, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]);
    expect(flat(FR.draft).sort()).toEqual(flat(EN.draft).sort());
    expect([FR.prepareEmail, FR.draft.openMail, FR.draft.copy]).toEqual(['Préparer mon mail', 'Ouvrir dans ma messagerie', 'Copier le message']);
    expect([EN.prepareEmail, EN.draft.openMail, EN.draft.copy]).toEqual(['Prepare my email', 'Open in my email app', 'Copy message']);
    for (const code of ['generation_failed', 'not_available', 'no_recipient', 'unauthorized', 'busy', 'unknown']) { expect((FR.draft.errors as any)[code]).toBeTruthy(); expect((EN.draft.errors as any)[code]).toBeTruthy(); }
  });
});
