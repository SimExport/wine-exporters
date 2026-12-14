import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { gmailApi, type MailResult } from '@/lib/gmail-mailbox';
export function GmailHistory({ leadId, refreshAt }: { leadId: string; refreshAt?: string | null }) {
 const { t } = useTranslation();
 const [items, setItems] = useState<(MailResult & { subject: string; created_at: string })[]>([]);
 const [version, setVersion] = useState(0), [error, setError] = useState(false);
 useEffect(() => {
  let active = true;
  gmailApi<{ messages: typeof items }>({ action: 'history', lead_id: leadId }).then(r => { if (active) { setItems(r.messages); setError(false); } }).catch(() => { if (active) setError(true); });
  return () => { active = false; };
 }, [leadId, refreshAt, version]);
 return <Card><CardHeader><CardTitle>{t('gmailMailbox.history')}</CardTitle></CardHeader><CardContent className="space-y-3">
  {error && <p role="alert">{t('gmailMailbox.error')}</p>}
  {items.map(m => <div key={m.id}><p className="font-medium">{m.subject}</p><p className="text-sm">{t(`gmailMailbox.${m.status}`)}</p><time className="text-sm text-muted-foreground" dateTime={m.created_at}>{new Date(m.created_at).toLocaleString()}</time></div>)}
  <Button variant="outline" onClick={() => setVersion(v => v + 1)}>{t('gmailMailbox.refresh')}</Button>
 </CardContent></Card>;
}
