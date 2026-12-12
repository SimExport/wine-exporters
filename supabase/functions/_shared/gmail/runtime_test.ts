import { mailboxHandler, callbackHandler } from './runtime.ts';
import { hash, open, SCOPES, randomToken } from './core.ts';
import { generateKeyPair, SignJWT, exportJWK } from 'npm:jose@6.3.1';
const assert = (v: unknown, message = 'assertion failed') => { if (!v) throw new Error(message); };
const env: Record<string,string> = { GMAIL_PILOT_ENABLED: 'true', SUPABASE_URL: 'http://127.0.0.1:54321', GMAIL_CLIENT_ID: '1073603990563-firtlpsnbdeeodr3ft2j880jhqjq98io.apps.googleusercontent.com', GMAIL_CLIENT_SECRET: 'fictional-test-secret', GMAIL_ENCRYPTION_KEY: btoa('x'.repeat(32)), GMAIL_FRONTEND_ORIGIN: 'http://127.0.0.1:8080', GMAIL_SEND_MODE: 'simulate', GMAIL_PILOT_EMAIL: 'simon@exportvins.fr', SUPABASE_ANON_KEY: 'test-anon', SUPABASE_SERVICE_ROLE_KEY: 'test-service' };
const uid='11111111-1111-4111-8111-111111111111';
const json=(value: unknown) => new Response(JSON.stringify(value), {headers:{'Content-Type':'application/json'}});
Deno.test('HTTP OAuth: browser binding, one-use state, PKCE, verified signature/identity, fixed redirect, encrypted tokens',async()=>{
 for(const [k,v] of Object.entries(env))Deno.env.set(k,v);
 const original=globalThis.fetch;
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const jwk=await exportJWK(publicKey);
 let row: any=null, flowPlain: any=null, exchangeCalls=0, savedCipher='', binding='', expectedState='';
 let badNonce=false, badSignature=false;
 globalThis.fetch=async (input,init)=>{
  const request = input instanceof Request ? input : new Request(input,init);
  const u=new URL(request.url);
  if(u.pathname==='/auth/v1/user')return json({id:uid,email:'simon@exportvins.fr'});
  if(u.pathname===`/auth/v1/admin/users/${uid}`)return json({id:uid,email:'simon@exportvins.fr'});
  if(u.pathname==='/rest/v1/rpc/has_paid_access')return json(true);
  if(u.pathname==='/rest/v1/rpc/gmail_begin_flow'){
   const b=await request.json();row={user_id:uid,generation:'g',flow_cipher:b._flow_cipher,state_hash:b._state_hash,binder_hash:b._binder_hash};
   flowPlain=await open(row.flow_cipher,env.GMAIL_ENCRYPTION_KEY,`flow:${row.state_hash}`);return json('g');
  }
  if(u.pathname==='/rest/v1/rpc/gmail_consume_flow'){
   const b=await request.json();if(!row||row.state_hash!==b._state_hash||row.binder_hash!==b._binder_hash)return json([]);
   const taken=row;row=null;return json([taken]);
  }
  if(u.hostname==='oauth2.googleapis.com'&&u.pathname==='/token'){
   exchangeCalls++;const form=new URLSearchParams(await request.text());assert(form.get('code_verifier')===flowPlain.verifier);assert(form.get('redirect_uri')==='http://127.0.0.1:54321/functions/v1/gmail-oauth-callback');
   const jwt=await new SignJWT({nonce:badNonce?'wrong':flowPlain.nonce,email:'simon@exportvins.fr',email_verified:true}).setProtectedHeader({alg:'RS256',kid:'pilot-test-key'}).setIssuedAt().setExpirationTime('5m').setSubject('google-sub').setIssuer('https://accounts.google.com').setAudience(env.GMAIL_CLIENT_ID).sign(badSignature ? (await generateKeyPair('RS256')).privateKey : privateKey);
   return json({scope:SCOPES.join(' '),refresh_token:'fictional-refresh-token',access_token:'fictional-access-token',id_token:jwt});
  }
  if(u.hostname==='www.googleapis.com'&&u.pathname==='/oauth2/v3/certs')return json({keys:[{...jwk,kid:'pilot-test-key',alg:'RS256',use:'sig'}]});
  if(u.pathname==='/rest/v1/gmail_connections'&&request.method==='PATCH'){
   savedCipher=(await request.json()).token_cipher;return json([{user_id:uid}]);
  }
  if(u.hostname==='oauth2.googleapis.com'&&u.pathname==='/revoke')return json({});
  throw new Error(`Unexpected request: ${u.origin}${u.pathname}`);
 };
 const start=async()=>{
  const response=await mailboxHandler(new Request('http://127.0.0.1:54321/functions/v1/gmail-mailbox',{method:'POST',headers:{origin:env.GMAIL_FRONTEND_ORIGIN,authorization:'Bearer fixture-session','Content-Type':'application/json'},body:JSON.stringify({action:'connect'})}));
  assert(response.status===200);const data=await response.json();const url=new URL(data.url);expectedState=url.searchParams.get('state')!;binding=response.headers.get('set-cookie')!.split(';')[0];
  assert(response.headers.get('set-cookie')!.includes('HttpOnly'));assert(url.searchParams.get('code_challenge')===await hash(flowPlain.verifier));
 };
 const callback=()=>new Request(`http://127.0.0.1:54321/functions/v1/gmail-oauth-callback?state=${expectedState}&code=fictional-code`,{headers:{cookie:binding}});
 try{
  const denied=await mailboxHandler(new Request('http://127.0.0.1:54321/functions/v1/gmail-mailbox',{method:'POST',headers:{origin:'https://evil.invalid'},body:'{}'}));assert(denied.status===403);assert(exchangeCalls===0);
  await start();
  const wrongBrowser=await callbackHandler(new Request(callback().url));assert(wrongBrowser.headers.get('location')!.endsWith('gmail=error'));assert(exchangeCalls===0);
  const success=await callbackHandler(callback());assert(success.headers.get('location')==='http://127.0.0.1:8080/settings?gmail=connected');
  assert(exchangeCalls===1);assert(savedCipher&&!savedCipher.includes('fictional-refresh'));
  const decrypted=await open<{refresh_token:string}>(savedCipher,env.GMAIL_ENCRYPTION_KEY,`mailbox:${uid}`);assert(decrypted.refresh_token==='fictional-refresh-token');
  const replay=await callbackHandler(callback());assert(replay.headers.get('location')!.endsWith('gmail=error'));assert(exchangeCalls===1);
  await start();badNonce=true;savedCipher='';const bad=await callbackHandler(callback());assert(bad.headers.get('location')!.endsWith('gmail=error'));assert(!savedCipher);
  await start();badNonce=false;badSignature=true;savedCipher='';const invalidSignature=await callbackHandler(callback());assert(invalidSignature.headers.get('location')!.endsWith('gmail=error'));assert(!savedCipher);
  const serialized=await bad.text();assert(!serialized.includes('fictional-code'));assert(!bad.headers.get('location')!.includes(expectedState));
 }finally{globalThis.fetch=original;for(const k of Object.keys(env))Deno.env.delete(k);}
});
