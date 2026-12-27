import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { canSendFrom, getMailStatus, gmailApi, isGmailOnly, sendFromMailbox, type MailSource, type MailStatus, type MailResult } from '@/lib/gmail-mailbox';
import { splitEmails } from '@/lib/contact-emails';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Doc = { id: string; title: string; file_size: number };
export function GmailComposer({ source, email, initialSubject = '', initialBody = '', onSent }: { source: MailSource; email: string; initialSubject?: string; initialBody?: string; onSent?: () => void }) {
 const { t } = useTranslation(), { user } = useAuth();
 const [show, setShow] = useState(false), [mailbox, setMailbox] = useState<MailStatus | null>(null);
 const [subject, setSubject] = useState(initialSubject), [body, setBody] = useState(initialBody), [recipient, setRecipient] = useState(splitEmails(email)[0] ?? '');
 const [docs, setDocs] = useState<Doc[]>([]), [selected, setSelected] = useState<string[]>([]), [reminder, setReminder] = useState(false);
 const [result, setResult] = useState<MailResult | null>(null), [error, setError] = useState(false), [busy, setBusy] = useState(false), [loading, setLoading] = useState(false), [changed, setChanged] = useState(false);
 const inFlight = useRef(false), requestKey = useRef<string | null>(null);
 const storageKey = `we-gmail-attempt:${user?.id}:${source.kind}:${source.id}`;
 useEffect(() => {
  if (!show && !requestKey.current) { setSubject(initialSubject); setBody(initialBody); }
 }, [initialSubject, initialBody]);
 const check = async () => {
  const key = requestKey.current ?? localStorage.getItem(storageKey);
  requestKey.current = key;
  if (key) {
   const r = await gmailApi<{ message: MailResult | null }>({ action: 'receipt', key }); setResult(r.message);
  }
 };
 // Another account must never reuse the previous account's mailbox or attempt.
 useEffect(() => { requestKey.current = null; setResult(null); setMailbox(null); }, [storageKey]);
 useEffect(() => {
  if (!user) return;
  let active = true; setError(false); setChanged(false);
  if (!show) {
   // Only needed to name the provider on the button.
   getMailStatus().then(s => { if (active) setMailbox(s); }).catch(() => { if (active) setMailbox(null); });
   return () => { active = false; };
  }
  setLoading(true);
  Promise.all([
   getMailStatus(),
   supabase.from('documents').select('id,title,file_size').eq('user_id', user.id).order('created_at', { ascending: false }),
   check(),
  ]).then(([s, d]) => { if (!active) return; if (d.error) throw d.error; setMailbox(s); setDocs(d.data ?? []); }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [show, user?.id]);
 const send = async () => {
  if (!canSendFrom(mailbox) || inFlight.current) return; inFlight.current = true; setBusy(true); setError(false); setChanged(false);
  try {
   const outcome = await sendFromMailbox(mailbox, () => {
    requestKey.current ??= localStorage.getItem(storageKey) ?? crypto.randomUUID();
    localStorage.setItem(storageKey, requestKey.current);
    return { key: requestKey.current, source, recipient, subject, body, documentIds: selected, reminder };
   });
   if ('changed' in outcome) { setMailbox(outcome.changed); setChanged(true); return; }
   const r = outcome.result;
   setResult(r); if (r.status === 'sent') onSent?.();
  } catch { setError(true); await check().catch(() => {}); }
  finally { setBusy(false); inFlight.current = false; }
 };
 const reconcile = async () => {
  if (!result) return; setBusy(true); setError(false);
  try { const r = await gmailApi<MailResult>({ action: 'reconcile', id: result.id }); setResult(r); if (r.status === 'sent') onSent?.(); }
  catch { setError(true); } finally { setBusy(false); }
 };
 const size = docs.filter(d => selected.includes(d.id)).reduce((n, d) => n + d.file_size, 0);
 const limitsExceeded = size > 10 * 1024 * 1024 || new TextEncoder().encode(subject.trim()).length > 300 || new TextEncoder().encode(body).length > 50000;
 const gmailOnly = isGmailOnly(mailbox);
 const provider = mailbox?.connected ? mailbox.provider : gmailOnly ? 'gmail' : null;
 const actionLabel = provider ? t('gmailMailbox.composeWith', { provider: t(`gmailMailbox.providerName.${provider}`) }) : t('gmailMailbox.composeAny');
 return <><Button variant="outline" onClick={() => setShow(true)}>{actionLabel}</Button>
  <Dialog open={show} onOpenChange={v => !busy && setShow(v)}><DialogContent className="max-w-[680px] max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{actionLabel}</DialogTitle><DialogDescription>{t(`gmailMailbox.${gmailOnly ? 'description' : 'descriptionAny'}`)}</DialogDescription></DialogHeader>
   {error && <p role="alert">{t('gmailMailbox.error')}</p>}
   {changed && <p role="alert">{t('gmailMailbox.mailboxChanged')}</p>}
   {loading ? <p>{t('gmailMailbox.sending')}</p> : !mailbox?.connected ? <p>{t(`gmailMailbox.${gmailOnly ? 'connectFirst' : 'connectFirstAny'}`)} <Link to="/settings">{t('gmailMailbox.settings')}</Link></p> : <>
    {mailbox.provider && <p>{t('gmailMailbox.connectedWith', { provider: t(`gmailMailbox.providerName.${mailbox.provider}`) })}</p>}<p>{mailbox.email ? t('gmailMailbox.sender', { email: mailbox.email }) : t('gmailMailbox.disconnected')}</p>{!canSendFrom(mailbox) && <p role="alert">{t('gmailMailbox.error')}</p>}{mailbox.mode === 'simulate' && <p className="text-sm">{t('gmailMailbox.simulation')}</p>}{mailbox.testRecipient && <p>{t('gmailMailbox.testRecipient', {email: mailbox.testRecipient})}</p>}
    {result ? <div className="space-y-3" role="status"><p>{t(`gmailMailbox.${result.status}`)}</p>
     {result.status === 'accepted' && <Button disabled={busy} onClick={reconcile}>{t('gmailMailbox.reconcile')}</Button>}
     {['delivering', 'needs_review', 'accepted'].includes(result.status) && <><p>{t('gmailMailbox.blocked')}</p><Button disabled={busy} onClick={() => check().catch(() => setError(true))}>{t('gmailMailbox.refresh')}</Button></>}
     {['sent', 'simulated'].includes(result.status) && <Button onClick={() => { localStorage.removeItem(storageKey); requestKey.current = null; setResult(null); setBody(''); setSelected([]); }}>{t('gmailMailbox.newMessage')}</Button>}
    </div> : <div className="space-y-3">
     <Label htmlFor="gmail-recipient">{t('gmailMailbox.to')}</Label><select id="gmail-recipient" className="block w-full border rounded p-2" value={recipient} onChange={e => setRecipient(e.target.value)}>{splitEmails(email).map(e => <option key={e} value={e}>{e}</option>)}</select>
     <Label htmlFor="gmail-subject">{t('gmailMailbox.subject')}</Label><Input id="gmail-subject" value={subject} onChange={e => setSubject(e.target.value)} maxLength={300} />
     <Label htmlFor="gmail-body">{t('gmailMailbox.body')}</Label><Textarea id="gmail-body" rows={8} value={body} onChange={e => setBody(e.target.value)} maxLength={50000} />
     <fieldset className="space-y-2"><legend>{t('gmailMailbox.docs')}</legend><p className="text-xs text-muted-foreground">{t('gmailMailbox.limits')}</p>{docs.map(d => <label key={d.id} className="flex gap-2"><input type="checkbox" checked={selected.includes(d.id)} disabled={!selected.includes(d.id) && selected.length >= 3} onChange={e => setSelected(v => e.target.checked ? [...v, d.id] : v.filter(id => id !== d.id))} />{d.title}</label>)}</fieldset>
     <label className="flex gap-2"><input type="checkbox" checked={reminder} onChange={e => setReminder(e.target.checked)} />{t('gmailMailbox.reminder')}</label>
     {limitsExceeded && <p role="alert">{t('gmailMailbox.tooLarge')}</p>}
     <Button disabled={busy || !canSendFrom(mailbox) || !recipient || !subject.trim() || !body.trim() || limitsExceeded} onClick={send}>{busy ? t('gmailMailbox.sending') : mailbox.mode === 'simulate' ? t('gmailMailbox.simulate') : actionLabel}</Button>
    </div>}
   </>}
  </DialogContent></Dialog>
 </>;
}
