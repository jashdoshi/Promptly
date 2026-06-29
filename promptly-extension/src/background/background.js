/**
 * Background service worker for Promptly extension.
 *
 * Owns Supabase session lifecycle, silent refresh, and authenticated backend
 * requests for all extension surfaces.
 */

const BACKEND_BASE_URL = 'https://promptly-backend-464349769376.asia-south1.run.app';
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const QUESTIONNAIRE_TIMEOUT_MS = 45_000;
const OPTIMIZE_TIMEOUT_MS = 120_000;
const SUPABASE_PROJECT_REF = 'ppqwsthlwmsmwmysixyv';
const SUPABASE_BASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwcXdzdGhsd21zbXdteXNpeHl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg0ODI0NzIsImV4cCI6MjA4NDA1ODQ3Mn0.nNIafo2xNAvFSrC6ZreaA7p10aQ2PsJtqM5I6km_gew';
const SUPABASE_PASSWORD_TOKEN_URL = `${SUPABASE_BASE_URL}/auth/v1/token?grant_type=password`;
const SUPABASE_REFRESH_TOKEN_URL = `${SUPABASE_BASE_URL}/auth/v1/token?grant_type=refresh_token`;
const SUPABASE_PKCE_TOKEN_URL = `${SUPABASE_BASE_URL}/auth/v1/token?grant_type=pkce`;
const SUPABASE_LOGOUT_URL = `${SUPABASE_BASE_URL}/auth/v1/logout`;
const OAUTH_REDIRECT_ALIASES = ['supabase-callback', 'provider_cb'];
const STORAGE_KEYS = {
  SESSION: 'promptly_auth_session',
};
const SESSION_EXPIRY_SKEW_SECONDS = 60;
const SESSION_REFRESH_WINDOW_SECONDS = 5 * 60;

const PATH_PATTERNS = [
  /^\/sessions$/,
  /^\/sessions\/[A-Za-z0-9_-]+$/,
  /^\/sessions\/[A-Za-z0-9_-]+\/result$/,
  /^\/engine\/[A-Za-z0-9_-]+\/questionnaire$/,
  /^\/engine\/[A-Za-z0-9_-]+\/answers$/,
  /^\/engine\/[A-Za-z0-9_-]+\/optimize$/,
  /^\/engine\/[A-Za-z0-9_-]+\/rating$/,
];

const authState = {
  initialized: false,
  initPromise: null,
  session: null,
  refreshPromise: null,
};

function normalizePath(path) {
  if (typeof path !== 'string') {
    return null;
  }

  return path.startsWith('/') ? path : `/${path}`;
}

function getPathname(path) {
  if (typeof path !== 'string') {
    return '';
  }

  return path.split('?')[0];
}

function isAllowedPath(path) {
  const pathname = getPathname(path);
  return PATH_PATTERNS.some((pattern) => pattern.test(pathname));
}

function buildUrl(path) {
  return `${BACKEND_BASE_URL.replace(/\/$/, '')}${path}`;
}

function getTimeoutMsForPath(path) {
  const pathname = getPathname(path);
  if (/^\/engine\/[A-Za-z0-9_-]+\/optimize$/.test(pathname)) {
    return OPTIMIZE_TIMEOUT_MS;
  }

  if (/^\/engine\/[A-Za-z0-9_-]+\/questionnaire$/.test(pathname)) {
    return QUESTIONNAIRE_TIMEOUT_MS;
  }

  return DEFAULT_REQUEST_TIMEOUT_MS;
}

function toBase64Url(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createPkcePair() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const codeVerifier = toBase64Url(verifierBytes);
  const encodedVerifier = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest('SHA-256', encodedVerifier);
  const codeChallenge = toBase64Url(digest);
  return { codeVerifier, codeChallenge };
}

function storageGet(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keyList, (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      resolve(result || {});
    });
  });
}

function storageSet(values) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(values, () => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      resolve();
    });
  });
}

function storageRemove(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(keyList, () => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      resolve();
    });
  });
}

async function parseResponsePayload(response) {
  const raw = await response.text();
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function firstNonEmptyString(values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

function buildError(code, message, status) {
  return {
    code,
    message,
    status,
  };
}

function extractSupabaseError(payload, fallbackMessage, fallbackStatus = 400) {
  const code = firstNonEmptyString([payload?.error_code, payload?.code, payload?.error]) || 'AUTH_FAILED';
  const message =
    firstNonEmptyString([payload?.msg, payload?.error_description, payload?.message, payload?.error]) || fallbackMessage;

  return buildError(code, message, fallbackStatus);
}

function extractBackendError(payload, responseStatus, statusText = '') {
  const nestedError =
    payload && typeof payload === 'object' && payload.error && typeof payload.error === 'object' ? payload.error : null;
  const code =
    firstNonEmptyString([nestedError?.code, payload?.code]) ||
    (responseStatus === 401 ? 'UNAUTHORIZED' : 'BACKEND_REQUEST_FAILED');

  let message =
    firstNonEmptyString([
      nestedError?.message,
      nestedError?.detail,
      payload?.message,
      payload?.detail,
      payload?.error_description,
      payload?.msg,
    ]) ||
    (responseStatus >= 500
      ? `Promptly backend returned ${responseStatus}${statusText ? ` ${statusText}` : ''}.`
      : 'Backend request failed.');

  if (responseStatus === 502 && !/engine/i.test(message)) {
    message = `${message} Promptly engine may be temporarily unavailable.`;
  }

  return buildError(code, message, responseStatus);
}

function parseAccessTokenFromRedirect(redirectUrl) {
  if (!redirectUrl) {
    return null;
  }

  try {
    const parsed = new URL(redirectUrl);
    const fragment = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
    const fragmentParams = new URLSearchParams(fragment);
    const queryParams = parsed.searchParams;
    const token = fragmentParams.get('access_token') || queryParams.get('access_token');
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

function parseAuthCodeFromRedirect(redirectUrl) {
  if (!redirectUrl) {
    return null;
  }

  try {
    const parsed = new URL(redirectUrl);
    const code = parsed.searchParams.get('code');
    return code && code.trim() ? code.trim() : null;
  } catch {
    return null;
  }
}

function parseSessionFromRedirect(redirectUrl) {
  if (!redirectUrl) {
    return null;
  }

  try {
    const parsed = new URL(redirectUrl);
    const fragment = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
    const params = new URLSearchParams(fragment);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const tokenType = params.get('token_type') || 'bearer';
    const expiresAtRaw = params.get('expires_at');
    const expiresInRaw = params.get('expires_in');

    if (!accessToken || !refreshToken) {
      return null;
    }

    let expiresAt = Number(expiresAtRaw || '');
    if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
      const expiresIn = Number(expiresInRaw || '');
      if (Number.isFinite(expiresIn) && expiresIn > 0) {
        expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
      }
    }

    return normalizeSessionPayload({
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: tokenType,
      expires_at: expiresAt,
    });
  } catch {
    return null;
  }
}

function isExpectedExtensionRedirect(finalRedirect, expectedRedirectPrefixes) {
  if (typeof finalRedirect !== 'string' || !Array.isArray(expectedRedirectPrefixes)) {
    return false;
  }

  if (!finalRedirect.startsWith('https://')) {
    return false;
  }

  try {
    const finalUrl = new URL(finalRedirect);
    const isChromiumAppHost = finalUrl.hostname.endsWith('.chromiumapp.org');
    if (!isChromiumAppHost) {
      return false;
    }

    return expectedRedirectPrefixes.some((expectedRedirectPrefix) => {
      try {
        const expectedUrl = new URL(expectedRedirectPrefix);
        return finalUrl.origin === expectedUrl.origin && finalUrl.pathname === expectedUrl.pathname;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

function getOAuthRedirectUrls() {
  return OAUTH_REDIRECT_ALIASES.map((alias) => chrome.identity.getRedirectURL(alias));
}

function normalizeSessionPayload(payload, previousSession = null) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const accessToken = firstNonEmptyString([payload.access_token, previousSession?.access_token]);
  const refreshToken = firstNonEmptyString([payload.refresh_token, previousSession?.refresh_token]);
  const tokenType = firstNonEmptyString([payload.token_type, previousSession?.token_type]) || 'bearer';

  let expiresAt = Number(payload.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    const expiresIn = Number(payload.expires_in);
    if (Number.isFinite(expiresIn) && expiresIn > 0) {
      expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
    } else if (previousSession?.expires_at) {
      expiresAt = Number(previousSession.expires_at);
    }
  }

  if (!accessToken || !refreshToken || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return null;
  }

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: tokenType,
    expires_at: expiresAt,
    user: payload.user && typeof payload.user === 'object' ? payload.user : previousSession?.user ?? null,
  };
}

function isSessionCurrentlyValid(session, skewSeconds = SESSION_EXPIRY_SKEW_SECONDS) {
  if (!session || typeof session !== 'object') {
    return false;
  }

  const expiresAt = Number(session.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    return false;
  }

  return expiresAt - skewSeconds > Math.floor(Date.now() / 1000);
}

function shouldRefreshSession(session) {
  if (!session || typeof session !== 'object') {
    return false;
  }

  const expiresAt = Number(session.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    return true;
  }

  return expiresAt - SESSION_REFRESH_WINDOW_SECONDS <= Math.floor(Date.now() / 1000);
}

async function persistSession(session) {
  authState.session = session;
  await storageSet({
    [STORAGE_KEYS.SESSION]: session,
  });
}

async function clearSession() {
  authState.session = null;
  await storageRemove([STORAGE_KEYS.SESSION]);
}

async function initAuth() {
  if (authState.initialized) {
    return authState.session;
  }

  if (authState.initPromise) {
    return authState.initPromise;
  }

  authState.initPromise = (async () => {
    const stored = await storageGet([STORAGE_KEYS.SESSION]);
    const restored = normalizeSessionPayload(stored?.[STORAGE_KEYS.SESSION]);
    authState.session = restored;
    authState.initialized = true;
    authState.initPromise = null;
    return authState.session;
  })();

  return authState.initPromise;
}

async function fetchSupabaseSession(url, body, fallbackMessage) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    const payload = await parseResponsePayload(response);
    if (!response.ok) {
      return {
        ok: false,
        error: extractSupabaseError(payload, fallbackMessage, response.status || 400),
      };
    }

    const session = normalizeSessionPayload(payload, authState.session);
    if (!session) {
      return {
        ok: false,
        error: buildError('AUTH_FAILED', 'Supabase did not return a complete session.', 401),
      };
    }

    return { ok: true, session };
  } catch (error) {
    return {
      ok: false,
      error: buildError(
        error?.name === 'AbortError' ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        error?.name === 'AbortError' ? 'Authentication request timed out.' : 'Could not reach Supabase authentication.',
        error?.name === 'AbortError' ? 408 : 0,
      ),
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function refreshSession(force = false) {
  await initAuth();

  if (!authState.session?.refresh_token) {
    return {
      ok: false,
      error: buildError('UNAUTHORIZED', 'Not signed in.', 401),
    };
  }

  if (!force && isSessionCurrentlyValid(authState.session) && !shouldRefreshSession(authState.session)) {
    return { ok: true, session: authState.session };
  }

  if (authState.refreshPromise) {
    return authState.refreshPromise;
  }

  authState.refreshPromise = (async () => {
    const currentSession = authState.session;
    const result = await fetchSupabaseSession(
      SUPABASE_REFRESH_TOKEN_URL,
      { refresh_token: currentSession.refresh_token },
      'Could not refresh your Promptly session.',
    );

    if (result.ok) {
      await persistSession(result.session);
      authState.refreshPromise = null;
      return result;
    }

    const isInvalidRefresh =
      result.error.status === 400 ||
      result.error.status === 401 ||
      /invalid|expired|revoked/i.test(result.error.message);

    if (isInvalidRefresh) {
      await clearSession();
    }

    authState.refreshPromise = null;
    return result;
  })();

  return authState.refreshPromise;
}

async function getValidSession(options = {}) {
  await initAuth();

  const currentSession = authState.session;
  if (!currentSession) {
    return {
      ok: false,
      error: buildError('UNAUTHORIZED', 'Not signed in.', 401),
    };
  }

  const forceRefresh = Boolean(options.forceRefresh);
  if (!forceRefresh && isSessionCurrentlyValid(currentSession) && !shouldRefreshSession(currentSession)) {
    return { ok: true, session: currentSession };
  }

  if (!forceRefresh && isSessionCurrentlyValid(currentSession) && shouldRefreshSession(currentSession)) {
    const refreshed = await refreshSession(false);
    if (refreshed.ok) {
      return refreshed;
    }

    if (refreshed.error.status === 0 || refreshed.error.status === 408) {
      return { ok: true, session: currentSession };
    }

    return refreshed;
  }

  return refreshSession(true);
}

async function getValidAccessToken(options = {}) {
  const result = await getValidSession(options);
  if (!result.ok || !result.session?.access_token) {
    return result;
  }

  return {
    ok: true,
    token: result.session.access_token,
    session: result.session,
  };
}

async function signOutRemotely(accessToken) {
  if (!accessToken) {
    return;
  }

  try {
    await fetch(SUPABASE_LOGOUT_URL, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Best effort only. Local logout still proceeds.
  }
}

async function exchangeAuthCodeForSession(authCode, codeVerifier) {
  return fetchSupabaseSession(
    SUPABASE_PKCE_TOKEN_URL,
    {
      auth_code: authCode,
      code_verifier: codeVerifier,
    },
    'Could not complete OAuth token exchange.',
  );
}

async function handlePasswordLogin(message) {
  const email = typeof message?.email === 'string' ? message.email.trim() : '';
  const password = typeof message?.password === 'string' ? message.password : '';

  if (!email || !email.includes('@') || !password) {
    return {
      ok: false,
      error: buildError('INVALID_INPUT', 'Enter a valid email and password.', 400),
    };
  }

  const result = await fetchSupabaseSession(
    SUPABASE_PASSWORD_TOKEN_URL,
    { email, password },
    'Authentication failed.',
  );

  if (!result.ok) {
    const isInvalidCredentials = result.error.status === 400 || result.error.status === 401;
    return {
      ok: false,
      error: buildError(
        isInvalidCredentials ? 'AUTH_INVALID_CREDENTIALS' : result.error.code,
        isInvalidCredentials ? 'Invalid email or password.' : result.error.message,
        isInvalidCredentials ? 401 : result.error.status,
      ),
    };
  }

  await persistSession(result.session);
  return { ok: true, token: result.session.access_token };
}

async function handleLogin() {
  const existing = await getValidAccessToken();
  if (existing.ok && existing.token) {
    return { ok: true, token: existing.token };
  }

  const { codeVerifier, codeChallenge } = await createPkcePair();
  const expectedRedirectPrefixes = getOAuthRedirectUrls();
  const preferredRedirect = expectedRedirectPrefixes[0];
  const authUrlParams = new URLSearchParams({
    provider: 'google',
    redirect_to: preferredRedirect,
    code_challenge: codeChallenge,
    code_challenge_method: 's256',
  });
  const authUrl = `${SUPABASE_BASE_URL}/auth/v1/authorize?${authUrlParams.toString()}`;

  let finalRedirect = '';
  try {
    finalRedirect = await new Promise((resolve, reject) => {
      chrome.identity.launchWebAuthFlow(
        {
          url: authUrl,
          interactive: true,
        },
        (url) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(url || '');
        },
      );
    });
  } catch {
    return {
      ok: false,
      error: buildError('AUTH_FAILED', 'Google sign-in was canceled or could not be completed.', 401),
    };
  }

  if (!isExpectedExtensionRedirect(finalRedirect, expectedRedirectPrefixes)) {
    return {
      ok: false,
      error: buildError(
        'AUTH_REDIRECT_MISMATCH',
        `OAuth redirect mismatch. Add ${preferredRedirect} to Supabase redirect URLs.`,
        400,
      ),
    };
  }

  const redirectSession = parseSessionFromRedirect(finalRedirect);
  if (redirectSession) {
    await persistSession(redirectSession);
    return { ok: true, token: redirectSession.access_token };
  }

  const token = parseAccessTokenFromRedirect(finalRedirect);
  if (token) {
    return {
      ok: false,
      error: buildError('AUTH_FAILED', 'OAuth returned an access token without a refresh token.', 401),
    };
  }

  const authCode = parseAuthCodeFromRedirect(finalRedirect);
  if (!authCode) {
    return {
      ok: false,
      error: buildError('AUTH_FAILED', 'Login callback did not return code or session.', 401),
    };
  }

  const exchanged = await exchangeAuthCodeForSession(authCode, codeVerifier);
  if (!exchanged.ok) {
    return exchanged;
  }

  await persistSession(exchanged.session);
  return { ok: true, token: exchanged.session.access_token };
}

async function handleLogout() {
  await initAuth();
  const accessToken = authState.session?.access_token || null;
  await signOutRemotely(accessToken);
  await clearSession();
  return { ok: true };
}

async function handleGetToken() {
  const result = await getValidAccessToken();
  if (!result.ok || !result.token) {
    return { ok: false, error: result.error };
  }

  return { ok: true, token: result.token };
}

async function performBackendRequest(path, method, body, token) {
  const controller = new AbortController();
  const timeoutMs = getTimeoutMsForPath(path);
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildUrl(path), {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
      ...(method !== 'GET' && body ? { body: JSON.stringify(body) } : {}),
    });

    const payload = await parseResponsePayload(response);
    return { response, payload };
  } catch (error) {
    if (error?.name === 'AbortError') {
      return {
        error: buildError('REQUEST_TIMEOUT', 'Promptly backend request timed out. Please retry.', 408),
      };
    }

    return {
      error: buildError(
        'NETWORK_ERROR',
        'Could not reach Promptly backend at https://promptly-backend-464349769376.asia-south1.run.app.',
        0,
      ),
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleBackendRequest(message) {
  const path = normalizePath(message.path);
  if (!path || !isAllowedPath(path)) {
    return {
      ok: false,
      error: buildError('INVALID_PATH', 'Requested backend path is not allowed.', 400),
    };
  }

  const method = message.method === 'GET' ? 'GET' : 'POST';
  const body = message.body ?? null;

  let tokenResult = await getValidAccessToken();
  if (!tokenResult.ok || !tokenResult.token) {
    return {
      ok: false,
      error: tokenResult.error,
    };
  }

  let attempt = await performBackendRequest(path, method, body, tokenResult.token);
  if (attempt.error) {
    return { ok: false, error: attempt.error };
  }

  if (attempt.response.status === 401) {
    const refreshed = await getValidAccessToken({ forceRefresh: true });
    if (!refreshed.ok || !refreshed.token) {
      return {
        ok: false,
        error: refreshed.error,
      };
    }

    attempt = await performBackendRequest(path, method, body, refreshed.token);
    if (attempt.error) {
      return { ok: false, error: attempt.error };
    }

    if (attempt.response.status === 401) {
      await clearSession();
      return {
        ok: false,
        error: extractBackendError(attempt.payload, 401, attempt.response.statusText),
      };
    }
  }

  if (!attempt.response.ok) {
    return {
      ok: false,
      error: extractBackendError(attempt.payload, attempt.response.status, attempt.response.statusText),
    };
  }

  return { ok: true, data: attempt.payload };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return undefined;
  }

  void (async () => {
    try {
      await initAuth();

      if (message.type === 'PROMPTLY_AUTH_LOGIN') {
        sendResponse(await handleLogin(message));
        return;
      }

      if (message.type === 'PROMPTLY_AUTH_LOGIN_PASSWORD') {
        sendResponse(await handlePasswordLogin(message));
        return;
      }

      if (message.type === 'PROMPTLY_AUTH_LOGOUT') {
        sendResponse(await handleLogout());
        return;
      }

      if (message.type === 'PROMPTLY_AUTH_GET_TOKEN') {
        sendResponse(await handleGetToken());
        return;
      }

      if (message.type === 'PROMPTLY_BACKEND_REQUEST') {
        sendResponse(await handleBackendRequest(message));
        return;
      }

      sendResponse({
        ok: false,
        error: buildError('UNKNOWN_MESSAGE', 'Unknown message type.', 400),
      });
    } catch {
      sendResponse({
        ok: false,
        error: buildError('INTERNAL_ERROR', 'Promptly extension request failed.', 500),
      });
    }
  })();

  return true;
});
