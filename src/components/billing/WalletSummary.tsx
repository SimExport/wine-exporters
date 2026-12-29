import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useCredits } from '@/hooks/useCredits';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { monetizationEnabled, type CreditKind } from '@/lib/monetization';
import { useBillingCopy, CreditPacks } from './CreditPacks';
import { Button } from '@/components/ui/button';
export function WalletSummary({ history = false }: { history?: boolean }) {
 const { user } = useAuth();
 const { i18n } = useTranslation();
 const { credits, refetch } = useCredits();
 const text = useBillingCopy();
 const [params] = useSearchParams();
 const pendingOrder = params.get('order');
 const [movements, setMovements] = useState<Array<{id:string; kind: CreditKind; monthly_units:number; annual_units:number; lots:Array<{units:number}>; refunded:boolean; created_at:string}>>([]);
 const [purchases, setPurchases] = useState<Array<{id:string; kind: CreditKind; units:number; remaining:number; expires_at:string; refunded_amount:number; credit_orders?: {amount:number}}>>([]);
 useEffect(() => {
  if (!user || !monetizationEnabled || !history) return;
  (supabase.from as any)('credit_purchases').select('id,kind,units,remaining,expires_at,refunded_amount,credit_orders(amount)').eq('user_id',user.id).order('created_at',{ascending:false})
   .then(({data}: {data: typeof purchases}) => setPurchases(data ?? []));
  (supabase.from as any)('credit_movements').select('id,kind,monthly_units,annual_units,lots,refunded,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100)
   .then(({data}: {data: typeof movements}) => setMovements(data ?? []));
 }, [user, history, credits]);
 useEffect(() => {
  if (!monetizationEnabled || !user || !pendingOrder) return;
  let canceled=false;
  let remaining=15;
  let timer: ReturnType<typeof setTimeout>;
  const check=async () => {
   const {data} = await (supabase.from as any)('credit_orders').select('state').eq('id',pendingOrder).eq('user_id',user.id).maybeSingle();
   if (canceled) return;
   if (data?.state === 'paid' || data?.state === 'refunded') {
    await refetch();
    if (!canceled && data.state === 'paid') toast.success(text.confirmed);
    return;
   }
   if (--remaining>0) timer=setTimeout(check,2000);
  };
  void check();
  return () => {canceled=true;clearTimeout(timer);};
 }, [user,pendingOrder,refetch,text.confirmed]);
 if (!monetizationEnabled || !credits) return null;
 const kinds: CreditKind[] = ['campaign','search','export'];
 return <section className="space-y-4 rounded-xl border p-4">
  <h2 className="font-semibold">{text.title}</h2>
  <div className="grid gap-4 md:grid-cols-3">{kinds.map(kind => <div key={kind} className="space-y-2">
   <h3 className="font-medium capitalize">{text.units[kind]}</h3>
   <p>{credits.annual && kind !== 'export' ? `${text.annualIncluded}: ${credits.annual[kind]}` : `${text.included}: ${credits.monthly?.[kind] ?? 0}`}</p>
   <p>{text.purchased}: {credits.purchased?.[kind] ?? 0}</p>
   {kind === 'export' && <p className="text-sm text-muted-foreground">{text.importerUsage}</p>}
   <CreditPacks kind={kind} />
  </div>)}</div>
  <p className="text-sm text-muted-foreground">{text.renewal}: {credits.next_reset_date ? new Date(`${credits.next_reset_date}T12:00:00`).toLocaleDateString(i18n.language) : '—'}</p>
  {credits.annual?.period_end && <p className="text-sm text-muted-foreground">{text.annualRenewal}: {new Date(credits.annual.period_end).toLocaleDateString(i18n.language)}</p>}
  <p className="text-sm text-muted-foreground">{text.terms}</p>
  <Button variant="outline" onClick={refetch}>↻ {text.title}</Button>
  {history && purchases.length > 0 && <div className="space-y-2"><h3 className="font-medium">{text.history}</h3>{purchases.map(p =>
   <p key={p.id} className="text-sm">{p.units} {text.units[p.kind]} · {p.credit_orders ? `${p.credit_orders.amount/100} € ${text.tax} · ` : ''}{p.remaining}/{p.units}{p.refunded_amount>0 ? ` · ${text.refunded}` : ''} · {text.expiry}: {new Date(p.expires_at).toLocaleDateString(i18n.language)}</p>
  )}</div>}
  {history && movements.length>0 && <div className="space-y-2"><h3 className="font-medium">{text.consumed}</h3>{movements.map(m =>
   <p key={m.id} className="text-sm">{new Date(m.created_at).toLocaleDateString(i18n.language)} · {m.monthly_units + (m.annual_units ?? 0) + m.lots.reduce((sum,lot) => sum+lot.units,0)} {text.units[m.kind]}{m.refunded ? ` · ${text.refunded}` : ''}</p>
  )}</div>}
 </section>;
}
