-- The nightly job only refills accounts that Stripe does not bill; Stripe accounts are refilled per invoice.
SELECT cron.alter_job(jobid, command := 'SELECT public.billing_daily();') FROM cron.job WHERE jobname = 'reset-monthly-credits';
-- Daily Stripe reconciliation and unpaid invoice follow-up (reminders gated by app_settings.billing_dunning_enabled).
SELECT cron.schedule('billing-lifecycle-daily', '30 7 * * *', $c$
select net.http_post(
  url := 'https://dmgafmigqfycyaopdviw.supabase.co/functions/v1/billing-lifecycle',
  headers := jsonb_build_object('Content-Type','application/json','x-campaign-results-secret',
    (select decrypted_secret from vault.decrypted_secrets where name = 'campaign_results_internal' limit 1)),
  body := '{}'::jsonb, timeout_milliseconds := 140000)
$c$);
