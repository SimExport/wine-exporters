import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { dedupeGmailHistory, gmailApi, type GmailHistoryItem } from '@/lib/gmail-mailbox';

type HistoryState = { leadId: string | null; items: GmailHistoryItem[] };

/** One request feeds both the Gmail card and the prospect timeline. */
export function useGmailHistory(leadId: string | undefined, enabled: boolean) {
  const [state, setState] = useState<HistoryState>({ leadId: null, items: [] });
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    const nextLeadId = enabled ? leadId ?? null : null;
    setState((previous) => previous.leadId === nextLeadId ? previous : { leadId: nextLeadId, items: [] });
    setError(false);
    if (!nextLeadId) return () => { active = false; };

    gmailApi<{ messages: GmailHistoryItem[] }>({ action: 'history', lead_id: nextLeadId }).then((response) => {
      if (!active) return;
      const messages = Array.isArray(response.messages) ? response.messages : [];
      setState({ leadId: nextLeadId, items: dedupeGmailHistory(messages) });
      setError(false);
    }).catch(() => {
      if (!active) return;
      setState({ leadId: nextLeadId, items: [] });
      setError(true);
    });
    return () => { active = false; };
  }, [leadId, enabled, version]);

  const currentLeadId = enabled ? leadId ?? null : null;
  return { items: state.leadId === currentLeadId ? state.items : [], error, refresh };
}

export function GmailHistory({ items, error, onRefresh }: { items: GmailHistoryItem[]; error: boolean; onRefresh: () => void }) {
  const { t } = useTranslation();
  return <Card><CardHeader><CardTitle>{t('gmailMailbox.history')}</CardTitle></CardHeader><CardContent className="space-y-3">
    {error && <p role="alert">{t('gmailMailbox.error')}</p>}
    {items.map((message) => {
      const date = message.status === 'sent' ? message.sent_at : message.created_at;
      return <div key={message.id}><p className="font-medium">{message.subject}</p><p className="text-sm">{t(`gmailMailbox.${message.status}`)}</p><time className="text-sm text-muted-foreground" dateTime={date ?? undefined}>{formatDateTime(date)}</time></div>;
    })}
    <Button variant="outline" onClick={onRefresh}>{t('gmailMailbox.refresh')}</Button>
  </CardContent></Card>;
}
