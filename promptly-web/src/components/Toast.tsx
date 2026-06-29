/**
 * Subtle, app-styled toast used for transient UI messages.
 *
 * This is intentionally minimal (no dependency), and should never be used to
 * display sensitive content (prompt text, answers, optimized prompt, metrics, etc).
 */

import { motion, AnimatePresence } from 'framer-motion';

export interface ToastState {
  open: boolean;
  message: string;
}

export default function Toast({
  state,
  onClose,
}: {
  state: ToastState;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {state.open ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.16 }}
          className="fixed bottom-5 left-5 z-50 max-w-[320px] rounded-xl border border-brand-purple/40 bg-brand-surface/90 px-4 py-3 text-sm text-brand-gray-light shadow-xl shadow-brand-purple/15 backdrop-blur"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">{state.message}</div>
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs text-brand-gray hover:bg-zinc-200/10"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
