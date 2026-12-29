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
export function CreditPacks({ kind }: { kind: CreditKind }) {
 const text = useBillingCopy();
 const [busy, setBusy] = useState(false);
 if (!monetizationEnabled) return null;
 const checkout = async (sku: string) => {
  setBusy(true);
  try {
   const { data, error } = await supabase.functions.invoke('monetization-checkout', { body: { sku } });
   if (error || !data?.url) throw Error();
   window.location.assign(data.url);
  } catch { toast.error(text.error); } finally { setBusy(false); }
 };
 return <Dialog><DialogTrigger asChild><Button variant="outline">{text.add[kind]}</Button></DialogTrigger>
  <DialogContent><DialogHeader><DialogTitle>{text.add[kind]}</DialogTitle></DialogHeader>
   <p className="text-sm text-muted-foreground">{text.terms}</p>
   <div className="grid gap-3">{Object.entries(PACKS).filter(([,p]) => p.kind === kind).map(([sku,p]) =>
    <Button key={sku} variant="outline" disabled={busy || (kind === 'export' && !sharedImporterCredits)} onClick={() => checkout(sku)}>
     {p.units} {p.units === 1 ? text.one[kind] : text.units[kind]} — {p.amount/100} € {text.tax} {kind === 'export' && !sharedImporterCredits ? `· ${text.phaseTwo}` : ''}
    </Button>)}</div>
  </DialogContent></Dialog>;
}
