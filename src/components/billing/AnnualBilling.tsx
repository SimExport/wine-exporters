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
 const [founding, setFounding] = useState(false);
 const [busy, setBusy] = useState(false);
 useEffect(() => {
  if (!user || !monetizationEnabled) return;
  supabase.from('billing_eligibility' as never).select('founding').eq('user_id', user.id).maybeSingle().then(({data}) => setFounding((data as {founding?: boolean} | null)?.founding === true));
 }, [user]);
 if (!monetizationEnabled) return null;
 return <div className="rounded-xl border p-4 space-y-3">
  <p className="font-semibold">{founding ? text.founding : text.standard}</p>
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
