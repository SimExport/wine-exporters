import { useQueryClient } from '@tanstack/react-query';
import { Mail, Search, Users, RefreshCw, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useCredits } from '@/hooks/useCredits';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { monetizationEnabled, type CreditKind } from '@/lib/monetization';
import { useBillingCopy, CreditPacks } from './CreditPacks';

export function WalletSummary({ history = false }: { history?: boolean }) {
 const { user } = useAuth();
 const { i18n } = useTranslation();
 const { credits, refetch } = useCredits();
 const text = useBillingCopy();
 const query = useQueryClient();
 const [params, setParams] = useSearchParams();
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
  let remaining=40;
  let timer: ReturnType<typeof setTimeout>;
  const check=async () => {
   const {data} = await (supabase.from as any)('credit_orders').select('state').eq('id',pendingOrder).eq('user_id',user.id).maybeSingle();
   if (canceled) return;
   if (data?.state === 'paid' || data?.state === 'refunded') {
    await Promise.all([refetch(), query.invalidateQueries({queryKey:['sidebar-credit-balance',user.id]})]);
    if (canceled) return;
    const clean = new URLSearchParams(params);
    clean.delete('credits');
    clean.delete('order');
    setParams(clean,{replace:true});
    if (!canceled && data.state === 'paid') toast.success(text.confirmed);
    return;
   }
   if (--remaining>0) timer=setTimeout(check,remaining>25 ? 2000 : 12000);
  };
  void check();
  return () => {canceled=true;clearTimeout(timer);};
 }, [user,pendingOrder,refetch,text.confirmed,params,setParams,query]);
 if (!monetizationEnabled || !credits) return null;
 const kinds: CreditKind[] = ['campaign','search','export'];
 const fr = i18n.language.startsWith('fr');
 const names = fr ? ['Campagnes email','Recherches sur mesure','Exports & IA'] : ['Email campaigns','Custom searches','Exports & AI'];
 const descriptions = fr ? ['Lancez une campagne auprès des acheteurs de votre choix.', 'Trouvez des importateurs adaptés à vos vins sur un marché ciblé.', 'Consultez les fiches gratuitement, même à zéro. Seuls les exports et les contacts obtenus via l’IA consomment ces crédits.'] : ['Reach buyers with a targeted email campaign.', 'Find importers suited to your wines in a target market.', 'Viewing profiles is always free, even at zero. Only exports and contacts retrieved via AI use these credits.'];
 const refresh = async () => {
  await refetch();
  await query.invalidateQueries({queryKey:['sidebar-credit-balance',user?.id]});
 };
 return <section className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h2 className="text-xl font-bold">{history ? (fr ? 'Recharger mes crédits' : 'Top up credits') : text.title}</h2>
   <button type="button" onClick={refresh} className="flex items-center gap-2 text-sm hover:underline"><RefreshCw size={15}/>{fr ? 'Actualiser les soldes' : 'Refresh balances'}</button>
  </div>
  {pendingOrder && <p role="status" className="rounded-xl bg-white p-3">{text.processing}</p>}
  <div className="grid gap-4 lg:grid-cols-3">{kinds.map((kind,i) => {
   const Icon = [Mail, Search, Users][i];
   const balance = credits[`${kind}_credits` as const];
   return <article key={kind} className="flex min-w-0 flex-col rounded-2xl border border-[#51191f]/10 bg-white p-4 text-[#38171a] shadow-sm xl:p-5">
    <h3 className="flex items-center gap-2 font-bold"><span className="rounded-xl bg-[#f7ede8] p-2"><Icon size={19}/></span>{names[i]}</h3>
    <div className="mt-4 flex items-baseline gap-2"><strong className="text-4xl tracking-tight">{balance}</strong><span className="text-sm">{fr ? (balance>1?'disponibles':'disponible') : 'available'}</span></div>
    <p className="mt-1 text-xs text-muted-foreground">{credits.annual && kind !== 'export' ? text.annualIncluded+' · '+credits.annual[kind] : text.included+' · '+(credits.monthly?.[kind] ?? 0)} / {text.purchased} · {credits.purchased?.[kind] ?? 0}</p>
    {history && <p className="my-4 text-sm leading-5 text-muted-foreground">{descriptions[i]}</p>}
    {!history && <div className="h-3"/>}
    <CreditPacks kind={kind} inline={history} />
   </article>;
  })}</div>
  <div className="space-y-1 text-sm">
  <p className="flex items-start gap-2"><ShieldCheck size={18} className="shrink-0"/>{fr ? 'Paiement sécurisé par Stripe. Crédits ajoutés dès confirmation du paiement.' : 'Secure payment via Stripe. Credits added when payment is confirmed.'}</p>
  <p className="text-sm text-muted-foreground">{text.renewal}: {credits.next_reset_date ? new Date(`${credits.next_reset_date}T12:00:00`).toLocaleDateString(i18n.language) : '—'}</p>
  {credits.annual?.period_end && <p className="text-sm text-muted-foreground">{text.annualRenewal}: {new Date(credits.annual.period_end).toLocaleDateString(i18n.language)}</p>}
  <p className="text-sm text-muted-foreground">{text.terms}</p>
  </div>
  {history && (purchases.length>0 || movements.length>0) && <details className="rounded-xl border bg-white p-4">
  <summary className="cursor-pointer font-semibold">{fr ? 'Historique des crédits' : 'Credit history'}</summary>
  {history && purchases.length > 0 && <div className="space-y-2"><h3 className="font-medium">{text.history}</h3>{purchases.map(p =>
   <p key={p.id} className="text-sm">{p.units} {text.units[p.kind]} · {p.credit_orders ? `${p.credit_orders.amount/100} € ${text.tax} · ` : ''}{p.remaining}/{p.units}{p.refunded_amount>0 ? ` · ${text.refunded}` : ''} · {text.expiry}: {new Date(p.expires_at).toLocaleDateString(i18n.language)}</p>
  )}</div>}
  {history && movements.length>0 && <div className="space-y-2"><h3 className="font-medium">{text.consumed}</h3>{movements.map(m =>
   <p key={m.id} className="text-sm">{new Date(m.created_at).toLocaleDateString(i18n.language)} · {m.monthly_units + (m.annual_units ?? 0) + m.lots.reduce((sum,lot) => sum+lot.units,0)} {text.units[m.kind]}{m.refunded ? ` · ${text.refunded}` : ''}</p>
  )}</div>}
  </details>}
 </section>;
}
