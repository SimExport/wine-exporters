import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Copy, Loader2, Mail, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { buildMailto } from '@/lib/opportunity-filters';
import type { OpportunityType } from '@/lib/opportunity-archives';
import { BODY_LIMIT, DraftController, SUBJECT_LIMIT, copyDraft, supabaseDraftRepo, type DraftRepo, type DraftState } from '@/lib/opportunity-email-draft';

export interface OpportunityEmailDraftHandle {
  /** Saves pending edits before the dialog closes; false keeps it open (a second attempt always closes). */
  requestClose(): Promise<boolean>;
}

interface Props {
  userId: string;
  type: OpportunityType;
  opportunityId: string;
  /** Address shown on the published opportunity (WineExporters relay for buyer requests). */
  recipient: string;
  repo?: DraftRepo;
}

const INITIAL: DraftState = { phase: 'loading', subject: '', body: '', save: 'idle', error: null };

/** Saved email draft for one opportunity. Opening it only reads; the AI runs on the explicit button. */
export const OpportunityEmailDraft = forwardRef<OpportunityEmailDraftHandle, Props>(function OpportunityEmailDraft(
  { userId, type, opportunityId, recipient, repo }, ref,
) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const d = (k: string) => t(`opportunitiesUi.draft.${k}`) as string;
  const [state, setState] = useState<DraftState>(INITIAL);
  const [closeBlocked, setCloseBlocked] = useState(false);
  const controller = useRef<DraftController | null>(null);
  const forceClose = useRef(false);

  useEffect(() => {
    setState(INITIAL);
    setCloseBlocked(false);
    forceClose.current = false;
    const c = new DraftController(repo ?? supabaseDraftRepo(supabase), { userId, type, id: opportunityId }, setState);
    controller.current = c;
    void c.start();
    return () => { c.dispose(); if (controller.current === c) controller.current = null; };
  }, [userId, type, opportunityId, repo]);

  const unsaved = state.save === 'dirty' || state.save === 'saving' || state.save === 'error';
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  useImperativeHandle(ref, () => ({
    async requestClose() {
      const c = controller.current;
      if (!c || forceClose.current || !c.hasUnsavedChanges) return true;
      const saved = await c.flush();
      if (saved) return true;
      forceClose.current = true;
      setCloseBlocked(true);
      return false;
    },
  }), []);

  const to = recipient.trim();
  const locale = i18n.language?.startsWith('en') ? 'en' : 'fr';
  const copy = async () => {
    const ok = await copyDraft(navigator.clipboard, to, state.subject, state.body);
    toast(ok ? { title: d('copied') } : { title: d('copyError'), variant: 'destructive' });
  };
  const retrySave = async () => {
    const ok = await controller.current?.flush();
    if (ok) { forceClose.current = false; setCloseBlocked(false); }
  };

  if (state.phase === 'loading') {
    return <p className="flex items-center gap-2 border-t pt-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{d('loading')}</p>;
  }
  if (state.phase === 'loadError') {
    return (
      <div className="space-y-2 border-t pt-3">
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{d('loadError')}</p>
        <Button variant="outline" size="sm" onClick={() => void controller.current?.start()}>{d('retry')}</Button>
      </div>
    );
  }
  if (state.phase === 'generating') {
    return <p role="status" className="flex items-center gap-2 border-t pt-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{d('generating')}</p>;
  }
  if (state.phase === 'empty') {
    return (
      <div className="space-y-1.5 border-t pt-3">
        {state.error && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{d(`errors.${state.error}`)}</p>}
        {!to && !state.error && <p className="text-sm text-muted-foreground">{d('noRecipient')}</p>}
        <Button className="w-full gap-2 text-sm" disabled={!to} onClick={() => void controller.current?.generate(locale)}>
          <Send className="h-4 w-4" />{t('opportunitiesUi.prepareEmail')}
        </Button>
        <p className="text-[13px] text-muted-foreground">{d('prepareHint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 border-t pt-3">
      <div>
        <p className="text-xs font-medium text-muted-foreground">{d('to')}</p>
        <p className="break-all text-sm text-foreground">{to || d('noRecipient')}</p>
      </div>
      <div>
        <label htmlFor="opportunity-draft-subject" className="mb-1 block text-xs font-medium text-muted-foreground">{d('subject')}</label>
        <Input id="opportunity-draft-subject" value={state.subject} maxLength={SUBJECT_LIMIT} onChange={(e) => controller.current?.edit({ subject: e.target.value })} />
      </div>
      <div>
        <label htmlFor="opportunity-draft-body" className="mb-1 block text-xs font-medium text-muted-foreground">{d('body')}</label>
        <Textarea id="opportunity-draft-body" rows={9} value={state.body} maxLength={BODY_LIMIT} onChange={(e) => controller.current?.edit({ body: e.target.value })} />
      </div>
      <p role="status" aria-live="polite" className={`flex min-h-5 items-center gap-1.5 text-xs ${state.save === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>
        {state.save === 'saving' && <><Loader2 className="h-3.5 w-3.5 animate-spin" />{d('saving')}</>}
        {state.save === 'dirty' && d('unsaved')}
        {state.save === 'saved' && <><CheckCircle2 className="h-3.5 w-3.5 text-primary" />{d('saved')}</>}
        {state.save === 'error' && <><AlertTriangle className="h-3.5 w-3.5" />{d(closeBlocked ? 'closeBlocked' : 'saveError')}</>}
        {state.save === 'error' && <button type="button" className="underline" onClick={() => void retrySave()}>{d('retry')}</button>}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {to ? (
          <Button asChild className="flex-1 gap-2 text-sm">
            <a href={buildMailto(to, state.subject, state.body)}><Mail className="h-4 w-4" />{d('openMail')}</a>
          </Button>
        ) : (
          <Button className="flex-1 gap-2 text-sm" disabled><Mail className="h-4 w-4" />{d('openMail')}</Button>
        )}
        <Button variant="outline" className="flex-1 gap-2 text-sm" onClick={() => void copy()}><Copy className="h-4 w-4" />{d('copy')}</Button>
      </div>
      <p className="text-[13px] text-muted-foreground">{d('sendHint')}</p>
    </div>
  );
});
