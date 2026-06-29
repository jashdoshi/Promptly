/**
 * Minimal confirm dialog with Promptly styling.
 *
 * This intentionally avoids browser-native confirm prompts so the UI remains consistent.
 */

import { motion, AnimatePresence } from 'framer-motion';

export default function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel,
  isDanger,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  title: string;
  description?: string | null;
  confirmLabel: string;
  cancelLabel?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/55"
            onClick={onCancel}
            aria-label="Close dialog"
          />

          <motion.div
            className="relative mx-4 w-full max-w-sm rounded-2xl border border-brand-border bg-brand-black p-4 md:p-5"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.16 }}
          >
            <h3 className="text-base font-semibold text-brand-gray-light">
              {title}
            </h3>
            {description ? (
              <p className="mt-2 text-sm leading-6 text-brand-gray">
                {description}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm text-brand-gray-light hover:bg-zinc-200/10"
                onClick={onCancel}
              >
                {cancelLabel ?? 'Cancel'}
              </button>
              <button
                type="button"
                className={[
                  'rounded-lg px-3 py-2 text-sm font-medium',
                  isDanger
                    ? 'bg-red-500/15 text-red-200 hover:bg-red-500/20'
                    : 'bg-zinc-200 text-zinc-900 hover:bg-zinc-300',
                ].join(' ')}
                onClick={onConfirm}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

