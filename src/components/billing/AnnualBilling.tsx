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
 return <div className="rounded-xl border p-4 space-y-3">
  <p className="font-semibold">{user && standardAccount === user.id ? text.standard : text.annual}</p>
  <p className="text-sm text-muted-foreground">{text.annualTerms}</p>
  {subscribed && <p className="text-sm text-muted-foreground">{text.changeTerms}</p>}
  <Button disabled={busy} onClick={async () => {
   setBusy(true);
   try {
    const { data, error } = await supabase.functions.invoke('monetization-checkout', { body: { sku: 'annual' } });
    if (error || !data?.url) throw Error();
    window.location.assign(data.url);
   } catch { toast.error(text.error); } finally { setBusy(false); }
  }}>{subscribed ? text.changeAnnual : text.chooseAnnual}</Button>
 </div>;
}
