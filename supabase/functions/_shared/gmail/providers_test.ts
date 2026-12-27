import {smtpSession,smtp,standard64,graphSend} from './providers.ts';
function assert(ok:unknown){if(!ok) throw Error('failed assertion')}
function scripted(replies:string){
 let sent='';
 return {
 get sent(){return sent},
 async read(buf:Uint8Array){const n=Math.min(8,replies.length);buf.set(new TextEncoder().encode(replies.slice(0,n)));replies=replies.slice(n);return n||null},
 async write(b:Uint8Array){sent+=new TextDecoder().decode(b);return b.length},close(){}
 };
}
const hello="220 ready\r\n250-server\r\n250 AUTH PLAIN LOGIN\r\n";
Deno.test('TLS SMTP connect authenticates only',async()=>{
 const s=scripted(hello+'235 ok\r\n');
 await smtpSession(s,'test@example.org','example');
 assert(s.sent.includes('AUTH PLAIN ')&&!s.sent.includes('MAIL FROM'));
});
Deno.test('SMTP sends one recipient, dot-stuffs and requires acceptance',async()=>{
 const s=scripted(hello+'235 ok\r\n250 ok\r\n250 ok\r\n354 send\r\n250 ok\r\n');
 await smtpSession(s,'test@example.org','example',{to:'dest@example.org',raw:btoa('Subject: test\r\n\r\n.\r\ntext')});
 assert(s.sent.includes('RCPT TO:<dest@example.org>\r\nDATA\r\n')&&s.sent.includes('\r\n..\r\ntext\r\n.\r\n'));
});
Deno.test('Reject unknown relay and rejected authentication',async()=>{
 let rejected=0;try{await smtp('unknown.invalid','test@example.org','example')}catch(e){if((e as Error).message==='invalid_host')rejected++}
 const s=scripted(hello+'535 rejected\r\n');
 try{await smtpSession(s,'test@example.org','example')}catch{rejected++}
 assert(rejected===2&&!s.sent.includes('MAIL FROM'));
});
Deno.test('Graph uses MIME and delegated endpoint; returns on 202 only',async()=>{
 const original=globalThis.fetch;
 try{
  let calls=0;
  globalThis.fetch=async (url,init)=>{assert(String(url)==='https://graph.microsoft.com/v1.0/me/sendMail' && init?.body==='+/8=');calls++;return new Response(null,{status:calls===1?202:400})};
  assert(standard64('-_8')==='+/8=');
  assert((await graphSend('example','-_8')).startsWith('microsoft:'));
  let rejected=false;try{await graphSend('example','-_8')}catch{rejected=true}
  assert(rejected&&calls===2);
 }finally{globalThis.fetch=original}
});