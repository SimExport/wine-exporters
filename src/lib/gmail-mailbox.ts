import { supabase } from '@/integrations/supabase/client';
export type MailSource = { kind: 'lead' | 'weekly'; id: string };
export type MailStatus = { connected: boolean; email: string | null; mode: 'simulate' | 'send'; testRecipient?: string | null };
export type MailResult = { id: string; status: 'delivering' | 'needs_review' | 'accepted' | 'sent' | 'simulated'; lead_id?: string };
export type GmailHistoryItem = MailResult & { subject: string; created_at: string; sent_at?: string | null };
export type SentGmailHistoryItem = GmailHistoryItem & { status: 'sent'; sent_at: string };

/** The UI must opt in only to an explicit paid-access true response. */
export function isGmailAccessAllowed(value: unknown): boolean {
  return value === true;
}

/** A history refresh replaces the list; ids must still never produce duplicate events. */
export function dedupeGmailHistory(messages: GmailHistoryItem[]): GmailHistoryItem[] {
  const seen = new Set<string>();
  return messages.filter((message) => {
    if (!message || typeof message.id !== 'string' || !message.id || seen.has(message.id)) return false;
    seen.add(message.id);
    return true;
  });
}

/** Only confirmed sent messages with a real sent_at can become timeline events. */
export function sentGmailHistory(messages: GmailHistoryItem[]): SentGmailHistoryItem[] {
  return dedupeGmailHistory(messages).filter((message): message is SentGmailHistoryItem =>
    message.status === 'sent' && typeof message.sent_at === 'string' && message.sent_at.length > 0 && !Number.isNaN(Date.parse(message.sent_at)),
  );
}

export async function gmailApi<T>(body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gmail-mailbox', { body });
  if (error || data?.error) throw new Error(data?.error ?? 'gmail_unavailable');
  return data as T;
}
export function beginGmailConsent(start: {url: string; state: string; binder: string}): void {
  const url = new URL(start.url);
  if (url.origin !== 'https://dmgafmigqfycyaopdviw.supabase.co' || url.pathname !== '/functions/v1/gmail-oauth-callback' || url.search || url.hash) throw new Error('invalid_callback');
  // Top-level POST establishes a first-party HttpOnly cookie on the Supabase callback host.
  const form = document.createElement('form');
  form.method = 'POST'; form.action = url.href;
  for (const name of ['state','binder'] as const) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(start[name])) throw new Error('invalid_flow');
    const input = document.createElement('input'); input.type = 'hidden'; input.name = name; input.value = start[name]; form.appendChild(input);
  }
  document.body.appendChild(form); form.submit();
}
