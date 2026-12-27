// Individual Gmail sending: existing WineExporters account, explicit action, no automatic retry.
export const SCOPES = ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/gmail.send'];
export function callbackUrl(c: Pick<Config, 'supabaseUrl'>): string {
  const base = new URL(c.supabaseUrl);
  // The local container address is not reachable by the browser.
  const origin = ['kong', 'host.docker.internal'].includes(base.hostname) ? 'http://127.0.0.1:54321' : base.origin;
  return `${origin}/functions/v1/gmail-oauth-callback`;
}
export class Fault extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export function requireThat(value: unknown, code: string, status = 400): asserts value {
  if (!value) throw new Fault(code, status);
}
const enc = new TextEncoder();
export function b64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
}
export function unb64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
export function base64url(bytes: Uint8Array): string { return b64(bytes).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_'); }
export function randomToken(): string { return base64url(crypto.getRandomValues(new Uint8Array(32))); }
export async function hash(value: string): Promise<string> { return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value)))); }
export const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const emails = (s: string): string[] => [...new Set(s.split(/[\s,;]+/).map(x => x.replace(/^mailto:/i, '').toLowerCase()).filter(x => /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(x)))];
export function address(s: unknown): string {
  requireThat(typeof s === 'string' && s.length <= 254 && !/[\r\n]/.test(s), 'invalid_recipient');
  const parsed = emails(s); requireThat(parsed.length === 1 && parsed[0] === s.toLowerCase(), 'invalid_recipient');
  return parsed[0];
}
export type Config = { supabaseUrl: string; clientId: string; clientSecret: string; encryptionKey: string; origin: string; mode: 'simulate' | 'send'; testRecipient?: string };
export function validateConfig(c: Config): void {
  const u = new URL(c.supabaseUrl), frontend = new URL(c.origin);
  const local = ['127.0.0.1', 'localhost', 'kong', 'host.docker.internal'].includes(u.hostname);
  requireThat((local && u.protocol === 'http:') || (u.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(u.hostname)), 'invalid_backend', 503);
  requireThat(u.href === u.origin + '/' && !u.username && !u.password, 'invalid_backend', 503);
  requireThat((frontend.protocol === 'https:' || (frontend.protocol === 'http:' && ['127.0.0.1','localhost'].includes(frontend.hostname))) && c.origin === frontend.origin && !frontend.username && !frontend.password, 'invalid_frontend_origin', 503);
  requireThat(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(c.clientId), 'invalid_google_client', 503);
  requireThat(['simulate', 'send'].includes(c.mode), 'invalid_send_mode', 503);
  if (c.testRecipient) address(c.testRecipient);
  requireThat(c.clientSecret.length > 10, 'missing_google_secret', 503);
  requireThat(unb64(c.encryptionKey).length === 32, 'invalid_encryption_key', 503);
}
export async function seal(value: unknown, key: string, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['encrypt']);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context) }, k, enc.encode(JSON.stringify(value)));
  return `v1.${base64url(iv)}.${base64url(new Uint8Array(cipher))}`;
}
export async function open<T>(cipher: string, key: string, context: string): Promise<T> {
  const [version, iv, data] = cipher.split('.'); requireThat(version === 'v1' && !!data, 'invalid_cipher');
  const k = await crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['decrypt']);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(context) }, k, unb64(data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
export type Source = { kind: 'lead' | 'weekly'; id: string };
export type Message = { key: string; source: Source; recipient: string; subject: string; body: string; documentIds: string[]; reminder: boolean };
export function messageInput(raw: any): Message {
  requireThat(raw && uuid(raw.key) && raw.source && ['lead', 'weekly'].includes(raw.source.kind) && uuid(raw.source.id), 'invalid_message');
  requireThat(typeof raw.subject === 'string' && raw.subject.trim().length > 0 && enc.encode(raw.subject).length <= 300 && !/[\r\n\x00-\x1f\x7f]/.test(raw.subject), 'invalid_subject');
  requireThat(typeof raw.body === 'string' && raw.body.trim().length > 0 && enc.encode(raw.body).length <= 50000, 'invalid_body');
  requireThat(Array.isArray(raw.documentIds) && raw.documentIds.length <= 3 && raw.documentIds.every(uuid) && new Set(raw.documentIds).size === raw.documentIds.length, 'invalid_documents');
  requireThat(typeof raw.reminder === 'boolean', 'invalid_reminder');
  return { key: raw.key, source: { kind: raw.source.kind, id: raw.source.id }, recipient: address(raw.recipient), subject: raw.subject.trim(), body: raw.body, documentIds: [...raw.documentIds].sort(), reminder: raw.reminder };
}
export function documentPath(fileUrl: string, supabaseUrl: string, userId: string): string {
  const u = new URL(fileUrl), base = new URL(supabaseUrl);
  const publicLocal = new URL(callbackUrl({supabaseUrl})).origin;
  requireThat([base.origin, publicLocal].includes(u.origin) && !u.username && !u.password && !u.search && !u.hash, 'invalid_document_location');
  const prefix = '/storage/v1/object/public/documents/';
  requireThat(u.pathname.startsWith(prefix), 'invalid_document_location');
  const path = decodeURIComponent(u.pathname.slice(prefix.length));
  requireThat(path.startsWith(`${userId}/`) && !path.split('/').some(x => ['.', '..', ''].includes(x)) && !/[\r\n\\%]/.test(path), 'invalid_document_location');
  return path;
}
export type Attachment = { id: string; name: string; bytes: Uint8Array };
const folded = (bytes: Uint8Array): string => b64(bytes).match(/.{1,76}/g)?.join('\r\n') ?? '';
function subjectHeader(s: string): string {
  const words: string[] = []; let chunk = '';
  for (const c of s) { if (enc.encode(chunk + c).length > 42) { words.push(`=?UTF-8?B?${b64(enc.encode(chunk))}?=`); chunk = ''; } chunk += c; }
  if (chunk) words.push(`=?UTF-8?B?${b64(enc.encode(chunk))}?=`);
  return words.join('\r\n ');
}
export function mime(from: string, msg: Message, docs: Attachment[]): string {
  address(from); address(msg.recipient);
  requireThat(docs.length <= 3 && docs.reduce((n, d) => n + d.bytes.byteLength, 0) <= 10 * 1024 * 1024, 'attachments_too_large');
  const boundary = `we_${randomToken()}`;
  const parts = [`From: ${from}`, `To: ${msg.recipient}`, `Subject: ${subjectHeader(msg.subject)}`, `Message-ID: <${msg.key}@wine-exporters.com>`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', folded(enc.encode(msg.body))];
  for (const d of docs) {
    const name = d.name.replace(/[\x00-\x1f\x7f"\\/]/g, '_').slice(-150) || 'document';
    const fallback = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._ -]/g, '_');
    const types: Record<string, string> = {
      pdf: 'application/pdf', doc: 'application/msword', xls: 'application/vnd.ms-excel',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv',
    };
    const ext = name.match(/\.(pdf|docx?|xlsx?|csv)$/i)?.[1]?.toLowerCase();
    const media = ext ? types[ext] : 'application/octet-stream';
    parts.push(`--${boundary}`, `Content-Type: ${media}; name="${fallback}"`, `Content-Disposition: attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name).replace(/'/g, '%27')}`, 'Content-Transfer-Encoding: base64', '', folded(d.bytes));
  }
  parts.push(`--${boundary}--`, '');
  return base64url(enc.encode(parts.join('\r\n')));
}
export type Connection = { generation: string; token_cipher: string; email: string };
export type Claim = { claimed: boolean; id: string; status: string; lead_id?: string; provider_id?: string };
export interface SendDeps {
  authorize(source: Source, recipient: string): Promise<void>;
  attachments(ids: string[]): Promise<Attachment[]>;
  connection(): Promise<Connection | null>;
  claim(msg: Message, fingerprint: string, generation: string): Promise<Claim>;
  refresh(refreshToken: string): Promise<string>;
  deliver(accessToken: string, raw: string): Promise<string>;
  transition(id: string, status: 'simulated' | 'needs_review' | 'accepted', providerId?: string): Promise<void>;
  finalize(id: string): Promise<Claim>;
}
export async function sendMessage(raw: unknown, userId: string, c: Config, d: SendDeps): Promise<Claim> {
  const msg = messageInput(raw);
  await d.authorize(msg.source, msg.recipient);
  if (c.mode === 'send' && c.testRecipient) requireThat(msg.recipient === c.testRecipient, 'test_recipient_only', 403);
  const docs = await d.attachments(msg.documentIds);
  const connection = await d.connection(); requireThat(connection, 'mailbox_not_connected', 409);
  const rawMime = mime(connection.email, msg, docs);
  const fingerprint = await hash(JSON.stringify(msg));
  const claim = await d.claim(msg, fingerprint, connection.generation);
  if (!claim.claimed) {
    // Reconcile accepted messages without ever calling Gmail again.
    if (claim.status === 'accepted') return await d.finalize(claim.id);
    return claim;
  }
  if (c.mode === 'simulate') { await d.transition(claim.id, 'simulated'); return { ...claim, status: 'simulated' }; }
  try {
    const credentials = await open<{ refresh_token: string }>(connection.token_cipher, c.encryptionKey, `mailbox:${userId}`);
    const access = await d.refresh(credentials.refresh_token);
    const providerId = await d.deliver(access, rawMime);
    await d.transition(claim.id, 'accepted', providerId);
  } catch {
    // A provider/network/DB error can be ambiguous: do not infer non-delivery or retry.
    await d.transition(claim.id, 'needs_review').catch(() => {});
    return { ...claim, status: 'needs_review' };
  }
  try { return await d.finalize(claim.id); }
  catch { return { ...claim, status: 'accepted' }; }
}
export function authorizationUrl(c: Config, state: string, challenge: string, nonce: string): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({ client_id: c.clientId, redirect_uri: callbackUrl(c), response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state, code_challenge: challenge, code_challenge_method: 'S256', nonce }).toString();
  return u.href;
}
export function verifyIdentity(p: any, nonce: string): { sub: string; email: string } {
  requireThat(p.nonce === nonce && typeof p.sub === 'string' && p.sub.length > 0 && p.email_verified === true, 'invalid_google_identity', 403);
  return { sub: p.sub, email: address(p.email) };
}
export function verifyScopes(value: unknown): void {
  requireThat(typeof value === 'string', 'missing_scopes');
  const scopes = value.split(' ').map(x => x === 'email' ? SCOPES[1] : x);
  requireThat(scopes.length === 3 && new Set(scopes).size === 3 && scopes.every(s => SCOPES.includes(s)), 'unexpected_scopes');
}
