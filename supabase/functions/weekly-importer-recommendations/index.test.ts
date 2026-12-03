import { handleWeeklyImporter } from './index.ts';
import { publicWeek,addDays } from '../_shared/weekly-workflows.ts';
const uid='059bce9f-eb12-47eb-b4ca-b5e6d17ee0b8';
const id='11111111-1111-4111-8111-111111111111';
const eq=(a:unknown,b:unknown)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(JSON.stringify({actual:a,expected:b}));};
function fakeDb(future=true) {
 const touched:string[]=[];const filters:any[]=[];
 const rows=Array.from({length:5},(_,i)=>({id:String(i),buyer_contact_id:String(i),week_start:publicWeek(),reason:'match'}));
 return {
   touched,filters,
   auth:{getUser:()=>Promise.resolve({data:{user:{id:uid}}})},
   rpc:(name:string)=>Promise.resolve({data:name==='has_paid_access'}),
   from(table:string) {
     touched.push(table);let projection='';const f:any[]=[];
     const q:any={
       update(_patch:any){projection='mutation';return q;},
       select(s:string){projection=s;return q;},eq(k:string,v:any){f.push([k,v]);filters.push([table,k,v]);return q;},
       lte(k:string,v:any){f.push([k,v]);filters.push([table,k,v]);return q;},order(){return q;},
       range(){return Promise.resolve({data:[]});},
       maybeSingle(){
         // A future recommendation can only be read if the server forgot its publication guard.
         return Promise.resolve({data:future && f.some(x=>x[0]==='publish_at')?null:{id,email_subject:'saved subject',email_body:'saved body'}});
       },
       in(){return Promise.resolve({data:rows.map((r,i)=>({id:r.id,company_name:'Importer '+i,country:'Germany',email:`buyer${i}@example.test`}))});},
       then(resolve:any){return Promise.resolve({data:projection.includes('buyer_contact_id')?rows:[]}).then(resolve);},
     };return q;
   },
 };
}
const request=(body:any,auth=true)=>new Request('https://example.test',{method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer test-user'}:{})},body:JSON.stringify(body)});
Deno.test('list ignores supplied future week and only returns published week',async()=>{
 const db=fakeDb();const response=await handleWeeklyImporter(request({action:'list',week_start:addDays(publicWeek(),7),user_id:'someone-else'}),()=>db);
 const body=await response.json();eq(response.status,200);eq(body.week_start,publicWeek());eq(body.recommendations.length,5);
 eq(db.filters.some(f=>f[0]==='weekly_importer_recommendations'&&f[1]==='week_start'&&f[2]===publicWeek()),true);
 eq(db.touched.includes('weekly_workflow_jobs'),false);
});
for(const action of ['draft','contacted','dismiss'])Deno.test(`${action} cannot read or mutate future recommendation`,async()=>{
 const db=fakeDb();const response=await handleWeeklyImporter(request({action,recommendation_id:id}),()=>db);
 eq(response.status,404);eq(db.filters.some(f=>f[1]==='publish_at'),true);
 eq(db.touched,['weekly_importer_recommendations']);
});
Deno.test('unauthenticated list and internal action are rejected',async()=>{
 const db=fakeDb();eq((await handleWeeklyImporter(request({action:'list'},false),()=>db)).status,401);
 eq((await handleWeeklyImporter(request({action:'prepare_user',user_id:uid},false),()=>db)).status,401);
});

Deno.test('published saved draft stays available without AI regeneration',async()=>{
 const db=fakeDb(false);const response=await handleWeeklyImporter(request({action:'draft',recommendation_id:id}),()=>db);
 eq(response.status,200);eq(await response.json(),{subject:'saved subject',body:'saved body'});
});
Deno.test('published recommendation can still be marked contacted',async()=>{
 const db=fakeDb(false);const response=await handleWeeklyImporter(request({action:'contacted',recommendation_id:id}),()=>db);
 eq(response.status,200);eq(await response.json(),{ok:true,status:'contacted'});
});
