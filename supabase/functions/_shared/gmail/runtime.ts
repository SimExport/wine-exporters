import { type Credentials, graphSend, hosts, msIdentity, msReady, msToken, msUrl, smtp } from './providers.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.3.1';
import { authorizationUrl, callbackUrl, Fault, hash, open, randomToken, requireThat, seal, sendMessage, validateConfig, verifyIdentity, verifyScopes, emails, address, documentPath, uuid, type Config, type SendDeps, type Message } from './core.ts';

const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const env = (key: string) => Deno.env.get(key) ?? '';
export function configuration(): Config {
  requireThat(env('GMAIL_ENABLED') === 'true', 'gmail_disabled', 503);
  const c: Config = { supabaseUrl: env('SUPABASE_URL'), clientId: env('GMAIL_CLIENT_ID'), clientSecret: env('GMAIL_CLIENT_SECRET'), encryptionKey: env('GMAIL_ENCRYPTION_KEY'), origin: env('GMAIL_FRONTEND_ORIGIN'), mode: (env('GMAIL_SEND_MODE') || 'send') as Config['mode'], testRecipient: env('GMAIL_TEST_RECIPIENT') || undefined };
  validateConfig(c); return c;
}
function dbError(error: unknown): void { if (error) throw new Fault('database_unavailable', 503); }
const cookieName = (state: string) => `we_gmail_${state.slice(0, 12)}`;
const cookie = (c: Config, state: string, value: string, maxAge: number) => `${cookieName(state)}=${value}; Path=/functions/v1/gmail-oauth-callback; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${callbackUrl(c).startsWith('https:') ? '; Secure' : ''}`;
function admin(c: Config) { return createClient(c.supabaseUrl, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } }); }
async function googleToken(c: Config, values: Record<string, string>) {
  requireThat(c.clientSecret.length > 10, 'missing_google_secret', 503);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...values }) });
  if (!r.ok) { await r.body?.cancel(); throw new Fault('google_reconnect_required', 409); }
  return await r.json();
}
async function revoke(token: string): Promise<boolean> {
  try { const r = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }); await r.body?.cancel(); return r.ok; } catch { return false; }
}
async function attachmentBytes(blob: Blob): Promise<Uint8Array> {
  requireThat(blob.size <= 10 * 1024 * 1024, 'attachments_too_large');
  return new Uint8Array(await blob.arrayBuffer());
}
export async function mailboxHandler(req: Request): Promise<Response> {
  let headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  try {
    const c = configuration();
    requireThat(req.headers.get('origin') === c.origin, 'origin_not_allowed', 403);
    headers = { ...headers, 'Access-Control-Allow-Origin': c.origin, 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    requireThat(req.method === 'POST', 'method_not_allowed', 405);
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    requireThat(token.length > 0, 'not_authenticated', 401);
    const client = createClient(c.supabaseUrl, env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await client.auth.getUser(token);
    requireThat(!authError && auth.user, 'not_authenticated', 403);
    const uid = auth.user.id;
    const { data: paid, error: paidError } = await client.rpc('has_paid_access', { _user_id: uid });
    requireThat(!paidError && paid === true, 'paid_access_required', 403);
    const text = await req.text(); requireThat(text.length < 80000, 'request_too_large', 413);
    let input: any; try { input = JSON.parse(text); } catch { throw new Fault('invalid_json'); }
    const db = admin(c);
    const respond = (body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers: { ...headers, ...extra } });
    const smtpHosts = env('WE_SMTP_ENABLED') === 'true' ? hosts : [];
    const connection = async () => { const r = await db.from('gmail_connections').select('generation,email,token_cipher,connected_at').eq('user_id', uid).maybeSingle(); dbError(r.error); return r.data; };
    if (input.action === 'status') {
      const row = await connection();
      const provider = row?.token_cipher ? (await open<Credentials>(row.token_cipher,c.encryptionKey,`mailbox:${uid}`)).provider || 'gmail' : null;
      return respond({ provider, microsoftAvailable:msReady(), smtpHosts, connected: !!row?.token_cipher, email: row?.token_cipher ? row.email : null, mode: c.mode, testRecipient: c.testRecipient ?? null });
    }
    if (input.action === 'smtp_connect') {
      const email=address(input.email);
      requireThat(smtpHosts.includes(input.host) && typeof input.password==='string','smtp_disabled',403);
      requireThat(!(await connection())?.token_cipher,'disconnect_first',409);
      const limit=await db.rpc('mail_smtp_attempt',{_uid:uid});dbError(limit.error);
      requireThat(limit.data===true,'smtp_limit',429);
      await smtp(input.host,email,input.password);
      const cipher=await seal({provider:'smtp',host:input.host,refresh_token:input.password},c.encryptionKey,`mailbox:${uid}`);
      const result=await db.rpc('mail_smtp_connect',{_uid:uid,_email:email,_cipher:cipher});dbError(result.error);
      return respond({connected:true,email,provider:'smtp'});
    }
    if (input.action === 'connect') {
      const microsoft=input.provider==='microsoft';
      requireThat(!microsoft || msReady(),'microsoft_disabled',503);
      const state = randomToken(), verifier = randomToken(), nonce = randomToken(), binder = randomToken();
      const stateHash = await hash(state);
      const cipher = await seal({ verifier, nonce, microsoft }, c.encryptionKey, `flow:${stateHash}`);
      const r = await db.rpc('gmail_begin_flow', { _user_id: uid, _state_hash: stateHash, _binder_hash: await hash(binder), _flow_cipher: cipher }); dbError(r.error);
      // First-party navigation sets the callback cookie, independent of third-party cookie/CORS policies.
      return respond({ url: callbackUrl(c), state, binder });
    }
    if (input.action === 'disconnect') {
      const r = await db.rpc('gmail_disconnect', { _user_id: uid }); dbError(r.error);
      let revoked = true;
      if (r.data) { const data = await open<Credentials>(r.data, c.encryptionKey, `mailbox:${uid}`); if(!data.provider || data.provider==='gmail') revoked = await revoke(data.refresh_token); }
      return respond({ connected: false, revoked });
    }
    if (input.action === 'receipt') {
      requireThat(uuid(input.key), 'invalid_message');
      const r = await db.from('gmail_messages').select('id,status,lead_id,created_at').eq('user_id', uid).eq('request_key', input.key).maybeSingle(); dbError(r.error);
      const row = r.data;
      if (row?.status === 'delivering' && Date.parse(row.created_at) < Date.now() - 60000) row.status = 'needs_review';
      return respond({ message: row });
    }
    if (input.action === 'history') {
      requireThat(uuid(input.lead_id), 'invalid_lead');
      const own = await db.from('leads').select('id,campaigns!inner(user_id)').eq('id', input.lead_id).eq('campaigns.user_id', uid).maybeSingle(); dbError(own.error); requireThat(own.data, 'lead_not_owned', 403);
      const r = await db.from('gmail_messages').select('id,request_key,subject,status,created_at,sent_at,provider_id').eq('user_id', uid).or(`lead_id.eq.${input.lead_id},and(source_kind.eq.lead,source_id.eq.${input.lead_id})`).order('created_at', { ascending: false }).limit(25); dbError(r.error);
      return respond({ messages: (r.data ?? []).map(x => ({ ...x, status: x.status === 'delivering' && Date.parse(x.created_at) < Date.now() - 60000 ? 'needs_review' : x.status })) });
    }
    if (input.action === 'reconcile') {
      requireThat(uuid(input.id), 'invalid_message');
      const r = await db.rpc('gmail_finalize_message', { _user_id: uid, _id: input.id }); dbError(r.error); return respond(r.data);
    }
    requireThat(input.action === 'send', 'invalid_action');
    let account: Credentials | undefined;
    let sender='', recipient='', generation='';
    const deps: SendDeps = {
      async authorize(source, target) {
        recipient=target;
        if (source.kind === 'lead') {
          const r = await db.from('leads').select('id,email,archived_at,campaigns!inner(user_id)').eq('id', source.id).eq('campaigns.user_id', uid).maybeSingle(); dbError(r.error);
          requireThat(r.data && !r.data.archived_at && emails(r.data.email ?? '').includes(recipient), 'recipient_not_authorized', 403);
        } else {
          // RLS owns publication + paid/trial restrictions; never use service role here.
          const r = await client.from('weekly_importer_recommendations').select('buyer_contact_id').eq('id', source.id).eq('user_id', uid).maybeSingle(); dbError(r.error); requireThat(r.data, 'recommendation_not_available', 403);
          const contact = await client.rpc('get_importer_profile', { _buyer_contact_id: r.data.buyer_contact_id }); dbError(contact.error);
          requireThat(contact.data, 'recipient_not_authorized', 403);
          const base = await client.from('buyer_contacts').select('email').eq('id', r.data.buyer_contact_id).maybeSingle(); dbError(base.error);
          requireThat(base.data && emails(base.data.email ?? '').includes(recipient), 'recipient_not_authorized', 403);
        }
      },
      async attachments(ids) {
        if (!ids.length) return [];
        const r = await db.from('documents').select('id,file_url,file_name,file_size').eq('user_id', uid).in('id', ids); dbError(r.error);
        requireThat(r.data?.length === ids.length, 'document_not_owned', 403);
        requireThat(r.data.reduce((sum, d) => sum + d.file_size, 0) <= 10 * 1024 * 1024, 'attachments_too_large');
        const out = []; let size = 0;
        for (const doc of r.data) {
          const path = documentPath(doc.file_url, c.supabaseUrl, uid);
          // Bound metadata before fetching bytes; Storage download never follows user URLs.
          const info = await db.storage.from('documents').info(path); dbError(info.error);
          const metadataSize = Number(info.data?.size ?? info.data?.metadata?.size);
          requireThat(Number.isFinite(metadataSize) && metadataSize >= 0 && metadataSize + size <= 10 * 1024 * 1024, 'attachments_too_large');
          const file = await db.storage.from('documents').download(path); dbError(file.error); requireThat(file.data, 'document_unavailable');
          const bytes = await attachmentBytes(file.data); size += bytes.byteLength; requireThat(size <= 10 * 1024 * 1024, 'attachments_too_large');
          out.push({ id: doc.id, name: doc.file_name, bytes });
        }
        return out;
      },
      async connection() {
        const row=await connection();
        if(!row?.token_cipher) return null;
        sender=row.email; generation=row.generation;
        account=await open<Credentials>(row.token_cipher,c.encryptionKey,`mailbox:${uid}`);
        const provider=account.provider||'gmail';
        if(provider!=='gmail'||input.expectedProvider || input.expectedEmail)
          requireThat(input.expectedProvider===provider && input.expectedEmail===sender,'sender_changed',409);
        return row;
      },
      async claim(m: Message, fingerprint, generation) {
        const r = await db.rpc('gmail_claim_message', { _user_id: uid, _generation: generation, _key: m.key, _fingerprint: fingerprint, _source_kind: m.source.kind, _source_id: m.source.id, _recipient: m.recipient, _subject: m.subject, _body: m.body, _documents: m.documentIds, _reminder: m.reminder });
        if (r.error?.message?.includes('idempotency_conflict')) throw new Fault('idempotency_conflict', 409);
        dbError(r.error); return r.data;
      },
      async refresh(refreshToken) {
        if(account?.provider==='smtp') return '';
        if(account?.provider==='microsoft'){
          const token=await msToken({grant_type:'refresh_token',refresh_token:refreshToken});
          if(token.refresh_token){
            const cipher=await seal({provider:'microsoft',refresh_token:token.refresh_token},c.encryptionKey,`mailbox:${uid}`);
            const result=await db.from('gmail_connections').update({token_cipher:cipher}).eq('user_id',uid).eq('generation',generation).select('user_id');
            dbError(result.error);requireThat(result.data?.length===1,'sender_changed');
          }
          return token.access_token;
        }
        const data = await googleToken(c, { grant_type: 'refresh_token', refresh_token: refreshToken }); requireThat(typeof data.access_token === 'string', 'google_reconnect_required', 409); return data.access_token; },
      async deliver(accessToken, raw) {
        if(account?.provider==='smtp'){
          requireThat(account.host && smtpHosts.includes(account.host),'smtp_disabled');
          return smtp(account.host,sender,account.refresh_token,{to:recipient,raw});
        }
        if(account?.provider==='microsoft') return graphSend(accessToken,raw);
        const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }) });
        if (!r.ok) { await r.body?.cancel(); throw new Fault('google_send_unconfirmed'); }
        const data = await r.json(); requireThat(typeof data.id === 'string' && data.id.length > 0, 'google_send_unconfirmed'); return data.id;
      },
      async transition(id, status, providerId) {
        const r = await db.from('gmail_messages').update({ status, ...(providerId ? { provider_id: providerId } : {}) }).eq('id', id).eq('user_id', uid).eq('status', 'delivering').select('id');
        dbError(r.error); requireThat(r.data?.length === 1, 'message_transition_failed', 503);
      },
      async finalize(id) { const r = await db.rpc('gmail_finalize_message', { _user_id: uid, _id: id }); dbError(r.error); return r.data; },
    };
    return respond(await sendMessage(input.message, uid, c, deps));
  } catch (e) {
    const fault = e instanceof Fault ? e : new Fault('gmail_unavailable', 503);
    return new Response(JSON.stringify({ error: fault.code }), { status: fault.status, headers });
  }
}

export async function callbackHandler(req: Request): Promise<Response> {
  let c: Config | undefined; let state = ''; let receivedRefresh: string | null = null; let saved = false, microsoft = false;
  try {
    c = configuration();
    if (req.method === 'POST') {
      requireThat(req.headers.get('origin') === c.origin, 'origin_not_allowed', 403);
      requireThat((req.headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded'), 'invalid_start');
      const body = await req.text(); requireThat(body.length < 512, 'invalid_start');
      const form = new URLSearchParams(body);
      state = form.get('state') ?? ''; const binder = form.get('binder') ?? '';
      requireThat(/^[A-Za-z0-9_-]{43}$/.test(state) && /^[A-Za-z0-9_-]{43}$/.test(binder), 'invalid_start');
      const stateHash = await hash(state);
      const r = await admin(c).from('gmail_oauth_states').select('flow_cipher').eq('state_hash', stateHash).eq('binder_hash', await hash(binder)).gt('expires_at', new Date().toISOString()).maybeSingle();
      dbError(r.error); requireThat(r.data, 'expired_or_used_state');
      const flow = await open<{microsoft?:boolean;verifier: string; nonce: string}>(r.data.flow_cipher, c.encryptionKey, `flow:${stateHash}`);
      return new Response(null, {status: 303, headers: { Location: (flow.microsoft ? msUrl : authorizationUrl)(c, state, await hash(flow.verifier), flow.nonce), 'Set-Cookie': cookie(c, state, binder, 600), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }});
    }
    requireThat(req.method === 'GET', 'method_not_allowed', 405);
    const u = new URL(req.url); state = u.searchParams.get('state') ?? '';
    requireThat(/^[A-Za-z0-9_-]{43}$/.test(state), 'invalid_state');
    const cookies = new Map((req.headers.get('cookie') ?? '').split(';').map(x => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1)]; }));
    const binder = cookies.get(cookieName(state)) ?? ''; requireThat(/^[A-Za-z0-9_-]{43}$/.test(binder), 'invalid_browser_binding');
    const db = admin(c), stateHash = await hash(state);
    const consumed = await db.rpc('gmail_consume_flow', { _state_hash: stateHash, _binder_hash: await hash(binder) }); dbError(consumed.error);
    const flow = consumed.data?.[0]; requireThat(flow, 'expired_or_used_state');
    requireThat(!u.searchParams.has('error') && u.searchParams.getAll('code').length === 1, 'google_consent_declined');
    const code = u.searchParams.get('code')!; requireThat(code.length > 0 && code.length < 4096, 'invalid_code');
    const auth = await open<{ microsoft?:boolean; verifier: string; nonce: string }>(flow.flow_cipher, c.encryptionKey, `flow:${stateHash}`);
    microsoft=auth.microsoft===true;
    const params={ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(c), code_verifier: auth.verifier };
    const data=microsoft ? await msToken(params) : await googleToken(c,params);
    receivedRefresh = typeof data.refresh_token === 'string' ? data.refresh_token : null;
    let identity:{email:string;sub:string};
    if(microsoft) identity=await msIdentity(data,auth.nonce);
    else {
    verifyScopes(data.scope);
    const verified = await jwtVerify(data.id_token, jwks, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: c.clientId, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat', 'nonce', 'email', 'email_verified'], maxTokenAge: '10m' });
    requireThat(verified.payload.aud === c.clientId && (!verified.payload.azp || verified.payload.azp === c.clientId), 'invalid_google_audience');
    identity = verifyIdentity(verified.payload, auth.nonce);
    }
    requireThat(receivedRefresh, 'missing_refresh_token');
    const { data: currentAuth, error: currentError } = await db.auth.admin.getUserById(flow.user_id); dbError(currentError);
    requireThat(currentAuth.user, 'user_not_available', 403);
    const paid = await db.rpc('has_paid_access', { _user_id: flow.user_id }); dbError(paid.error); requireThat(paid.data === true, 'paid_access_required', 403);
    const cipher = await seal({ ...(microsoft?{provider:'microsoft'}:{}),refresh_token: receivedRefresh }, c.encryptionKey, `mailbox:${flow.user_id}`);
    const r = await db.from('gmail_connections').update({ email: identity.email, google_subject: microsoft ? null : identity.sub, token_cipher: cipher, connected_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('user_id', flow.user_id).eq('generation', flow.generation).is('token_cipher',null).select('user_id'); dbError(r.error); requireThat(r.data?.length === 1, 'connection_cancelled'); saved = true;
    return callbackReturn(c, state, 'connected');
  } catch {
    if (!microsoft && receivedRefresh && !saved) await revoke(receivedRefresh);
    // Fixed destination and fixed status only: no code, state, token or provider error in Location.
    if (c) return callbackReturn(c, state, 'error');
    return new Response('Gmail is not configured.', {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
}
function callbackReturn(c: Config, state: string, result: string): Response {
  return new Response(null, { status: 303, headers: { Location: `${c.origin}/settings?gmail=${result}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', ...(/^[A-Za-z0-9_-]{43}$/.test(state) ? { 'Set-Cookie': cookie(c, state, '', 0) } : {}) } });
}
