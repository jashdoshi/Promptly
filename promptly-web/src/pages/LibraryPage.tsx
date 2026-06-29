/**
 * Library page for saved sessions.
 */

import { useEffect, useMemo, useState } from 'react';
import MainLayout from '../components/MainLayout';
import { api } from '../lib/api';
import { log } from '../lib/logger';
import { formatApiError } from '../lib/logging';
import type { SessionListItem } from '../lib/types';

interface LibraryPageProps {
  onNavigate: (path: string) => void;
  currentPath: string;
}

export default function LibraryPage({ onNavigate, currentPath }: LibraryPageProps) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSessions() {
      setLoading(true);
      setError(null);
      try {
        const data = await api.listSessions({ include_deleted: false });
        setSessions(data);
        log.info('library.sessions.fetched', { count: data.length });
      } catch (apiError) {
        setError(formatApiError(apiError));
      } finally {
        setLoading(false);
      }
    }

    void loadSessions();
  }, []);

  const savedSessions = useMemo(
    () => sessions.filter((session) => session.saved_at !== null),
    [sessions],
  );

  return (
    <MainLayout onNavigate={onNavigate} currentPath={currentPath}>
      {loading ? <p className="text-sm text-brand-gray">Loading saved sessions...</p> : null}
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      {!loading && !error && savedSessions.length === 0 ? (
        <p className="text-sm text-brand-gray">No saved prompts yet.</p>
      ) : null}

      <ul className="space-y-3">
        {savedSessions.map((session) => (
          <li key={session.session_id}>
            <button
              type="button"
              className="w-full rounded-xl border border-brand-border bg-brand-surface/50 px-4 py-3 text-left hover:bg-zinc-200/10"
              onClick={() => onNavigate(`/sessions/${session.session_id}`)}
            >
              <div className="font-medium text-brand-gray-light">{session.name ?? session.session_id.slice(0, 8)}</div>
              <div className="text-sm text-brand-gray">{session.state}</div>
            </button>
          </li>
        ))}
      </ul>
    </MainLayout>
  );
}
