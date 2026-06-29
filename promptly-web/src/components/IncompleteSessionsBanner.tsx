/**
 * Banner listing incomplete sessions.
 */

import { useEffect, useState } from 'react';
import type { SessionListItem } from '../lib/types';

interface IncompleteSessionsBannerProps {
  sessions: SessionListItem[];
  onOpenSession: (sessionId: string) => void;
}

export default function IncompleteSessionsBanner({
  sessions,
  onOpenSession,
}: IncompleteSessionsBannerProps) {
  if (sessions.length === 0) {
    return null;
  }

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    // Mobile-only default: collapse secondary info so it doesn't push the primary input down.
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(max-width: 767px)').matches) {
      setIsCollapsed(true);
    }
  }, []);

  if (isDismissed) {
    return null;
  }

  return (
    <section className="rounded-xl border border-brand-border bg-brand-surface/50 p-3 md:p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="min-w-0 text-left"
          onClick={() => setIsCollapsed((v) => !v)}
        >
          <h2 className="text-sm md:text-base font-semibold text-brand-gray-light">
            You have incomplete prompts
            <span className="ml-2 text-brand-gray font-normal">({sessions.length})</span>
          </h2>
          {isCollapsed ? (
            <p className="mt-0.5 text-xs text-brand-gray md:hidden">
              Tap to view
            </p>
          ) : null}
        </button>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            className="min-h-[44px] min-w-[44px] rounded-lg border border-brand-border px-3 text-sm text-brand-gray-light hover:bg-zinc-200/10"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss incomplete prompts"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      </div>

      {!isCollapsed ? (
        <ul className="mt-2 space-y-1 text-sm text-brand-gray">
          {sessions.map((session) => (
            <li key={session.session_id}>
              {/*
                UX: show the session name (if available) instead of internal ids/states.
                The backend owns naming and state; the user-facing label is the name.
              */}
              <button
                type="button"
                className="text-left text-brand-purple"
                onClick={() => onOpenSession(session.session_id)}
              >
                {session.name ?? 'Untitled prompt'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
