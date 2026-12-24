// Daily CRM reminder email — pure flow, no Deno/Supabase import (tested with bun).
// The email job NEVER clears leads.remind_at / remind_note: the "already emailed" marker lives in
// lead_reminder_notifications. Claims precede the email, an accepted email is recorded once, a refused
// email releases its claims (retried on the next run) and an uncertain outcome is never retried blindly.

export type ClaimedReminder = {
  claim_id: string; lead_id: string; user_id: string;
  first_name: string | null; last_name: string | null; company_name: string | null;
  campaign_name: string | null; remind_at: string; remind_note: string | null;
};
export type SendOutcome = 'accepted' | 'refused' | 'uncertain';
export type Deps = {
  /** Atomic server-side claim of due reminders with no marker for their current date + note. */
  claimDue(): Promise<ClaimedReminder[]>;
  emailOf(userId: string): Promise<string | null>;
  send(mail: { to: string; subject: string; html: string; idempotencyKey: string }): Promise<SendOutcome>;
  /** Conditional writes: only rows still holding these claim ids in state "claimed". */
  markSent(claimIds: string[]): Promise<void>;
  markUncertain(claimIds: string[]): Promise<void>;
  release(claimIds: string[]): Promise<void>;
  log?(message: string): void;
};
export type Summary = { claimed: number; sent: number; released: number; uncertain: number };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildReminderEmail(leads: ClaimedReminder[]) {
  const cell = 'padding:8px 12px;border-bottom:1px solid #eee';
  const rows = leads.map((l) => {
    const name = l.company_name || `${l.first_name || ''} ${l.last_name || ''}`.trim() || 'Prospect';
    const note = l.remind_note ? `<br><small style="color:#888">${esc(l.remind_note)}</small>` : '';
    return `<tr>
          <td style="${cell}">${esc(name)}</td>
          <td style="${cell}">${esc(l.campaign_name || '-')}</td>
          <td style="${cell}">${new Date(l.remind_at).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'})}${note}</td>
        </tr>`;
  }).join('');
  const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#1a1a2e">🔔 Rappels de prospection — WineExporters</h2>
        <p>Vous avez <strong>${leads.length} prospect(s)</strong> à relancer.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <thead>
            <tr style="background:#f5f5f5">
              <th style="padding:8px 12px;text-align:left">Prospect</th>
              <th style="padding:8px 12px;text-align:left">Campagne</th>
              <th style="padding:8px 12px;text-align:left">Rappel</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="margin-top:24px">
          <a href="https://wine-exporters.com/pipeline" style="background:#7c3aed;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">
            Voir mes prospects →
          </a>
        </p>
        <p style="color:#888;font-size:12px;margin-top:32px">
          WineExporters · Vous recevez cet email car vous avez des rappels configurés.
        </p>
      </div>
    `;
  return { subject: `🔔 ${leads.length} rappel(s) de prospection en attente`, html };
}

export async function runDailyReminders(deps: Deps): Promise<Summary> {
  const log = deps.log ?? (() => {});
  const claimed = await deps.claimDue();
  const summary: Summary = { claimed: claimed.length, sent: 0, released: 0, uncertain: 0 };

  const byUser = new Map<string, ClaimedReminder[]>();
  for (const r of claimed) {
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
    byUser.get(r.user_id)!.push(r);
  }

  for (const [userId, leads] of byUser) {
    const ids = leads.map((l) => l.claim_id);
    // Nothing has left yet: any failure here safely gives the claims back for the next run.
    let email: string | null = null;
    try { email = await deps.emailOf(userId); } catch (e) { log(`email lookup failed for ${userId}: ${e}`); }
    if (!email) {
      await deps.release(ids).catch((e) => log(`release failed for ${userId}: ${e}`));
      summary.released += ids.length;
      continue;
    }

    const { subject, html } = buildReminderEmail(leads);
    let outcome: SendOutcome;
    try {
      outcome = await deps.send({ to: email, subject, html, idempotencyKey: `crm-reminders-${[...ids].sort()[0]}` });
    } catch (e) {
      log(`send threw for ${userId}: ${e}`);
      outcome = 'uncertain';
    }

    if (outcome === 'accepted') {
      summary.sent += 1;
      // If this write fails the claims stay "claimed": never emailed again automatically.
      await deps.markSent(ids).catch((e) => log(`markSent failed for ${userId}: ${e}`));
    } else if (outcome === 'refused') {
      await deps.release(ids).catch((e) => log(`release failed for ${userId}: ${e}`));
      summary.released += ids.length;
    } else {
      summary.uncertain += ids.length;
      await deps.markUncertain(ids).catch((e) => log(`markUncertain failed for ${userId}: ${e}`));
    }
  }
  return summary;
}
