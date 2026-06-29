/**
 * Bottom-right rating popup for submitting rating and optional feedback.
 */

import { useState } from 'react';

interface RatingModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (rating: number, feedback: string) => Promise<void>;
}

export default function RatingModal({ isOpen, isSubmitting, onClose, onSubmit }: RatingModalProps) {
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-full max-w-sm">
      <div className="w-full rounded-2xl border border-brand-border bg-brand-black p-4 md:p-5 shadow-lg">
        <h3 className="mb-3 text-lg font-semibold text-brand-gray-light">Rate this prompt</h3>

        <label className="mb-1 block text-sm text-brand-gray">Rating (1-5)</label>
        <input
          type="number"
          min={1}
          max={5}
          value={rating}
          onChange={(event) => setRating(Number(event.target.value))}
          className="mb-3 w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-base text-brand-gray-light"
        />

        <label className="mb-1 block text-sm text-brand-gray">Feedback (optional)</label>
        <textarea
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          className="mb-4 h-24 w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-base text-brand-gray-light"
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-brand-border px-3 py-2 text-sm text-brand-gray-light"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void onSubmit(rating, feedback)}
            className="rounded-lg bg-zinc-200 px-3 py-2 text-sm font-medium text-zinc-900 disabled:opacity-60"
          >
            {isSubmitting ? 'Submitting...' : 'Submit rating'}
          </button>
        </div>
      </div>
    </div>
  );
}
