/**
 * Results-page skeleton used while the optimized prompt is still streaming.
 *
 * Notes:
 * - UI-only: does not change routing, backend calls, or session state.
 * - Avoids logging prompt content.
 */

import { useMemo } from 'react';
import { log } from '../lib/logger';
import { Check, Copy, RotateCw } from 'lucide-react';
import { useState } from 'react';

interface ResultStreamingPanelProps {
  streamText: string;
  metrics: { processing_time_ms: number; word_count_delta: number } | null;
  onProcessAnother: () => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  // Clipboard APIs are strict on mobile: they often require HTTPS (secure context),
  // and can fail on LAN/http dev URLs. Try the modern API first, then fall back.
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy path.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms)) {
    return '0.00';
  }
  return (ms / 1000).toFixed(2);
}

function SkeletonBar({ className }: { className: string }) {
  return <div className={`h-3 rounded bg-zinc-200/10 animate-pulse ${className}`} />;
}

export default function ResultStreamingPanel({ streamText, metrics, onProcessAnother }: ResultStreamingPanelProps) {
  const canCopy = streamText.trim().length > 0;
  const visibleText = useMemo(() => streamText, [streamText]);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  return (
    <section className="w-full h-full min-h-0 rounded-2xl border border-brand-border bg-brand-surface/50 p-4 md:p-6 flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl font-semibold text-brand-gray-light">Optimized prompt</h2>
          <span className="text-xs text-brand-gray">Generating...</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg border border-brand-border bg-brand-black/20 p-2 text-brand-gray-light hover:bg-zinc-200/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            onClick={() => {
              log.info('result.process_another');
              onProcessAnother();
            }}
            aria-label="Process another"
            title="Process another"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!canCopy}
            aria-disabled={!canCopy}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-purple px-4 py-2 text-sm font-semibold text-white hover:bg-brand-purple/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50 disabled:opacity-50 disabled:hover:bg-brand-purple"
            onClick={() => {
              if (!canCopy) return;
              void copyToClipboard(visibleText).then((ok) => {
                log.info('result.copy', { ok });
                if (ok) {
                  setCopyState('copied');
                  window.setTimeout(() => setCopyState('idle'), 1400);
                } else {
                  setCopyState('failed');
                  window.setTimeout(() => setCopyState('idle'), 1600);
                }
              });
            }}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-4 w-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mb-4 min-h-0 flex-1 overflow-y-auto rounded-lg border border-brand-border bg-brand-black p-4 pr-3">
        {visibleText ? (
          <pre className="whitespace-pre-wrap break-words text-sm leading-7 text-brand-gray-light/90">
            {visibleText}
          </pre>
        ) : (
          <div className="space-y-3">
            <SkeletonBar className="w-2/3" />
            <SkeletonBar className="w-5/6" />
            <SkeletonBar className="w-3/4" />
            <div className="h-3" />
            <SkeletonBar className="w-1/2" />
            <SkeletonBar className="w-11/12" />
            <SkeletonBar className="w-4/5" />
          </div>
        )}
      </div>

      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-gray">
        {metrics ? (
          <>
            <span>Processing time: {formatSeconds(metrics.processing_time_ms)} s</span>
            <span aria-hidden="true">·</span>
            <span>Word delta: {metrics.word_count_delta}</span>
          </>
        ) : (
          <>
            <div className="w-28"><SkeletonBar className="w-full" /></div>
            <span aria-hidden="true">·</span>
            <div className="w-20"><SkeletonBar className="w-full" /></div>
          </>
        )}
      </div>

      <div className="mb-4 grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-9 rounded-lg border border-brand-border bg-zinc-200/5 animate-pulse"
          />
        ))}
      </div>

      <div className="h-9 w-32 rounded-lg border border-brand-border bg-zinc-200/5 animate-pulse shrink-0" />

    </section>
  );
}
