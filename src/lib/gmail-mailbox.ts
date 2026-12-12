import { supabase } from '@/integrations/supabase/client';
export const gmailPilotEnabled = import.meta.env.MODE === 'gmail-pilot' && typeof location !== 'undefined' && location.origin === 'http://127.0.0.1:8080';
export type MailSource = { kind: 'lead' | 'weekly'; id: string };
export type MailStatus = { connected: boolean; email: string | null; mode: 'simulate' | 'send' };
export type MailResult = { id: string; status: 'delivering' | 'needs_review' | 'accepted' | 'sent' | 'simulated'; lead_id?: string };
export async function gmailApi<T>(body: unknown): Promise<T> {
  if (!gmailPilotEnabled) throw new Error('gmail_disabled');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('not_authenticated');
  const response = await fetch('http://127.0.0.1:54321/functions/v1/gmail-mailbox', {
    method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'gmail_unavailable');
  return result;
}
