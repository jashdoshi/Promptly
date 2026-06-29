/**
 * Backend API wrapper for Promptly extension popup.
 *
 * Background service worker owns auth/session state and executes the actual
 * authenticated fetches. This module normalizes those responses for the UI.
 */

export class BackendError extends Error {
  constructor(message, code, status, options = {}) {
    super(message);
    this.name = 'BackendError';
    this.code = code;
    this.status = status;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isAuthError = Boolean(options.isAuthError);
  }
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new BackendError(chrome.runtime.lastError.message, 'EXTENSION_ERROR', 500));
        return;
      }
      resolve(response);
    });
  });
}

function mapIntentMode(intentMode) {
  if (intentMode === 'GENERIC' || intentMode === 'IMAGE' || intentMode === 'VIDEO') {
    return {
      user_intent: intentMode,
      use_auto_intent: false,
    };
  }

  return {
    user_intent: 'GENERIC',
    use_auto_intent: true,
  };
}

function toRatingPayload(rating) {
  if (typeof rating === 'number') {
    return {
      rating,
      feedback: null,
    };
  }

  return {
    rating: Number(rating?.rating ?? 0),
    feedback: typeof rating?.feedback === 'string' && rating.feedback.trim() ? rating.feedback.trim() : null,
  };
}

export async function getToken() {
  const response = await sendMessage({ type: 'PROMPTLY_AUTH_GET_TOKEN' });
  if (!response?.ok || typeof response?.token !== 'string' || !response.token.trim()) {
    return null;
  }

  return response.token;
}

export async function authorizedFetch(path, options = {}) {
  const response = await sendMessage({
    type: 'PROMPTLY_BACKEND_REQUEST',
    path,
    method: options.method || 'GET',
    body: options.body ?? null,
  });

  if (!response?.ok) {
    const code = response?.error?.code || 'REQUEST_FAILED';
    const message = response?.error?.message || 'Request failed.';
    const status = Number.isFinite(response?.error?.status) ? response.error.status : 500;
    throw new BackendError(message, code, status, {
      isAuthError: status === 401,
      isNetworkError: status === 0,
    });
  }

  return response.data;
}

export async function createSession(prompt, intentMode = 'AUTO') {
  return authorizedFetch('/sessions', {
    method: 'POST',
    body: {
      original_prompt: prompt,
      ...mapIntentMode(intentMode),
    },
  });
}

export async function fetchQuestionnaire(sessionId) {
  return authorizedFetch(`/engine/${sessionId}/questionnaire`, {
    method: 'POST',
  });
}

export async function submitAnswers(sessionId, answers) {
  return authorizedFetch(`/engine/${sessionId}/answers`, {
    method: 'POST',
    body: {
      answers,
    },
  });
}

export async function optimizeSession(sessionId) {
  return authorizedFetch(`/engine/${sessionId}/optimize`, {
    method: 'POST',
  });
}

export async function requestRefinement(sessionId) {
  return authorizedFetch(`/engine/${sessionId}/optimize`, {
    method: 'POST',
  });
}

export async function submitRating(sessionId, rating) {
  return authorizedFetch(`/engine/${sessionId}/rating`, {
    method: 'POST',
    body: toRatingPayload(rating),
  });
}

export async function fetchSessionResult(sessionId) {
  return authorizedFetch(`/sessions/${sessionId}/result`, {
    method: 'GET',
  });
}
