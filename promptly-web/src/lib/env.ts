/**
 * Frontend environment loader and validator.
 */

export interface FrontendEnv {
  backendBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function resolveBackendBaseUrl(value: string): string {
  // When accessing the dev server from another device on the LAN, it's common for
  // `VITE_BACKEND_BASE_URL` to be set to localhost/127.0.0.1 (which points to the
  // *phone*, not your laptop). In dev only, auto-rewrite to the current host.
  if (!import.meta.env.DEV) {
    return value;
  }

  try {
    const url = new URL(value);
    const backendHost = url.hostname;
    const pageHost = window.location.hostname;

    const backendIsLocal =
      backendHost === 'localhost' || backendHost === '127.0.0.1';
    const pageIsLocal =
      pageHost === 'localhost' || pageHost === '127.0.0.1';

    if (backendIsLocal && !pageIsLocal) {
      const rewritten = `${url.protocol}//${pageHost}:8000`;
      // eslint-disable-next-line no-console
      console.warn('[env] Rewriting backend base URL for LAN dev:', {
        from: value,
        to: rewritten,
      });
      return rewritten;
    }
  } catch {
    // If it's not a valid URL, just return the raw value and let requests fail loudly.
  }

  return value;
}

function requireEnv(name: string): string {
  const value = import.meta.env[name];
  if (!value || typeof value !== 'string') {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env: FrontendEnv = {
  backendBaseUrl: resolveBackendBaseUrl(requireEnv('VITE_BACKEND_BASE_URL')),
  supabaseUrl: requireEnv('VITE_SUPABASE_URL'),
  supabaseAnonKey: requireEnv('VITE_SUPABASE_ANON_KEY'),
};
