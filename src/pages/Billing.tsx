import { AnnualBilling } from '@/components/billing/AnnualBilling';
import { WalletSummary } from '@/components/billing/WalletSummary';
import { useBillingCopy } from '@/components/billing/CreditPacks';
import { monetizationEnabled } from '@/lib/monetization';
import { BrandLoading } from '@/components/BrandLoading';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

import { AlertTriangle, Settings2, Crown, Loader2, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { useCredits } from '@/hooks/useCredits';
import { InvoiceHistory } from '@/components/billing/InvoiceHistory';
import { toast } from 'sonner';

const Billing = () => {
  const { t, i18n } = useTranslation();
  const billingText = useBillingCopy();
  const { user } = useAuth();
  const { hasPaidAccess, loading: subscriptionLoading } = useSubscription();
  const { credits, loading: creditsLoading, campaignCredits, searchCredits, exportCredits, resetDateLabel } = useCredits();
  const [searchParams] = useSearchParams();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [subscriptionData, setSubscriptionData] = useState<{
    subscribed: boolean;
    billing_interval?: string;
    subscription_plan: string | null;
    subscription_end: string | null;
    status: string | null;
    unit_amount: number | null;
    currency: string | null;
    cancel_at_period_end: boolean;
    access_until: string | null;
    unpaid: { amount: number; since: string; url: string | null } | null;
  } | null>(null);

  // Check for success/cancel params
  useEffect(() => {
    if (searchParams.get('credits') === 'true' || searchParams.get('subscription_pending') === 'true') { toast.info(billingText.processing); checkSubscription(); }
    if (searchParams.get('success') === 'true') {
      toast.success(t('billing.successToast'));
      checkSubscription();
    } else if (searchParams.get('canceled') === 'true') {
      toast.info(t('billing.canceledToast'));
    }
  }, [searchParams]);

  // Check subscription on mount
  useEffect(() => {
    if (user) {
      checkSubscription();
    }
  }, [user]);

  const checkSubscription = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data, error } = await supabase.functions.invoke('check-subscription', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) {
        console.error('Error checking subscription:', error);
        return;
      }

      setSubscriptionData(data);
    } catch (error) {
      console.error('Error checking subscription:', error);
    }
  };

  const handleCheckout = async () => {
    setCheckoutLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error(t('billing.loginRequired'));
        return;
      }

      const { data, error } = await supabase.functions.invoke('create-checkout', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) {
        console.error('Checkout error:', error);
        toast.error(t((error as any)?.context?.status === 409 ? 'billing.alreadySubscribed' : 'billing.checkoutError'));
        return;
      }

      if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error(t('billing.checkoutError'));
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleManageSubscription = async () => {
    setPortalLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error(t('billing.loginRequiredShort'));
        return;
      }

      const { data, error } = await supabase.functions.invoke('create-portal-session', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) {
        console.error('Portal error:', error);
        const status = (error as any)?.context?.status;
        if (status === 404) {
          toast.error(t('billing.portalNoCustomer'));
        } else {
          toast.error(t('billing.portalError'));
        }
        return;
      }

      if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (error) {
      console.error('Portal error:', error);
      toast.error(t('billing.portalError'));
    } finally {
      setPortalLoading(false);
    }
  };

  const isSubscribed = subscriptionData?.subscribed || hasPaidAccess;
  const locale = i18n.language?.startsWith('en') ? 'en-GB' : 'fr-FR';
  const formatAmount = (cents: number, currency: string | null) => new Intl.NumberFormat(locale, {
    style: 'currency', currency: (currency ?? 'eur').toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
  const formatDay = (value: string) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  // access_until is the first day without access: show the last included day.
  const lastAccessDay = (value: string) => {
    const d = new Date(`${value}T12:00:00`);
    d.setDate(d.getDate() - 1);
    return formatDay(d.toISOString());
  };
  const hasStripe = Boolean(subscriptionData?.status);
  const isPaused = subscriptionData?.status === 'paused';
  const unpaid = subscriptionData?.unpaid ?? null;
  const badgeStatus = unpaid ? 'past_due' : isPaused ? 'paused' : 'active';
  const renewalText = !subscriptionData ? ''
    : !hasStripe ? t('billing.subscription.direct')
    : isPaused ? (subscriptionData.access_until
      ? t('billing.subscription.pausedUntil', { date: lastAccessDay(subscriptionData.access_until) })
      : t('billing.subscription.paused'))
    : !subscriptionData.subscription_end ? t('billing.subscription.renewal')
    : t(subscriptionData.cancel_at_period_end ? 'billing.subscription.endsOn' : 'billing.subscription.renewsOn',
      { date: formatDay(subscriptionData.subscription_end) });

  const getStatusBadge = (status: 'active' | 'inactive' | 'past_due' | 'paused') => {
    switch (status) {
      case 'active':
        return <Badge className="bg-[#EEF9C8] text-[#3E5406] border-transparent hover:bg-[#EEF9C8]">{t('billing.status.active')}</Badge>;
      case 'past_due':
        return <Badge className="bg-[#FBE3D4] text-[#9A2A08] border-transparent hover:bg-[#FBE3D4]">{t('billing.status.pastDue')}</Badge>;
      case 'paused':
        return <Badge variant="outline">{t('billing.status.paused')}</Badge>;
      default:
        return <Badge variant="outline">{t('billing.status.inactive')}</Badge>;
    }
  };

  if (subscriptionLoading || (creditsLoading && !credits)) {
    return (
      <BrandLoading compact />
    );
  }

  return (
    <div className="we-page-shell space-y-6">
      {/* En-tête de page */}
      <div>
        <h1 className="we-page-title text-foreground">{locale === 'fr-FR' ? 'Crédits & abonnement' : 'Credits & subscription'}</h1>
        <p className="text-muted-foreground mt-2">
          {locale === 'fr-FR' ? 'Choisissez une quantité, puis confirmez votre achat sur Stripe.' : 'Select a quantity and confirm your purchase on Stripe.'}
        </p>
      </div>



      <WalletSummary history />
      {subscriptionData?.billing_interval !== 'year' && <AnnualBilling subscribed={Boolean(isSubscribed)} />}
      {unpaid && (
        <Card className="border-orange-300 bg-orange-50">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <AlertTriangle className="h-6 w-6 text-orange-700 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold text-orange-900">{t('billing.unpaid.title')}</p>
              <p className="text-sm text-orange-900">
                {t('billing.unpaid.text', { date: formatDay(unpaid.since), amount: formatAmount(unpaid.amount, subscriptionData?.currency ?? null) })}
              </p>
            </div>
            {unpaid.url && (
              <Button asChild><a href={unpaid.url} target="_blank" rel="noopener noreferrer">{t('billing.unpaid.pay')}</a></Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Plan Selection for non-subscribers */}
      {!isSubscribed && (
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Crown className="h-6 w-6 text-primary" />
              <CardTitle className="text-xl">{t('billing.premium.title')}</CardTitle>
            </div>
            <CardDescription>
              {t('billing.premium.description')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="we-stat-number text-foreground">
                {t('billing.premium.price')} <span className="text-base font-normal text-muted-foreground">{subscriptionData?.billing_interval === 'year' ? billingText.annual : t('billing.premium.priceUnit')}</span>
              </p>
            </div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>{t('billing.premium.feature1')}</li>
              <li>{t('billing.premium.feature2')}</li>
              <li>{t('billing.premium.feature3')}</li>
              <li>{t('billing.premium.feature4')}</li>
            </ul>
            <Button
              onClick={handleCheckout} 
              disabled={checkoutLoading}
              className="w-full"
              size="lg"
            >
              {checkoutLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('billing.loading')}
                </>
              ) : (
                <>
                  <Crown className="h-4 w-4 mr-2" />
                  {t('billing.premium.subscribe')}
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Section Principale - Abonnement & Utilisation */}
      {isSubscribed && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Carte Mon Abonnement */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{t('billing.subscription.title')}</CardTitle>
                {getStatusBadge(badgeStatus)}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-2xl font-bold text-foreground">{t('billing.subscription.planName')}</p>
                {subscriptionData?.unit_amount != null && [14900, 19900, 50000, 199000].includes(subscriptionData.unit_amount) && (
                  <p className="we-stat-number mt-1 text-primary">
                    {formatAmount(subscriptionData.unit_amount, subscriptionData.currency)} <span className="text-base font-normal text-muted-foreground">{subscriptionData.billing_interval === "year" ? billingText.annual : t('billing.premium.priceUnit')}</span>
                  </p>
                )}
              </div>
              
              <div className="flex items-center text-sm text-muted-foreground">
                <RefreshCw className="h-4 w-4 mr-2" />
                <span>{renewalText}</span>
              </div>

              {hasStripe && (
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={handleManageSubscription}
                    disabled={portalLoading}
                  >
                    {portalLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {t('billing.loading')}
                      </>
                    ) : (
                      <>
                        <Settings2 className="h-4 w-4 mr-2" />
                        {t('billing.subscription.manage')}
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    {t('billing.subscription.manageHelp')}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* The wallet replaces legacy profile counters when monetization is enabled. */}
          {!monetizationEnabled && <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t('billing.usage.title')}</CardTitle>
              <CardDescription>{t('billing.usage.subtitle')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {([
                ['campaigns', campaignCredits, 1],
                ['sourcing', searchCredits, 1],
                ['exports', exportCredits, 500],
              ] as const).map(([key, value, quota]) => (
                <div key={key} className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{t(`billing.usage.${key}Label`)}</span>
                    <span className="text-muted-foreground">{value}/{Math.max(quota, value)}</span>
                  </div>
                  <Progress value={(value / Math.max(quota, value)) * 100} className="h-2" />
                  <p className="text-sm text-muted-foreground">
                    {t(`billing.usage.${key}${value > 0 ? 'Available' : 'Used'}`, { count: value })}
                  </p>
                </div>
              ))}

              <div className="bg-muted/50 rounded-lg p-3">
                <p className="text-xs text-muted-foreground">
                  {isPaused ? t('billing.usage.pausedInfo') : t('billing.usage.renewOn', { date: resetDateLabel })}
                </p>
              </div>
            </CardContent>
          </Card>}
        </div>
      )}

      {hasStripe && <InvoiceHistory />}
    </div>
  );
};

export default Billing;
