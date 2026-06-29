/**
 * One-question-at-a-time questionnaire renderer.
 */

import type { Question } from '../lib/types';
import { motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef } from 'react';

interface QuestionNavigatorProps {
  questions: Question[];
  answers: Record<
    string,
    { selected_options: string[] | null; other_text: string | null }
  >;
  index: number;
  intentLabel: string;
  submitError?: string | null;
  onSetSelectedOptions: (
    questionId: string,
    selected: string[] | null,
  ) => void;
  onSetOtherText: (questionId: string, otherText: string | null) => void;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}

function getQuestionText(question: Question): string {
  return question.question ?? question.text ?? 'Question';
}

function clampText(value: string): string {
  // Defensive: prevent accidental non-string option values causing runtime errors.
  return typeof value === 'string' ? value : String(value ?? '');
}

export default function QuestionNavigator({
  questions,
  answers,
  index,
  intentLabel,
  submitError,
  onSetSelectedOptions,
  onSetOtherText,
  onPrev,
  onNext,
  onSubmit,
  isSubmitting,
}: QuestionNavigatorProps) {
  const question = questions[index];
  const questionId = question.id;
  const total = questions.length;
  const isLast = index === total - 1;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const freeTextRef = useRef<HTMLTextAreaElement | null>(null);
  const otherTextRef = useRef<HTMLTextAreaElement | null>(null);
  const answer = answers[questionId] ?? {
    selected_options: null,
    other_text: null,
  };
  const selectedRaw = answer.selected_options;

  const optionsRaw = useMemo(() => (question.options ?? []).map(clampText), [question.options]);
  const hasOptions = optionsRaw.length > 0;
  const hasOtherOption = hasOptions && optionsRaw.includes('Other');

  // Back-compat: earlier builds may have included "Other" inside selected_options.
  // For UX, we treat "Other" as a toggle that controls other_text, not a real selection value.
  const selected = useMemo(() => {
    if (!Array.isArray(selectedRaw)) return [];
    return selectedRaw.filter((opt) => opt !== 'Other');
  }, [selectedRaw]);

  const otherEnabled = useMemo(() => {
    if (answer.other_text !== null) return true;
    return Array.isArray(selectedRaw) && selectedRaw.includes('Other');
  }, [answer.other_text, selectedRaw]);

  useEffect(() => {
    // Normalize older answer shapes where "Other" was stored inside selected_options.
    // We treat "Other" as a toggle that enables other_text (which may start empty).
    if (!hasOtherOption) return;
    if (!Array.isArray(selectedRaw)) return;
    if (!selectedRaw.includes('Other')) return;

    // Ensure "Other" isn't kept as a persisted selection value.
    const filtered = selectedRaw.filter((opt) => opt !== 'Other');
    onSetSelectedOptions(questionId, filtered.length > 0 ? filtered : null);

    // Mark Other as enabled so submit validation behaves consistently.
    if (answer.other_text === null) {
      onSetOtherText(questionId, '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionId]);

  useEffect(() => {
    // Ensure each question starts at the top of its own scroll area.
    // This prevents the "next question already scrolled down" issue.
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = 0;
  }, [questionId]);

  const resizeAnswerTextarea = useCallback((element: HTMLTextAreaElement | null) => {
    if (!element) return;

    const computed = window.getComputedStyle(element);
    const lineHeight = Number.parseFloat(computed.lineHeight) || 24;
    const paddingY =
      Number.parseFloat(computed.paddingTop) + Number.parseFloat(computed.paddingBottom);
    const minHeight = lineHeight * 4 + paddingY;

    const ownRect = element.getBoundingClientRect();
    const parentRect = element.parentElement?.getBoundingClientRect() ?? null;
    const availableHeight = parentRect ? parentRect.bottom - ownRect.top - 8 : window.innerHeight * 0.45;
    const maxHeight = Math.max(minHeight, Math.floor(availableHeight));

    // Reset first so shrinking after deletions works.
    element.style.height = '0px';
    const nextHeight = Math.min(Math.max(element.scrollHeight, minHeight), maxHeight);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    resizeAnswerTextarea(freeTextRef.current);
    resizeAnswerTextarea(otherTextRef.current);
  }, [answer.other_text, hasOptions, otherEnabled, questionId, resizeAnswerTextarea]);

  useEffect(() => {
    const onResize = () => {
      resizeAnswerTextarea(freeTextRef.current);
      resizeAnswerTextarea(otherTextRef.current);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [resizeAnswerTextarea]);

  function handleKeyboardSubmit(event: React.KeyboardEvent<HTMLElement>) {
    // Keyboard shortcut: Shift+Enter advances to next question,
    // and submits on the last question.
    // Ignore IME composition so we don't interrupt in-progress input.
    const native = event.nativeEvent as unknown as { isComposing?: boolean };
    if (native?.isComposing) return;
    if (!(event.key === 'Enter' && event.shiftKey)) return;

    event.preventDefault();
    event.stopPropagation();
    if (isSubmitting) return;

    if (isLast) {
      onSubmit();
      return;
    }
    onNext();
  }

  return (
    <section className="w-full h-full min-h-0 flex flex-col" onKeyDownCapture={handleKeyboardSubmit}>
      {/* Meta (secondary) */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-brand-gray">
        <span>Question {index + 1} of {total}</span>
        <span className="text-brand-gray/60">•</span>
        <span className="rounded-full bg-brand-black/15 px-2.5 py-1 text-[11px] font-medium text-brand-gray-light/75">
          {intentLabel}
        </span>
      </div>

      {/* Question (hero) + microcopy */}
      <motion.div
        key={questionId}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
      >
        <h2 className="mt-4 text-lg md:text-xl font-semibold leading-snug text-brand-gray-light">
          {getQuestionText(question)}
          <span className="ml-1 align-top text-xs md:text-sm text-red-400" aria-hidden="true">*</span>
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-brand-gray">
          {hasOptions ? 'Choose multiple answers if needed.' : 'Type your answer.'}
        </p>
      </motion.div>

      {/* Inputs */}
      <div
        ref={scrollRef}
        // This container scrolls independently of the page.
        // It also needs enough padding so focus rings on inputs aren't clipped by overflow.
        className="mt-6 flex-1 min-h-0 overflow-y-auto px-2 py-1"
      >
        {hasOptions ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {optionsRaw
                .filter((opt) => opt !== 'Other')
                .map((option) => {
                  const isSelected = selected.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        const current = [...selected];
                        if (isSelected) {
                          const next = current.filter((item) => item !== option);
                          onSetSelectedOptions(questionId, next.length > 0 ? next : null);
                          return;
                        }
                        current.push(option);
                        onSetSelectedOptions(questionId, current);
                      }}
                      className={[
                        'min-h-[44px] rounded-full px-4 py-2.5 text-sm transition-colors',
                        'border border-brand-border',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50',
                        isSelected
                          ? 'bg-brand-purple/20 text-brand-gray-light border-brand-purple/50'
                          : 'bg-brand-black/25 text-brand-gray-light/90 hover:bg-brand-black/30',
                      ].join(' ')}
                      title={option}
                    >
                      <span className="truncate">{option}</span>
                    </button>
                  );
                })}

              {hasOtherOption ? (
                <button
                  key="__other__"
                  type="button"
                  aria-pressed={otherEnabled}
                  onClick={() => {
                    if (otherEnabled) {
                      onSetOtherText(questionId, null);
                      return;
                    }
                    // Enable Other and allow typing. We use empty string to indicate "enabled but not filled yet".
                    onSetOtherText(questionId, answer.other_text ?? '');
                  }}
                  className={[
                    'min-h-[44px] rounded-full px-4 py-2.5 text-sm transition-colors',
                    'border border-brand-border',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50',
                    otherEnabled
                      ? 'bg-brand-purple/20 text-brand-gray-light border-brand-purple/50'
                      : 'bg-brand-black/25 text-brand-gray-light/90 hover:bg-brand-black/30',
                  ].join(' ')}
                  title="Other"
                >
                  <span className="truncate">Other</span>
                </button>
              ) : null}
            </div>

            {otherEnabled ? (
              <textarea
                ref={otherTextRef}
                value={answer.other_text ?? ''}
                onChange={(event) => onSetOtherText(questionId, event.target.value)}
                rows={4}
                className="w-full min-w-0 resize-none rounded-xl bg-brand-black/25 p-3 text-base leading-relaxed text-brand-gray-light placeholder-brand-gray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/35"
                placeholder="Other..."
              />
            ) : null}
          </div>
        ) : (
          <textarea
            ref={freeTextRef}
            value={answer.other_text ?? ''}
            onChange={(event) => onSetOtherText(questionId, event.target.value)}
            rows={4}
            className="w-full min-w-0 resize-none rounded-xl bg-brand-black/25 p-3 text-base leading-relaxed text-brand-gray-light placeholder-brand-gray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/35"
            placeholder="Type your answer"
          />
        )}
      </div>

      {/* Navigation (anchored) */}
      <div className="mt-6 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {submitError ? (
          <p className="order-0 w-full text-xs text-red-400 sm:order-none sm:flex-1">
            {submitError}
          </p>
        ) : null}
        {/* Mobile UX: primary action first (top), Back below. Desktop keeps side-by-side. */}
        <div className="order-1 w-full sm:order-2 sm:w-auto flex flex-col items-end gap-1">
          {!isLast ? (
            <button
              type="button"
              onClick={onNext}
              className="w-full sm:w-auto rounded-lg bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className="w-full sm:w-auto rounded-lg bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 disabled:opacity-60"
            >
              {isSubmitting ? 'Submitting...' : 'Submit answers'}
            </button>
          )}
          <p className="text-[11px] text-brand-gray">press Shift + Enter</p>
        </div>

        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          className="order-2 w-full sm:order-1 sm:w-auto rounded-lg px-4 py-2 text-sm text-brand-gray-light/90 hover:bg-brand-black/10 disabled:opacity-50"
        >
          Back
        </button>
      </div>
    </section>
  );
}
