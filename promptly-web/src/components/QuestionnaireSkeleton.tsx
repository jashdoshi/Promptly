/**
 * Time-based questionnaire generation skeleton.
 */

import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';

interface QuestionnaireSkeletonProps {
  phase: string;
  originalPrompt?: string;
  intentLabel?: string | null;
  intentSummary?: string | null;
  confidence?: number | null;
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-0.5 align-middle" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full bg-brand-gray"
          animate={{ opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </span>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function useProgressIllusion(seedKey: string) {
  const [progress, setProgress] = useState(0);

  // Progress illusion:
  // - jumps quickly in the beginning
  // - slows down near the end
  // - never reaches 100% (the real completion is backend-driven)
  useEffect(() => {
    let raf = 0;
    const start = performance.now();

    function tick(now: number) {
      const elapsed = now - start;

      // We want a very obvious "fast at the beginning, slow at the end" illusion.
      // Use a 2-stage asymptotic curve:
      // - fast component reaches most of the bar quickly
      // - slow component creeps toward the cap over a longer time
      const fast = 1 - Math.exp(-elapsed / 900); // aggressive early jump
      const slow = 1 - Math.exp(-elapsed / 18000); // very slow tail

      // Start above 0% to avoid "stuck at 0".
      // Cap at 94% so completion still feels backend-driven.
      const nextFloat = 8 + fast * 64 + slow * 22; // 8..94
      const next = clamp(Math.round(nextFloat), 0, 94);
      setProgress((prev) => (next > prev ? next : prev));

      raf = window.requestAnimationFrame(tick);
    }

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // seedKey keeps the illusion stable per generation run and resets when it changes.
  }, [seedKey]);

  return progress;
}

export default function QuestionnaireSkeleton({
  phase,
  originalPrompt,
  intentLabel,
  intentSummary,
  confidence,
}: QuestionnaireSkeletonProps) {
  const confidencePct =
    typeof confidence === 'number' && Number.isFinite(confidence)
      ? Math.round(confidence * 100)
      : null;

  const progressSeed = useMemo(() => {
    // Any change in these should represent a "new" generation run.
    // IMPORTANT: do NOT include `phase` here. Phase text rotates for UX, but the
    // progress illusion should be continuous and not reset when the copy changes.
    return `${intentLabel ?? ''}|${intentSummary ?? ''}|${originalPrompt ?? ''}`;
  }, [intentLabel, intentSummary, originalPrompt]);

  const progress = useProgressIllusion(progressSeed);

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-stretch lg:h-[calc(100dvh-260px)] min-h-[560px]">
      <section className="min-w-0 h-full rounded-3xl border border-brand-border bg-brand-surface/50 p-6 md:p-10 flex flex-col overflow-hidden">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-gray">Your prompt</div>
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words pr-1 text-sm leading-7 text-brand-gray-light/75">
          {originalPrompt ? originalPrompt : 'Loading your prompt...'}
        </div>
      </section>

      <section className="min-w-0 h-full rounded-3xl border border-brand-border bg-brand-surface/50 p-6 md:p-10 flex flex-col overflow-hidden">
        {intentLabel || intentSummary ? (
          <div className="mb-4">
            <div className="flex flex-wrap items-center gap-2">
              {intentLabel ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-brand-black/30 px-2.5 py-1 text-xs font-medium text-brand-gray-light">
                  <span className="uppercase tracking-wide">{intentLabel}</span>
                  <ThinkingDots />
                  {confidencePct !== null ? <span className="text-brand-gray">({confidencePct}%)</span> : null}
                </span>
              ) : null}
              <span className="text-xs text-brand-gray">Thinking</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-brand-gray-light/85">
              {intentSummary ? intentSummary : 'Summarizing your intent...'}
            </p>
          </div>
        ) : null}

        <div className="mb-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-300/70 ring-1 ring-zinc-400/50 dark:bg-zinc-800/90 dark:ring-zinc-700/80">
            <motion.div
              className="h-full rounded-full bg-brand-purple shadow-[0_0_10px_rgba(168,85,247,0.45)] dark:shadow-[0_0_12px_rgba(168,85,247,0.55)]"
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ type: 'tween', duration: 0.25 }}
            />
          </div>
        </div>

        <p className="mb-5 text-sm text-brand-gray">{phase}</p>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <div className="space-y-6">
            <div className="space-y-3">
              <motion.div
                className="h-3 w-28 rounded bg-zinc-300/25 dark:bg-zinc-700/35"
                animate={{ opacity: [0.35, 0.7, 0.35] }}
                transition={{ duration: 1.7, repeat: Infinity }}
              />
              <motion.div
                className="h-9 w-full rounded bg-zinc-300/25 dark:bg-zinc-700/35"
                animate={{ opacity: [0.35, 0.7, 0.35] }}
                transition={{ duration: 1.7, repeat: Infinity, delay: 0.05 }}
              />
              <motion.div
                className="h-9 w-11/12 rounded bg-zinc-300/25 dark:bg-zinc-700/35"
                animate={{ opacity: [0.35, 0.7, 0.35] }}
                transition={{ duration: 1.7, repeat: Infinity, delay: 0.1 }}
              />
              <motion.div
                className="h-3 w-72 rounded bg-zinc-300/20 dark:bg-zinc-700/30"
                animate={{ opacity: [0.3, 0.6, 0.3] }}
                transition={{ duration: 1.8, repeat: Infinity, delay: 0.12 }}
              />
            </div>

            <motion.div
              className="h-12 w-full rounded-xl bg-zinc-300/20 dark:bg-zinc-700/30"
              animate={{ opacity: [0.3, 0.6, 0.3] }}
              transition={{ duration: 1.8, repeat: Infinity, delay: 0.18 }}
            />

            <div className="space-y-3">
              {[0, 1, 2, 3].map((item) => (
                <motion.div
                  key={item}
                  className="h-10 w-full rounded-lg bg-zinc-300/25 dark:bg-zinc-700/35"
                  animate={{ opacity: [0.35, 0.7, 0.35] }}
                  transition={{ duration: 1.6, repeat: Infinity, delay: item * 0.1 }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <motion.div
            className="h-10 w-24 rounded-lg bg-zinc-300/20 dark:bg-zinc-700/30"
            animate={{ opacity: [0.3, 0.6, 0.3] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          />
          <motion.div
            className="h-10 w-24 rounded-lg bg-zinc-300/25 dark:bg-zinc-700/35"
            animate={{ opacity: [0.35, 0.7, 0.35] }}
            transition={{ duration: 1.7, repeat: Infinity, delay: 0.08 }}
          />
        </div>
      </section>
    </div>
  );
}
