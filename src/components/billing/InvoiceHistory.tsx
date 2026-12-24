import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Download, ExternalLink, Loader2, Receipt } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Invoice {
  id: string;
  number: string | null;
  created: number;
  period_start: number;
  period_end: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  status: string | null;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  description: string | null;
}

/** Stripe invoices of the linked customer, resolved server-side by `list-invoices`. */
export const InvoiceHistory = () => {
  const { t, i18n } = useTranslation();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.functions.invoke('list-invoices').then(({ data, error }) => {
      if (!active) return;
      if (error) setFailed(true);
      else setInvoices((data?.invoices ?? []) as Invoice[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const locale = i18n.language?.startsWith('en') ? 'en-GB' : 'fr-FR';
  const fmtDate = (d: number) =>
    new Date(d * 1000).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  const fmtAmount = (cents: number, currency: string) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              {t('billingSummary.invoices.title')}
            </CardTitle>
            <CardDescription>{t('billingSummary.invoices.subtitle')}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : invoices.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-6">
            {t(failed ? 'billing.invoicesError' : 'billingSummary.invoices.empty')}
          </div>
        ) : (
          <div className="divide-y">
            {invoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between py-3 gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-foreground truncate">
                      {inv.number ?? inv.id}
                    </p>
                    {inv.status === 'paid' ? (
                      <Badge className="bg-green-100 text-green-800 border-green-200 hover:bg-green-100 text-xs">
                        {t('billingSummary.invoices.paid')}
                      </Badge>
                    ) : inv.status === 'open' ? (
                      <Badge className="bg-orange-100 text-orange-800 border-orange-200 hover:bg-orange-100 text-xs">
                        {t('billingSummary.invoices.open')}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">{inv.status}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {fmtDate(inv.created)} · {t('billingSummary.invoices.period', {
                      start: fmtDate(inv.period_start),
                      end: fmtDate(inv.period_end),
                    })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-foreground">
                    {fmtAmount(inv.status === 'open' ? inv.amount_due : inv.amount_paid, inv.currency)}
                  </p>
                  <div className="flex items-center justify-end gap-2 mt-1">
                    {inv.invoice_pdf && (
                      <a
                        href={inv.invoice_pdf}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary hover:underline inline-flex items-center"
                      >
                        <Download className="h-3 w-3 mr-1" />PDF
                      </a>
                    )}
                    {inv.hosted_invoice_url && (
                      <a
                        href={inv.hosted_invoice_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center"
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />{t('billingSummary.invoices.view')}
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
