import { supabase } from '@/integrations/supabase/client';
export type MailSource = { kind: 'lead' | 'weekly'; id: string };
export type MailProvider = 'gmail' | 'microsoft' | 'smtp';
export type MailStatus = { connected: boolean; email: string | null; mode: 'simulate' | 'send'; testRecipient?: string | null; provider: MailProvider | null; microsoftAvailable: boolean; smtpHosts: string[] };
/** Raw `status` answer: an older endpoint omits the provider fields. */
export type MailStatusResponse = Pick<MailStatus, 'connected' | 'email' | 'mode' | 'testRecipient'> & { provider?: unknown; microsoftAvailable?: unknown; smtpHosts?: unknown };
export type MailApi = <T>(body: unknown) => Promise<T>;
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
const PROVIDERS: MailProvider[] = ['gmail', 'microsoft', 'smtp'];
const SMTP_HOST_NAMES: Record<string, string> = {
  'ssl0.ovh.net': 'OVH MX Plan',
  'smtp.ionos.fr': 'IONOS',
  'mail.infomaniak.com': 'Infomaniak',
  'smtp.orange.fr': 'Orange',
};
export const SMTP_PORT = 465;
export const smtpHostLabel = (host: string) => (SMTP_HOST_NAMES[host] ? `${SMTP_HOST_NAMES[host]} — ${host}` : host);

/** Missing fields mean Gmail only; an unrecognised provider can be disconnected but never sends. */
export function normalizeMailStatus(raw: MailStatusResponse): MailStatus {
  const provider = raw.provider === undefined ? 'gmail' : PROVIDERS.find((p) => p === raw.provider) ?? null;
  return {
    ...raw,
    provider: raw.connected ? provider : null,
    microsoftAvailable: raw.microsoftAvailable === true,
    smtpHosts: Array.isArray(raw.smtpHosts) ? raw.smtpHosts.filter((host): host is string => typeof host === 'string' && host.length > 0) : [],
  };
}

/** True when nothing but Gmail is on offer, so the screens keep their Gmail wording. */
export function isGmailOnly(status: MailStatus | null): boolean {
  return !!status && !status.microsoftAvailable && status.smtpHosts.length === 0 && (!status.connected || status.provider === 'gmail');
}

export function canSendFrom(status: MailStatus | null): boolean {
  return !!status && status.connected && !!status.provider && !!status.email;
}

export async function getMailStatus(api: MailApi = gmailApi): Promise<MailStatus> {
  return normalizeMailStatus(await api<MailStatusResponse>({ action: 'status' }));
}

/**
 * One send per explicit click, never retried. The mailbox is read again first:
 * if anything the user saw has changed, nothing is sent.
 */
export async function sendFromMailbox(shown: MailStatus, buildMessage: () => unknown, api: MailApi = gmailApi): Promise<{ changed: MailStatus } | { result: MailResult }> {
  const fresh = await getMailStatus(api);
  const unchanged = canSendFrom(fresh) && fresh.provider === shown.provider && fresh.email === shown.email
    && fresh.mode === shown.mode && (fresh.testRecipient ?? null) === (shown.testRecipient ?? null);
  if (!unchanged) return { changed: fresh };
  return { result: await api<MailResult>({ action: 'send', expectedProvider: fresh.provider, expectedEmail: fresh.email, message: buildMessage() }) };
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
