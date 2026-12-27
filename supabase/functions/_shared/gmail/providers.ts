import { address, b64, requireThat, type Config, callbackUrl } from './core.ts';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.3.1';

export const hosts = ['ssl0.ovh.net','smtp.ionos.fr','mail.infomaniak.com','smtp.orange.fr'];
export type Credentials = {provider?: 'gmail'|'smtp'|'microsoft'; refresh_token:string; host?:string};
const env = (key:string)=>Deno.env.get(key) || '';
const msBase = 'https://login.microsoftonline.com/common/oauth2/v2.0/';
const keys = createRemoteJWKSet(new URL('https://login.microsoftonline.com/common/discovery/v2.0/keys'));
const scopes = 'openid offline_access https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Send';
export const msReady = ()=>!!env('WE_MS_CLIENT_ID') && !!env('WE_MS_CLIENT_SECRET');
export function msUrl(c:Config,state:string,challenge:string,nonce:string) {
  requireThat(msReady(),'microsoft_disabled',503);
  return msBase+'authorize?'+new URLSearchParams({client_id:env('WE_MS_CLIENT_ID'),response_type:'code',redirect_uri:callbackUrl(c),scope:scopes,state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});
}
export async function msToken(params:Record<string,string>) {
  requireThat(msReady(),'microsoft_disabled',503);
  const r=await fetch(msBase+'token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({client_id:env('WE_MS_CLIENT_ID'),client_secret:env('WE_MS_CLIENT_SECRET'),scope:scopes,...params})});
  requireThat(r.ok,'microsoft_reconnect_required',409);
  const data=await r.json();
  requireThat(typeof data.access_token==='string' && data.access_token && /\bMail\.Send\b/i.test(data.scope),'missing_send_scope');
  return data;
}
export async function msIdentity(data:{id_token:string;access_token:string}, nonce:string) {
  const {payload:p}=await jwtVerify(data.id_token,keys,{audience:env('WE_MS_CLIENT_ID'),algorithms:['RS256'],requiredClaims:['sub','tid','iss','exp','iat','nonce','oid'],maxTokenAge:'10m'});
  requireThat(p.nonce===nonce && typeof p.tid==='string' && /^[a-f0-9-]{36}$/i.test(p.tid) && p.iss==='https://login.microsoftonline.com/'+p.tid+'/v2.0','invalid_identity');
  const r=await fetch('https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName',{headers:{Authorization:'Bearer '+data.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});
  requireThat(r.ok,'identity_failed');
  const me=await r.json();
  requireThat(me.id===p.oid && !!me.id,'identity_mismatch');
  return {sub:String(p.sub),email:address(me.mail||me.userPrincipalName)};
}
export function standard64(raw:string){
  return raw.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(raw.length/4)*4,'=');
}
export async function graphSend(token:string,raw:string){
  const r=await fetch('https://graph.microsoft.com/v1.0/me/sendMail',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+token,'Content-Type':'text/plain'},body:standard64(raw)});
  await r.body?.cancel();
  requireThat(r.status===202,'send_unconfirmed');
  return 'microsoft:'+(r.headers.get('request-id')||crypto.randomUUID());
}
type Socket=Pick<Deno.TlsConn,'read'|'write'|'close'>;
export async function smtpSession(socket:Socket,email:string,password:string,mail?:{to:string;raw:string}){
  let pending='';
  const encoder=new TextEncoder(),decoder=new TextDecoder(),buf=new Uint8Array(4096);
  async function write(line:string){
    const data=encoder.encode(line+'\r\n');
    for(let i=0;i<data.length;){
      const n=await socket.write(data.subarray(i));requireThat(n>0,'write_failed');i+=n;
    }
  }
  async function reply(...expected:number[]){
    let response='';
    while(response.length<16384){
      while(!pending.includes('\r\n')){
        const n=await socket.read(buf);requireThat(n && pending.length<16384,'smtp_closed');
        pending+=decoder.decode(buf.subarray(0,n));
      }
      const end=pending.indexOf('\r\n'), line=pending.slice(0,end);pending=pending.slice(end+2);
      requireThat(/^\d{3}[- ]/.test(line) && expected.includes(Number(line.slice(0,3))),'smtp_rejected');
      response+=line+'\n';
      if(line[3]===' ') return response;
    }
    throw Error('smtp_reply_limit');
  }
  address(email);
  requireThat(!/[<>\r\n]/.test(email) && typeof password==='string' && password.length>0 && password.length<=512 && !/[\0\r\n]/.test(password),'invalid_credentials');
  await reply(220);
  await write('EHLO wine-exporters.com');
  const capabilities=await reply(250);
  if(/^250[- ]AUTH[ =].*\bPLAIN\b/im.test(capabilities)){
    await write('AUTH PLAIN '+b64(encoder.encode('\0'+email+'\0'+password)));
  } else {
    requireThat(/^250[- ]AUTH[ =].*\bLOGIN\b/im.test(capabilities),'auth_unavailable');
    await write('AUTH LOGIN');await reply(334);
    await write(b64(encoder.encode(email)));await reply(334);
    await write(b64(encoder.encode(password)));
  }
  await reply(235);
  if(mail){
    address(mail.to);requireThat(!/[<>\r\n]/.test(mail.to),'invalid_recipient');
    await write('MAIL FROM:<'+email+'>');await reply(250);
    await write('RCPT TO:<'+mail.to+'>');await reply(250,251);
    await write('DATA');await reply(354);
    const message=atob(standard64(mail.raw)).replace(/\r\n|\r|\n/g,'\r\n').replace(/^\./gm,'..');
    await write('Date: '+new Date().toUTCString()+'\r\n'+message+'\r\n.');
    await reply(250);
  }
  await write('QUIT').catch(()=>{});
}
export async function smtp(host:string,email:string,password:string,mail?:{to:string;raw:string}){
  requireThat(hosts.includes(host),'invalid_host');
  let socket:Socket|undefined, done=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const run=async()=>{
    const stream=await Deno.connectTls({hostname:host,port:465});
    if(done){stream.close();throw Error('timeout');}
    socket=stream;
    await smtpSession(stream,email,password,mail);
  };
  try{
    await Promise.race([run(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),25000)})]);
    return 'smtp:'+crypto.randomUUID();
  }finally{done=true;clearTimeout(timer);try{socket?.close()}catch{/* already closed */}}
}
