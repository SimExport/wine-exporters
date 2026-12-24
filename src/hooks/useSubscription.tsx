import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { supabase } from '@/integrations/supabase/client';

export type SubscriptionTier = 'free' | 'paid';

export const useSubscription = () => {
  const { user } = useAuth();
  const { isAdmin, role, loading: roleLoading } = useRole();
  const [subscriptionPlan, setSubscriptionPlan] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSubscription = useCallback(async () => {
    if (!user) {
      setSubscriptionPlan(null);
      setLoading(false);
      return;
    }

    try {
      // Resync depuis Stripe pour rattraper d'éventuels webhooks manqués
      try {
        await supabase.functions.invoke('check-subscription');
      } catch (syncErr) {
        console.warn('check-subscription sync failed (non-blocking):', syncErr);
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('subscription_plan')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) {
        console.error('Error fetching subscription:', error);
        setSubscriptionPlan('none');
      } else {
        setSubscriptionPlan(data?.subscription_plan || 'none');
      }
    } catch (error) {
      console.error('Error fetching subscription:', error);
      setSubscriptionPlan('none');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  // Determine subscription tier
  const tier: SubscriptionTier = 
    subscriptionPlan && subscriptionPlan !== 'none' ? 'paid' : 'free';

  // Check if user has paid access (paid subscription OR admin OR invited user with 'paid' role)
  const hasPaidAccess = isAdmin || role === 'paid' || tier === 'paid';

  // Check if user is free tier (not admin, no paid role, no subscription)
  const isFreeUser = !isAdmin && role !== 'paid' && tier === 'free';

  return {
    subscriptionPlan,
    tier,
    hasPaidAccess,
    isFreeUser,
    isAdmin,
    refetch: fetchSubscription,
    loading: loading || roleLoading,
  };
};
