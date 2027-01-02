import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { monetizationEnabled } from '@/lib/monetization';
import { useBillingCopy } from './CreditPacks';
export function AnnualBilling({ subscribed }: { subscribed: boolean }) {
 const { user } = useAuth();
 const text = useBillingCopy();
 const [standardAccount, setStandardAccount] = useState<string | null>(null);
 const [busy, setBusy] = useState(false);
 useEffect(() => {
  if (!user || !monetizationEnabled) return;
  let active = true;
  supabase.from('billing_eligibility' as never).select('user_id').eq('user_id', user.id).maybeSingle().then(({data,error}) => {
   if (active) setStandardAccount(!error && !data ? user.id : null);
  });
  return () => { active = false; };
 }, [user]);
 if (!monetizationEnabled) return null;
 return <div className="rounded-2xl bg-[#51191f] p-6 text-white flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
  <div className="space-y-2"><p className="text-xl font-bold">{user && standardAccount === user.id ? text.standard : text.annual}</p>
  <p className="text-sm text-white/85">{text.annualTerms}</p>
  {subscribed && <p className="text-sm text-white/85">{text.changeTerms}</p>}
  </div><Button className="shrink-0" disabled={busy} onClick={async () => {
   setBusy(true);
   try {
    const { data, error } = await supabase.functions.invoke('monetization-checkout', { body: { sku: 'annual' } });
    if (error || !data?.url || !['https://checkout.stripe.com','https://billing.stripe.com'].includes(new URL(data.url).origin)) throw Error();
    window.location.assign(data.url);
   } catch { toast.error(text.error); } finally { setBusy(false); }
  }}>{subscribed ? text.changeAnnual : text.chooseAnnual}</Button>
 </div>;
}
