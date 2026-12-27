import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { gmailApi, beginGmailConsent, getMailStatus, isGmailOnly, smtpHostLabel, SMTP_PORT, type MailProvider, type MailStatus } from '@/lib/gmail-mailbox';

type ConsentStart = { url: string; state: string; binder: string };
const REVOCATION_NOTICE: Record<MailProvider, string> = { gmail: 'revokedPending', microsoft: 'revokedPendingMicrosoft', smtp: 'revokedPendingSmtp' };

export function GmailConnection() {
 const { t } = useTranslation(), { user } = useAuth();
 const [status, setStatus] = useState<MailStatus | null>(null);
 const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
 const [showSmtp, setShowSmtp] = useState(false);
 const [host, setHost] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
 const inFlight = useRef(false);

 useEffect(() => {
  const result = new URLSearchParams(location.search).get('gmail');
  if (result) { setNotice(result === 'connected' ? 'connected' : 'connectionError'); history.replaceState(null, '', '/settings'); }
 }, []);
 useEffect(() => {
  let alive = true;
  setStatus(null); setShowSmtp(false); setHost(''); setEmail(''); setPassword('');
  getMailStatus().then(s => { if (alive) setStatus(s); }).catch(() => { if (alive) setNotice('unavailable'); });
  return () => { alive = false; };
 }, [user?.id]);

 const run = async (action: () => Promise<void>, failure = 'error') => {
  if (inFlight.current) return; inFlight.current = true; setBusy(true); setNotice('');
  try { await action(); } catch { setNotice(failure); } finally { inFlight.current = false; setBusy(false); }
 };
 const connect = (request: { action: 'connect'; provider?: 'microsoft' }) => run(async () => {
  beginGmailConsent(await gmailApi<ConsentStart>(request));
 });
 const disconnect = () => run(async () => {
  const provider = status?.provider ?? 'gmail';
  const r = await gmailApi<{ revoked: boolean }>({ action: 'disconnect' });
  setStatus(s => s ? { ...s, connected: false, email: null, provider: null } : s);
  if (!r.revoked) setNotice(REVOCATION_NOTICE[provider]);
  // The providers on offer may differ once disconnected.
  await getMailStatus().then(setStatus).catch(() => {});
 });
 const connectSmtp = (event: FormEvent) => {
  event.preventDefault();
  if (!host || !email.trim() || !password) return;
  void run(async () => {
   try { await gmailApi({ action: 'smtp_connect', host, email: email.trim(), password }); }
   finally { setPassword(''); }
   setStatus(await getMailStatus());
   setShowSmtp(false); setNotice('connected');
  }, 'smtpError');
 };

 const gmailOnly = isGmailOnly(status);
 return <Card><CardHeader><CardTitle>{t(`gmailMailbox.${gmailOnly ? 'title' : 'titleAny'}`)}</CardTitle><p>{t(`gmailMailbox.${gmailOnly ? 'description' : 'descriptionAny'}`)}</p></CardHeader><CardContent className="space-y-3">
  {status?.connected && status.provider && <p className="font-medium">{t('gmailMailbox.connectedWith', { provider: t(`gmailMailbox.providerName.${status.provider}`) })}</p>}
  <p>{status?.email ? t('gmailMailbox.sender', { email: status.email }) : t('gmailMailbox.disconnected')}</p>
  <Link to="/confidentialite" className="inline-block text-sm font-medium text-primary underline underline-offset-2">{t('gmailMailbox.privacy')}</Link>
  {status?.mode === 'simulate' && <p className="text-sm text-muted-foreground">{t('gmailMailbox.simulation')}</p>}
  {status?.testRecipient && <p>{t('gmailMailbox.testRecipient', {email: status.testRecipient})}</p>}
  {notice && <p role="status">{t(`gmailMailbox.${notice}`)}</p>}
  {status?.connected ? <>
   {!gmailOnly && <p className="text-sm text-muted-foreground">{t('gmailMailbox.switchHint')}</p>}
   <Button disabled={busy} onClick={disconnect}>{t('gmailMailbox.disconnect')}</Button>
  </> : <div className="flex flex-wrap gap-2">
   <Button disabled={busy || !status} onClick={() => connect({ action: 'connect' })}>{t('gmailMailbox.connect')}</Button>
   {status?.microsoftAvailable && <Button variant="outline" disabled={busy} onClick={() => connect({ action: 'connect', provider: 'microsoft' })}>{t('gmailMailbox.connectMicrosoft')}</Button>}
   {!!status?.smtpHosts.length && <Button variant="outline" disabled={busy} aria-expanded={showSmtp} onClick={() => { setShowSmtp(v => !v); setPassword(''); setNotice(''); }}>{t('gmailMailbox.connectSmtp')}</Button>}
  </div>}
  {status && !status.connected && showSmtp && !!status.smtpHosts.length && <form onSubmit={connectSmtp} className="max-w-md space-y-3 rounded-md border p-4">
   <div className="space-y-1">
    <Label htmlFor="smtp-host">{t('gmailMailbox.smtpHost')}</Label>
    <select id="smtp-host" required className="block w-full rounded border bg-background p-2" value={host} onChange={e => { setHost(e.target.value); setPassword(''); }}>
     <option value="" disabled>{t('gmailMailbox.smtpChoose')}</option>
     {status.smtpHosts.map(h => <option key={h} value={h}>{smtpHostLabel(h)}</option>)}
    </select>
    {host && <p className="break-all text-sm text-muted-foreground">{t('gmailMailbox.smtpSelected', { host, port: SMTP_PORT })}</p>}
   </div>
   <div className="space-y-1">
    <Label htmlFor="smtp-email">{t('gmailMailbox.smtpEmail')}</Label>
    <Input id="smtp-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
   </div>
   <div className="space-y-1">
    <Label htmlFor="smtp-password">{t('gmailMailbox.smtpPassword')}</Label>
    <Input id="smtp-password" type="password" required autoComplete="new-password" aria-describedby="smtp-password-help" value={password} onChange={e => setPassword(e.target.value)} />
    <p id="smtp-password-help" className="text-sm text-muted-foreground">{t('gmailMailbox.smtpPasswordHelp')}</p>
   </div>
   <Button type="submit" disabled={busy || !host || !email.trim() || !password}>{t(`gmailMailbox.${busy ? 'sending' : 'smtpSubmit'}`)}</Button>
  </form>}
 </CardContent></Card>;
}
