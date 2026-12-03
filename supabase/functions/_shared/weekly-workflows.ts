export const must = (r: any): any => { if (r.error) throw r.error; return r.data; };
export function parisClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const d = new Date(date+'T12:00:00Z');
  const day = (d.getUTCDay()+6)%7;
  d.setUTCDate(d.getUTCDate()-day);
  return { date, monday: d.toISOString().slice(0,10), day, minutes: Number(p.hour)*60+Number(p.minute) };
}
export function addDays(date: string, days: number) {
  const d = new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10);
}
export function publicWeek(now = new Date()) {
  const p = parisClock(now); return p.day===0 && p.minutes<510 ? addDays(p.monday,-7) : p.monday;
}
export function isMonday(week: unknown): week is string {
  return typeof week==='string' && /^\d{4}-\d{2}-\d{2}$/.test(week) && !Number.isNaN(Date.parse(week)) && new Date(week+'T12:00:00Z').getUTCDay()===1;
}
export async function assertJob(db: any, body: any, kind: string) {
  const job = must(await db.from('weekly_workflow_jobs').select('*').eq('id',body.job_id).eq('lease_token',body.lease_token).eq('kind',kind).eq('user_id',body.user_id).eq('week_start',body.week_start).eq('status','running').gt('lease_until',new Date().toISOString()).maybeSingle());
  if (!job) throw new Error('Invalid or expired workflow lease');
  return job;
}

/** A provider-accepted email is never retried. Unknown outcomes require reconciliation. */
export async function deliverWeekly(db: any, kind: string, user: string, week: string, payload: any, validate?: (items:any[])=>Promise<boolean>) {
  const claim = must(await db.rpc('claim_weekly_email',{_kind:kind,_user:user,_week:week,_payload:payload}));
  if (!claim) {
    const table = kind==='importer_notify'?'weekly_importer_notification_logs':'weekly_opportunity_digest_logs';
    const log = must(await db.from(table).select('status,resend_id,payload').eq('user_id',user).eq('week_start',week).maybeSingle());
    return { status: log?.status==='sent'?'sent':log?.status==='sending'?'retry':['needs_review','failed'].includes(log?.status)?'needs_review':'skipped', resend_id:log?.resend_id, reason:'claim_unavailable', items:log?.payload?.items };
  }
  const finish = async(status: string, id: string|null, error: string|null) => {
    const ok = must(await db.rpc('finish_weekly_email',{_kind:kind,_id:claim.id,_token:claim.lease_token,_status:status,_resend_id:id,_error:error}));
    if (!ok) throw new Error('Email result was not persisted');
    return {status:status==='failed'?'retry':status,resend_id:id,reason:error,items:claim.payload?.items};
  };
  if(validate && !await validate(claim.payload?.items??[]))return await finish('needs_review',null,'snapshot_no_longer_valid');
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return await finish('failed',null,'resend_not_configured');
  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(15000),
      headers:{'content-type':'application/json',authorization:'Bearer '+key,'Idempotency-Key':`${kind}-${user}-${week}`},
      body:JSON.stringify(claim.payload.email??claim.payload),
    });
  } catch { return await finish('needs_review',null,'network_outcome_unknown'); }
  const result = await response.json().catch(()=>({}));
  if (response.ok && result.id) return await finish('sent',result.id,null);
  // 409 can indicate an already-running idempotent request; 5xx can hide an accepted email.
  return await finish(response.status>=500 || response.status===409 || response.ok ? 'needs_review':'failed',null,'resend_http_'+response.status);
}
