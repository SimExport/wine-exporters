import { ArrowRight, Loader2 } from "lucide-react";
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { billingCopy, monetizationEnabled, sharedImporterCredits, PACKS, type CreditKind } from '@/lib/monetization';
export function useBillingCopy() {
 const { i18n } = useTranslation();
 return billingCopy[i18n.language.startsWith('fr') ? 'fr' : 'en'];
}
export function CreditPacks({ kind, inline = false }: { kind: CreditKind; inline?: boolean }) {
 const text = useBillingCopy();
 const [busy, setBusy] = useState(false);
 const [choice, select] = useState(0);
 const fr = text === billingCopy.fr;
 const options = Object.entries(PACKS).filter(([,p]) => p.kind === kind);
 const [sku, pack] = options[choice];
 if (!monetizationEnabled) return null;
 const checkout = async (sku: string) => {
  setBusy(true);
  try {
   const { data, error } = await supabase.functions.invoke('monetization-checkout', { body: { sku } });
   if (error?.context?.status === 403) {
    toast.error(fr ? 'Un abonnement WineExporters actif sur Stripe est nécessaire pour acheter une recharge.' : 'An active WineExporters subscription on Stripe is required to top up.');
    return;
   }
   if (error || !data?.url || new URL(data.url).origin !== 'https://checkout.stripe.com') throw Error();
   window.location.assign(data.url);
  } catch { toast.error(text.error); } finally { setBusy(false); }
 };
 if (inline) return <div className="mt-auto border-t pt-4">
  <fieldset disabled={busy}>
   <legend className="mb-2 text-sm font-medium">{fr ? 'Quantité à ajouter' : 'Quantity to add'}</legend>
   <div className="flex gap-1.5">{options.map(([id,item],i) =>
    <button type="button" key={id} aria-pressed={i===choice} onClick={()=>select(i)}
     className={'min-w-0 flex-1 rounded-xl border py-2 text-center transition-colors ' + (i===choice ? 'border-[#51191f] bg-[#51191f] text-white' : 'border-stone-200 bg-white text-[#51191f] hover:border-[#51191f]')}>
     <span className="block font-bold">+{item.units}</span>
     <span className="block text-xs">{item.amount/100} €</span>
    </button>)}</div>
  </fieldset>
  <Button className="mt-4 w-full gap-2" disabled={busy || (kind==='export' && !sharedImporterCredits)} onClick={()=>checkout(sku)}>
   {busy ? <Loader2 className="h-4 w-4 animate-spin"/> : <>{fr ? 'Ajouter' : 'Add'} {pack.units} · {pack.amount/100} € {text.tax}<ArrowRight className="h-4 w-4"/></>}
  </Button>
 </div>;
 return <Dialog><DialogTrigger asChild><Button variant="outline">{text.add[kind]}</Button></DialogTrigger>
  <DialogContent><DialogHeader><DialogTitle>{text.add[kind]}</DialogTitle></DialogHeader>
   <p className="text-sm text-muted-foreground">{text.terms}</p>
   <div className="grid gap-3">{Object.entries(PACKS).filter(([,p]) => p.kind === kind).map(([sku,p]) =>
    <Button key={sku} variant="outline" disabled={busy || (kind === 'export' && !sharedImporterCredits)} onClick={() => checkout(sku)}>
     {p.units} {p.units === 1 ? text.one[kind] : text.units[kind]} — {p.amount/100} € {text.tax} {kind === 'export' && !sharedImporterCredits ? `· ${text.phaseTwo}` : ''}
    </Button>)}</div>
  </DialogContent></Dialog>;
}
