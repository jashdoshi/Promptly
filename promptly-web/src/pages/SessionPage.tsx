/**
 * Session detail page with strict state-driven rendering.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MainLayout from '../components/MainLayout';
import OptimizePanel from '../components/OptimizePanel';
import QuestionNavigator from '../components/QuestionNavigator';
import QuestionnaireSkeleton from '../components/QuestionnaireSkeleton';
import ResultPanel from '../components/ResultPanel';
import ResultStreamingPanel from '../components/ResultStreamingPanel';
import RatingWidget from '../components/RatingWidget';
import { api } from '../lib/api';
import { log } from '../lib/logger';
import { formatApiError } from '../lib/logging';
import { getCachedResult, getCachedSession, setCachedResult, setCachedSession } from '../lib/sessionCache';
import type { Question, ResultResponse, SessionDetailResponse } from '../lib/types';
import { motion } from 'framer-motion';

interface SessionPageProps {
  sessionId: string;
  onNavigate: (path: string) => void;
  currentPath: string;
}

const QUESTIONNAIRE_PHASES = [
  'Understanding your goal...',
  'Designing the right questions...',
  'Reducing unnecessary questions...',
];

function normalizeQuestions(value: unknown): Question[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is Question => Boolean(item && typeof item === 'object'));
}

export default function SessionPage({ sessionId, onNavigate, currentPath }: SessionPageProps) {
  const closeSidebarRef = useRef<(() => void) | null>(null);
  const [session, setSession] = useState<SessionDetailResponse | null>(null);
  const [result, setResult] = useState<ResultResponse | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<
      string,
      { selected_options: string[] | null; other_text: string | null }
    >
  >({});
  const [isSubmittingAnswers, setIsSubmittingAnswers] = useState(false);
  const [submitAnswersError, setSubmitAnswersError] = useState<string | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeStreamText, setOptimizeStreamText] = useState('');
  const [optimizeStreamMetrics, setOptimizeStreamMetrics] = useState<{ processing_time_ms: number; word_count_delta: number } | null>(null);
  const [questionnairePhaseIndex, setQuestionnairePhaseIndex] = useState(0);
  const actionLockRef = useRef<string | null>(null);
  const autoOptimizeAttemptedRef = useRef(false);
  const questionnaireIntroShownRef = useRef(false);
  const hasAnimatedQuestionPanelRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const handleRegisterCloseSidebar = useCallback((closeSidebar: () => void) => {
    closeSidebarRef.current = closeSidebar;
  }, []);

  const questions = useMemo(() => normalizeQuestions(session?.questions), [session?.questions]);

  async function runOptimizeStream(source: string) {
    setError(null);
    setIsOptimizing(true);
    setOptimizeStreamText('');
    setOptimizeStreamMetrics(null);
    autoOptimizeAttemptedRef.current = true;

    // Accumulate deltas and flush at most once per frame so the UI feels like a "typing" stream.
    // This also prevents React state update floods on fast models/network reads.
    let pending = '';
    let rafId: number | null = null;
    const flush = () => {
      if (!pending) return;
      const chunk = pending;
      pending = '';
      setOptimizeStreamText((prev) => prev + chunk);
    };
    const scheduleFlush = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        flush();
      });
    };

    log.info('session.optimize.start', { session_id: sessionId, source });

    let streamError: unknown | null = null;
    try {
      try {
        await api.optimizeSessionStream(sessionId, {
          onDelta: (delta) => {
            pending += delta;
            scheduleFlush();
          },
          onDone: (metrics) => {
            // Ensure the final UI includes everything received before "done".
            flush();
            setOptimizeStreamMetrics(metrics);
          },
        });
        flush();
        log.info('session.optimize.completed', { session_id: sessionId, source });
      } catch (err) {
        streamError = err;
      } finally {
        // If the transport ends abruptly (no "done" event), we still want to show whatever
        // deltas we received before the disconnect.
        flush();
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        const latest = await fetchSessionDetail();
        if (
          streamError &&
          latest &&
          (latest.state === 'OPTIMIZED_V1' || latest.state === 'COMPLETED')
        ) {
          // Optimization succeeded on the backend; don't surface a misleading stream transport error.
          log.warn('session.optimize.stream.transport_error_ignored', { session_id: sessionId });
          streamError = null;
          setError(null);
        }
      }
      if (streamError) {
        throw streamError;
      }
    } finally {
      setIsOptimizing(false);
    }
  }

  async function fetchSessionDetail(requestSessionId: string = sessionId): Promise<SessionDetailResponse | null> {
    const fetchSeq = ++fetchSeqRef.current;
    setLoadingSession(true);
    setError(null);

    try {
      const detail = await api.getSession(requestSessionId);
      // Avoid stale in-flight requests (e.g., user clicks different sessions quickly)
      // from overwriting the current view.
      if (fetchSeq !== fetchSeqRef.current) {
        return null;
      }
      if (detail.session_id !== requestSessionId) {
        return null;
      }
      setCachedSession(requestSessionId, detail);
      setSession(detail);
      log.info('session.fetched', { session_id: requestSessionId, state: detail.state });

      // We only restore answers if they already match our expected object mapping.
      // Backend may store other shapes; we don't try to infer.
      if (detail.answers && typeof detail.answers === 'object' && !Array.isArray(detail.answers)) {
        setAnswers(detail.answers as unknown as Record<string, { selected_options: string[] | null; other_text: string | null }>);
      }
      return detail;
    } catch (apiError) {
      if (fetchSeq === fetchSeqRef.current) {
        setError(formatApiError(apiError));
      }
      return null;
    } finally {
      if (fetchSeq === fetchSeqRef.current) {
        setLoadingSession(false);
      }
    }
  }

  async function fetchResultIfNeeded(state: string) {
    if (state !== 'OPTIMIZED_V1' && state !== 'COMPLETED') {
      setResult(null);
      return;
    }
    try {
      const resultData = await api.getResult(sessionId);
      setCachedResult(sessionId, resultData);
      setResult(resultData);
      log.info('session.result.fetched', { session_id: sessionId, state });
    } catch (apiError) {
      setError(formatApiError(apiError));
    }
  }

  useEffect(() => {
    log.info('session.page.enter', { session_id: sessionId });

    // Ensure route changes always visibly transition to the new session.
    // Without this, stale session data can remain onscreen if a fetch fails.
    setError(null);
    setSubmitAnswersError(null);
    setQuestionIndex(0);
    setAnswers({});
    setIsSubmittingAnswers(false);
    setIsOptimizing(false);
    setOptimizeStreamText('');
    setOptimizeStreamMetrics(null);

    actionLockRef.current = null;
    autoOptimizeAttemptedRef.current = false;
    questionnaireIntroShownRef.current = false;
    hasAnimatedQuestionPanelRef.current = false;

    // Hydrate from cache to avoid flicker when revisiting the same session.
    const cachedSession = getCachedSession(sessionId);
    if (cachedSession) {
      setSession(cachedSession);
      // Keep loadingSession=true so we still revalidate before triggering any auto-actions.
      setLoadingSession(true);
    } else {
      setSession(null);
    }

    const cachedResult = getCachedResult(sessionId);
    if (cachedResult) {
      setResult(cachedResult);
    } else {
      setResult(null);
    }

    void fetchSessionDetail(sessionId);
  }, [sessionId]);

  useEffect(() => {
    // Defensive: if a submit error occurred, ensure we don't leave the UI stuck in a submitting state.
    if (submitAnswersError && isSubmittingAnswers) {
      setIsSubmittingAnswers(false);
    }
  }, [submitAnswersError, isSubmittingAnswers]);

  useEffect(() => {
    if (!session) {
      return;
    }
    void fetchResultIfNeeded(session.state);
  }, [session?.state]);

  useEffect(() => {
    // UI-only: track the first time questionnaire becomes ready.
    // We use this to ensure one-time entrance animation behaviors stay subtle.
    if (!session || session.state !== 'QUESTIONNAIRE_READY') {
      return;
    }
    if (questionnaireIntroShownRef.current) {
      return;
    }
    questionnaireIntroShownRef.current = true;
  }, [session?.state]);

  useEffect(() => {
    // UX: once questionnaire generation starts, keep the skeleton and follow-up
    // questions in focus by collapsing the sidebar immediately.
    if (!session || loadingSession) {
      return;
    }
    if (session.state !== 'INTENT_ANALYZED') {
      return;
    }
    closeSidebarRef.current?.();
  }, [session?.state, loadingSession]);

  useEffect(() => {
    if (!session || loadingSession) {
      return;
    }

    if (session.state === 'CREATED' && actionLockRef.current !== 'analyze') {
      actionLockRef.current = 'analyze';
      log.info('session.analyze.start', { session_id: sessionId });
      void api
        .analyzeSession(sessionId)
        .then(async () => {
          log.info('session.state.changed', { session_id: sessionId, expected_state: 'INTENT_ANALYZED' });
          await fetchSessionDetail();
        })
        .catch((apiError) => {
          setError(formatApiError(apiError));
        })
        .finally(() => {
          actionLockRef.current = null;
        });
      return;
    }

    if (session.state === 'INTENT_ANALYZED' && actionLockRef.current !== 'questionnaire') {
      actionLockRef.current = 'questionnaire';
      setQuestionnairePhaseIndex(0);
      log.info('session.questionnaire.start', { session_id: sessionId });
      void api
        .generateQuestionnaire(sessionId)
        .then(async () => {
          log.info('session.state.changed', { session_id: sessionId, expected_state: 'QUESTIONNAIRE_READY' });
          await fetchSessionDetail();
        })
        .catch((apiError) => {
          setError(formatApiError(apiError));
        })
        .finally(() => {
          actionLockRef.current = null;
        });
    }

    // After answers submit, we want to start optimization automatically.
    // We attempt once per mount/refresh to avoid infinite retry loops if the optimize call fails.
    if (
      session.state === 'QUESTIONNAIRE_COMPLETED' &&
      actionLockRef.current !== 'optimize' &&
      !isOptimizing &&
      !autoOptimizeAttemptedRef.current
    ) {
      actionLockRef.current = 'optimize';
      void runOptimizeStream('auto').catch((apiError) => {
        setError(formatApiError(apiError));
      }).finally(() => {
        actionLockRef.current = null;
      });
    }
  }, [session, loadingSession, sessionId]);

  useEffect(() => {
    if (actionLockRef.current !== 'questionnaire') {
      return;
    }

    const intervalId = window.setInterval(() => {
      setQuestionnairePhaseIndex((previous) => (previous + 1) % QUESTIONNAIRE_PHASES.length);
    }, 1400);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [session?.state, actionLockRef.current]);

  async function handleSubmitAnswers() {
    if (!session) {
      return;
    }

    setSubmitAnswersError(null);
    for (const question of questions) {
      const a = answers[question.id];
      if (!a) {
        setError('Please answer all questions before submitting.');
        return;
      }
      const hasOptions = question.options && question.options.length > 0;
      if (hasOptions) {
        const hasSelected = Boolean(a.selected_options && a.selected_options.length > 0);
        const otherEnabled = a.other_text !== null;
        const otherHasText = Boolean(a.other_text?.trim());

        if (!hasSelected && !otherHasText) {
          setError('Please answer all questions before submitting.');
          return;
        }
        if (otherEnabled && !otherHasText) {
          setError('Please fill the Other text before submitting.');
          return;
        }
      } else {
        if (!a.other_text?.trim()) {
          setError('Please answer all questions before submitting.');
          return;
        }
      }
    }

    setError(null);
    setIsSubmittingAnswers(true);
    log.info('session.answers.submit.start', { session_id: sessionId });

    try {
      const payload = {
        answers: questions.map((q) => {
          const a = answers[q.id] ?? { selected_options: null, other_text: null };
          return {
            question_id: q.id,
            selected_options: q.options && q.options.length > 0 ? a.selected_options : null,
            other_text: a.other_text ?? null,
          };
        }),
      };
      await api.submitAnswers(sessionId, payload);
      log.info('session.questionnaire.submitted', { session_id: sessionId });

      // Refresh session state before starting optimization so UI moves out of
      // QUESTIONNAIRE_READY and into QUESTIONNAIRE_COMPLETED (optimizing view).
      await fetchSessionDetail();

      // Immediately start optimization after answers submit (no intermediate step).
      actionLockRef.current = 'optimize';
      try {
        await runOptimizeStream('after_answers');
      } finally {
        actionLockRef.current = null;
      }
    } catch (apiError) {
      const message = formatApiError(apiError);
      setError(message);
      setSubmitAnswersError(message);
      const typed = apiError as { code?: string; status?: number };
      log.error('session.answers.submit.failure', {
        session_id: sessionId,
        code: typed?.code ?? 'UNKNOWN',
        status: typed?.status ?? 0,
      });
    } finally {
      setIsSubmittingAnswers(false);
      actionLockRef.current = null;
    }
  }

  async function handleOptimize() {
    try {
      await runOptimizeStream('manual');
    } catch (apiError) {
      setError(formatApiError(apiError));
    }
  }

  function renderQuestionnaireReady(activeSession: SessionDetailResponse) {
    return (
      <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-stretch lg:h-[calc(100dvh-260px)] min-h-[560px]">
        {/* Left: ambient context */}
        <section className="min-w-0 h-full rounded-3xl border border-brand-border bg-brand-surface/50 p-6 md:p-10 flex flex-col">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-gray">
            Your prompt
          </p>
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words pr-1">
            <div className="max-w-prose text-sm leading-relaxed text-brand-gray-light/65">
              {activeSession.original_prompt}
            </div>
          </div>
        </section>

        {/* Right: questionnaire canvas */}
        <section className="min-w-0 h-full rounded-3xl border border-brand-border bg-brand-surface/50 p-6 md:p-10 flex flex-col overflow-hidden">
          <motion.div
            className="min-h-0 flex-1"
            initial={hasAnimatedQuestionPanelRef.current ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onAnimationComplete={() => {
              hasAnimatedQuestionPanelRef.current = true;
            }}
          >
            {questions.length === 0 ? (
              <p className="text-sm text-brand-gray">Waiting for questions...</p>
            ) : (
              <QuestionNavigator
                questions={questions}
                answers={answers}
                index={questionIndex}
                intentLabel={activeSession.intent.user_selected}
                submitError={submitAnswersError}
                onSetSelectedOptions={(questionId, selectedOptions) => {
                  setAnswers((previous) => ({
                    ...previous,
                    [questionId]: {
                      selected_options: selectedOptions,
                      other_text: previous[questionId]?.other_text ?? null,
                    },
                  }));
                }}
                onSetOtherText={(questionId, otherText) => {
                  setAnswers((previous) => ({
                    ...previous,
                    [questionId]: {
                      selected_options: previous[questionId]?.selected_options ?? null,
                      other_text: otherText,
                    },
                  }));
                }}
                onPrev={() => setQuestionIndex((previous) => Math.max(previous - 1, 0))}
                onNext={() => setQuestionIndex((previous) => Math.min(previous + 1, questions.length - 1))}
                onSubmit={() => void handleSubmitAnswers()}
                isSubmitting={isSubmittingAnswers}
              />
            )}
          </motion.div>
        </section>
      </div>
    );
  }

  function renderByState() {
    if (!session) {
      // Avoid duplicating the "Loading session..." hint: the outer render handles it.
      return null;
    }

    switch (session.state) {
      case 'CREATED':
        return <p className="text-sm text-brand-gray">Analyzing intent...</p>;

      case 'INTENT_ANALYZED':
        return (
          <QuestionnaireSkeleton
            phase={QUESTIONNAIRE_PHASES[questionnairePhaseIndex]}
            originalPrompt={session.original_prompt}
            intentLabel={session.intent.analyzed}
            intentSummary={session.intent.intent_summary}
            confidence={session.intent.confidence}
          />
        );

      case 'QUESTIONNAIRE_READY':
        return renderQuestionnaireReady(session);

      case 'QUESTIONNAIRE_COMPLETED':
        if (isOptimizing) {
          return (
            <div className="flex-1 min-h-0">
              <ResultStreamingPanel
                streamText={optimizeStreamText}
                metrics={optimizeStreamMetrics}
                onProcessAnother={() => onNavigate('/dashboard')}
              />
            </div>
          );
        }
        return <OptimizePanel onOptimize={() => void handleOptimize()} isOptimizing={isOptimizing} />;

      case 'OPTIMIZED_V1':
      case 'COMPLETED':
        if (!result) {
          return <p className="text-sm text-brand-gray">Loading result...</p>;
        }

        return (
          <div className="flex-1 min-h-0">
            <ResultPanel
              result={result}
              onProcessAnother={() => onNavigate('/dashboard')}
            />
            {session.state === 'OPTIMIZED_V1' ? (
              <RatingWidget
                sessionId={sessionId}
                onSubmitted={() => void fetchSessionDetail()}
              />
            ) : null}
          </div>
        );

      case 'DELETED':
        return (
          <div className="rounded-xl border border-brand-border bg-brand-surface/50 p-5">
            <p className="mb-3 text-sm text-brand-gray">This session is deleted.</p>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="rounded-lg bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900"
            >
              Back to dashboard
            </button>
          </div>
        );

      default:
        return <p className="text-sm text-brand-gray">Unsupported session state.</p>;
    }
  }

  return (
    <MainLayout
      onNavigate={onNavigate}
      currentPath={currentPath}
      onRegisterCloseSidebar={handleRegisterCloseSidebar}
    >
      {loadingSession && !session ? <p className="mb-4 text-sm text-brand-gray">Loading session...</p> : null}
      {error ? <p className="mb-4 text-sm text-red-500">{error}</p> : null}
      {renderByState()}
    </MainLayout>
  );
}
