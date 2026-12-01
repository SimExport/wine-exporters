// Opportunities "Prepare my email": React-free flow so the rules stay testable.
// Loading, editing, copying and opening the mail app never call the AI; only an explicit generate() does,
// and the server's atomic claim decides which request actually generates.
import type { OpportunityType } from './opportunity-archives';

export const DRAFT_FUNCTION = 'opportunity-email-draft';
export const SUBJECT_LIMIT = 300;
export const BODY_LIMIT = 8000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DraftKey { userId: string; type: OpportunityType; id: string }
export interface Draft { id: string; subject: string; body: string }
export type GenerateResult = { status: 'ready'; draft: Draft } | { status: 'in_progress' } | { status: 'error'; code: DraftErrorCode };
export type DraftErrorCode = 'generation_failed' | 'not_available' | 'no_recipient' | 'unauthorized' | 'busy' | 'unknown';

export interface DraftRepo {
  /** Reads the saved draft only. Never generates. */
  load(key: DraftKey): Promise<Draft | null>;
  generate(key: DraftKey, locale: 'fr' | 'en'): Promise<GenerateResult>;
  save(key: DraftKey, draftId: string, subject: string, body: string): Promise<void>;
}

export const isValidDraftKey = (key: DraftKey) =>
  UUID.test(key.userId) && UUID.test(key.id) && (key.type === 'importer' || key.type === 'tender');
export const draftKeyString = (key: DraftKey) => `${key.userId}:${key.type}:${key.id}`;

const ERROR_CODES: Record<string, DraftErrorCode> = {
  generation_failed: 'generation_failed', claim_lost: 'generation_failed', not_available: 'not_available',
  no_recipient: 'no_recipient', unauthorized: 'unauthorized', invalid_request: 'not_available',
};

export function parseGenerateResponse(data: unknown): GenerateResult {
  const d = (data ?? {}) as { status?: unknown; error?: unknown; draft?: { id?: unknown; subject?: unknown; body?: unknown } };
  if (d.status === 'in_progress') return { status: 'in_progress' };
  if (d.status === 'ready' && typeof d.draft?.id === 'string' && typeof d.draft.subject === 'string' && typeof d.draft.body === 'string') {
    return { status: 'ready', draft: { id: d.draft.id, subject: d.draft.subject, body: d.draft.body } };
  }
  return { status: 'error', code: (typeof d.error === 'string' && ERROR_CODES[d.error]) || 'unknown' };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

export function supabaseDraftRepo(client: Client): DraftRepo {
  return {
    async load(key) {
      const { data, error } = await client.from('opportunity_email_drafts')
        .select('id, email_subject, email_body')
        .eq('user_id', key.userId).eq('opportunity_type', key.type).eq('opportunity_id', key.id).eq('status', 'ready')
        .maybeSingle();
      if (error) throw error;
      return data ? { id: data.id, subject: data.email_subject ?? '', body: data.email_body ?? '' } : null;
    },
    async generate(key, locale) {
      const { data, error } = await client.functions.invoke(DRAFT_FUNCTION, {
        body: { opportunity_type: key.type, opportunity_id: key.id, locale },
      });
      if (!error) return parseGenerateResponse(data);
      let payload: unknown = null;
      try { payload = await error.context?.json?.(); } catch { /* no readable body */ }
      const parsed = parseGenerateResponse(payload);
      return parsed.status === 'error' ? parsed : { status: 'error', code: 'unknown' };
    },
    async save(key, draftId, subject, body) {
      const { data, error } = await client.from('opportunity_email_drafts')
        .update({ email_subject: subject, email_body: body })
        .eq('id', draftId).eq('user_id', key.userId).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('draft_not_saved');
    },
  };
}

export type DraftPhase = 'loading' | 'loadError' | 'empty' | 'generating' | 'ready';
export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
export interface DraftState {
  phase: DraftPhase;
  subject: string;
  body: string;
  save: SaveState;
  error: DraftErrorCode | null;
}

export interface ControllerOptions {
  /** Debounce for manual edits; tests pass their own scheduler. */
  schedule?: (fn: () => void, ms: number) => () => void;
  wait?: (ms: number) => Promise<void>;
  pollMs?: number;
  pollAttempts?: number;
  saveDelayMs?: number;
}

/** Shared across component instances so a remount or a second dialog reuses the request in flight. */
const inflight = new Map<string, Promise<GenerateResult>>();
export const resetDraftInflightForTests = () => inflight.clear();

const defaultSchedule = (fn: () => void, ms: number) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); };
const defaultWait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** One controller per user + opportunity. A disposed controller ignores every late answer. */
export class DraftController {
  state: DraftState = { phase: 'loading', subject: '', body: '', save: 'idle', error: null };
  private draftId: string | null = null;
  private disposed = false;
  private cancelTimer: (() => void) | null = null;
  private saving: Promise<boolean> | null = null;
  private opts: Required<ControllerOptions>;

  constructor(private repo: DraftRepo, readonly key: DraftKey, private onChange: (s: DraftState) => void, opts: ControllerOptions = {}) {
    this.opts = { schedule: defaultSchedule, wait: defaultWait, pollMs: 4000, pollAttempts: 15, saveDelayMs: 900, ...opts };
  }

  private set(patch: Partial<DraftState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }
  private show(draft: Draft) {
    this.draftId = draft.id;
    this.set({ phase: 'ready', subject: draft.subject, body: draft.body, save: 'idle', error: null });
  }

  /** Opening the dialog: read the saved draft, or follow a generation already in flight. Zero AI calls. */
  async start(): Promise<void> {
    if (!isValidDraftKey(this.key)) { this.set({ phase: 'empty', error: 'not_available' }); return; }
    const running = inflight.get(draftKeyString(this.key));
    if (running) { this.set({ phase: 'generating', error: null }); await this.follow(running); return; }
    this.set({ phase: 'loading', error: null });
    try {
      const draft = await this.repo.load(this.key);
      if (this.disposed) return;
      if (draft) this.show(draft); else this.set({ phase: 'empty' });
    } catch {
      this.set({ phase: 'loadError' });
    }
  }

  /** Explicit click only. The synchronous phase change makes a double click a no-op. */
  async generate(locale: 'fr' | 'en'): Promise<void> {
    if (this.disposed || this.state.phase !== 'empty' || !isValidDraftKey(this.key)) return;
    this.set({ phase: 'generating', error: null });
    const k = draftKeyString(this.key);
    let running = inflight.get(k);
    if (!running) {
      running = this.repo.generate(this.key, locale)
        .catch((): GenerateResult => ({ status: 'error', code: 'unknown' }))
        .finally(() => { inflight.delete(k); });
      inflight.set(k, running);
    }
    await this.follow(running);
  }

  private async follow(running: Promise<GenerateResult>) {
    const result = await running;
    if (this.disposed) return;
    if (result.status === 'ready') { this.show(result.draft); return; }
    if (result.status === 'error') { this.set({ phase: 'empty', error: result.code }); return; }
    // Another tab or device holds the claim: wait for its saved draft by reading only, never by generating.
    for (let i = 0; i < this.opts.pollAttempts; i++) {
      await this.opts.wait(this.opts.pollMs);
      if (this.disposed) return;
      try {
        const draft = await this.repo.load(this.key);
        if (this.disposed) return;
        if (draft) { this.show(draft); return; }
      } catch { /* keep waiting */ }
    }
    this.set({ phase: 'empty', error: 'busy' });
  }

  edit(patch: { subject?: string; body?: string }) {
    if (this.disposed || this.state.phase !== 'ready') return;
    this.set({
      subject: (patch.subject ?? this.state.subject).slice(0, SUBJECT_LIMIT),
      body: (patch.body ?? this.state.body).slice(0, BODY_LIMIT),
      save: 'dirty',
    });
    this.cancelTimer?.();
    this.cancelTimer = this.opts.schedule(() => { void this.flush(); }, this.opts.saveDelayMs);
  }

  get hasUnsavedChanges() { return this.state.save === 'dirty' || this.state.save === 'saving' || this.state.save === 'error'; }

  /** Saves pending edits now. Resolves false when the latest text could not be stored. */
  flush(): Promise<boolean> {
    this.cancelTimer?.();
    this.cancelTimer = null;
    if (this.saving) return this.saving.then(() => (this.state.save === 'dirty' ? this.flush() : this.state.save !== 'error'));
    if (!this.pending()) return Promise.resolve(this.state.save !== 'error');
    this.saving = this.runSave().finally(() => { this.saving = null; });
    return this.saving;
  }
  private pending() { return this.state.save === 'dirty' || this.state.save === 'error'; }

  private async runSave(): Promise<boolean> {
    const draftId = this.draftId;
    if (!draftId) return false;
    // Saves run one at a time and always send the latest text, so an older write cannot land last.
    for (;;) {
      const { subject, body } = this.state;
      this.set({ save: 'saving' });
      try {
        await this.repo.save(this.key, draftId, subject, body);
      } catch {
        if (this.disposed) {
          // Closed meanwhile: the newest text gets its own single attempt, after the failed older one.
          if (this.state.subject !== subject || this.state.body !== body) continue;
          return false;
        }
        this.set({ save: 'error' });
        return false;
      }
      if (this.state.subject === subject && this.state.body === body) { this.set({ save: 'saved' }); return true; }
    }
  }

  /**
   * Leaving (close, account or opportunity switch): state notifications stop, and pending edits still go to
   * this controller's own draft through the same one-at-a-time save, so an older write in flight cannot land last.
   */
  dispose() {
    if (this.disposed) return;
    const unsaved = this.state.save === 'dirty' && !!this.draftId;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.disposed = true;
    // A save in flight already re-sends the latest text when it finishes; otherwise start the final one.
    if (unsaved && !this.saving) {
      this.saving = this.runSave().catch(() => false).finally(() => { this.saving = null; });
    }
  }
}

export const draftClipboardText = (recipient: string, subject: string, body: string) =>
  [recipient.trim(), subject.trim(), body].filter(Boolean).join('\n\n');

export async function copyDraft(clipboard: { writeText(text: string): Promise<void> } | undefined, recipient: string, subject: string, body: string): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(draftClipboardText(recipient, subject, body));
    return true;
  } catch {
    return false;
  }
}
