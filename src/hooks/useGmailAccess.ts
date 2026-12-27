import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { isGmailAccessAllowed } from '@/lib/gmail-mailbox';

/** Gmail is available only after the existing authenticated paid-access RPC confirms it. */
export function useGmailAccess() {
  const { user } = useAuth();
  const [hasPaidAccess, setHasPaidAccess] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setHasPaidAccess(false);
    if (!user?.id) {
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('has_paid_access', { _user_id: user.id });
        if (!active) return;
        setHasPaidAccess(!error && isGmailAccessAllowed(data));
      } catch {
        if (active) setHasPaidAccess(false);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.id]);

  return { hasPaidAccess, loading };
}
