/**
 * Auth context helpers built on Supabase session state.
 */

import { createContext, useContext } from 'react';
import type { Session } from '@supabase/supabase-js';

export interface AuthContextValue {
  isLoading: boolean;
  session: Session | null;
  isAuthenticated: boolean;
}

export const AuthContext = createContext<AuthContextValue>({
  isLoading: true,
  session: null,
  isAuthenticated: false,
});

export function useAuthContext(): AuthContextValue {
  return useContext(AuthContext);
}
