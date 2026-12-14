import { mailboxHandler, callbackHandler } from './runtime.ts';
import { hash, open, SCOPES, callbackUrl } from './core.ts';
import { generateKeyPair, SignJWT, exportJWK } from 'npm:jose@6.3.1';
const assert = (v: unknown, message = 'assertion failed') => { if (!v) throw new Error(message); };
const env: Record<string,string> = { GMAIL_ENABLED: 'true', SUPABASE_URL: 'https://dmgafmigqfycyaopdviw.supabase.co', GMAIL_CLIENT_ID: '1073603990563-firtlpsnbdeeodr3ft2j880jhqjq98io.apps.googleusercontent.com', GMAIL_CLIENT_SECRET: 'fictional-test-secret', GMAIL_ENCRYPTION_KEY: btoa('x'.repeat(32)), GMAIL_FRONTEND_ORIGIN: 'https://wine-exporters.com', GMAIL_SEND_MODE: 'simulate', SUPABASE_ANON_KEY: 'test-anon', SUPABASE_SERVICE_ROLE_KEY: 'test-service' };
const uid='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
const endpoint=env.SUPABASE_URL+'/functions/v1/gmail-mailbox', callback=callbackUrl({supabaseUrl:env.SUPABASE_URL});
const json=(value: unknown) => new Response(JSON.stringify(value), {headers:{'Content-Type':'application/json'}});
Deno.test('Hosted V1 OAuth: first-party cookie, multiple accounts, PKCE, signature, nonce, one-use state and encrypted tokens',async()=>{
 for(const [k,v] of Object.entries(env))Deno.env.set(k,v);
 const original=globalThis.fetch;
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const jwk=await exportJWK(publicKey);
 let row: any=null, flowPlain: any=null, exchangeCalls=0, savedCipher='', binding='', expectedState='', binder='';
 let badNonce=false, badSignature=false, account=uid, paid=true;
 globalThis.fetch=async (input,init)=>{
  const request = input instanceof Request ? input : new Request(input,init);
  const u=new URL(request.url);
  if(u.pathname==='/auth/v1/user')return json({id:account,email:account===uid?'owner@example.test':'second@example.test'});
  if(u.pathname.startsWith('/auth/v1/admin/users/'))return json({id:account,email:'owner@example.test'});
  if(u.pathname==='/rest/v1/rpc/has_paid_access')return json(paid);
  if(u.pathname==='/rest/v1/rpc/gmail_begin_flow'){
   const b=await request.json();assert(b._user_id===account);row={user_id:account,generation:'g',flow_cipher:b._flow_cipher,state_hash:b._state_hash,binder_hash:b._binder_hash};
   flowPlain=await open(row.flow_cipher,env.GMAIL_ENCRYPTION_KEY,`flow:${row.state_hash}`);return json('g');
  }
  if(u.pathname==='/rest/v1/gmail_oauth_states'){
   assert(u.searchParams.get('state_hash')==='eq.'+row?.state_hash);assert(u.searchParams.get('binder_hash')==='eq.'+row?.binder_hash);
   return json({flow_cipher:row.flow_cipher});
  }
  if(u.pathname==='/rest/v1/rpc/gmail_consume_flow'){
   const b=await request.json();if(!row||row.state_hash!==b._state_hash||row.binder_hash!==b._binder_hash)return json([]);
   const taken=row;row=null;return json([taken]);
  }
  if(u.hostname==='oauth2.googleapis.com'&&u.pathname==='/token'){
   exchangeCalls++;const form=new URLSearchParams(await request.text());assert(form.get('code_verifier')===flowPlain.verifier);assert(form.get('redirect_uri')===callback);
   // The connected Google account can differ from the WineExporters sign-in email.
   const jwt=await new SignJWT({nonce:badNonce?'wrong':flowPlain.nonce,email:'mailbox@example.test',email_verified:true}).setProtectedHeader({alg:'RS256',kid:'v1-test-key'}).setIssuedAt().setExpirationTime('5m').setSubject('google-sub').setIssuer('https://accounts.google.com').setAudience(env.GMAIL_CLIENT_ID).sign(badSignature ? (await generateKeyPair('RS256')).privateKey : privateKey);
   return json({scope:SCOPES.join(' '),refresh_token:'fictional-refresh-token',access_token:'fictional-access-token',id_token:jwt});
  }
  if(u.hostname==='www.googleapis.com'&&u.pathname==='/oauth2/v3/certs')return json({keys:[{...jwk,kid:'v1-test-key',alg:'RS256',use:'sig'}]});
  if(u.pathname==='/rest/v1/gmail_connections'&&request.method==='PATCH'){
   assert(u.searchParams.get('user_id')==='eq.'+account);const b=await request.json();assert(b.email==='mailbox@example.test');savedCipher=b.token_cipher;return json([{user_id:account}]);
  }
  if(u.hostname==='oauth2.googleapis.com'&&u.pathname==='/revoke')return json({});
  throw new Error(`Unexpected request: ${u.origin}${u.pathname}`);
 };
 const api=(body: unknown)=>new Request(endpoint,{method:'POST',headers:{origin:env.GMAIL_FRONTEND_ORIGIN,authorization:'Bearer fixture-session','Content-Type':'application/json'},body:JSON.stringify(body)});
 const start=async()=>{
  const response=await mailboxHandler(api({action:'connect'}));assert(response.status===200);const data=await response.json();
  assert(data.url===callback);assert(!response.headers.has('set-cookie'));
  expectedState=data.state;binder=data.binder;
  const kickoff=await callbackHandler(new Request(callback,{method:'POST',headers:{origin:env.GMAIL_FRONTEND_ORIGIN,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({state:expectedState,binder})}));
  assert(kickoff.status===303);const url=new URL(kickoff.headers.get('location')!);assert(url.origin==='https://accounts.google.com');assert(url.searchParams.get('state')===expectedState);
  assert(url.searchParams.get('code_challenge')===await hash(flowPlain.verifier));
  const cookie=kickoff.headers.get('set-cookie')!;assert(cookie.includes('HttpOnly'));assert(cookie.includes('Secure'));assert(cookie.includes('SameSite=Lax'));binding=cookie.split(';')[0];
 };
 const finish=()=>new Request(`${callback}?state=${expectedState}&code=fictional-code`,{headers:{cookie:binding}});
 try{
  const denied=await mailboxHandler(new Request(endpoint,{method:'POST',headers:{origin:'https://evil.invalid'},body:'{}'}));assert(denied.status===403);assert(exchangeCalls===0);
  paid=false;assert((await mailboxHandler(api({action:'connect'}))).status===403);paid=true;
  await start();
  const csrf=await callbackHandler(new Request(callback,{method:'POST',headers:{origin:'https://evil.invalid','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({state:expectedState,binder})}));assert(csrf.status===303);assert(csrf.headers.get('location')===env.GMAIL_FRONTEND_ORIGIN+'/settings?gmail=error');assert(row!==null);
  const wrongBrowser=await callbackHandler(new Request(finish().url));assert(wrongBrowser.headers.get('location')!.endsWith('gmail=error'));assert(exchangeCalls===0);
  const success=await callbackHandler(finish());assert(success.headers.get('location')===env.GMAIL_FRONTEND_ORIGIN+'/settings?gmail=connected');
  assert(exchangeCalls===1);assert(savedCipher&&!savedCipher.includes('fictional-refresh'));
  const decrypted=await open<{refresh_token:string}>(savedCipher,env.GMAIL_ENCRYPTION_KEY,`mailbox:${uid}`);assert(decrypted.refresh_token==='fictional-refresh-token');
  const replay=await callbackHandler(finish());assert(replay.headers.get('location')!.endsWith('gmail=error'));assert(exchangeCalls===1);
  account=other;await start();savedCipher='';assert((await callbackHandler(finish())).headers.get('location')!.endsWith('gmail=connected'));
  await open(savedCipher,env.GMAIL_ENCRYPTION_KEY,`mailbox:${other}`);
  let isolated=false;try{await open(savedCipher,env.GMAIL_ENCRYPTION_KEY,`mailbox:${uid}`);}catch{isolated=true;}assert(isolated);
  await start();badNonce=true;savedCipher='';const bad=await callbackHandler(finish());assert(bad.headers.get('location')!.endsWith('gmail=error'));assert(!savedCipher);
  await start();badNonce=false;badSignature=true;savedCipher='';const invalidSignature=await callbackHandler(finish());assert(invalidSignature.headers.get('location')!.endsWith('gmail=error'));assert(!savedCipher);
  assert(!(await bad.text()).includes('fictional-code'));assert(!bad.headers.get('location')!.includes(expectedState));
 }finally{globalThis.fetch=original;for(const k of Object.keys(env))Deno.env.delete(k);}
});
