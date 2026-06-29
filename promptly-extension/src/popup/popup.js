/**
 * Popup UI controller for Promptly extension.
 *
 * This module renders UI and orchestrates backend calls only.
 * It does not implement engine or business logic.
 */

import {
  loginWithGoogle,
  logout,
  getStoredToken,
  STORAGE_KEYS,
  readStorageValues,
  writeStorageValues,
} from '../auth/supabase.js';
import {
  BackendError,
  createSession,
  fetchQuestionnaire,
  submitAnswers,
  optimizeSession,
  requestRefinement,
  submitRating,
  fetchSessionResult,
} from '../api/backend.js';

const STEPS = {
  LOGIN: 'login',
  PROMPT: 'prompt',
  QUESTIONNAIRE: 'questionnaire',
  RESULT: 'result',
};

const state = {
  sessionId: null,
  questions: [],
  currentQuestionIndex: 0,
  answers: {},
  promptVersion: 1,
  authToken: null,
  currentStep: STEPS.LOGIN,
  draftPrompt: '',
  intentMode: 'AUTO',
  optimizedPromptV1: '',
  optimizedPromptV2: '',
  editablePrompt: '',
  hasRequestedRefinement: false,
  offlineBannerVisible: false,
  rating: 0,
  feedback: '',
  ratingSubmitted: false,
  isBusy: false,
  errorMessage: '',
};

const elements = {
  loginView: document.getElementById('login-view'),
  promptView: document.getElementById('prompt-view'),
  questionnaireView: document.getElementById('questionnaire-view'),
  resultView: document.getElementById('result-view'),
  ratingView: document.getElementById('rating-view'),
  offlineBanner: document.getElementById('offline-banner'),
  errorBanner: document.getElementById('error-banner'),
  offlineRetryButton: document.getElementById('offline-retry-button'),

  loginButton: document.getElementById('login-button'),
  logoutButton: document.getElementById('logout-button'),
  promptInput: document.getElementById('prompt-input'),
  intentSelect: document.getElementById('intent-select'),
  submitPromptButton: document.getElementById('submit-prompt-button'),

  questionProgressLabel: document.getElementById('question-progress-label'),
  questionProgressBar: document.getElementById('question-progress-bar'),
  questionTitle: document.getElementById('question-title'),
  questionOptions: document.getElementById('question-options'),
  questionTextLabel: document.getElementById('question-text-label'),
  questionTextInput: document.getElementById('question-text-input'),
  previousQuestionButton: document.getElementById('previous-question-button'),
  nextQuestionButton: document.getElementById('next-question-button'),
  submitAnswersButton: document.getElementById('submit-answers-button'),

  resultTitle: document.getElementById('result-title'),
  promptVersionChip: document.getElementById('prompt-version-chip'),
  optimizedPromptInput: document.getElementById('optimized-prompt-input'),
  copyResultButton: document.getElementById('copy-result-button'),
  refineOnceButton: document.getElementById('refine-once-button'),

  ratingStars: Array.from(document.querySelectorAll('.star-button')),
  feedbackInput: document.getElementById('feedback-input'),
  submitRatingButton: document.getElementById('submit-rating-button'),
  ratingSuccessMessage: document.getElementById('rating-success-message'),
};

let retryAction = null;
let persistTimerId = null;

function setElementVisibility(element, isVisible) {
  if (!element) {
    return;
  }

  element.classList.toggle('is-hidden', !isVisible);
}

function setError(message) {
  state.errorMessage = message || '';
}

function clearError() {
  setError('');
}

function showOfflineBanner(retryHandler) {
  state.offlineBannerVisible = true;
  retryAction = typeof retryHandler === 'function' ? retryHandler : null;
}

function hideOfflineBanner() {
  state.offlineBannerVisible = false;
  retryAction = null;
}

function parseApiError(error) {
  if (error instanceof BackendError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Unexpected error.';
}

function extractPromptText(payload) {
  if (!payload || typeof payload !== 'object') {
    return '';
  }

  return (
    payload.optimized_prompt ||
    payload.refined_prompt ||
    payload.prompt ||
    payload.prompt_text ||
    ''
  );
}

function getCurrentQuestion() {
  return state.questions[state.currentQuestionIndex] ?? null;
}

function getQuestionId(question, fallbackIndex) {
  if (typeof question?.id === 'string' && question.id.trim()) {
    return question.id;
  }

  return `question-${fallbackIndex}`;
}

function getQuestionTitle(question) {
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

  return question.options.filter((option) => typeof option === 'string' && option.trim().length > 0);
}

function isSingleSelectQuestion(question) {
  const type = typeof question?.type === 'string' ? question.type.toUpperCase() : '';
  return type.includes('SINGLE');
}

function ensureQuestionAnswer(question, index) {
  const questionId = getQuestionId(question, index);

  if (!state.answers[questionId]) {
    state.answers[questionId] = {
      selected_options: null,
      other_text: null,
    };
  }

  return {
    questionId,
    answer: state.answers[questionId],
  };
}

function isQuestionAnswered(question, index) {
  const options = getQuestionOptions(question);
  const { answer } = ensureQuestionAnswer(question, index);
  const selected = Array.isArray(answer.selected_options)
    ? answer.selected_options.filter((option) => option !== 'Other')
    : [];
  const hasOtherText = typeof answer.other_text === 'string' && answer.other_text.trim().length > 0;

  if (options.length === 0) {
    return hasOtherText;
  }

  return selected.length > 0 || hasOtherText;
}

function isCurrentQuestionAnswered() {
  const question = getCurrentQuestion();
  if (!question) {
    return false;
  }

  return isQuestionAnswered(question, state.currentQuestionIndex);
}

function areAllQuestionsAnswered() {
  return state.questions.every((question, index) => isQuestionAnswered(question, index));
}

function buildAnswersPayload() {
  return state.questions.map((question, index) => {
    const questionId = getQuestionId(question, index);
    const options = getQuestionOptions(question);
    const answer = state.answers[questionId] || {
      selected_options: null,
      other_text: null,
    };

    const selected = Array.isArray(answer.selected_options)
      ? answer.selected_options.filter((option) => option !== 'Other')
      : [];

    return {
      question_id: questionId,
      selected_options: options.length > 0 && selected.length > 0 ? selected : null,
      other_text:
        typeof answer.other_text === 'string' && answer.other_text.trim().length > 0
          ? answer.other_text.trim()
          : null,
    };
  });
}

async function persistState() {
  const persisted = {
    currentStep: state.currentStep,
    sessionId: state.sessionId,
    questions: state.questions,
    currentQuestionIndex: state.currentQuestionIndex,
    answers: state.answers,
    promptVersion: state.promptVersion,
    draftPrompt: state.draftPrompt,
    intentMode: state.intentMode,
    optimizedPromptV1: state.optimizedPromptV1,
    optimizedPromptV2: state.optimizedPromptV2,
    editablePrompt: state.editablePrompt,
    hasRequestedRefinement: state.hasRequestedRefinement,
    rating: state.rating,
    feedback: state.feedback,
    ratingSubmitted: state.ratingSubmitted,
  };

  await writeStorageValues({
    [STORAGE_KEYS.POPUP_STATE]: persisted,
    [STORAGE_KEYS.LAST_SESSION_ID]: state.sessionId,
  });
}

function schedulePersist() {
  if (persistTimerId !== null) {
    window.clearTimeout(persistTimerId);
  }

  persistTimerId = window.setTimeout(() => {
    persistTimerId = null;
    void persistState();
  }, 250);
}

function resetQuestionnaireState() {
  state.questions = [];
  state.currentQuestionIndex = 0;
  state.answers = {};
}

function resetResultState() {
  state.promptVersion = 1;
  state.optimizedPromptV1 = '';
  state.optimizedPromptV2 = '';
  state.editablePrompt = '';
  state.hasRequestedRefinement = false;
  state.rating = 0;
  state.feedback = '';
  state.ratingSubmitted = false;
}

function setBusy(isBusy) {
  state.isBusy = Boolean(isBusy);
}

function updateRatingStars() {
  elements.ratingStars.forEach((star) => {
    const starValue = Number(star.dataset.rating || '0');
    star.classList.toggle('is-active', starValue <= state.rating);
  });
}

function renderQuestionnaire() {
  const question = getCurrentQuestion();
  const total = Math.max(state.questions.length, 1);
  const index = state.currentQuestionIndex + 1;

  if (!question) {
    elements.questionTitle.textContent = 'No questions available yet.';
    elements.questionOptions.replaceChildren();
    setElementVisibility(elements.questionTextLabel, false);
    setElementVisibility(elements.questionTextInput, false);
    elements.questionProgressLabel.textContent = 'Question 0 of 0';
    elements.questionProgressBar.style.width = '0%';
    elements.previousQuestionButton.disabled = true;
    elements.nextQuestionButton.disabled = true;
    elements.submitAnswersButton.disabled = true;
    return;
  }

  const options = getQuestionOptions(question);
  const { questionId, answer } = ensureQuestionAnswer(question, state.currentQuestionIndex);
  const selectedOptions = Array.isArray(answer.selected_options) ? [...answer.selected_options] : [];
  const includesOther = options.includes('Other');

  elements.questionTitle.textContent = getQuestionTitle(question);
  elements.questionProgressLabel.textContent = `Question ${index} of ${total}`;
  elements.questionProgressBar.style.width = `${(index / total) * 100}%`;

  const optionButtons = options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option-button';
    button.textContent = option;

    if (selectedOptions.includes(option)) {
      button.classList.add('is-selected');
    }

    button.addEventListener('click', () => {
      const isSingle = isSingleSelectQuestion(question);
      const current = Array.isArray(state.answers[questionId]?.selected_options)
        ? [...state.answers[questionId].selected_options]
        : [];
      const exists = current.includes(option);

      let next;
      if (isSingle && !exists) {
        next = [option];
      } else if (exists) {
        next = current.filter((item) => item !== option);
      } else {
        next = [...current, option];
      }

      state.answers[questionId] = {
        selected_options: next.length > 0 ? next : null,
        other_text: state.answers[questionId]?.other_text ?? null,
      };

      if (includesOther && !next.includes('Other')) {
        state.answers[questionId].other_text = null;
      }

      clearError();
      schedulePersist();
      render();
    });

    return button;
  });

  elements.questionOptions.replaceChildren(...optionButtons);

  const showTextInput = options.length === 0 || (includesOther && selectedOptions.includes('Other'));
  setElementVisibility(elements.questionTextLabel, showTextInput);
  setElementVisibility(elements.questionTextInput, showTextInput);

  if (showTextInput) {
    elements.questionTextLabel.textContent = options.length === 0 ? 'Your answer' : 'Other answer';
    elements.questionTextInput.value = typeof answer.other_text === 'string' ? answer.other_text : '';
  } else {
    elements.questionTextInput.value = '';
  }

  const isFirstQuestion = state.currentQuestionIndex === 0;
  const isLastQuestion = state.currentQuestionIndex === state.questions.length - 1;

  elements.previousQuestionButton.disabled = isFirstQuestion || state.isBusy;
  elements.nextQuestionButton.disabled = state.isBusy;
  elements.submitAnswersButton.disabled = state.isBusy;

  setElementVisibility(elements.nextQuestionButton, !isLastQuestion);
  setElementVisibility(elements.submitAnswersButton, isLastQuestion);
}

function renderResult() {
  const isVersion2 = state.promptVersion === 2;
  elements.resultTitle.textContent = isVersion2 ? 'Optimized Prompt v2' : 'Optimized Prompt v1';
  elements.promptVersionChip.textContent = isVersion2 ? 'v2' : 'v1';
  elements.optimizedPromptInput.value = state.editablePrompt;
  elements.refineOnceButton.disabled = state.isBusy || state.hasRequestedRefinement;
  elements.feedbackInput.value = state.feedback;
  elements.submitRatingButton.disabled = state.isBusy || state.rating < 1 || state.rating > 5 || state.ratingSubmitted;
  setElementVisibility(elements.ratingSuccessMessage, state.ratingSubmitted);
  updateRatingStars();
}

function render() {
  const isAuthenticated = Boolean(state.authToken);

  setElementVisibility(elements.loginView, !isAuthenticated);
  setElementVisibility(elements.promptView, isAuthenticated && state.currentStep === STEPS.PROMPT);
  setElementVisibility(elements.questionnaireView, isAuthenticated && state.currentStep === STEPS.QUESTIONNAIRE);
  setElementVisibility(elements.resultView, isAuthenticated && state.currentStep === STEPS.RESULT);
  setElementVisibility(elements.ratingView, isAuthenticated && state.currentStep === STEPS.RESULT);

  setElementVisibility(elements.offlineBanner, state.offlineBannerVisible);
  elements.offlineRetryButton.disabled = !retryAction;

  const hasError = Boolean(state.errorMessage);
  setElementVisibility(elements.errorBanner, hasError);
  elements.errorBanner.textContent = state.errorMessage;

  elements.loginButton.disabled = state.isBusy;
  elements.logoutButton.disabled = state.isBusy;
  elements.promptInput.disabled = state.isBusy;
  elements.intentSelect.disabled = state.isBusy;
  elements.submitPromptButton.disabled = state.isBusy;
  elements.copyResultButton.disabled = state.isBusy;

  elements.promptInput.value = state.draftPrompt;
  elements.intentSelect.value = state.intentMode;

  if (state.currentStep === STEPS.QUESTIONNAIRE) {
    renderQuestionnaire();
  }

  if (state.currentStep === STEPS.RESULT) {
    renderResult();
  }
}

function handleActionError(error, retryHandler) {
  const message = parseApiError(error);
  setError(message);

  if (error instanceof BackendError && error.isNetworkError) {
    showOfflineBanner(retryHandler);
  }

  if (error instanceof BackendError && error.isAuthError) {
    state.authToken = null;
    state.currentStep = STEPS.LOGIN;
    resetQuestionnaireState();
    resetResultState();
    state.sessionId = null;
    void logout();
  }
}

async function restoreResultFromBackend(sessionId) {
  const result = await fetchSessionResult(sessionId);
  const prompt = extractPromptText(result);

  if (!prompt) {
    throw new Error('Unable to restore optimized prompt for this session.');
  }

  state.optimizedPromptV1 = prompt;
  state.optimizedPromptV2 = '';
  state.editablePrompt = prompt;
  state.promptVersion = 1;
  state.hasRequestedRefinement = false;
  state.currentStep = STEPS.RESULT;
  schedulePersist();
}

async function loadQuestionnaireForSession(sessionId) {
  const payload = await fetchQuestionnaire(sessionId);
  const questions = Array.isArray(payload?.questions) ? payload.questions : [];

  if (questions.length === 0) {
    throw new Error('No questionnaire returned for this session.');
  }

  state.questions = questions;
  state.currentQuestionIndex = 0;
  state.answers = {};
  state.currentStep = STEPS.QUESTIONNAIRE;
  clearError();
  hideOfflineBanner();
  schedulePersist();
}

async function handleLogin() {
  setBusy(true);
  clearError();
  render();

  try {
    const token = await loginWithGoogle();
    state.authToken = token;
    state.currentStep = state.currentStep === STEPS.LOGIN ? STEPS.PROMPT : state.currentStep;
    hideOfflineBanner();
    clearError();
    schedulePersist();
  } catch (error) {
    handleActionError(error, handleLogin);
  } finally {
    setBusy(false);
    render();
  }
}

async function handleLogout() {
  setBusy(true);
  clearError();
  render();

  try {
    await logout();
    state.authToken = null;
    state.currentStep = STEPS.LOGIN;
    state.sessionId = null;
    state.draftPrompt = '';
    state.intentMode = 'AUTO';
    resetQuestionnaireState();
    resetResultState();
    hideOfflineBanner();
    clearError();
  } catch (error) {
    handleActionError(error, null);
  } finally {
    setBusy(false);
    render();
  }
}

async function handleSubmitPrompt() {
  const prompt = state.draftPrompt.trim();

  if (!prompt) {
    setError('Prompt is required.');
    render();
    return;
  }

  setBusy(true);
  clearError();
  render();

  try {
    const created = await createSession(prompt, state.intentMode);
    const sessionId = typeof created?.session_id === 'string' ? created.session_id : null;

    if (!sessionId) {
      throw new Error('Failed to create a new session.');
    }

    state.sessionId = sessionId;
    resetQuestionnaireState();
    resetResultState();

    await loadQuestionnaireForSession(sessionId);
  } catch (error) {
    handleActionError(error, handleSubmitPrompt);
  } finally {
    setBusy(false);
    render();
  }
}

function moveToPreviousQuestion() {
  if (state.currentQuestionIndex <= 0) {
    return;
  }

  state.currentQuestionIndex -= 1;
  clearError();
  schedulePersist();
  render();
}

function moveToNextQuestion() {
  if (!isCurrentQuestionAnswered()) {
    setError('Please answer this question before continuing.');
    render();
    return;
  }

  if (state.currentQuestionIndex >= state.questions.length - 1) {
    return;
  }

  state.currentQuestionIndex += 1;
  clearError();
  schedulePersist();
  render();
}

async function handleSubmitAnswers() {
  if (!state.sessionId) {
    setError('Missing session. Please restart this prompt.');
    render();
    return;
  }

  if (!areAllQuestionsAnswered()) {
    setError('Please answer all questions before submitting.');
    render();
    return;
  }

  setBusy(true);
  clearError();
  render();

  try {
    const answersPayload = buildAnswersPayload();
    await submitAnswers(state.sessionId, answersPayload);

    const optimized = await optimizeSession(state.sessionId);
    const promptText = extractPromptText(optimized);

    if (!promptText) {
      await restoreResultFromBackend(state.sessionId);
    } else {
      state.optimizedPromptV1 = promptText;
      state.optimizedPromptV2 = '';
      state.editablePrompt = promptText;
      state.promptVersion = 1;
      state.hasRequestedRefinement = false;
      state.currentStep = STEPS.RESULT;
      state.rating = 0;
      state.feedback = '';
      state.ratingSubmitted = false;
      schedulePersist();
    }

    hideOfflineBanner();
  } catch (error) {
    handleActionError(error, handleSubmitAnswers);
  } finally {
    setBusy(false);
    render();
  }
}

async function handleRefineOnce() {
  if (!state.sessionId) {
    setError('Missing session. Please restart this prompt.');
    render();
    return;
  }

  if (state.hasRequestedRefinement) {
    setError('Refinement is limited by backend.');
    render();
    return;
  }

  setBusy(true);
  clearError();
  render();

  try {
    const refined = await requestRefinement(state.sessionId);
    const refinedPrompt = extractPromptText(refined);

    if (!refinedPrompt) {
      throw new Error('Backend did not return a refined prompt.');
    }

    state.optimizedPromptV2 = refinedPrompt;
    state.editablePrompt = refinedPrompt;
    state.promptVersion = 2;
    state.hasRequestedRefinement = true;

    hideOfflineBanner();
    schedulePersist();
  } catch (error) {
    if (error instanceof BackendError && (error.code === 'INVALID_STATE' || error.status === 400)) {
      state.hasRequestedRefinement = true;
      schedulePersist();
    }

    handleActionError(error, handleRefineOnce);
  } finally {
    setBusy(false);
    render();
  }
}

async function copyResult() {
  const text = state.editablePrompt;
  if (!text.trim()) {
    setError('Nothing to copy yet.');
    render();
    return;
  }

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      setError('Copied to clipboard.');
      render();
      return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);

    setError('Copied to clipboard.');
  } catch {
    setError('Clipboard copy failed.');
  }

  render();
}

async function handleSubmitRating() {
  if (!state.sessionId) {
    setError('Missing session.');
    render();
    return;
  }

  if (state.rating < 1 || state.rating > 5) {
    setError('Please select a rating from 1 to 5.');
    render();
    return;
  }

  setBusy(true);
  clearError();
  render();

  try {
    await submitRating(state.sessionId, {
      rating: state.rating,
      feedback: state.feedback,
    });

    state.ratingSubmitted = true;
    hideOfflineBanner();
    schedulePersist();
  } catch (error) {
    handleActionError(error, handleSubmitRating);
  } finally {
    setBusy(false);
    render();
  }
}

function bindEvents() {
  elements.loginButton.addEventListener('click', () => {
    void handleLogin();
  });

  elements.logoutButton.addEventListener('click', () => {
    void handleLogout();
  });

  elements.promptInput.addEventListener('input', (event) => {
    state.draftPrompt = event.target.value;
    clearError();
    schedulePersist();
  });

  elements.intentSelect.addEventListener('change', (event) => {
    state.intentMode = event.target.value;
    clearError();
    schedulePersist();
  });

  elements.submitPromptButton.addEventListener('click', () => {
    void handleSubmitPrompt();
  });

  elements.previousQuestionButton.addEventListener('click', () => {
    moveToPreviousQuestion();
  });

  elements.nextQuestionButton.addEventListener('click', () => {
    moveToNextQuestion();
  });

  elements.submitAnswersButton.addEventListener('click', () => {
    void handleSubmitAnswers();
  });

  elements.questionTextInput.addEventListener('input', (event) => {
    const question = getCurrentQuestion();
    if (!question) {
      return;
    }

    const { questionId } = ensureQuestionAnswer(question, state.currentQuestionIndex);
    const nextText = event.target.value;

    state.answers[questionId] = {
      selected_options: state.answers[questionId]?.selected_options ?? null,
      other_text: nextText,
    };

    clearError();
    schedulePersist();
  });

  elements.optimizedPromptInput.addEventListener('input', (event) => {
    state.editablePrompt = event.target.value;
    schedulePersist();
  });

  elements.copyResultButton.addEventListener('click', () => {
    void copyResult();
  });

  elements.refineOnceButton.addEventListener('click', () => {
    void handleRefineOnce();
  });

  elements.ratingStars.forEach((star) => {
    star.addEventListener('click', () => {
      state.rating = Number(star.dataset.rating || '0');
      clearError();
      schedulePersist();
      render();
    });
  });

  elements.feedbackInput.addEventListener('input', (event) => {
    state.feedback = event.target.value;
    schedulePersist();
    render();
  });

  elements.submitRatingButton.addEventListener('click', () => {
    void handleSubmitRating();
  });

  elements.offlineRetryButton.addEventListener('click', () => {
    if (retryAction) {
      void retryAction();
    }
  });
}

function restorePersistedState(persisted) {
  if (!persisted || typeof persisted !== 'object') {
    return;
  }

  state.currentStep = Object.values(STEPS).includes(persisted.currentStep)
    ? persisted.currentStep
    : state.currentStep;

  state.sessionId = typeof persisted.sessionId === 'string' ? persisted.sessionId : state.sessionId;
  state.questions = Array.isArray(persisted.questions) ? persisted.questions : state.questions;
  state.currentQuestionIndex = Number.isInteger(persisted.currentQuestionIndex)
    ? persisted.currentQuestionIndex
    : state.currentQuestionIndex;
  state.answers = persisted.answers && typeof persisted.answers === 'object' ? persisted.answers : state.answers;
  state.promptVersion = persisted.promptVersion === 2 ? 2 : 1;
  state.draftPrompt = typeof persisted.draftPrompt === 'string' ? persisted.draftPrompt : state.draftPrompt;
  state.intentMode =
    persisted.intentMode === 'AUTO' ||
    persisted.intentMode === 'GENERIC' ||
    persisted.intentMode === 'IMAGE' ||
    persisted.intentMode === 'VIDEO'
      ? persisted.intentMode
      : state.intentMode;
  state.optimizedPromptV1 = typeof persisted.optimizedPromptV1 === 'string' ? persisted.optimizedPromptV1 : '';
  state.optimizedPromptV2 = typeof persisted.optimizedPromptV2 === 'string' ? persisted.optimizedPromptV2 : '';
  state.editablePrompt = typeof persisted.editablePrompt === 'string' ? persisted.editablePrompt : '';
  state.hasRequestedRefinement = Boolean(persisted.hasRequestedRefinement);
  state.rating = Number.isInteger(persisted.rating) ? persisted.rating : 0;
  state.feedback = typeof persisted.feedback === 'string' ? persisted.feedback : '';
  state.ratingSubmitted = Boolean(persisted.ratingSubmitted);
  state.currentQuestionIndex = Math.min(
    Math.max(state.currentQuestionIndex, 0),
    Math.max(state.questions.length - 1, 0),
  );
}

async function initialize() {
  bindEvents();
  setBusy(true);
  render();

  try {
    const token = await getStoredToken();
    const stored = await readStorageValues([STORAGE_KEYS.POPUP_STATE, STORAGE_KEYS.LAST_SESSION_ID]);
    const persisted = stored[STORAGE_KEYS.POPUP_STATE];

    restorePersistedState(persisted);

    if (!state.sessionId && typeof stored[STORAGE_KEYS.LAST_SESSION_ID] === 'string') {
      state.sessionId = stored[STORAGE_KEYS.LAST_SESSION_ID];
    }

    state.authToken = token;

    if (!state.authToken) {
      state.currentStep = STEPS.LOGIN;
      return;
    }

    if (!Object.values(STEPS).includes(state.currentStep)) {
      state.currentStep = STEPS.PROMPT;
    }

    if (state.currentStep === STEPS.LOGIN) {
      state.currentStep = STEPS.PROMPT;
    }

    if (state.currentStep === STEPS.QUESTIONNAIRE && state.sessionId && state.questions.length === 0) {
      await loadQuestionnaireForSession(state.sessionId);
    }

    if (
      state.currentStep === STEPS.RESULT &&
      state.sessionId &&
      !state.optimizedPromptV1 &&
      !state.optimizedPromptV2 &&
      !state.editablePrompt
    ) {
      await restoreResultFromBackend(state.sessionId);
    }
  } catch (error) {
    handleActionError(error, initialize);
  } finally {
    setBusy(false);
    render();
  }
}

void initialize();
