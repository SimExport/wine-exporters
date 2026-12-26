import { addDays, publicWeek, parisClock, isMonday, deliverWeekly } from './weekly-workflows.ts';
const eq=(a:unknown,b:unknown)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(JSON.stringify({actual:a,expected:b}));};
Deno.test('publication is Monday 08:30 Paris in winter and summer',()=>{
 eq(publicWeek(new Date('2026-12-07T07:29:59Z')),'2026-11-30');
 eq(publicWeek(new Date('2026-12-07T07:30:00Z')),'2026-12-07');
 eq(publicWeek(new Date('2027-06-07T06:29:59Z')),'2027-05-31');
 eq(publicWeek(new Date('2027-06-07T06:30:00Z')),'2027-06-07');
 eq(parisClock(new Date('2026-12-06T23:15:00Z')).monday,'2026-12-07');
 eq(addDays('2026-12-28',7),'2027-01-04');
 eq(isMonday('2026-12-03'),false); eq(isMonday('2026-12-07'),true);
});

function fakeDb() {
 let log:any=null;
 return {
   get log(){return log;},
   rpc(name:string,args:any) {
     if(name==='claim_weekly_email'){
       if(log?.status==='sent'||log?.status==='needs_review'||log?.status==='sending')return Promise.resolve({data:null});
       log={...(log??{payload:args._payload}),id:'log',lease_token:'token',status:'sending'};
       return Promise.resolve({data:structuredClone(log)});
     }
     log={...log,status:args._status,resend_id:args._resend_id};return Promise.resolve({data:true});
   },
   from(){return {select(){return this;},eq(){return this;},maybeSingle(){return Promise.resolve({data:log});}};},
 };
}
Deno.test('accepted mail never retries and rejected retry uses frozen payload',async()=>{
 const original=globalThis.fetch; const db=fakeDb(); const bodies:string[]=[];
 Deno.env.set('RESEND_API_KEY','test-only');
 try {
   globalThis.fetch=async(_input,init)=>{
     bodies.push(String(init?.body));return bodies.length===1?new Response('{}',{status:429}):new Response('{"id":"accepted"}',{status:200});
   };
   eq((await deliverWeekly(db,'importer_notify','user','2026-12-07',{subject:'original'})).status,'retry');
   eq((await deliverWeekly(db,'importer_notify','user','2026-12-07',{subject:'changed'})).status,'sent');
   eq((await deliverWeekly(db,'importer_notify','user','2026-12-07',{subject:'changed'})).status,'sent');
   eq(bodies,['{"subject":"original"}','{"subject":"original"}']);
 }finally{globalThis.fetch=original;Deno.env.delete('RESEND_API_KEY');}
});
Deno.test('ambiguous outcome requires reconciliation and cannot resend',async()=>{
 const original=globalThis.fetch; const db=fakeDb();let calls=0;
 Deno.env.set('RESEND_API_KEY','test-only');
 try {
   globalThis.fetch=()=>{calls++;return Promise.reject(new Error('connection lost'));};
   eq((await deliverWeekly(db,'opportunity_notify','user','2026-12-07',{})).status,'needs_review');
   eq((await deliverWeekly(db,'opportunity_notify','user','2026-12-07',{})).status,'needs_review');
   eq(calls,1);
 }finally{globalThis.fetch=original;Deno.env.delete('RESEND_API_KEY');}
});
Deno.test('expired or changed opportunity snapshot is held before provider call',async()=>{
 const db=fakeDb();
 eq((await deliverWeekly(db,'opportunity_notify','user','2026-12-07',{items:[{deadline:'2026-12-01'}]},async()=>false)).status,'needs_review');
});
