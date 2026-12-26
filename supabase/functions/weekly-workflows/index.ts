import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { must } from '../_shared/weekly-workflows.ts';
const json=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return json(405,{error:'Method not allowed'});
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 const secret=must(await db.rpc('get_weekly_importer_secret'));
 if(!secret || req.headers.get('x-weekly-importer-secret')!==secret)return json(401,{error:'Unauthorized'});
 const body=await req.json().catch(()=>({}));
 if(body.action!=='batch')return json(400,{error:'Invalid action'});
 // One invocation handles at most 10 domains; DB claims enforce 3 slots across invocations and UI.
 let reserved=0; const started=Date.now(); const outcomes:any[]=[];
 await Promise.all(Array.from({length:body.mode==='delivery'?1:3},async()=>{
   while(reserved<10 && Date.now()-started<100_000){
     reserved++;
     const jobs=must(await db.rpc('claim_weekly_work',{_kind:body.mode==='delivery'?'delivery':'prepare'}));
     const job=jobs?.[0]; if(!job)break;
     const at=Date.now(); let status='retry',result:any=null,error:string|null=null; let responseReceived=false;
     try {
       const slug=job.kind.startsWith('importer_')?'weekly-importer-recommendations':'we-opportunity-weekly';
       const action=['importer_generate','opportunity_match'].includes(job.kind)?'prepare_user':'notify_user';
       const response=await fetch(Deno.env.get('SUPABASE_URL')+'/functions/v1/'+slug,{
         method:'POST',headers:{'content-type':'application/json','x-weekly-importer-secret':secret},
         body:JSON.stringify({action,user_id:job.user_id,week_start:job.week_start,job_id:job.id,lease_token:job.lease_token}),
         signal:AbortSignal.timeout(110_000),
       });
       responseReceived=true;
       result=await response.json();
       if(!response.ok)throw new Error('HTTP '+response.status+' '+JSON.stringify(result));
       if(job.kind==='importer_generate') {
         result={count:result.count??result.recommendations?.length??0,message:result.message};
         status=result.count>=5?'done':'retry';
       }else status=result.status==='needs_review'?'needs_review':result.status==='retry'?'retry':'done';
     }catch(e){error=String(e).slice(0,400);}
     // Keep the lease on any transport failure: the remote invocation may still be stopping.
     if(responseReceived)must(await db.rpc('finish_weekly_work',{_id:job.id,_token:job.lease_token,_status:status,_result:result,_error:error,_duration:Date.now()-at}));
     if(body.mode==='delivery')await new Promise(r=>setTimeout(r,600));
     outcomes.push({id:job.id,kind:job.kind,status,error,duration_ms:Date.now()-at});
   }
 }));
 return json(200,{processed:outcomes.length,outcomes});
});
