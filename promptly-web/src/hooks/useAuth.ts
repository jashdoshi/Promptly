/**
 * Hook that restores and tracks Supabase auth session.
 */

import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSession, onAuthStateChange } from '../lib/supabase';
import { log } from '../lib/logger';

export interface UseAuthResult {
  isLoading: boolean;
  session: Session | null;
  isAuthenticated: boolean;
}

export function useAuth(): UseAuthResult {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      const { data, error } = await getSession();
      if (!isMounted) {
        return;
      }
      if (error) {
        log.error('auth.session.restore.failure', { code: error.code });
      } else {
        log.info('auth.session.restore.success', {
          has_session: Boolean(data.session),
        });
      }
      setSession(data.session);
      setIsLoading(false);
    }

    restoreSession();

    const { data: subscription } = onAuthStateChange((event, nextSession) => {
      if (!isMounted) {
        return;
      }
      setSession(nextSession);
      setIsLoading(false);
      if (event === 'SIGNED_OUT') {
        log.info('auth.logout');
      }
    });

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return {
    isLoading,
    session,
    isAuthenticated: Boolean(session),
  };
}
