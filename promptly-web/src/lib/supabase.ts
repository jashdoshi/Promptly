/**
 * Supabase auth client and wrappers.
 */

import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js';
import { env } from './env';
import { log } from './logger';

export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey);

export async function signInWithPassword(email: string, password: string) {
  log.info('auth.login.start');
  const result = await supabase.auth.signInWithPassword({ email, password });
  if (result.error) {
    log.error('auth.login.failure', { code: result.error.code });
  } else {
    log.info('auth.login.success');
  }
  return result;
}

export async function signUp(email: string, password: string) {
  log.info('auth.signup.start');
  const result = await supabase.auth.signUp({ email, password });
  if (result.error) {
    log.error('auth.signup.failure', { code: result.error.code });
  } else {
    log.info('auth.signup.success');
  }
  return result;
}

export async function signInWithGoogle() {
  log.info('auth.google.start');
  const result = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/dashboard`,
    },
  });
  if (result.error) {
    log.error('auth.google.failure', { code: result.error.code });
  }
  return result;
}

export async function signOut() {
  log.info('auth.logout.start');
  const result = await supabase.auth.signOut();
  if (result.error) {
    log.error('auth.logout.failure', { code: result.error.code });
  } else {
    log.info('auth.logout.success');
  }
  return result;
}

export async function getSession() {
  const result = await supabase.auth.getSession();
  if (result.error) {
    log.error('auth.session.error', { code: result.error.code });
  }
  return result;
}

export function onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
  return supabase.auth.onAuthStateChange((event, session) => {
    log.info('auth.state.change', { event, has_session: Boolean(session) });
    callback(event, session);
  });
}
