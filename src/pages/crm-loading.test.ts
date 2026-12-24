import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Exercise the actual page handlers, without mounting them or calling Supabase.
function handler(file: string, start: string, end: string, name: string, env: Record<string, unknown>) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  const from = source.indexOf(start)
  const to = source.indexOf(end, from)
  assert.ok(from >= 0 && to > from, 'Page handler must exist')
  const js = ts.transpile(source.slice(from, to), { target: ts.ScriptTarget.ES2020 })
  return new Function(...Object.keys(env), `${js}; return ${name};`)(...Object.values(env))
}

function pipeline(failingTable?: string) {
  const ids = Array.from({ length: 1101 }, (_, i) => `lead-${i}`)
  const rows = {
    leads: ids.map(id => ({ id })),
    prospect_notes: Array.from({ length: 1101 }, (_, i) => ({ lead_id: ids[0], body: `note-${i}` })),
    sample_items: Array.from({ length: 1101 }, () => ({ lead_id: ids[0] })),
  }
  const queries: { table: string; ids?: string[]; order: string[]; range?: number[] }[] = []
  let active = 0
  let maxActive = 0
  let prospects: any[] | undefined
  const toasts: any[] = []
  const supabase = {
    from(table: string) {
      const query = { table, order: [] as string[], ids: undefined as string[] | undefined, range: undefined as number[] | undefined }
      const chain = {
        select() { return chain }, eq() { return chain }, is() { return chain },
        in(_key: string, list: string[]) { query.ids = list; return chain },
        order(key: string) { query.order.push(key); return chain },
        range(from: number, to: number) { query.range = [from, to]; return chain },
        async then(resolve: (result: unknown) => unknown) {
          queries.push(query)
          active++
          maxActive = Math.max(maxActive, active)
          await Promise.resolve()
          let data = table === 'campaigns' ? [] : rows[table]
          if (query.ids) data = data.filter((row: any) => query.ids!.includes(row.lead_id))
          if (query.range) data = data.slice(query.range[0], query.range[1] + 1)
          active--
          return resolve({ data: table === failingTable ? null : data, error: table === failingTable ? new Error('read failed') : null })
        },
      }
      return chain
    },
  }
  const run = handler('./Pipeline.tsx', '  const loadData = async () => {', '  const loadOrSeedStages', 'loadData', {
    supabase, user: { id: 'owner' }, loadOrSeedStages: async () => [],
    getOrCreateManualCampaign: async () => 'manual', MANUAL_CAMPAIGN_NAME: 'manual',
    setLoading: () => {}, setStages: () => {}, setCampaigns: () => {},
    setProspects: (value: any[]) => { prospects = value }, toast: (value: any) => toasts.push(value),
    t: (key: string) => key, console: { error() {} },
  })
  return { run, queries, toasts, getProspects: () => prospects, getMaxActive: () => maxActive }
}

test('Pipeline loads every lead and detail beyond 500/1000, with deterministic order and bounded batches', async () => {
  const p = pipeline()
  await p.run()
  assert.equal(p.getProspects()?.length, 1101)
  assert.equal(p.getProspects()?.[0].last_note, 'note-0')
  assert.equal(p.getProspects()?.[0].samples_count, 1101)
  assert.equal(p.toasts.length, 0)
  assert.ok(p.getMaxActive() <= 3)
  assert.ok(p.getMaxActive() > 1)
  for (const q of p.queries.filter(q => q.table !== 'campaigns')) {
    assert.equal(q.range![1] - q.range![0] + 1, 500)
    assert.deepEqual(q.order, q.table === 'leads' ? ['last_activity_at', 'id'] : q.table === 'prospect_notes' ? ['created_at', 'id'] : ['id'])
    if (q.ids) assert.ok(q.ids.length <= 100)
  }
  assert.deepEqual(p.queries.filter(q => q.table === 'leads').map(q => q.range), [[0, 499], [500, 999], [1000, 1499]])
})

for (const table of ['leads', 'prospect_notes', 'sample_items']) {
  test(`Pipeline surfaces ${table} errors instead of presenting empty results`, async () => {
    const p = pipeline(table)
    await p.run()
    assert.equal(p.getProspects(), undefined)
    assert.equal(p.toasts.length, 1)
    assert.equal(p.toasts[0].variant, 'destructive')
  })
}

function sourcing(en: boolean, invoke: (name: string, body: any) => Promise<any>, credits = 1) {
  const toasts: any[] = []
  let refreshed = 0
  let inserts = 0
  let submitting = false
  const env = {
    en, retryMessage: en ? 'Processing failed. Check your credits before retrying.' : 'Traitement interrompu. Vérifiez vos crédits avant de réessayer.',
    user: { id: 'owner', email: 'fixture@example.test' }, market: 'Belgium', needsStates: false, states: [], searchCredits: credits,
    noCreditsMessage: () => 'no credits', t: (key: string) => key, toast: (v: any) => toasts.push(v),
    setSubmitting: (v: boolean) => { submitting = v }, setOpen() {}, setMarket() {}, setStates() {},
    fetchRequests: async () => { refreshed++ }, console: { error() {} },
    supabase: {
      functions: { invoke: (name: string, options: any) => invoke(name, options.body) },
      from: () => ({ insert: () => { inserts++; return { select: () => ({ single: async () => ({ data: { id: 'same-request' }, error: null }) }) } } }),
    },
  }
  const processRequest = handler('./SourcingRequests.tsx', '  const processRequest = async', '  const handleSubmit', 'processRequest', env)
  const submit = handler('./SourcingRequests.tsx', '  const handleSubmit = async', '  const handleDownload', 'handleSubmit', { ...env, processRequest })
  return { processRequest, submit, toasts, getRefreshed: () => refreshed, getInserts: () => inserts, getSubmitting: () => submitting }
}

for (const en of [false, true]) {
  test(`Sourcing ${en ? 'EN' : 'FR'} awaits processing before success, keeping the inserted ID`, async () => {
    let release!: (value: any) => void
    const delayed = new Promise(resolve => { release = resolve })
    const calls: any[] = []
    const s = sourcing(en, async (name, body) => {
      calls.push({ name, body })
      return name === 'process-sourcing-request' ? delayed : { data: {}, error: null }
    })
    const pending = s.submit()
    // Advance promises, not a timer: insertion and existing submission notification precede processing.
    for (let i = 0; i < 10; i++) await Promise.resolve()
    assert.equal(s.getSubmitting(), true)
    assert.equal(s.toasts.some(t => t.title === 'Search ready' || t.title === 'Recherche disponible'), false)
    assert.deepEqual(calls.find(c => c.name === 'process-sourcing-request').body, { sourcing_request_id: 'same-request' })
    release({ data: { ok: true }, error: null })
    await pending
    assert.equal(s.getSubmitting(), false)
    assert.equal(s.toasts.at(-1).title, en ? 'Search ready' : 'Recherche disponible')
    assert.equal(s.getRefreshed(), 1)
    assert.equal(s.getInserts(), 1)
  })
}

for (const result of [{ data: { ok: false }, error: null }, { data: { ok: true }, error: new Error('http failure') }, { data: null, error: null }]) {
  test('Sourcing rejects an unsuccessful processing response and refreshes the same request', async () => {
    const s = sourcing(false, async () => result)
    await s.processRequest('old-request')
    assert.equal(s.toasts.length, 1)
    assert.equal(s.toasts[0].variant, 'destructive')
    assert.equal(s.getRefreshed(), 1)
    assert.equal(s.getInserts(), 0)
  })
}

test('Manual sourcing retry reuses the old ID without creating another request', async () => {
  const calls: any[] = []
  const s = sourcing(true, async (name, body) => { calls.push({ name, body }); return { data: { ok: true }, error: null } })
  await s.processRequest('old-request')
  assert.deepEqual(calls, [{ name: 'process-sourcing-request', body: { sourcing_request_id: 'old-request' } }])
  assert.equal(s.getInserts(), 0)
})

test('Sourcing submission without a credit never inserts or invokes processing', async () => {
  const s = sourcing(false, async () => { throw new Error('must not invoke') }, 0)
  await s.submit()
  assert.equal(s.getInserts(), 0)
  assert.equal(s.toasts[0].variant, 'destructive')
})