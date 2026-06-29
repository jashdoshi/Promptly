/**
 * CTA panel to trigger optimization from QUESTIONNAIRE_COMPLETED.
 */

interface OptimizePanelProps {
  onOptimize: () => void;
  isOptimizing: boolean;
}

export default function OptimizePanel({ onOptimize, isOptimizing }: OptimizePanelProps) {
  return (
    <section className="w-full rounded-2xl border border-brand-border bg-brand-surface/50 p-4 md:p-6">
      <h2 className="mb-2 text-xl font-semibold text-brand-gray-light">Answers submitted</h2>
      <p className="mb-5 text-sm text-brand-gray">Run optimization when you are ready.</p>
      <button
        type="button"
        onClick={onOptimize}
        disabled={isOptimizing}
        className="rounded-lg bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 disabled:opacity-60"
      >
        {isOptimizing ? 'Optimizing...' : 'Optimize prompt'}
      </button>
    </section>
  );
}
