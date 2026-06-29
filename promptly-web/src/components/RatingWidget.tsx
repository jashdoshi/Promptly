/**
 * Floating rating widget shown for unrated results (state: OPTIMIZED_V1).
 *
 * UX:
 * - A subtle floating button (bottom-right) opens a small popup.
 * - Submits optimistically: immediately shows a thank-you screen (positive UI).
 * - No sensitive data is logged.
 */

import { Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type ApiClientError } from '../lib/api';
import { log } from '../lib/logger';
import Toast, { type ToastState } from './Toast';

export default function RatingWidget({
  sessionId,
  onSubmitted,
}: {
  sessionId: string;
  onSubmitted?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [mode, setMode] = useState<'form' | 'thanks'>('form');
  const [rating, setRating] = useState<number>(0);
  const [hovered, setHovered] = useState<number>(0);
  const [feedback, setFeedback] = useState<string>('');
  const [submittedOk, setSubmittedOk] = useState(false);
  const [toast, setToast] = useState<ToastState>({ open: false, message: '' });
  const closeTimerRef = useRef<number | null>(null);

  const effectiveRating = hovered || rating;

  const canSubmit = useMemo(() => rating >= 1 && rating <= 5, [rating]);

  function showToast(message: string) {
    setToast({ open: true, message });
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setToast({ open: false, message: '' });
      closeTimerRef.current = null;
    }, 2200);
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  if (!isOpen) {
    // Once a rating has been successfully submitted, we should not show any further
    // rating affordances for this session.
    if (submittedOk) {
      return null;
    }
    return (
      <>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-purple text-white hover:bg-brand-purple/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
          aria-label="Rate this result"
          title="Rate this result"
        >
          <Star className="h-5 w-5" />
        </button>
        <Toast state={toast} onClose={() => setToast({ open: false, message: '' })} />
      </>
    );
  }

  return (
    <>
      <div className="fixed bottom-6 right-6 z-40 w-[320px] max-w-[calc(100vw-3rem)] rounded-2xl border border-brand-border bg-brand-black/90 p-4 text-brand-gray-light backdrop-blur">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-brand-gray-light">Rate this result</p>
            {mode === 'form' ? (
              <p className="mt-1 text-xs text-brand-gray">Your feedback helps us improve.</p>
            ) : (
              <p className="mt-1 text-xs text-brand-gray">Thanks for your feedback.</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              if (submittedOk) {
                // Refresh session state after the user has seen the thank-you screen.
                // This avoids the widget disappearing abruptly mid-interaction.
                onSubmitted?.();
              }
            }}
            className="rounded-lg p-2 text-brand-gray hover:bg-zinc-200/10 hover:text-brand-gray-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            aria-label="Close"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHovered(n)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setRating(n)}
              className="rounded-md p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
              aria-label={`${n} star`}
              title={`${n} star`}
            >
              <Star
                className="h-5 w-5"
                fill={effectiveRating >= n ? 'currentColor' : 'none'}
                strokeWidth={1.8}
              />
            </button>
          ))}
        </div>

        {mode === 'form' ? (
          <>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Feedback (optional)..."
              className="mb-3 h-20 w-full resize-none rounded-xl bg-brand-black/25 p-3 text-base leading-relaxed text-brand-gray-light placeholder-brand-gray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/35"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-brand-gray hover:bg-zinc-200/10"
              >
                Not now
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                className="rounded-lg bg-zinc-200 px-3 py-2 text-sm font-medium text-zinc-900 disabled:opacity-60"
                onClick={() => {
                  if (!canSubmit) return;

                  // Positive UI: switch immediately.
                  setMode('thanks');

                  // Fire-and-forget. We still log + surface errors via toast.
                  void (async () => {
                    try {
                      await api.rateSession(sessionId, {
                        rating,
                        feedback: feedback.trim() ? feedback.trim() : null,
                      });
                      log.info('session.rating.submitted', { session_id: sessionId, rating });
                      setSubmittedOk(true);
                    } catch (e) {
                      const err = e as ApiClientError;
                      log.error('session.rating.submit.failure', {
                        session_id: sessionId,
                        code: err.code,
                        status: err.status,
                      });
                      showToast('Could not submit rating. Please try again.');
                      // Allow user to retry without losing input.
                      setMode('form');
                    }
                  })();
                }}
              >
                Submit
              </button>
            </div>
          </>
        ) : (
          <div className="text-sm text-brand-gray-light/90">
            <p className="mb-2">You rated this {rating} / 5.</p>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                if (submittedOk) {
                  onSubmitted?.();
                }
              }}
              className="rounded-lg px-3 py-2 text-sm text-brand-gray hover:bg-zinc-200/10"
            >
              Close
            </button>
          </div>
        )}
      </div>

      <Toast state={toast} onClose={() => setToast({ open: false, message: '' })} />
    </>
  );
}
