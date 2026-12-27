// Edge Function: send-daily-reminders (cron daily-reminders-8h).
// Emails each producer their due CRM reminders once. Reminder date and note stay on the lead until the
// producer deletes or reschedules them; the "already emailed" marker is lead_reminder_notifications.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { runDailyReminders, type ClaimedReminder, type SendOutcome } from './core.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  const supabaseAdmin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  // Checked before any claim so a missing key never strands reminders.
  if (!resendApiKey) return json(500, { error: 'RESEND_API_KEY not configured' })

  const table = () => supabaseAdmin.from('lead_reminder_notifications')
  const must = async (q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q
    if (error) throw new Error(error.message)
  }

  try {
    const summary = await runDailyReminders({
      log: (m) => console.error(m),
      claimDue: async () => {
        const { data, error } = await supabaseAdmin.rpc('claim_due_lead_reminders')
        if (error) throw new Error(error.message)
        return (data ?? []).map((r: Record<string, string | null>): ClaimedReminder => ({
          claim_id: r.out_claim_id!, lead_id: r.out_lead_id!, user_id: r.out_user_id!,
          first_name: r.out_first_name, last_name: r.out_last_name, company_name: r.out_company_name,
          campaign_name: r.out_campaign_name, remind_at: r.out_remind_at!, remind_note: r.out_remind_note,
        }))
      },
      emailOf: async (userId) => {
        const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId)
        if (error) throw new Error(error.message)
        return data?.user?.email ?? null
      },
      send: async ({ to, subject, html, idempotencyKey }): Promise<SendOutcome> => {
        // A thrown fetch (network, timeout) is reported as uncertain by the core flow.
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({ from: 'WineExporters <rappels@exportvins.fr>', to: [to], subject, html }),
          signal: AbortSignal.timeout(20_000),
        })
        if (res.ok) { await res.text(); return 'accepted' }
        console.error(`Resend error [${res.status}]: ${await res.text()}`)
        // 4xx = Resend refused the email (nothing sent). 5xx = unknown outcome.
        return res.status >= 400 && res.status < 500 ? 'refused' : 'uncertain'
      },
      markSent: (ids) => must(table().update({ state: 'sent', notified_at: new Date().toISOString() })
        .in('claim_id', ids).eq('state', 'claimed')),
      markUncertain: (ids) => must(table().update({ state: 'uncertain' }).in('claim_id', ids).eq('state', 'claimed')),
      release: (ids) => must(table().delete().in('claim_id', ids).eq('state', 'claimed')),
    })
    if (summary.released || summary.uncertain) {
      console.error("CRM reminders incomplete",JSON.stringify(summary))
      return json(502, summary)
    }
    return json(200, summary)
  } catch (e) {
    console.error('send-daily-reminders failed:', e)
    return json(500, { error: e instanceof Error ? e.message : 'unknown_error' })
  }
})
