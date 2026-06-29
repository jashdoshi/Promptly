/**
 * Injects a floating Promptly action near supported LLM composers.
 * Clicking the button runs backend session -> questionnaire -> optimize.
 */

const ROOT_ID = 'promptly-floating-root';
const ACTION_RAIL_ID = 'promptly-action-rail';
const BUTTON_ID = 'promptly-floating-button';
const LIBRARY_BUTTON_ID = 'promptly-library-button';
const TOAST_ID = 'promptly-floating-toast';
const PANEL_ID = 'promptly-suggestion-panel';

const POSITION_THROTTLE_MS = 160;
const DOM_SCAN_COOLDOWN_MS = 800;
const POSITION_RECHECK_INTERVAL_MS = 5000;
const PANEL_EDGE_PADDING_PX = 10;
const PANEL_VERTICAL_GAP_PX = 10;
const BUTTON_INSET_PX = 6;
const BUTTON_CONTROL_GAP_PX = 8;
const OPEN_LAYOUT_BUTTON_GAP_PX = 12;
const OPEN_LAYOUT_BUTTON_MIN_TOP_OFFSET_PX = 16;
const OPEN_LAYOUT_BUTTON_TOP_OFFSET_PX = 88;
const LIBRARY_HIDE_DELAY_MS = 150;
const LIBRARY_CACHE_TTL_MS = 30_000;
const LIBRARY_OPTIMIZED_STATES = new Set(['OPTIMIZED_V1', 'COMPLETED']);
const MAX_COMPOSER_HEIGHT_PX = 420;
const MAX_AUTO_CAPTURE_PROMPT_CHARS = 4_000;
const MIN_COMPOSER_ANCHOR_WIDTH_PX = 220;
const MIN_COMPOSER_ANCHOR_HEIGHT_PX = 36;
const MIN_FRAME_WIDTH_PX = 340;
const MIN_FRAME_HEIGHT_PX = 220;
const MIN_BLOCKING_OVERLAY_WIDTH_PX = 280;
const MIN_BLOCKING_OVERLAY_HEIGHT_PX = 160;
const DEBUG_COMPOSER = false;
const SESSION_STATE_WAIT_TIMEOUT_MS = 12_000;
const SESSION_STATE_POLL_INTERVAL_MS = 500;
const COMPOSER_MISS_GRACE_MS = 2_500;
const SEND_CONTROL_SELECTORS = [
  'button[type="submit"]',
  '[data-testid*="send"]',
  'button[aria-label*="Send" i]',
  'button[aria-label*="Submit" i]',
  'button[aria-label*="Ask" i]',
];
const OVERLAY_SURFACE_SELECTORS = [
  '[role="dialog"]',
  '[aria-modal="true"]',
  'dialog',
  '[data-radix-dialog-content]',
  '[data-radix-portal]',
  '[data-headlessui-portal]',
  '[data-headlessui-state]',
  '[data-testid*="modal" i]',
  '[data-testid*="dialog" i]',
  '[class*="modal" i]',
  '[class*="dialog" i]',
  '[class*="sheet" i]',
  '[class*="drawer" i]',
  '[class*="overlay" i]',
];
const GENERIC_BLOCKED_ROUTE_PATTERNS = [
  /(^|\/)(settings|account|billing|pricing|plans|upgrade|login|signup|auth|help|support|profile)(\/|$)/,
  /[?#].*(settings|account|billing|pricing|plans|upgrade|login|signup|auth|help|support|profile)/,
];
const SITE_BLOCKED_ROUTE_PATTERNS = {
  chatgpt: [
    /(^|\/)(settings|account|billing|pricing|plans|upgrade|explore)(\/|$)/,
  ],
  claude: [
    /(^|\/)(settings|account|billing|pricing|plans|upgrade)(\/|$)/,
  ],
  gemini: [
    /(^|\/)(settings|account|billing|pricing|plans|upgrade)(\/|$)/,
  ],
  perplexity: [
    /(^|\/)(settings|account|billing|pricing|plans|upgrade|discover|spaces)(\/|$)/,
  ],
};
const NEGATIVE_COMPOSER_HINT_KEYWORDS = [
  'search',
  'filter',
  'billing',
  'pricing',
  'upgrade',
  'plan',
  'coupon',
  'payment',
  'card',
  'settings',
  'account',
  'profile',
  'login',
  'sign in',
  'sign-in',
  'signup',
  'sign up',
  'password',
  'email',
  'username',
  'promo',
];

const FLOW_PHASE = {
  IDLE: 'idle',
  PROMPT_INPUT: 'prompt_input',
  AUTH_FORM: 'auth_form',
  AUTH: 'auth',
  CREATING: 'creating',
  QUESTIONNAIRE: 'questionnaire',
  OPTIMIZING: 'optimizing',
  RESULT: 'result',
  LIBRARY_LOADING: 'library_loading',
  LIBRARY_LIST: 'library_list',
  LIBRARY_PREVIEW: 'library_preview',
  LIBRARY_ERROR: 'library_error',
  ERROR: 'error',
};

const RESUME_INTENT = {
  START_FLOW: 'START_FLOW',
  OPEN_LIBRARY: 'OPEN_LIBRARY',
  RETRY_AFTER_401: 'RETRY_AFTER_401',
  CONTINUE_OPTIMIZE: 'CONTINUE_OPTIMIZE',
};

const LAYOUT_MODE = {
  CLOSED: 'closed',
  OPENING: 'opening',
  OPEN: 'open',
};

const SITE_CONFIGS = [
  {
    key: 'chatgpt',
    label: 'ChatGPT',
    hostPatterns: ['chatgpt.com', 'chat.openai.com'],
    selectors: ['#prompt-textarea', 'textarea[placeholder*="ask" i]', 'textarea[data-id]', 'textarea[aria-label*="message" i]'],
  },
  {
    key: 'claude',
    label: 'Claude',
    hostPatterns: ['claude.ai', 'anthropic.com'],
    selectors: [
      'div.ProseMirror[contenteditable="true"]',
      'div[contenteditable="true"][data-testid*="input"]',
      'div[contenteditable="true"][aria-label*="message" i]',
      'div[contenteditable="true"][aria-placeholder*="message" i]',
      'div[contenteditable="true"][data-placeholder*="message" i]',
      'div[contenteditable="true"][enterkeyhint]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea[placeholder*="message" i]',
      'div[contenteditable="true"]',
    ],
  },
  {
    key: 'gemini',
    label: 'Gemini',
    hostPatterns: ['gemini.google.com'],
    selectors: [
      'rich-textarea div[contenteditable="true"]',
      'rich-textarea textarea',
      'div.ql-editor[contenteditable="true"]',
      'div[contenteditable="true"][aria-label*="prompt" i]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea[aria-label*="enter a prompt" i]',
      'textarea[aria-label*="prompt" i]',
      'textarea[placeholder*="enter a prompt" i]',
      'textarea',
    ],
  },
  {
    key: 'grok',
    label: 'Grok',
    hostPatterns: ['grok.com', 'x.com'],
    selectors: [
      'textarea[placeholder*="help" i]',
      'textarea[placeholder*="ask" i]',
      'textarea[aria-label*="message" i]',
      'textarea[aria-label*="prompt" i]',
      'div[contenteditable="true"][aria-label*="message" i]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea',
      'div[contenteditable="true"]',
    ],
  },
  {
    key: 'perplexity',
    label: 'Perplexity',
    hostPatterns: ['perplexity.ai', 'www.perplexity.ai'],
    selectors: [
      'textarea[placeholder*="ask anything" i]',
      'textarea[placeholder*="ask" i]',
      'textarea[aria-label*="ask" i]',
      'textarea[aria-label*="ask anything" i]',
      'textarea[data-testid*="composer" i]',
      'textarea[data-testid*="follow" i]',
      'textarea[data-testid*="ask" i]',
      'textarea[placeholder*="follow-up" i]',
      'textarea[placeholder*="what do you want to know" i]',
      'div[contenteditable="true"][data-placeholder*="ask" i]',
      'div[contenteditable="true"][aria-label*="ask" i]',
      'div[contenteditable="true"][data-testid*="composer" i]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea',
      'div[contenteditable="true"]',
    ],
  },
  {
    key: 'deepseek',
    label: 'DeepSeek',
    hostPatterns: ['deepseek.com'],
    selectors: [
      'textarea[placeholder*="ask" i]',
      'textarea[placeholder*="message" i]',
      'textarea[aria-label*="ask" i]',
      'textarea[aria-label*="message" i]',
      'textarea[data-testid*="chat" i]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][aria-label*="message" i]',
      'div[contenteditable="true"][data-placeholder]',
      'textarea',
      'div[contenteditable="true"]',
    ],
  },
];

const SITE_COMPOSER_ADAPTERS = {
  chatgpt: {
    key: 'chatgpt',
    primarySelectors: ['#prompt-textarea', 'textarea[data-id]', 'textarea[placeholder*="ask" i]', 'textarea[aria-label*="message" i]'],
    secondarySelectors: ['textarea', '[contenteditable]'],
    intentKeywords: ['ask', 'message', 'prompt'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
  claude: {
    key: 'claude',
    primarySelectors: [
      'div.ProseMirror[contenteditable]',
      'div[contenteditable][data-testid*="input"]',
      'div[contenteditable][aria-placeholder*="message" i]',
      'div[contenteditable][aria-label*="message" i]',
      'div[contenteditable][data-placeholder*="message" i]',
      'div[contenteditable][enterkeyhint]',
      'textarea[placeholder*="message" i]',
    ],
    secondarySelectors: ['div[contenteditable][role="textbox"]', 'div[contenteditable]', 'textarea'],
    intentKeywords: ['message', 'claude', 'prompt', 'chat'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
  gemini: {
    key: 'gemini',
    primarySelectors: [
      'rich-textarea textarea',
      'rich-textarea [contenteditable]',
      'textarea[aria-label*="enter a prompt" i]',
      'div.ql-editor[contenteditable]',
    ],
    secondarySelectors: [
      'div[contenteditable][aria-label*="prompt" i]',
      'div[contenteditable][role="textbox"]',
      'textarea[aria-label*="prompt" i]',
      'textarea',
      '[contenteditable]',
    ],
    intentKeywords: ['prompt', 'gemini', 'message', 'ask'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
  grok: {
    key: 'grok',
    primarySelectors: [
      'textarea[placeholder*="help" i]',
      'textarea[placeholder*="ask" i]',
      'textarea[aria-label*="message" i]',
      'textarea[aria-label*="prompt" i]',
      'div[contenteditable][aria-label*="message" i]',
      'div[contenteditable][role="textbox"]',
      'textarea',
      '[contenteditable]',
    ],
    secondarySelectors: ['input[type="text"]'],
    intentKeywords: ['help', 'ask', 'grok', 'message', 'prompt'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
  perplexity: {
    key: 'perplexity',
    primarySelectors: [
      'textarea[placeholder*="ask anything" i]',
      'textarea[placeholder*="ask" i]',
      'textarea[aria-label*="ask" i]',
      'textarea[aria-label*="ask anything" i]',
      'textarea[data-testid*="composer" i]',
      'textarea[data-testid*="follow" i]',
      'textarea[data-testid*="ask" i]',
      'div[contenteditable][data-placeholder*="ask" i]',
      'div[contenteditable][aria-label*="ask" i]',
      'div[contenteditable][data-testid*="composer" i]',
    ],
    secondarySelectors: ['div[contenteditable][role="textbox"]', 'textarea', '[contenteditable]'],
    intentKeywords: ['ask', 'perplexity', 'question', 'prompt'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
  deepseek: {
    key: 'deepseek',
    primarySelectors: [
      'textarea[placeholder*="ask" i]',
      'textarea[placeholder*="message" i]',
      'textarea[aria-label*="ask" i]',
      'textarea[aria-label*="message" i]',
      'textarea[data-testid*="chat" i]',
      'div[contenteditable][role="textbox"]',
      'div[contenteditable][aria-label*="message" i]',
      'div[contenteditable][data-placeholder]',
    ],
    secondarySelectors: ['textarea', 'div[contenteditable]', '[contenteditable]'],
    intentKeywords: ['deepseek', 'ask', 'message', 'prompt'],
    findComposer(site, forceScan) {
      return findComposerForSite(site, this, forceScan);
    },
    read(node) {
      return readComposerNodeText(node);
    },
    write(node, text) {
      return writeComposerNodeText(node, text);
    },
  },
};

const flowState = {
  phase: FLOW_PHASE.IDLE,
  site: null,
  composerNode: null,
  hasAuthToken: false,
  sessionId: null,
  clientRequestId: '',
  originalPrompt: '',
  promptDraft: '',
  questions: [],
  currentQuestionIndex: 0,
  answers: {},
  optimizedPrompt: '',
  errorMessage: '',
  authEmail: '',
  authPassword: '',
  authError: '',
  resumeIntent: RESUME_INTENT.START_FLOW,
  libraryItems: [],
  librarySelectedSessionId: null,
  libraryPreviewText: '',
  libraryLoading: false,
  libraryError: '',
  libraryCacheAt: 0,
};

let rootEl = null;
let actionRailEl = null;
let buttonEl = null;
let libraryButtonEl = null;
let toastEl = null;
let panelEl = null;

let cachedComposer = null;
let cachedSiteKey = null;
let cachedComposerPathKey = '';
let lastRoutePathKey = `${window.location.pathname}${window.location.search}`;
let lastPositionRunAt = 0;
let lastDomScanAt = 0;
let rafScheduled = false;
let pendingForce = false;
let isBusy = false;
let isDraggingPanel = false;
let panelDragOffsetX = 0;
let panelDragOffsetY = 0;
let isPanelPinned = false;
let libraryHideTimer = 0;
let lastComposerSeenAt = 0;
let lastRootTopPx = null;
let lastRootLeftPx = null;
let floatingLayoutMode = LAYOUT_MODE.CLOSED;
let openLayoutAnchorRect = null;
let lastEligibilityStateKey = '';

function composerDebug(eventName, payload = {}) {
  const debugEnabled =
    DEBUG_COMPOSER ||
    (typeof window !== 'undefined' &&
      typeof window.localStorage !== 'undefined' &&
      window.localStorage.getItem('promptly_debug_composer') === '1');
  if (!debugEnabled) {
    return;
  }

  console.debug('[PromptlyComposer]', eventName, payload);
}

function getActiveSiteConfig() {
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname.toLowerCase();

  const matched = SITE_CONFIGS.find((site) =>
    site.hostPatterns.some((pattern) => host === pattern || host.endsWith(`.${pattern}`)),
  );

  if (!matched) {
    return null;
  }

  if (matched.key === 'grok' && host.endsWith('x.com') && !path.startsWith('/i/grok')) {
    return null;
  }

  return matched;
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

async function getStoredToken() {
  const response = await sendMessage({ type: 'PROMPTLY_AUTH_GET_TOKEN' });
  if (response?.ok && response.token) {
    return response.token;
  }
  return null;
}

async function refreshAuthTokenState() {
  try {
    const token = await getStoredToken();
    flowState.hasAuthToken = Boolean(token);
    return token;
  } catch {
    flowState.hasAuthToken = false;
    return null;
  }
}

async function ensureAuthenticated() {
  const token = await refreshAuthTokenState();
  if (token) {
    return token;
  }

  flowState.phase = FLOW_PHASE.AUTH_FORM;
  flowState.authError = '';
  renderPanel();
  return null;
}

function createPromptlyError(error) {
  const wrappedError = new Error(error?.message || 'Request failed.');
  wrappedError.code = typeof error?.code === 'string' ? error.code : 'REQUEST_FAILED';
  wrappedError.status = Number.isFinite(error?.status) ? error.status : 0;
  return wrappedError;
}

function isUnauthorizedError(error) {
  return Boolean(error && (error.code === 'UNAUTHORIZED' || error.status === 401));
}

function getAuthErrorMessage(error, fallbackMessage) {
  if (error?.code === 'AUTH_REDIRECT_MISMATCH') {
    return error.message || 'Supabase redirect URL must include your extension callback URL.';
  }

  return error instanceof Error ? error.message : fallbackMessage;
}

async function backendRequest(path, method = 'POST', body = null) {
  const response = await sendMessage({
    type: 'PROMPTLY_BACKEND_REQUEST',
    path,
    method,
    body,
  });

  if (!response?.ok) {
    throw createPromptlyError(response?.error);
  }

  return response.data;
}

async function createSession(prompt, clientRequestId = '') {
  const body = {
    original_prompt: prompt,
    user_intent: 'GENERIC',
    use_auto_intent: true,
  };
  const normalizedRequestId = typeof clientRequestId === 'string' ? clientRequestId.trim() : '';
  if (normalizedRequestId) {
    body.client_request_id = normalizedRequestId;
  }

  const payload = await backendRequest('/sessions', 'POST', body);

  const sessionId = typeof payload?.session_id === 'string' ? payload.session_id : null;
  if (!sessionId) {
    throw new Error('Backend did not return a session id.');
  }

  return sessionId;
}

async function fetchQuestionnaire(sessionId) {
  const payload = await backendRequest(`/engine/${sessionId}/questionnaire`, 'POST', {});
  return Array.isArray(payload?.questions) ? payload.questions : [];
}

async function fetchSessionDetail(sessionId) {
  const payload = await backendRequest(`/sessions/${sessionId}`, 'GET');
  return payload && typeof payload === 'object' ? payload : null;
}

function getSessionState(sessionDetail) {
  return String(sessionDetail?.state || '').trim().toUpperCase();
}

function getSessionQuestions(sessionDetail) {
  return Array.isArray(sessionDetail?.questions) ? sessionDetail.questions : [];
}

function isInvalidStateError(error) {
  if (!error) {
    return false;
  }

  if (String(error.code || '').toUpperCase() === 'INVALID_STATE') {
    return true;
  }

  return String(error.message || '').toLowerCase().includes('invalid state');
}

function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function fetchQuestionnaireWithRecovery(sessionId) {
  try {
    return await fetchQuestionnaire(sessionId);
  } catch (error) {
    if (!isInvalidStateError(error)) {
      throw error;
    }
  }

  const deadline = Date.now() + SESSION_STATE_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    let sessionDetail = null;
    try {
      sessionDetail = await fetchSessionDetail(sessionId);
    } catch {
      sessionDetail = null;
    }

    const state = getSessionState(sessionDetail);
    const existingQuestions = getSessionQuestions(sessionDetail);

    if (state === 'QUESTIONNAIRE_READY' || state === 'QUESTIONNAIRE_COMPLETED') {
      return existingQuestions;
    }

    if (state === 'INTENT_ANALYZED') {
      try {
        return await fetchQuestionnaire(sessionId);
      } catch (retryError) {
        if (!isInvalidStateError(retryError)) {
          throw retryError;
        }
      }
    }

    await delay(SESSION_STATE_POLL_INTERVAL_MS);
  }

  throw new Error('Session is still initializing. Please retry in a moment.');
}

async function submitAnswers(sessionId, answers) {
  await backendRequest(`/engine/${sessionId}/answers`, 'POST', { answers });
}

async function optimizeSession(sessionId) {
  const payload = await backendRequest(`/engine/${sessionId}/optimize`, 'POST', {});
  const optimizedPrompt = typeof payload?.optimized_prompt === 'string' ? payload.optimized_prompt : '';

  if (!optimizedPrompt.trim()) {
    throw new Error('Backend returned an empty optimized prompt.');
  }

  return optimizedPrompt;
}

function parseIsoTime(isoValue) {
  const epoch = Date.parse(isoValue || '');
  return Number.isFinite(epoch) ? epoch : 0;
}

async function fetchPromptLibraryList() {
  const payload = await backendRequest('/sessions?include_deleted=false', 'GET');
  if (!Array.isArray(payload)) {
    throw new Error('Could not load Prompt Library.');
  }

  return payload
    .filter((item) => item && typeof item.session_id === 'string')
    .filter((item) => LIBRARY_OPTIMIZED_STATES.has(String(item.state || '')))
    .sort((left, right) => parseIsoTime(right.created_at) - parseIsoTime(left.created_at))
    .map((item) => ({
      sessionId: item.session_id,
      title: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Untitled prompt',
      createdAt: typeof item.created_at === 'string' ? item.created_at : '',
      optimizedPrompt: null,
    }));
}

async function fetchPromptLibraryResult(sessionId) {
  const payload = await backendRequest(`/sessions/${sessionId}/result`, 'GET');
  const optimizedPrompt = typeof payload?.optimized_prompt === 'string' ? payload.optimized_prompt.trim() : '';
  if (!optimizedPrompt) {
    throw new Error('This session has no optimized prompt available.');
  }

  return optimizedPrompt;
}

function getComposerAdapter(site) {
  if (!site?.key) {
    return null;
  }

  return SITE_COMPOSER_ADAPTERS[site.key] || null;
}

function getComposerPathKey(site) {
  return `${site?.key || 'unknown'}:${window.location.pathname}`;
}

function invalidateComposerCache() {
  cachedComposer = null;
  cachedSiteKey = null;
  cachedComposerPathKey = '';
}

function normalizeComposerText(rawValue) {
  return String(rawValue || '').replace(/\u200B/g, '').replace(/\u00A0/g, ' ');
}

function generateClientRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `promptly-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isSuspiciousAutoCapturedPrompt(promptText, composerNode) {
  const normalized = normalizeComposerText(promptText).trim();
  if (!normalized) {
    return false;
  }

  if (normalized.length <= MAX_AUTO_CAPTURE_PROMPT_CHARS) {
    return false;
  }

  if (composerNode instanceof HTMLTextAreaElement || composerNode instanceof HTMLInputElement) {
    return false;
  }

  const lineCount = normalized.split(/\r?\n/).length;
  return lineCount > 16;
}

function resolveComposerRoot(node) {
  if (!node) {
    return null;
  }

  if (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement) {
    return node;
  }

  if (node instanceof HTMLElement && node.isContentEditable) {
    let root = node;
    while (root.parentElement && root.parentElement.isContentEditable) {
      root = root.parentElement;
    }
    return root;
  }

  if (node instanceof Element) {
    const closestEditable = node.closest('textarea,input,[contenteditable]');
    if (closestEditable) {
      return resolveComposerRoot(closestEditable);
    }
  }

  return null;
}

function isEditableComposerNode(node) {
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  if (node instanceof HTMLTextAreaElement) {
    return !node.disabled && !node.readOnly;
  }

  if (node instanceof HTMLInputElement) {
    const inputType = String(node.type || 'text').toLowerCase();
    const isTextLike = ['text', 'search', 'email', 'url', 'tel'].includes(inputType);
    return isTextLike && !node.disabled && !node.readOnly;
  }

  return node.isContentEditable;
}

function isValidComposer(node) {
  if (!isEditableComposerNode(node)) {
    return false;
  }

  const style = window.getComputedStyle(node);
  if (style.display === 'none' || style.visibility === 'hidden') {
    return false;
  }

  const rect = node.getBoundingClientRect();
  return (
    rect.width >= 64 &&
    rect.height >= 18 &&
    rect.bottom >= -8 &&
    rect.top <= window.innerHeight + 8
  );
}

function extractNodeIntentText(node) {
  if (!(node instanceof HTMLElement)) {
    return '';
  }

  const textParts = [
    node.getAttribute('aria-label') || '',
    node.getAttribute('data-placeholder') || '',
    node.getAttribute('placeholder') || '',
    node.getAttribute('name') || '',
    node.getAttribute('role') || '',
    node.getAttribute('id') || '',
    node.getAttribute('data-testid') || '',
    typeof node.className === 'string' ? node.className : '',
  ];

  return textParts
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function hasKeywordHint(node, adapter) {
  if (!adapter || !Array.isArray(adapter.intentKeywords)) {
    return false;
  }

  const hintText = extractNodeIntentText(node);
  return adapter.intentKeywords.some((keyword) => hintText.includes(keyword));
}

function hasNegativeComposerHint(node) {
  const hintText = extractNodeIntentText(node);
  return NEGATIVE_COMPOSER_HINT_KEYWORDS.some((keyword) => hintText.includes(keyword));
}

function hasChatComposerContainer(node, site) {
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  const selectorsBySite = {
    chatgpt: ['[data-testid*="composer"]', 'form'],
    claude: ['form', '[data-testid*="composer"]'],
    gemini: ['rich-textarea', 'form'],
    grok: ['form', '[data-testid*="composer"]'],
    perplexity: ['[data-testid*="composer" i]', '[data-testid*="follow" i]', 'form'],
    deepseek: ['form', '[data-testid*="chat" i]', '[data-testid*="composer" i]'],
  };

  const selectors = [...(selectorsBySite[site?.key] || []), '[class*="composer" i]', '[class*="prompt" i]', '[data-testid*="prompt" i]'];
  return selectors.some((selector) => {
    try {
      return Boolean(node.closest(selector));
    } catch {
      return false;
    }
  });
}

function isEligibleComposerCandidate(node, site, adapter, source = '') {
  if (!isValidComposer(node) || hasNegativeComposerHint(node)) {
    return false;
  }

  const sourceText = String(source || '');
  const isPrimary = sourceText.startsWith('primary');
  const hasPositiveHint = hasKeywordHint(node, adapter);
  const hasSendControl = hasNearbySendControl(node);
  const hasContainer = hasChatComposerContainer(node, site);
  const isKnownStrongNode =
    (site?.key === 'claude' && node.classList.contains('ProseMirror')) ||
    (site?.key === 'gemini' && Boolean(node.closest('rich-textarea'))) ||
    (site?.key === 'chatgpt' && (node.id === 'prompt-textarea' || node.getAttribute('data-id'))) ||
    (site?.key === 'perplexity' && /ask|follow/i.test(node.getAttribute('data-testid') || '')) ||
    (site?.key === 'deepseek' && /chat/i.test(node.getAttribute('data-testid') || ''));

  if (isPrimary) {
    return hasPositiveHint || hasSendControl || hasContainer || isKnownStrongNode;
  }

  return hasPositiveHint || hasSendControl || hasContainer || isKnownStrongNode;
}

function isLikelyFallbackComposer(node, adapter) {
  if (!isEditableComposerNode(node)) {
    return false;
  }

  const rect = node.getBoundingClientRect();
  if (rect.width < 160 || rect.height < 24 || rect.bottom < -32 || rect.top > window.innerHeight + 32) {
    return false;
  }

  if (hasNegativeComposerHint(node)) {
    return false;
  }

  if (hasKeywordHint(node, adapter) || hasNearbySendControl(node)) {
    return true;
  }

  const hintText = extractNodeIntentText(node);
  return ['ask', 'message', 'prompt', 'chat'].some((keyword) => hintText.includes(keyword));
}

function hasNearbySendControl(node) {
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  const container = node.closest('form') || node.parentElement;
  if (!container) {
    return false;
  }

  return SEND_CONTROL_SELECTORS.some((selector) => container.querySelector(selector));
}

function isPromptlyOwnedNode(node) {
  return Boolean(rootEl && node instanceof Node && (node === rootEl || rootEl.contains(node)));
}

function extractOverlayHintText(node) {
  if (!(node instanceof HTMLElement)) {
    return '';
  }

  const textParts = [
    node.getAttribute('aria-label') || '',
    node.getAttribute('aria-modal') || '',
    node.getAttribute('role') || '',
    node.getAttribute('id') || '',
    node.getAttribute('data-testid') || '',
    typeof node.className === 'string' ? node.className : '',
    (node.textContent || '').slice(0, 240),
  ];

  return textParts
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyBlockingOverlay(node) {
  if (!(node instanceof HTMLElement) || isPromptlyOwnedNode(node) || !isElementVisibleForComposer(node)) {
    return false;
  }

  const rect = node.getBoundingClientRect();
  if (rect.width < MIN_BLOCKING_OVERLAY_WIDTH_PX || rect.height < MIN_BLOCKING_OVERLAY_HEIGHT_PX) {
    return false;
  }

  const intersectsViewportCenter =
    rect.left <= window.innerWidth / 2 &&
    rect.right >= window.innerWidth / 2 &&
    rect.top <= window.innerHeight / 2 &&
    rect.bottom >= window.innerHeight / 2;
  const coversLargeViewportArea = rect.width >= window.innerWidth * 0.4 && rect.height >= window.innerHeight * 0.24;
  if (!intersectsViewportCenter && !coversLargeViewportArea) {
    return false;
  }

  const hintText = extractOverlayHintText(node);
  const hasOverlaySemantics =
    node.matches('[role="dialog"],[aria-modal="true"],dialog,[data-radix-dialog-content],[data-radix-portal],[data-headlessui-portal],[data-headlessui-state]') ||
    /modal|dialog|sheet|drawer|overlay|upgrade|billing|pricing|plan|paywall|settings/.test(hintText);

  return hasOverlaySemantics;
}

function hasBlockingOverlay() {
  const candidates = new Set();

  queryAllWithShadow(OVERLAY_SURFACE_SELECTORS).forEach((node) => {
    if (node instanceof HTMLElement) {
      candidates.add(node);
    }
  });

  const probePoints = [
    [window.innerWidth / 2, window.innerHeight / 2],
    [window.innerWidth / 2, window.innerHeight * 0.72],
  ];
  probePoints.forEach(([x, y]) => {
    const element = document.elementFromPoint(Math.round(x), Math.round(y));
    let current = element;
    while (current instanceof HTMLElement) {
      candidates.add(current);
      current = current.parentElement;
    }
  });

  for (const candidate of candidates) {
    if (isLikelyBlockingOverlay(candidate)) {
      return true;
    }
  }

  return false;
}

function isElementVisibleForComposer(node) {
  if (!(node instanceof HTMLElement)) {
    return false;
  }

  const style = window.getComputedStyle(node);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

function findRightmostComposerControlRect(composerNode) {
  if (!(composerNode instanceof HTMLElement)) {
    return null;
  }

  const container = composerNode.closest('form') || composerNode.parentElement;
  if (!(container instanceof HTMLElement)) {
    return null;
  }

  const composerRect = composerNode.getBoundingClientRect();
  const candidates = new Set();
  SEND_CONTROL_SELECTORS.forEach((selector) => {
    try {
      container.querySelectorAll(selector).forEach((node) => candidates.add(node));
    } catch {
      // Ignore selector issues on dynamic host pages.
    }
  });

  if (candidates.size === 0) {
    try {
      container.querySelectorAll('button,[role="button"]').forEach((node) => candidates.add(node));
    } catch {
      // Ignore selector issues on dynamic host pages.
    }
  }

  let bestRect = null;
  let bestRight = Number.NEGATIVE_INFINITY;

  candidates.forEach((candidate) => {
    if (!(candidate instanceof HTMLElement) || !isElementVisibleForComposer(candidate)) {
      return;
    }

    const rect = candidate.getBoundingClientRect();
    if (
      rect.width < 14 ||
      rect.height < 14 ||
      rect.width > 140 ||
      rect.height > 140 ||
      rect.right <= composerRect.left + 24
    ) {
      return;
    }

    const verticalOverlap = Math.min(rect.bottom, composerRect.bottom) - Math.max(rect.top, composerRect.top);
    if (verticalOverlap < 6) {
      return;
    }

    if (rect.right > bestRight) {
      bestRight = rect.right;
      bestRect = rect;
    }
  });

  return bestRect;
}

function getDeepActiveElement(root = document) {
  let active = root.activeElement;
  while (active && active.shadowRoot && active.shadowRoot.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function findFocusedEditable() {
  const active = getDeepActiveElement();
  const root = resolveComposerRoot(active);
  if (!root || !isEditableComposerNode(root)) {
    return null;
  }

  const style = window.getComputedStyle(root);
  if (style.display === 'none' || style.visibility === 'hidden') {
    return null;
  }

  return root;
}

function queryAllWithShadow(selectors) {
  const found = new Set();
  const selectorList = (Array.isArray(selectors) ? selectors : [selectors])
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  if (selectorList.length === 0) {
    return [];
  }

  function scanRoot(root) {
    selectorList.forEach((selector) => {
      try {
        root.querySelectorAll(selector).forEach((node) => found.add(node));
      } catch {
        // Ignore invalid selectors from dynamic host DOMs.
      }
    });

    root.querySelectorAll('*').forEach((node) => {
      if (node.shadowRoot) {
        scanRoot(node.shadowRoot);
      }
    });
  }

  scanRoot(document);
  return Array.from(found);
}

function collectCandidatesForSite(site, adapter) {
  const candidates = [];
  const seen = new Set();

  function pushCandidate(node, source) {
    const root = resolveComposerRoot(node);
    if (!root || !(root instanceof HTMLElement) || seen.has(root)) {
      return;
    }

    seen.add(root);
    candidates.push({ node: root, source });
  }

  const focused = findFocusedEditable();
  if (focused) {
    pushCandidate(focused, 'focused');
  }

  const primarySelectors = adapter?.primarySelectors || site?.selectors || [];
  queryAllWithShadow(primarySelectors).forEach((node) => {
    pushCandidate(node, 'primary');
  });

  const secondarySelectors = adapter?.secondarySelectors || [];
  queryAllWithShadow(secondarySelectors).forEach((node) => {
    pushCandidate(node, 'secondary');
  });

  const hasValidCandidate = candidates.some((candidate) =>
    isEligibleComposerCandidate(candidate.node, site, adapter, candidate.source),
  );
  if (!hasValidCandidate) {
    queryAllWithShadow(['textarea,input[type="text"],input[type="search"],[contenteditable]']).forEach((node) => {
      if (isLikelyFallbackComposer(node, adapter)) {
        pushCandidate(node, 'fallback');
      }
    });
  }

  return candidates;
}

function chooseBestCandidate(candidates, site, adapter) {
  let bestCandidate = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  candidates.forEach((candidate) => {
    if (!isEligibleComposerCandidate(candidate.node, site, adapter, candidate.source)) {
      return;
    }

    const rect = candidate.node.getBoundingClientRect();
    let score = 0;
    score += Math.max(0, rect.bottom);
    score -= rect.height * 1.4;
    score += rect.top > window.innerHeight * 0.42 ? 800 : -280;

    if (candidate.source === 'focused') {
      score += 10_000;
    } else if (candidate.source.startsWith('primary')) {
      score += 3_000;
    } else if (candidate.source.startsWith('secondary')) {
      score += 1_500;
    } else {
      score += 500;
    }

    if (hasKeywordHint(candidate.node, adapter)) {
      score += 1_200;
    }

    if (candidate.node.closest('form')) {
      score += 350;
    }

    if (candidate.node instanceof HTMLTextAreaElement) {
      score += 550;
    }

    if (hasNearbySendControl(candidate.node)) {
      score += 900;
    }

    if (rect.height > MAX_COMPOSER_HEIGHT_PX) {
      score -= 4_000;
    }

    if (site?.key === 'claude' && candidate.node.classList.contains('ProseMirror')) {
      score += 700;
    }

    if (site?.key === 'gemini' && candidate.node.closest('rich-textarea')) {
      score += 700;
    }

    if (site?.key === 'perplexity' && extractNodeIntentText(candidate.node).includes('ask')) {
      score += 500;
    }

    if (site?.key === 'perplexity' && candidate.node.closest('main,[role="main"],[data-testid*="main" i]')) {
      score += 420;
    }

    if (site?.key === 'perplexity' && candidate.node.closest('[data-testid*="composer" i],[data-testid*="follow" i]')) {
      score += 520;
    }

    if (site?.key === 'perplexity' && candidate.node.closest('header,nav,[role="navigation"],[data-testid*="search" i]')) {
      score -= 1_200;
    }

    if (site?.key === 'grok' && extractNodeIntentText(candidate.node).includes('help')) {
      score += 650;
    }

    if (site?.key === 'grok' && hasNearbySendControl(candidate.node)) {
      score += 550;
    }

    if (site?.key === 'grok' && rect.right >= window.innerWidth - 24) {
      score -= 2_600;
    }

    if (site?.key === 'grok' && rect.width > window.innerWidth * 0.82) {
      score -= 3_400;
    }

    if (site?.key === 'grok' && rect.width >= 280 && rect.width <= window.innerWidth * 0.78) {
      score += 850;
    }

    if (site?.key === 'grok' && candidate.node.closest('main,[role="main"],[data-testid*="composer" i]')) {
      score += 400;
    }

    if (site?.key === 'deepseek' && extractNodeIntentText(candidate.node).includes('ask')) {
      score += 500;
    }

    if (site?.key === 'deepseek' && hasNearbySendControl(candidate.node)) {
      score += 450;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  });

  composerDebug('chooseBestCandidate', {
    site: site?.key || 'unknown',
    candidateCount: candidates.length,
    selectedSource: bestCandidate?.source || null,
  });

  return bestCandidate;
}

function findComposerForSite(site, adapter, forceScan = false) {
  if (!site) {
    return null;
  }

  const currentPathKey = getComposerPathKey(site);
  const focused = findFocusedEditable();
  if (
    focused &&
    focused !== cachedComposer &&
    isEligibleComposerCandidate(focused, site, adapter, 'focused')
  ) {
    cachedComposer = focused;
    cachedSiteKey = site.key;
    cachedComposerPathKey = currentPathKey;
    composerDebug('composerFromFocusedElement', { site: site.key });
    return focused;
  }

  if (
    cachedComposer &&
    cachedSiteKey === site.key &&
    cachedComposerPathKey === currentPathKey &&
    cachedComposer.isConnected &&
    isEligibleComposerCandidate(cachedComposer, site, adapter, 'cached')
  ) {
    return cachedComposer;
  }

  const now = Date.now();
  if (!forceScan && now - lastDomScanAt < DOM_SCAN_COOLDOWN_MS) {
    return null;
  }
  lastDomScanAt = now;

  const candidates = collectCandidatesForSite(site, adapter);
  const picked = chooseBestCandidate(candidates, site, adapter);
  if (!picked) {
    composerDebug('composerNotFound', { site: site.key, candidateCount: candidates.length });
    return null;
  }

  cachedComposer = picked.node;
  cachedSiteKey = site.key;
  cachedComposerPathKey = currentPathKey;
  composerDebug('composerSelected', { site: site.key, source: picked.source });
  return cachedComposer;
}

function findComposerElement(site, forceScan = false) {
  const adapter = getComposerAdapter(site);
  if (!site || !adapter) {
    return null;
  }

  return adapter.findComposer(site, forceScan);
}

function matchesBlockedRoute(site) {
  const routeText = `${window.location.pathname}${window.location.search}${window.location.hash}`.toLowerCase();
  const patterns = [...GENERIC_BLOCKED_ROUTE_PATTERNS, ...(SITE_BLOCKED_ROUTE_PATTERNS[site?.key] || [])];
  return patterns.some((pattern) => pattern.test(routeText));
}

function evaluatePageEligibility(site) {
  const blockedRoute = matchesBlockedRoute(site);
  const blockingOverlay = hasBlockingOverlay();
  return {
    eligible: !blockedRoute && !blockingOverlay,
    blockedRoute,
    blockingOverlay,
  };
}

function shouldShowPromptlyForPage(site, eligibility = null) {
  return (eligibility || evaluatePageEligibility(site)).eligible;
}

function readComposerNodeText(node) {
  if (!node) {
    return '';
  }

  if (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement) {
    return normalizeComposerText(node.value || '');
  }

  return normalizeComposerText(node.innerText || node.textContent || '');
}

function dispatchComposerWriteEvents(node, value) {
  try {
    node.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: value, inputType: 'insertText' }));
  } catch {
    // Some browsers reject InputEvent constructor details.
  }

  try {
    node.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }));
  } catch {
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }

  node.dispatchEvent(new Event('change', { bubbles: true }));
  node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ' ' }));
  node.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ' ' }));
}

function writeComposerNodeText(node, value) {
  if (!node) {
    return false;
  }

  const nextValue = String(value ?? '');
  if (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement) {
    node.focus();
    try {
      const prototype = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
      if (descriptor?.set) {
        descriptor.set.call(node, nextValue);
      } else {
        node.value = nextValue;
      }
    } catch {
      node.value = nextValue;
    }

    dispatchComposerWriteEvents(node, nextValue);
    return normalizeComposerText(node.value) === normalizeComposerText(nextValue);
  }

  if (!(node instanceof HTMLElement) || !node.isContentEditable) {
    return false;
  }

  node.focus();
  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  let usedExecCommand = false;
  try {
    if (typeof document.execCommand === 'function') {
      usedExecCommand = document.execCommand('insertText', false, nextValue);
    }
  } catch {
    usedExecCommand = false;
  }

  if (!usedExecCommand) {
    node.textContent = nextValue;
  }

  if (normalizeComposerText(readComposerNodeText(node)).trim() !== normalizeComposerText(nextValue).trim()) {
    node.textContent = nextValue;
  }

  dispatchComposerWriteEvents(node, nextValue);
  const actual = normalizeComposerText(readComposerNodeText(node)).replace(/\s+/g, ' ').trim();
  const expected = normalizeComposerText(nextValue).replace(/\s+/g, ' ').trim();
  return actual === expected || expected.length === 0;
}

function readComposerText(composer, site = flowState.site) {
  if (!composer) {
    return '';
  }

  const adapter = getComposerAdapter(site);
  const value = adapter?.read ? adapter.read(composer) : readComposerNodeText(composer);
  composerDebug('readComposerText', { site: site?.key || 'unknown', length: value.length });
  return value;
}

function writeComposerText(composer, value, site = flowState.site) {
  if (!composer) {
    return false;
  }

  const adapter = getComposerAdapter(site);
  const success = adapter?.write ? adapter.write(composer, value) : writeComposerNodeText(composer, value);
  composerDebug('writeComposerText', {
    site: site?.key || 'unknown',
    success,
    length: String(value || '').length,
  });
  return success;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(message, isError = false) {
  if (!toastEl) {
    return;
  }

  toastEl.textContent = message;
  toastEl.classList.remove('promptly-hidden');
  toastEl.classList.toggle('promptly-error', isError);

  window.clearTimeout(showToast._timer);
  showToast._timer = window.setTimeout(() => {
    toastEl?.classList.add('promptly-hidden');
  }, 2500);
}
showToast._timer = 0;

function setBusy(nextBusy) {
  isBusy = nextBusy;
  if (buttonEl) {
    buttonEl.disabled = nextBusy;
    buttonEl.classList.toggle('promptly-working', nextBusy);
    buttonEl.setAttribute('aria-busy', String(nextBusy));
    buttonEl.title = nextBusy ? 'Working...' : 'Promptly Optimize';
  }

  if (libraryButtonEl) {
    libraryButtonEl.disabled = nextBusy;
    libraryButtonEl.setAttribute('aria-busy', String(nextBusy));
  }

  updatePromptInputControls();
}

function hasDraftPromptText() {
  return Boolean(String(flowState.promptDraft || '').trim());
}

function updatePromptInputControls() {
  const startButton = document.getElementById('promptly-start-flow');
  if (startButton) {
    startButton.disabled = isBusy || !hasDraftPromptText();
  }

  const promptSignInButton = document.getElementById('promptly-prompt-signin');
  if (promptSignInButton) {
    promptSignInButton.disabled = isBusy;
  }

  const promptGoogleButton = document.getElementById('promptly-prompt-google');
  if (promptGoogleButton) {
    promptGoogleButton.disabled = isBusy;
  }
}

function showLibraryAction() {
  if (floatingLayoutMode !== LAYOUT_MODE.CLOSED) {
    return;
  }

  window.clearTimeout(libraryHideTimer);
  rootEl?.classList.add('promptly-library-visible');
}

function hideLibraryActionSoon() {
  if (floatingLayoutMode !== LAYOUT_MODE.CLOSED) {
    rootEl?.classList.remove('promptly-library-visible');
    return;
  }

  window.clearTimeout(libraryHideTimer);
  libraryHideTimer = window.setTimeout(() => {
    rootEl?.classList.remove('promptly-library-visible');
  }, LIBRARY_HIDE_DELAY_MS);
}

function isPanelVisible() {
  return Boolean(panelEl && !panelEl.classList.contains('promptly-hidden'));
}

function setLayoutMode(nextMode) {
  floatingLayoutMode = nextMode;
  rootEl?.classList.toggle('promptly-panel-open', nextMode !== LAYOUT_MODE.CLOSED);
  if (nextMode !== LAYOUT_MODE.CLOSED) {
    rootEl?.classList.remove('promptly-library-visible');
  }
}

function cloneRect(rect) {
  if (!rect) {
    return null;
  }

  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

function captureOpenLayoutAnchorRect(force = false) {
  const site = getActiveSiteConfig();
  if (!site) {
    return null;
  }

  flowState.site = site;
  const composer = findComposerElement(site, force);
  if (composer) {
    flowState.composerNode = composer;
    const composerRect = composer.getBoundingClientRect();
    return cloneRect(getComposerAnchorRect(composer, site) || composerRect);
  }

  return cloneRect(findFallbackAnchorRect(site));
}

function hidePanel() {
  panelEl?.classList.add('promptly-hidden');
  openLayoutAnchorRect = null;
  setLayoutMode(LAYOUT_MODE.CLOSED);
  if (getActiveSiteConfig()) {
    schedulePosition(true);
  }
}

function openPanel() {
  if (!panelEl) {
    return;
  }

  const wasHidden = panelEl.classList.contains('promptly-hidden');
  panelEl.classList.remove('promptly-hidden');
  if (wasHidden) {
    openLayoutAnchorRect = captureOpenLayoutAnchorRect(true);
    setLayoutMode(LAYOUT_MODE.OPENING);
  } else if (floatingLayoutMode === LAYOUT_MODE.CLOSED) {
    setLayoutMode(LAYOUT_MODE.OPENING);
  }
  schedulePosition(true);
}

function resetPanelAnchor() {
  isPanelPinned = false;
  openLayoutAnchorRect = null;
  if (isPanelVisible()) {
    setLayoutMode(LAYOUT_MODE.OPENING);
  }
}

async function handleLogout() {
  if (isBusy) {
    return;
  }

  setBusy(true);
  try {
    await sendMessage({ type: 'PROMPTLY_AUTH_LOGOUT' });
  } catch {
    // Keep logout resilient even if background message fails.
  } finally {
    flowState.sessionId = null;
    flowState.hasAuthToken = false;
    flowState.questions = [];
    flowState.currentQuestionIndex = 0;
    flowState.answers = {};
    flowState.optimizedPrompt = '';
    flowState.promptDraft = '';
    flowState.authPassword = '';
    flowState.authError = '';
    flowState.libraryItems = [];
    flowState.librarySelectedSessionId = null;
    flowState.libraryPreviewText = '';
    flowState.libraryError = '';
    flowState.libraryCacheAt = 0;
    flowState.clientRequestId = '';
    flowState.resumeIntent = RESUME_INTENT.START_FLOW;
    flowState.phase = FLOW_PHASE.AUTH_FORM;
    setBusy(false);
    renderPanel();
    showToast('Logged out. Please sign in again.');
  }
}

function clampPanelTop(top) {
  const maxTop = Math.max(PANEL_EDGE_PADDING_PX, window.innerHeight - 120);
  return Math.min(Math.max(PANEL_EDGE_PADDING_PX, top), maxTop);
}

function clampOpenLayoutPanelLeft(left, companionWidth = 0) {
  const panelWidth = panelEl?.offsetWidth || 420;
  const reservedWidth = companionWidth > 0 ? companionWidth + OPEN_LAYOUT_BUTTON_GAP_PX : 0;
  const maxLeft = Math.max(
    PANEL_EDGE_PADDING_PX,
    window.innerWidth - panelWidth - reservedWidth - PANEL_EDGE_PADDING_PX,
  );
  return Math.min(Math.max(PANEL_EDGE_PADDING_PX, left), maxLeft);
}

function applyOpenLayout(panelTop, panelLeft, force = false) {
  if (!panelEl) {
    return;
  }

  const railWidth = buttonEl?.offsetWidth || actionRailEl?.offsetWidth || 36;
  const railHeight = buttonEl?.offsetHeight || actionRailEl?.offsetHeight || 36;
  const panelHeight = panelEl.offsetHeight || 280;
  const panelWidth = panelEl.offsetWidth || Math.min(420, window.innerWidth - PANEL_EDGE_PADDING_PX * 2);
  const nextTop = clampPanelTop(panelTop);
  const nextLeft = clampOpenLayoutPanelLeft(panelLeft, railWidth);
  const minButtonTop = nextTop + OPEN_LAYOUT_BUTTON_MIN_TOP_OFFSET_PX;
  const maxButtonTop = Math.max(
    minButtonTop,
    nextTop + panelHeight - railHeight - OPEN_LAYOUT_BUTTON_MIN_TOP_OFFSET_PX,
  );
  const preferredButtonTop =
    nextTop + Math.min(OPEN_LAYOUT_BUTTON_TOP_OFFSET_PX, panelHeight - railHeight - OPEN_LAYOUT_BUTTON_MIN_TOP_OFFSET_PX);
  const buttonTop = Math.min(Math.max(preferredButtonTop, minButtonTop), maxButtonTop);
  const buttonLeft = Math.max(
    PANEL_EDGE_PADDING_PX,
    Math.min(
      window.innerWidth - railWidth - PANEL_EDGE_PADDING_PX,
      nextLeft + panelWidth + OPEN_LAYOUT_BUTTON_GAP_PX,
    ),
  );

  panelEl.style.top = `${nextTop}px`;
  panelEl.style.left = `${nextLeft}px`;
  setRootPosition(buttonTop, buttonLeft, force);
  setLayoutMode(LAYOUT_MODE.OPEN);
}

function positionOpenLayout(force = false) {
  if (!panelEl || !rootEl) {
    return;
  }

  if (isPanelPinned) {
    const rect = panelEl.getBoundingClientRect();
    applyOpenLayout(rect.top, rect.left, force);
    return;
  }

  if (!openLayoutAnchorRect || floatingLayoutMode === LAYOUT_MODE.OPENING || force) {
    openLayoutAnchorRect = captureOpenLayoutAnchorRect(true) || openLayoutAnchorRect;
  }

  if (openLayoutAnchorRect) {
    const panelHeight = panelEl.offsetHeight || 280;
    const panelWidth = panelEl.offsetWidth || Math.min(420, window.innerWidth - PANEL_EDGE_PADDING_PX * 2);
    const defaultTop = openLayoutAnchorRect.top - panelHeight - PANEL_VERTICAL_GAP_PX;
    const defaultLeft = openLayoutAnchorRect.right - panelWidth;
    applyOpenLayout(defaultTop, defaultLeft, force);
    return;
  }

  const rect = panelEl.getBoundingClientRect();
  applyOpenLayout(rect.top, rect.left, force);
}

function handlePanelMouseMove(event) {
  if (!isDraggingPanel || !panelEl) {
    return;
  }

  const nextTop = event.clientY - panelDragOffsetY;
  const nextLeft = event.clientX - panelDragOffsetX;
  applyOpenLayout(nextTop, nextLeft, true);
}

function stopPanelDrag() {
  if (!isDraggingPanel) {
    return;
  }

  isDraggingPanel = false;
  document.removeEventListener('mousemove', handlePanelMouseMove, true);
  document.removeEventListener('mouseup', stopPanelDrag, true);
}

function beginPanelDrag(event) {
  if (!panelEl) {
    return;
  }

  const header = event.target instanceof Element ? event.target.closest('.promptly-panel-header') : null;
  if (!header) {
    return;
  }

  if (event.target instanceof Element && event.target.closest('button,input,textarea,label,a')) {
    return;
  }

  const rect = panelEl.getBoundingClientRect();
  isDraggingPanel = true;
  isPanelPinned = true;
  panelDragOffsetX = event.clientX - rect.left;
  panelDragOffsetY = event.clientY - rect.top;
  document.addEventListener('mousemove', handlePanelMouseMove, true);
  document.addEventListener('mouseup', stopPanelDrag, true);
  event.preventDefault();
}

function getQuestionId(question, index) {
  if (typeof question?.id === 'string' && question.id.trim()) {
    return question.id;
  }

  return `q_${index}`;
}

function getQuestionText(question) {
  if (typeof question?.question === 'string' && question.question.trim()) {
    return question.question;
  }

  if (typeof question?.text === 'string' && question.text.trim()) {
    return question.text;
  }

  return 'Question';
}

function getQuestionOptions(question) {
  if (!Array.isArray(question?.options)) {
    return [];
  }

  return question.options.filter((value) => typeof value === 'string' && value.trim());
}

function isMultiSelectQuestion(question) {
  const type = String(question?.type || '').toUpperCase();
  return type.includes('MULTI');
}

function getAnswerForQuestion(question, index) {
  const questionId = getQuestionId(question, index);

  if (!flowState.answers[questionId]) {
    flowState.answers[questionId] = {
      selected_options: [],
      other_text: '',
    };
  }

  return {
    questionId,
    answer: flowState.answers[questionId],
  };
}

function isQuestionAnswered(question, index) {
  const options = getQuestionOptions(question);
  const { answer } = getAnswerForQuestion(question, index);

  const selected = Array.isArray(answer.selected_options) ? answer.selected_options.filter((item) => item !== 'Other') : [];
  const otherText = typeof answer.other_text === 'string' ? answer.other_text.trim() : '';

  if (options.length === 0) {
    return Boolean(otherText);
  }

  return selected.length > 0 || Boolean(otherText);
}

function buildAnswersPayload() {
  return flowState.questions.map((question, index) => {
    const options = getQuestionOptions(question);
    const { questionId, answer } = getAnswerForQuestion(question, index);

    const selected = Array.isArray(answer.selected_options) ? answer.selected_options.filter((item) => item !== 'Other') : [];
    const otherText = typeof answer.other_text === 'string' ? answer.other_text.trim() : '';

    return {
      question_id: questionId,
      selected_options: options.length > 0 && selected.length > 0 ? selected : null,
      other_text: otherText || null,
    };
  });
}

function applySuggestion() {
  const composer = flowState.composerNode || findComposerElement(flowState.site, true);
  if (!composer) {
    showToast('Prompt box not found.', true);
    return;
  }

  const value = flowState.optimizedPrompt.trim();
  if (!value) {
    showToast('No optimized prompt to apply.', true);
    return;
  }

  const didWrite = writeComposerText(composer, value, flowState.site);
  if (!didWrite) {
    showToast('Could not apply prompt to this editor.', true);
    return;
  }

  showToast('Optimized prompt applied.');
  resetPanelAnchor();
  hidePanel();
}

async function copySuggestion() {
  const value = flowState.optimizedPrompt.trim();
  if (!value) {
    showToast('No optimized prompt to copy.', true);
    return;
  }

  try {
    await navigator.clipboard.writeText(value);
    showToast('Optimized prompt copied.');
  } catch {
    showToast('Clipboard copy failed.', true);
  }
}

function formatLibraryTimestamp(isoValue) {
  if (!isoValue) {
    return '';
  }

  const timeValue = Date.parse(isoValue);
  if (!Number.isFinite(timeValue)) {
    return '';
  }

  return new Date(timeValue).toLocaleString();
}

function getCachedLibraryItem(sessionId) {
  return flowState.libraryItems.find((item) => item.sessionId === sessionId) || null;
}

async function openLibraryPreview(sessionId) {
  if (isBusy || !sessionId) {
    return;
  }

  setBusy(true);
  flowState.libraryLoading = true;
  flowState.libraryError = '';
  flowState.phase = FLOW_PHASE.LIBRARY_LOADING;
  renderPanel();

  try {
    const cachedItem = getCachedLibraryItem(sessionId);
    const optimizedPrompt = cachedItem?.optimizedPrompt || (await fetchPromptLibraryResult(sessionId));

    flowState.libraryItems = flowState.libraryItems.map((item) =>
      item.sessionId === sessionId ? { ...item, optimizedPrompt } : item,
    );
    flowState.librarySelectedSessionId = sessionId;
    flowState.libraryPreviewText = optimizedPrompt;
    flowState.phase = FLOW_PHASE.LIBRARY_PREVIEW;
    flowState.libraryLoading = false;
    renderPanel();
  } catch (error) {
    if (isUnauthorizedError(error)) {
      transitionToAuthForm(error.message || 'Please sign in again.', RESUME_INTENT.OPEN_LIBRARY);
      return;
    }

    flowState.libraryLoading = false;
    flowState.libraryError = error instanceof Error ? error.message : 'Could not load prompt preview.';
    flowState.phase = FLOW_PHASE.LIBRARY_ERROR;
    renderPanel();
  } finally {
    setBusy(false);
    if (flowState.phase === FLOW_PHASE.AUTH_FORM) {
      renderPanel();
    }
  }
}

async function openPromptLibrary(forceRefresh = false, manageBusy = true) {
  if (manageBusy && isBusy) {
    return;
  }

  const site = getActiveSiteConfig();
  const composer = findComposerElement(site, true);
  if (site) {
    flowState.site = site;
  }
  if (composer) {
    flowState.composerNode = composer;
  }

  flowState.resumeIntent = RESUME_INTENT.OPEN_LIBRARY;

  try {
    const token = await ensureAuthenticated();
    if (!token) {
      return;
    }

    const isCacheFresh = Date.now() - flowState.libraryCacheAt < LIBRARY_CACHE_TTL_MS;
    if (!forceRefresh && flowState.libraryItems.length > 0 && isCacheFresh) {
      flowState.phase = FLOW_PHASE.LIBRARY_LIST;
      flowState.libraryError = '';
      renderPanel();
      return;
    }

    if (manageBusy) {
      setBusy(true);
    }
    flowState.libraryLoading = true;
    flowState.libraryError = '';
    flowState.phase = FLOW_PHASE.LIBRARY_LOADING;
    renderPanel();

    const items = await fetchPromptLibraryList();
    flowState.libraryItems = items;
    flowState.libraryLoading = false;
    flowState.libraryCacheAt = Date.now();
    flowState.phase = FLOW_PHASE.LIBRARY_LIST;
    renderPanel();
  } catch (error) {
    if (isUnauthorizedError(error)) {
      transitionToAuthForm(error.message || 'Please sign in again.', RESUME_INTENT.OPEN_LIBRARY);
      return;
    }

    flowState.libraryLoading = false;
    flowState.libraryError = error instanceof Error ? error.message : 'Could not load Prompt Library.';
    flowState.phase = FLOW_PHASE.LIBRARY_ERROR;
    renderPanel();
  } finally {
    if (manageBusy) {
      setBusy(false);
    }
    if (flowState.phase === FLOW_PHASE.AUTH_FORM) {
      renderPanel();
    }
  }
}

function setFlowError(message) {
  flowState.phase = FLOW_PHASE.ERROR;
  flowState.errorMessage = message;
  renderPanel();
}

function transitionToAuthForm(
  errorMessage = '',
  resumeIntent = RESUME_INTENT.RETRY_AFTER_401,
  options = {},
) {
  const preserveProgress = Boolean(options.preserveProgress);
  flowState.phase = FLOW_PHASE.AUTH_FORM;
  flowState.hasAuthToken = false;
  flowState.authError = errorMessage;
  flowState.resumeIntent = resumeIntent;

  if (!preserveProgress) {
    flowState.sessionId = null;
    flowState.questions = [];
    flowState.answers = {};
    flowState.currentQuestionIndex = 0;
    flowState.optimizedPrompt = '';
  }

  renderPanel();
}

function enterPromptConfirmation(promptText) {
  flowState.sessionId = null;
  flowState.clientRequestId = '';
  flowState.originalPrompt = '';
  flowState.promptDraft = String(promptText || '');
  flowState.questions = [];
  flowState.currentQuestionIndex = 0;
  flowState.answers = {};
  flowState.optimizedPrompt = '';
  flowState.errorMessage = '';
  flowState.authError = '';
  flowState.authPassword = '';
  flowState.resumeIntent = RESUME_INTENT.START_FLOW;
  flowState.phase = FLOW_PHASE.PROMPT_INPUT;
  resetPanelAnchor();
  renderPanel();
}

function renderPromptInputBody() {
  const authAssistHtml = flowState.hasAuthToken
    ? '<p class="promptly-status-text">Signed in. Continue when your prompt is ready.</p>'
    : `
      <div class="promptly-auth-actions">
        <button id="promptly-prompt-signin" type="button" class="promptly-secondary" ${isBusy ? 'disabled' : ''}>Sign in</button>
        <button id="promptly-prompt-google" type="button" class="promptly-secondary" ${
          isBusy ? 'disabled' : ''
        }>Continue with Google</button>
      </div>
    `;

  panelEl.innerHTML += `
    <p class="promptly-status-text">Review your prompt before optimization.</p>
    <textarea
      id="promptly-draft-prompt"
      class="promptly-panel-text"
      placeholder="Describe what you want the model to do..."
    >${escapeHtml(flowState.promptDraft || '')}</textarea>
    ${authAssistHtml}
    <div class="promptly-panel-actions">
      <button id="promptly-start-flow" type="button" class="promptly-primary" ${
        isBusy || !hasDraftPromptText() ? 'disabled' : ''
      }>Start optimization</button>
      <button id="promptly-cancel-flow" type="button" class="promptly-ghost">Close</button>
    </div>
  `;

  const draftInput = document.getElementById('promptly-draft-prompt');
  draftInput?.addEventListener('input', (event) => {
    flowState.promptDraft = event.target.value;
    updatePromptInputControls();
  });
  draftInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void handlePromptDraftSubmit();
    }
  });

  const startButton = document.getElementById('promptly-start-flow');
  startButton?.addEventListener('click', () => {
    void handlePromptDraftSubmit();
  });

  const closeButton = document.getElementById('promptly-cancel-flow');
  closeButton?.addEventListener('click', () => {
    flowState.phase = FLOW_PHASE.IDLE;
    resetPanelAnchor();
    hidePanel();
  });

  const promptSignInButton = document.getElementById('promptly-prompt-signin');
  promptSignInButton?.addEventListener('click', () => {
    flowState.resumeIntent = RESUME_INTENT.START_FLOW;
    flowState.phase = FLOW_PHASE.AUTH_FORM;
    flowState.authError = '';
    renderPanel();
  });

  const promptGoogleButton = document.getElementById('promptly-prompt-google');
  promptGoogleButton?.addEventListener('click', () => {
    flowState.resumeIntent = RESUME_INTENT.START_FLOW;
    void handleGoogleAuthLogin();
  });

  updatePromptInputControls();

  window.setTimeout(() => {
    draftInput?.focus();
  }, 0);
}

function renderAuthFormBody() {
  let helperText = 'Sign in to start prompt optimization.';
  if (flowState.resumeIntent === RESUME_INTENT.RETRY_AFTER_401) {
    helperText = 'Your session expired. Sign in again to continue.';
  } else if (flowState.resumeIntent === RESUME_INTENT.CONTINUE_OPTIMIZE) {
    helperText = 'Your session expired. Sign in again to finish optimization.';
  } else if (flowState.resumeIntent === RESUME_INTENT.OPEN_LIBRARY) {
    helperText = 'Sign in to view your Prompt Library.';
  }

  panelEl.innerHTML += `
    <div class="promptly-auth-form">
      <p class="promptly-status-text">${escapeHtml(helperText)}</p>
      <label for="promptly-auth-email" class="promptly-auth-label">Email</label>
      <input
        id="promptly-auth-email"
        type="email"
        class="promptly-auth-input"
        placeholder="you@example.com"
        value="${escapeHtml(flowState.authEmail)}"
        autocomplete="username"
      />
      <label for="promptly-auth-password" class="promptly-auth-label">Password</label>
      <input
        id="promptly-auth-password"
        type="password"
        class="promptly-auth-input"
        placeholder="Password"
        value="${escapeHtml(flowState.authPassword)}"
        autocomplete="current-password"
      />
      ${flowState.authError ? `<p class="promptly-auth-error">${escapeHtml(flowState.authError)}</p>` : ''}
      <div class="promptly-auth-actions">
        <button id="promptly-auth-signin" type="button" class="promptly-primary" ${isBusy ? 'disabled' : ''}>Sign in</button>
        <button id="promptly-auth-google" type="button" class="promptly-secondary" ${
          isBusy ? 'disabled' : ''
        }>Continue with Google</button>
      </div>
    </div>
  `;

  const emailInput = document.getElementById('promptly-auth-email');
  emailInput?.addEventListener('input', (event) => {
    flowState.authEmail = event.target.value;
  });

  const passwordInput = document.getElementById('promptly-auth-password');
  passwordInput?.addEventListener('input', (event) => {
    flowState.authPassword = event.target.value;
  });
  passwordInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleManualAuthLogin();
    }
  });

  const signInButton = document.getElementById('promptly-auth-signin');
  signInButton?.addEventListener('click', () => {
    void handleManualAuthLogin();
  });

  const googleButton = document.getElementById('promptly-auth-google');
  googleButton?.addEventListener('click', () => {
    void handleGoogleAuthLogin();
  });
}

function renderQuestionnaireBody() {
  const question = flowState.questions[flowState.currentQuestionIndex];
  const questionIndex = flowState.currentQuestionIndex;
  const total = flowState.questions.length;

  if (!question) {
    panelEl.innerHTML += '<p class="promptly-status-text">No questions generated.</p>';
    return;
  }

  const questionText = getQuestionText(question);
  const options = getQuestionOptions(question);
  const { questionId, answer } = getAnswerForQuestion(question, questionIndex);
  const isMulti = isMultiSelectQuestion(question);
  const selected = Array.isArray(answer.selected_options) ? answer.selected_options : [];
  const showTextInput = options.length === 0 || selected.includes('Other');

  const progressPct = Math.round(((questionIndex + 1) / Math.max(total, 1)) * 100);

  const optionsHtml = options
    .map((option) => {
      const isSelected = selected.includes(option);
      return `<button type="button" class="promptly-option${isSelected ? ' is-selected' : ''}" data-question-id="${escapeHtml(
        questionId,
      )}" data-option="${escapeHtml(option)}">${escapeHtml(option)}</button>`;
    })
    .join('');

  panelEl.innerHTML += `
    <div class="promptly-progress-row">
      <span>Question ${questionIndex + 1} of ${total}</span>
      <span>${progressPct}%</span>
    </div>
    <div class="promptly-progress-track"><div class="promptly-progress-fill" style="width:${progressPct}%"></div></div>
    <p class="promptly-question-text">${escapeHtml(questionText)}</p>
    ${options.length > 0 ? `<div class="promptly-options">${optionsHtml}</div>` : ''}
    ${
      showTextInput
        ? `<textarea id="promptly-answer-text" class="promptly-panel-text promptly-answer-text" placeholder="Your answer">${escapeHtml(
            answer.other_text || '',
          )}</textarea>`
        : ''
    }
    <div class="promptly-panel-actions">
      <button id="promptly-back-question" type="button" class="promptly-ghost" ${questionIndex === 0 ? 'disabled' : ''}>Back</button>
      ${
        questionIndex < total - 1
          ? '<button id="promptly-next-question" type="button" class="promptly-primary">Next</button>'
          : '<button id="promptly-submit-answers" type="button" class="promptly-primary">Optimize</button>'
      }
    </div>
  `;

  panelEl.querySelectorAll('.promptly-option').forEach((button) => {
    button.addEventListener('click', () => {
      const option = button.getAttribute('data-option') || '';
      const currentAnswer = flowState.answers[questionId] || { selected_options: [], other_text: '' };
      const currentSelected = Array.isArray(currentAnswer.selected_options) ? [...currentAnswer.selected_options] : [];
      const existing = currentSelected.includes(option);

      let nextSelected;
      if (isMulti) {
        nextSelected = existing ? currentSelected.filter((item) => item !== option) : [...currentSelected, option];
      } else {
        nextSelected = existing ? [] : [option];
      }

      flowState.answers[questionId] = {
        selected_options: nextSelected,
        other_text: nextSelected.includes('Other') ? currentAnswer.other_text || '' : '',
      };

      renderPanel();
    });
  });

  const answerTextEl = document.getElementById('promptly-answer-text');
  if (answerTextEl) {
    answerTextEl.addEventListener('input', (event) => {
      flowState.answers[questionId] = {
        selected_options: flowState.answers[questionId]?.selected_options || [],
        other_text: event.target.value,
      };
    });
  }

  const backBtn = document.getElementById('promptly-back-question');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      flowState.currentQuestionIndex = Math.max(0, flowState.currentQuestionIndex - 1);
      renderPanel();
    });
  }

  const nextBtn = document.getElementById('promptly-next-question');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (!isQuestionAnswered(question, questionIndex)) {
        showToast('Please answer this question before continuing.', true);
        return;
      }

      flowState.currentQuestionIndex = Math.min(flowState.questions.length - 1, flowState.currentQuestionIndex + 1);
      renderPanel();
    });
  }

  const submitBtn = document.getElementById('promptly-submit-answers');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      if (!isQuestionAnswered(question, questionIndex)) {
        showToast('Please answer this question before optimizing.', true);
        return;
      }

      if (!flowState.questions.every((item, idx) => isQuestionAnswered(item, idx))) {
        showToast('Please answer all questions.', true);
        return;
      }

      void handleOptimize();
    });
  }
}

function renderLibraryListBody() {
  if (flowState.libraryItems.length === 0) {
    panelEl.innerHTML += `
      <p class="promptly-status-text">No prompts yet.</p>
      <div class="promptly-panel-actions">
        <button id="promptly-library-close" type="button" class="promptly-ghost">Close</button>
      </div>
    `;

    const closeButton = document.getElementById('promptly-library-close');
    closeButton?.addEventListener('click', () => {
      flowState.phase = FLOW_PHASE.IDLE;
      resetPanelAnchor();
      hidePanel();
    });
    return;
  }

  const itemsHtml = flowState.libraryItems
    .map((item) => {
      return `
        <button type="button" class="promptly-library-item" data-session-id="${escapeHtml(item.sessionId)}">
          <span class="promptly-library-item-title">${escapeHtml(item.title)}</span>
          <span class="promptly-library-item-meta">${escapeHtml(formatLibraryTimestamp(item.createdAt))}</span>
        </button>
      `;
    })
    .join('');

  panelEl.innerHTML += `
    <div class="promptly-library-list">${itemsHtml}</div>
    <div class="promptly-panel-actions">
      <button id="promptly-library-refresh" type="button" class="promptly-secondary">Refresh</button>
      <button id="promptly-library-close" type="button" class="promptly-ghost">Close</button>
    </div>
  `;

  panelEl.querySelectorAll('.promptly-library-item').forEach((itemButton) => {
    itemButton.addEventListener('click', () => {
      const sessionId = itemButton.getAttribute('data-session-id') || '';
      void openLibraryPreview(sessionId);
    });
  });

  const refreshButton = document.getElementById('promptly-library-refresh');
  refreshButton?.addEventListener('click', () => {
    void openPromptLibrary(true);
  });

  const closeButton = document.getElementById('promptly-library-close');
  closeButton?.addEventListener('click', () => {
    flowState.phase = FLOW_PHASE.IDLE;
    resetPanelAnchor();
    hidePanel();
  });
}

function renderLibraryPreviewBody() {
  const selectedItem = getCachedLibraryItem(flowState.librarySelectedSessionId || '');

  panelEl.innerHTML += `
    <p class="promptly-status-text">${escapeHtml(selectedItem?.title || 'Prompt preview')}</p>
    <textarea class="promptly-panel-text promptly-library-preview" readonly>${escapeHtml(flowState.libraryPreviewText)}</textarea>
    <div class="promptly-panel-actions">
      <button id="promptly-library-back" type="button" class="promptly-ghost">Back</button>
      <button id="promptly-library-apply" type="button" class="promptly-primary">Apply</button>
    </div>
  `;

  const backButton = document.getElementById('promptly-library-back');
  backButton?.addEventListener('click', () => {
    flowState.phase = FLOW_PHASE.LIBRARY_LIST;
    flowState.libraryError = '';
    renderPanel();
  });

  const applyButton = document.getElementById('promptly-library-apply');
  applyButton?.addEventListener('click', () => {
    const composer = flowState.composerNode || findComposerElement(flowState.site, true);
    const value = flowState.libraryPreviewText.trim();

    if (!composer) {
      showToast('Prompt box not found.', true);
      return;
    }

    if (!value) {
      showToast('No prompt available to apply.', true);
      return;
    }

    const didWrite = writeComposerText(composer, value, flowState.site);
    if (!didWrite) {
      showToast('Could not apply prompt to this editor.', true);
      return;
    }

    showToast('Library prompt applied.');
    resetPanelAnchor();
    hidePanel();
  });
}

function renderResultBody() {
  panelEl.innerHTML += `
    <textarea id="promptly-optimized-text" class="promptly-panel-text">${escapeHtml(flowState.optimizedPrompt)}</textarea>
    <div class="promptly-panel-actions">
      <button id="promptly-copy-result" type="button" class="promptly-secondary">Copy</button>
      <button id="promptly-apply-result" type="button" class="promptly-primary">Apply</button>
      <button id="promptly-close-panel" type="button" class="promptly-ghost">Close</button>
    </div>
  `;

  const textArea = document.getElementById('promptly-optimized-text');
  textArea?.addEventListener('input', (event) => {
    flowState.optimizedPrompt = event.target.value;
  });

  const copyBtn = document.getElementById('promptly-copy-result');
  copyBtn?.addEventListener('click', () => {
    void copySuggestion();
  });

  const applyBtn = document.getElementById('promptly-apply-result');
  applyBtn?.addEventListener('click', applySuggestion);

  const closeBtn = document.getElementById('promptly-close-panel');
  closeBtn?.addEventListener('click', () => {
    flowState.phase = FLOW_PHASE.IDLE;
    resetPanelAnchor();
    hidePanel();
  });
}

function renderPanel() {
  if (!panelEl) {
    return;
  }

  if (flowState.phase === FLOW_PHASE.IDLE) {
    hidePanel();
    return;
  }

  openPanel();

  const titleByPhase = {
    [FLOW_PHASE.PROMPT_INPUT]: 'Optimize Prompt',
    [FLOW_PHASE.AUTH_FORM]: 'Sign In',
    [FLOW_PHASE.AUTH]: 'Authentication',
    [FLOW_PHASE.CREATING]: 'Preparing Session',
    [FLOW_PHASE.QUESTIONNAIRE]: 'Questionnaire',
    [FLOW_PHASE.OPTIMIZING]: 'Optimizing Prompt',
    [FLOW_PHASE.RESULT]: 'Optimized Prompt',
    [FLOW_PHASE.LIBRARY_LOADING]: 'Prompt Library',
    [FLOW_PHASE.LIBRARY_LIST]: 'Prompt Library',
    [FLOW_PHASE.LIBRARY_PREVIEW]: 'Prompt Library',
    [FLOW_PHASE.LIBRARY_ERROR]: 'Prompt Library',
    [FLOW_PHASE.ERROR]: 'Error',
  };

  panelEl.innerHTML = `
    <div class="promptly-panel-header" title="Drag to move">
      <span class="promptly-site-chip">${escapeHtml(flowState.site?.label || 'Promptly')}</span>
      <span class="promptly-panel-title">${escapeHtml(titleByPhase[flowState.phase] || 'Promptly')}</span>
      <button id="promptly-panel-logout" type="button" class="promptly-logout">Logout</button>
      <button id="promptly-panel-x" type="button" class="promptly-x">×</button>
    </div>
  `;

  const closeX = () => {
    flowState.phase = FLOW_PHASE.IDLE;
    resetPanelAnchor();
    hidePanel();
  };

  if (flowState.phase === FLOW_PHASE.AUTH_FORM) {
    renderAuthFormBody();
  } else if (flowState.phase === FLOW_PHASE.PROMPT_INPUT) {
    renderPromptInputBody();
  } else if (flowState.phase === FLOW_PHASE.AUTH) {
    panelEl.innerHTML += '<p class="promptly-status-text">Signing you in with Promptly...</p>';
  } else if (flowState.phase === FLOW_PHASE.CREATING) {
    panelEl.innerHTML += '<p class="promptly-status-text">Creating session and generating questions...</p>';
  } else if (flowState.phase === FLOW_PHASE.OPTIMIZING) {
    panelEl.innerHTML += '<p class="promptly-status-text">Generating optimized prompt...</p>';
  } else if (flowState.phase === FLOW_PHASE.LIBRARY_LOADING) {
    panelEl.innerHTML += '<p class="promptly-status-text">Loading your saved prompts...</p>';
  } else if (flowState.phase === FLOW_PHASE.LIBRARY_LIST) {
    renderLibraryListBody();
  } else if (flowState.phase === FLOW_PHASE.LIBRARY_PREVIEW) {
    renderLibraryPreviewBody();
  } else if (flowState.phase === FLOW_PHASE.LIBRARY_ERROR) {
    panelEl.innerHTML += `
      <p class="promptly-status-text promptly-error-text">${escapeHtml(flowState.libraryError || 'Could not load Prompt Library.')}</p>
      <div class="promptly-panel-actions">
        <button id="promptly-library-retry" type="button" class="promptly-secondary">Retry</button>
        <button id="promptly-library-close" type="button" class="promptly-ghost">Close</button>
      </div>
    `;

    const retryButton = document.getElementById('promptly-library-retry');
    retryButton?.addEventListener('click', () => {
      void openPromptLibrary(true);
    });

    const closeButton = document.getElementById('promptly-library-close');
    closeButton?.addEventListener('click', closeX);
  } else if (flowState.phase === FLOW_PHASE.QUESTIONNAIRE) {
    renderQuestionnaireBody();
  } else if (flowState.phase === FLOW_PHASE.RESULT) {
    renderResultBody();
  } else if (flowState.phase === FLOW_PHASE.ERROR) {
    panelEl.innerHTML += `
      <p class="promptly-status-text promptly-error-text">${escapeHtml(flowState.errorMessage || 'Something went wrong.')}</p>
      <div class="promptly-panel-actions">
        <button id="promptly-close-panel" type="button" class="promptly-ghost">Close</button>
      </div>
    `;

    const closeBtn = document.getElementById('promptly-close-panel');
    closeBtn?.addEventListener('click', closeX);
  }

  const panelX = document.getElementById('promptly-panel-x');
  panelX?.addEventListener('click', closeX);
  const panelLogout = document.getElementById('promptly-panel-logout');
  panelLogout?.addEventListener('click', () => {
    void handleLogout();
  });
}

async function startFlowFromPrompt(promptText) {
  const originalPrompt = String(promptText || '').trim();
  if (!originalPrompt) {
    flowState.phase = FLOW_PHASE.PROMPT_INPUT;
    flowState.errorMessage = '';
    renderPanel();
    return;
  }

  flowState.sessionId = null;
  flowState.originalPrompt = originalPrompt;
  flowState.promptDraft = originalPrompt;
  flowState.questions = [];
  flowState.answers = {};
  flowState.currentQuestionIndex = 0;
  flowState.optimizedPrompt = '';
  flowState.errorMessage = '';
  flowState.authError = '';
  flowState.authPassword = '';
  flowState.clientRequestId = generateClientRequestId();
  flowState.resumeIntent = RESUME_INTENT.START_FLOW;
  resetPanelAnchor();

  try {
    const token = await ensureAuthenticated();
    if (!token) {
      return;
    }

    await startSessionFlow(true);
  } catch (error) {
    setFlowError(error instanceof Error ? error.message : 'Failed to start Promptly flow.');
  }
}

async function handlePromptDraftSubmit() {
  if (isBusy) {
    return;
  }

  const draftPrompt = String(flowState.promptDraft || '').trim();
  if (!draftPrompt) {
    showToast('Enter a prompt to continue.', true);
    const draftInput = document.getElementById('promptly-draft-prompt');
    draftInput?.focus();
    return;
  }

  await startFlowFromPrompt(draftPrompt);
}

async function startSessionFlow(manageBusy = true) {
  if (manageBusy && isBusy) {
    return;
  }

  if (!flowState.originalPrompt.trim()) {
    setFlowError('Missing prompt text. Please try again.');
    return;
  }

  if (manageBusy) {
    setBusy(true);
  }

  try {
    flowState.phase = FLOW_PHASE.CREATING;
    renderPanel();

    const requestId = flowState.clientRequestId || generateClientRequestId();
    flowState.clientRequestId = requestId;
    const sessionId = await createSession(flowState.originalPrompt, requestId);
    flowState.sessionId = sessionId;

    const questions = await fetchQuestionnaireWithRecovery(sessionId);
    flowState.questions = questions;

    if (questions.length === 0) {
      await submitAnswers(sessionId, []);
      flowState.optimizedPrompt = await optimizeSession(sessionId);
      flowState.phase = FLOW_PHASE.RESULT;
      renderPanel();
      return;
    }

    flowState.phase = FLOW_PHASE.QUESTIONNAIRE;
    renderPanel();
  } catch (error) {
    if (isUnauthorizedError(error)) {
      transitionToAuthForm(error.message || 'Please sign in again.');
      return;
    }

    setFlowError(error instanceof Error ? error.message : 'Failed to start Promptly flow.');
  } finally {
    if (manageBusy) {
      setBusy(false);
      if (flowState.phase === FLOW_PHASE.AUTH_FORM) {
        renderPanel();
      }
    }
  }
}

async function resumeAfterAuth() {
  if (flowState.resumeIntent === RESUME_INTENT.OPEN_LIBRARY) {
    await openPromptLibrary(true, false);
    return;
  }

  if (flowState.resumeIntent === RESUME_INTENT.CONTINUE_OPTIMIZE) {
    await handleOptimize(false);
    return;
  }

  const hasPrompt = Boolean(String(flowState.originalPrompt || '').trim());
  if (!hasPrompt) {
    flowState.phase = FLOW_PHASE.PROMPT_INPUT;
    flowState.authError = '';
    flowState.errorMessage = '';
    renderPanel();
    return;
  }

  await startSessionFlow(false);
}

async function handleManualAuthLogin() {
  if (isBusy) {
    return;
  }

  const email = flowState.authEmail.trim();
  const password = flowState.authPassword;

  if (!email || !email.includes('@') || !password) {
    flowState.authError = 'Enter a valid email and password.';
    renderPanel();
    return;
  }

  setBusy(true);

  try {
    flowState.phase = FLOW_PHASE.AUTH;
    flowState.authError = '';
    renderPanel();

    const login = await sendMessage({
      type: 'PROMPTLY_AUTH_LOGIN_PASSWORD',
      email,
      password,
    });

    if (!login?.ok || !login.token) {
      throw createPromptlyError(login?.error);
    }

    flowState.hasAuthToken = true;
    flowState.authPassword = '';
    await resumeAfterAuth();
  } catch (error) {
    flowState.hasAuthToken = false;
    flowState.phase = FLOW_PHASE.AUTH_FORM;
    flowState.authError = getAuthErrorMessage(error, 'Manual sign-in failed.');
    renderPanel();
  } finally {
    setBusy(false);
    if (flowState.phase === FLOW_PHASE.AUTH_FORM || flowState.phase === FLOW_PHASE.PROMPT_INPUT) {
      renderPanel();
    }
  }
}

async function handleGoogleAuthLogin() {
  if (isBusy) {
    return;
  }

  setBusy(true);

  try {
    flowState.phase = FLOW_PHASE.AUTH;
    flowState.authError = '';
    renderPanel();

    const login = await sendMessage({ type: 'PROMPTLY_AUTH_LOGIN' });
    if (!login?.ok || !login.token) {
      throw createPromptlyError(login?.error);
    }

    flowState.hasAuthToken = true;
    flowState.authPassword = '';
    await resumeAfterAuth();
  } catch (error) {
    flowState.hasAuthToken = false;
    flowState.phase = FLOW_PHASE.AUTH_FORM;
    flowState.authError = getAuthErrorMessage(error, 'Google sign-in failed.');
    renderPanel();
  } finally {
    setBusy(false);
    if (flowState.phase === FLOW_PHASE.AUTH_FORM || flowState.phase === FLOW_PHASE.PROMPT_INPUT) {
      renderPanel();
    }
  }
}

async function runBackendQuestionnaireFlow() {
  if (isBusy) {
    return;
  }

  const site = getActiveSiteConfig();
  const composer = findComposerElement(site, true);

  if (!site) {
    showToast('No supported LLM prompt box found on this page.', true);
    return;
  }

  flowState.site = site;
  flowState.composerNode = composer || null;
  await refreshAuthTokenState();
  const originalPrompt = composer ? readComposerText(composer, site).trim() : '';
  enterPromptConfirmation(originalPrompt);

  if (isSuspiciousAutoCapturedPrompt(originalPrompt, composer)) {
    showToast('Review prompt text before starting.', false);
  }
}

async function handleOptimize(manageBusy = true) {
  if (manageBusy && isBusy) {
    return;
  }

  if (!flowState.sessionId) {
    setFlowError('Missing backend session. Please start again.');
    return;
  }

  if (manageBusy) {
    setBusy(true);
  }

  try {
    flowState.phase = FLOW_PHASE.OPTIMIZING;
    renderPanel();

    const answers = buildAnswersPayload();
    await submitAnswers(flowState.sessionId, answers);
    const optimizedPrompt = await optimizeSession(flowState.sessionId);

    flowState.optimizedPrompt = optimizedPrompt;
    flowState.phase = FLOW_PHASE.RESULT;
    renderPanel();
  } catch (error) {
    if (isUnauthorizedError(error)) {
      transitionToAuthForm(error.message || 'Please sign in again.', RESUME_INTENT.CONTINUE_OPTIMIZE, {
        preserveProgress: true,
      });
      return;
    }

    setFlowError(error instanceof Error ? error.message : 'Failed to optimize prompt.');
  } finally {
    if (manageBusy) {
      setBusy(false);
      if (flowState.phase === FLOW_PHASE.AUTH_FORM) {
        renderPanel();
      }
    }
  }
}

function isUsableComposerAnchorRect(rect) {
  return (
    rect.width >= MIN_COMPOSER_ANCHOR_WIDTH_PX &&
    rect.height >= MIN_COMPOSER_ANCHOR_HEIGHT_PX &&
    rect.bottom >= -24 &&
    rect.top <= window.innerHeight + 24
  );
}

function getComposerAnchorNode(composer, site) {
  if (!(composer instanceof HTMLElement)) {
    return null;
  }

  const selectorsBySite = {
    chatgpt: ['[data-testid*="composer"]', 'form'],
    claude: ['[data-testid*="composer"]', 'form'],
    gemini: ['rich-textarea', 'form'],
    grok: ['[data-testid*="composer"]', 'form'],
    perplexity: ['[data-testid*="composer"]', '[data-testid*="follow"]', 'form'],
    deepseek: ['[data-testid*="composer"]', 'form'],
  };

  const defaultSelectors = [
    '[data-testid*="composer"]',
    '[data-testid*="chat-input"]',
    '[data-testid*="prompt"]',
    '[class*="composer"]',
    '[class*="prompt"]',
    'form',
    '[role="form"]',
  ];

  const selectorCandidates = [...(selectorsBySite[site?.key] || []), ...defaultSelectors];
  for (const selector of selectorCandidates) {
    let node = null;
    try {
      node = composer.closest(selector);
    } catch {
      node = null;
    }

    if (!(node instanceof HTMLElement)) {
      continue;
    }

    const rect = node.getBoundingClientRect();
    if (isUsableComposerAnchorRect(rect)) {
      return node;
    }
  }

  return null;
}

function getComposerAnchorRect(composer, site) {
  if (!(composer instanceof HTMLElement)) {
    return null;
  }

  const anchorNode = getComposerAnchorNode(composer, site);
  const rect = (anchorNode || composer).getBoundingClientRect();
  composerDebug('composerAnchorRect', {
    site: site?.key || 'unknown',
    source: anchorNode ? anchorNode.tagName.toLowerCase() : 'composer',
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  });
  return rect;
}

function isUsableFallbackAnchorRect(rect) {
  return (
    rect.width >= MIN_COMPOSER_ANCHOR_WIDTH_PX &&
    rect.height >= MIN_COMPOSER_ANCHOR_HEIGHT_PX &&
    rect.bottom >= -8 &&
    rect.top <= window.innerHeight + 8
  );
}

function findClaudeFallbackAnchorRect() {
  const selectors = [
    '[data-testid*="composer" i]',
    '[class*="composer" i]',
    'main form',
    'form',
    '[role="form"]',
  ];
  let bestRect = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  queryAllWithShadow(selectors).forEach((node) => {
    if (!(node instanceof HTMLElement)) {
      return;
    }

    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return;
    }

    const rect = node.getBoundingClientRect();
    if (!isUsableFallbackAnchorRect(rect)) {
      return;
    }

    let score = 0;
    score += rect.top > window.innerHeight * 0.35 ? 1_100 : -700;
    score += Math.min(rect.width, window.innerWidth);
    score -= rect.height * 0.8;

    if (node.querySelector('textarea,[contenteditable],[data-placeholder],button[type="submit"],[data-testid*="send"]')) {
      score += 700;
    }

    if (node.closest('header,nav,[role="navigation"],aside')) {
      score -= 1_400;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRect = rect;
    }
  });

  composerDebug('claudeFallbackAnchor', {
    found: Boolean(bestRect),
    width: bestRect ? Math.round(bestRect.width) : 0,
    height: bestRect ? Math.round(bestRect.height) : 0,
  });
  return bestRect;
}

function findFallbackAnchorRect(site) {
  if (site?.key === 'claude') {
    return findClaudeFallbackAnchorRect();
  }

  return null;
}

function setRootPosition(top, left, force = false) {
  if (!rootEl) {
    return;
  }

  const nextTop = Math.round(top);
  const nextLeft = Math.round(left);
  const topDelta = lastRootTopPx === null ? Number.POSITIVE_INFINITY : Math.abs(nextTop - lastRootTopPx);
  const leftDelta = lastRootLeftPx === null ? Number.POSITIVE_INFINITY : Math.abs(nextLeft - lastRootLeftPx);

  if (!force && topDelta < 2 && leftDelta < 2) {
    return;
  }

  lastRootTopPx = nextTop;
  lastRootLeftPx = nextLeft;
  rootEl.style.top = `${nextTop}px`;
  rootEl.style.left = `${nextLeft}px`;
}

function positionFloatingButton(force = false) {
  ensureFloatingUiMounted();

  const now = Date.now();
  if (!force && now - lastPositionRunAt < POSITION_THROTTLE_MS) {
    return;
  }
  lastPositionRunAt = now;

  const currentRoutePathKey = `${window.location.pathname}${window.location.search}`;
  if (currentRoutePathKey !== lastRoutePathKey) {
    lastRoutePathKey = currentRoutePathKey;
    invalidateComposerCache();
    composerDebug('routePathChanged', { path: currentRoutePathKey });
  }

  const site = getActiveSiteConfig();
  if (!site) {
    invalidateComposerCache();
    lastEligibilityStateKey = '';
    lastComposerSeenAt = 0;
    lastRootTopPx = null;
    lastRootLeftPx = null;
    rootEl?.classList.add('promptly-hidden');
    rootEl?.classList.remove('promptly-library-visible');
    flowState.phase = FLOW_PHASE.IDLE;
    hidePanel();
    return;
  }

  const eligibility = evaluatePageEligibility(site);
  const eligibilityStateKey = `${site.key}:${eligibility.blockedRoute ? '1' : '0'}:${eligibility.blockingOverlay ? '1' : '0'}`;
  if (eligibilityStateKey !== lastEligibilityStateKey) {
    lastEligibilityStateKey = eligibilityStateKey;
    invalidateComposerCache();
  }

  if (!shouldShowPromptlyForPage(site, eligibility)) {
    flowState.site = site;
    flowState.composerNode = null;
    lastComposerSeenAt = 0;
    lastRootTopPx = null;
    lastRootLeftPx = null;
    rootEl?.classList.add('promptly-hidden');
    rootEl?.classList.remove('promptly-library-visible');
    flowState.phase = FLOW_PHASE.IDLE;
    hidePanel();
    return;
  }

  if (isPanelVisible()) {
    flowState.site = site;
    positionOpenLayout(force);
    return;
  }

  const composer = findComposerElement(site, force);
  if (!rootEl) {
    return;
  }

  if (!composer) {
    flowState.site = site;
    flowState.composerNode = null;
    const fallbackAnchorRect = findFallbackAnchorRect(site);
    if (fallbackAnchorRect) {
      const railWidth = actionRailEl?.offsetWidth || 40;
      const railHeight = actionRailEl?.offsetHeight || 36;
      const minTopInsideComposer = fallbackAnchorRect.top + 2;
      const maxTopInsideComposer = fallbackAnchorRect.bottom - railHeight - 2;
      let desiredTop = fallbackAnchorRect.top + (fallbackAnchorRect.height - railHeight) / 2;
      if (maxTopInsideComposer >= minTopInsideComposer) {
        desiredTop = Math.max(minTopInsideComposer, Math.min(maxTopInsideComposer, desiredTop));
      }
      const maxTop = window.innerHeight - railHeight - PANEL_EDGE_PADDING_PX;
      const top = Math.max(PANEL_EDGE_PADDING_PX, Math.min(maxTop, desiredTop));
      const placementRight = Math.max(
        fallbackAnchorRect.left + railWidth + BUTTON_INSET_PX,
        fallbackAnchorRect.right - BUTTON_INSET_PX,
      );
      const left = Math.max(
        PANEL_EDGE_PADDING_PX,
        Math.min(window.innerWidth - railWidth - PANEL_EDGE_PADDING_PX, placementRight - railWidth),
      );
      rootEl.classList.remove('promptly-hidden');
      setRootPosition(top, left, force);
      return;
    }
    if (Date.now() - lastComposerSeenAt < COMPOSER_MISS_GRACE_MS) {
      schedulePosition(true);
      return;
    }
    rootEl.classList.add('promptly-hidden');
    rootEl.classList.remove('promptly-library-visible');
    return;
  }

  flowState.site = site;
  flowState.composerNode = composer;
  lastComposerSeenAt = Date.now();

  const composerRect = composer.getBoundingClientRect();
  const controlRect = findRightmostComposerControlRect(composer);
  const railWidth = actionRailEl?.offsetWidth || 40;
  const railHeight = actionRailEl?.offsetHeight || 36;
  const minTopInsideComposer = composerRect.top + 2;
  const maxTopInsideComposer = composerRect.bottom - railHeight - 2;
  let desiredTop = composerRect.top + (composerRect.height - railHeight) / 2;
  if (maxTopInsideComposer >= minTopInsideComposer) {
    desiredTop = Math.max(minTopInsideComposer, Math.min(maxTopInsideComposer, desiredTop));
  }
  const maxTop = window.innerHeight - railHeight - PANEL_EDGE_PADDING_PX;
  const top = Math.max(PANEL_EDGE_PADDING_PX, Math.min(maxTop, desiredTop));
  let placementRight = composerRect.right - BUTTON_INSET_PX;
  if (controlRect && controlRect.left > composerRect.left + 72) {
    placementRight = Math.min(placementRight, controlRect.left - BUTTON_CONTROL_GAP_PX);
  }
  placementRight = Math.max(composerRect.left + railWidth + BUTTON_INSET_PX, placementRight);
  const left = Math.max(
    PANEL_EDGE_PADDING_PX,
    Math.min(window.innerWidth - railWidth - PANEL_EDGE_PADDING_PX, placementRight - railWidth),
  );

  rootEl.classList.remove('promptly-hidden');
  setRootPosition(top, left, force);
}

function schedulePosition(force = false) {
  pendingForce = pendingForce || force;
  if (rafScheduled) {
    return;
  }

  rafScheduled = true;
  window.requestAnimationFrame(() => {
    rafScheduled = false;
    const runForce = pendingForce;
    pendingForce = false;
    positionFloatingButton(runForce);
  });
}

function createFloatingUi() {
  if (document.getElementById(ROOT_ID)) {
    rootEl = document.getElementById(ROOT_ID);
    actionRailEl = document.getElementById(ACTION_RAIL_ID);
    buttonEl = document.getElementById(BUTTON_ID);
    libraryButtonEl = document.getElementById(LIBRARY_BUTTON_ID);
    toastEl = document.getElementById(TOAST_ID);
    panelEl = document.getElementById(PANEL_ID);
    return;
  }

  rootEl = document.createElement('div');
  rootEl.id = ROOT_ID;
  rootEl.className = 'promptly-hidden';

  actionRailEl = document.createElement('div');
  actionRailEl.id = ACTION_RAIL_ID;

  buttonEl = document.createElement('button');
  buttonEl.id = BUTTON_ID;
  buttonEl.type = 'button';
  buttonEl.title = 'Promptly Optimize';
  buttonEl.setAttribute('aria-label', 'Promptly Optimize');
  buttonEl.innerHTML = '<span class="promptly-glyph">P</span>';
  buttonEl.addEventListener('click', () => {
    void runBackendQuestionnaireFlow();
  });
  buttonEl.addEventListener('mouseenter', showLibraryAction);
  buttonEl.addEventListener('focus', showLibraryAction);
  buttonEl.addEventListener('blur', hideLibraryActionSoon);

  libraryButtonEl = document.createElement('button');
  libraryButtonEl.id = LIBRARY_BUTTON_ID;
  libraryButtonEl.type = 'button';
  libraryButtonEl.title = 'Prompt Library';
  libraryButtonEl.setAttribute('aria-label', 'Prompt Library');
  libraryButtonEl.innerHTML = `
    <span class="promptly-library-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M4 5.5a2.5 2.5 0 0 1 2.5-2.5H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15z"></path>
        <path d="M6.5 18A2.5 2.5 0 0 0 4 20.5"></path>
      </svg>
    </span>
    <span class="promptly-library-label">Prompt Library</span>
  `;
  libraryButtonEl.addEventListener('click', () => {
    void openPromptLibrary();
  });
  libraryButtonEl.addEventListener('mouseenter', showLibraryAction);
  libraryButtonEl.addEventListener('focus', showLibraryAction);
  libraryButtonEl.addEventListener('blur', hideLibraryActionSoon);

  toastEl = document.createElement('div');
  toastEl.id = TOAST_ID;
  toastEl.className = 'promptly-hidden';

  panelEl = document.createElement('div');
  panelEl.id = PANEL_ID;
  panelEl.className = 'promptly-hidden';
  panelEl.addEventListener('mousedown', beginPanelDrag, true);

  actionRailEl.addEventListener('mouseenter', showLibraryAction);
  actionRailEl.addEventListener('mouseleave', hideLibraryActionSoon);
  actionRailEl.appendChild(buttonEl);
  actionRailEl.appendChild(libraryButtonEl);

  rootEl.appendChild(panelEl);
  rootEl.appendChild(actionRailEl);
  rootEl.appendChild(toastEl);
  document.body.appendChild(rootEl);
}

function ensureFloatingUiMounted() {
  if (!(document.body instanceof HTMLElement)) {
    return;
  }

  const existingRoot = document.getElementById(ROOT_ID);
  if (!existingRoot || !rootEl || !rootEl.isConnected) {
    createFloatingUi();
    return;
  }

  if (!existingRoot.isConnected) {
    createFloatingUi();
  }
}

function setupObservers() {
  const observer = new MutationObserver((mutations) => {
    if (isPanelVisible()) {
      return;
    }

    const hasExternalMutation = mutations.some((mutation) => {
      if (!(mutation.target instanceof Node) || !rootEl) {
        return true;
      }

      return mutation.target !== rootEl && !rootEl.contains(mutation.target);
    });

    if (!hasExternalMutation) {
      return;
    }

    schedulePosition();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  window.addEventListener('resize', () => schedulePosition(true), { passive: true });
  window.addEventListener(
    'scroll',
    () => {
      if (isPanelVisible()) {
        return;
      }

      schedulePosition();
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    'focusin',
    (event) => {
      if (isPanelVisible()) {
        return;
      }

      const target = resolveComposerRoot(event.target);
      if (!target || !isEditableComposerNode(target)) {
        return;
      }

      invalidateComposerCache();
      schedulePosition(true);
    },
    true,
  );
  window.addEventListener('popstate', () => {
    invalidateComposerCache();
    schedulePosition(true);
  });
  window.setInterval(() => {
    if (isPanelVisible()) {
      return;
    }

    schedulePosition();
  }, POSITION_RECHECK_INTERVAL_MS);
}

function shouldRunInCurrentFrame() {
  if (window.top === window) {
    return true;
  }

  try {
    const frameEl = window.frameElement;
    if (!(frameEl instanceof HTMLElement)) {
      return false;
    }

    const rect = frameEl.getBoundingClientRect();
    return rect.width >= MIN_FRAME_WIDTH_PX && rect.height >= MIN_FRAME_HEIGHT_PX;
  } catch {
    return false;
  }
}

function boot() {
  if (!shouldRunInCurrentFrame()) {
    return;
  }

  ensureFloatingUiMounted();
  schedulePosition(true);
  setupObservers();
}

boot();
