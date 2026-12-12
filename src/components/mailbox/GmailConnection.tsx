import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { gmailApi, type MailStatus } from '@/lib/gmail-mailbox';
export function GmailConnection() {
 const { t } = useTranslation();
 const [status, setStatus] = useState<MailStatus | null>(null);
 const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
 useEffect(() => {
  let alive = true;
  gmailApi<MailStatus>({ action: 'status' }).then(s => { if (alive) setStatus(s); }).catch(() => { if (alive) setNotice('error'); });
  const result = new URLSearchParams(location.search).get('gmail');
  if (result) { setNotice(result === 'connected' ? 'connected' : 'connectionError'); history.replaceState(null, '', '/settings'); }
  return () => { alive = false; };
 }, []);
 const act = async () => {
  setBusy(true); setNotice('');
  try {
   if (status?.connected) {
    const r = await gmailApi<{ revoked: boolean }>({ action: 'disconnect' });
    setStatus(s => s ? { ...s, connected: false, email: null } : s);
    if (!r.revoked) setNotice('revokedPending');
   } else {
    const r = await gmailApi<{ url: string }>({ action: 'connect' });
    const u = new URL(r.url); if (u.origin !== 'https://accounts.google.com') throw new Error();
    location.assign(u.href);
   }
  } catch { setNotice('error'); } finally { setBusy(false); }
 };
 return <Card><CardHeader><CardTitle>{t('gmailMailbox.title')}</CardTitle><p>{t('gmailMailbox.description')}</p></CardHeader><CardContent className="space-y-3">
  <p>{status?.email ?? t('gmailMailbox.disconnected')}</p>
  {status && <p className="text-sm text-muted-foreground">{t(`gmailMailbox.${status.mode === 'simulate' ? 'simulation' : 'realPilot'}`)}</p>}
  {notice && <p role="status">{t(`gmailMailbox.${notice}`)}</p>}
  <Button disabled={busy || !status} onClick={act}>{t(`gmailMailbox.${status?.connected ? 'disconnect' : 'connect'}`)}</Button>
 </CardContent></Card>;
}
