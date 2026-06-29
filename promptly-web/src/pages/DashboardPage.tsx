/**
 * Dashboard page for session creation and incomplete session list.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import MainLayout from '../components/MainLayout';
import IncompleteSessionsBanner from '../components/IncompleteSessionsBanner';
import DashboardWorkspace from '../components/DashboardWorkspace';
import { api } from '../lib/api';
import { log } from '../lib/logger';
import { formatApiError } from '../lib/logging';
import { SESSIONS_UPDATED_EVENT } from '../lib/sessionEvents';
import type { PromptIntent, SessionListItem } from '../lib/types';
import { useAuthContext } from '../lib/auth';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
  currentPath: string;
}

const COMPLETE_STATES = new Set(['OPTIMIZED_V1', 'COMPLETED', 'DELETED']);

export default function DashboardPage({ onNavigate, currentPath }: DashboardPageProps) {
  const { isAuthenticated, session } = useAuthContext();
  const [prompt, setPrompt] = useState('');
  const [intent, setIntent] = useState<PromptIntent>('GENERIC');
  const [useAutoIntent, setUseAutoIntent] = useState(true);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userFirstName = useMemo(() => {
    if (!isAuthenticated) {
      return null;
    }
    const fullName =
      (session?.user?.user_metadata?.full_name as string | undefined) ??
      (session?.user?.user_metadata?.name as string | undefined) ??
      null;
    if (fullName && typeof fullName === 'string') {
      const token = fullName.trim().split(/\s+/)[0];
      return token || null;
    }
    const email = session?.user?.email ?? null;
    if (email) {
      const local = email.split('@')[0]?.trim();
      return local || null;
    }
    return null;
  }, [isAuthenticated, session?.user?.email, session?.user?.user_metadata]);

  const fetchSessions = useCallback(async () => {
    if (!isAuthenticated) {
      setSessions([]);
      // Dashboard is public; never show backend fetch errors when logged out.
      setError(null);
      return;
    }
    setError(null);
    try {
      const data = await api.listSessions();
      setSessions(data);
      log.info('dashboard.sessions.fetched', { count: data.length });
    } catch (apiError) {
      setError(formatApiError(apiError));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    // Restore any cached prompt/intent from a gated flow.
    try {
      const raw = localStorage.getItem('promptly.pending_session');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          prompt?: string;
          intent?: PromptIntent;
          use_auto_intent?: boolean;
        };
        if (typeof parsed.prompt === 'string') {
          setPrompt(parsed.prompt);
        }
        if (parsed.intent === 'GENERIC' || parsed.intent === 'IMAGE' || parsed.intent === 'VIDEO') {
          setIntent(parsed.intent);
        }
        if (typeof parsed.use_auto_intent === 'boolean') {
          setUseAutoIntent(parsed.use_auto_intent);
        }
        log.info('prompt.restore', { has_prompt: Boolean(parsed.prompt) });
        // Clear after restoration so it doesn't keep reapplying.
        localStorage.removeItem('promptly.pending_session');
      }
    } catch {
      // Ignore malformed cache.
    }
    void fetchSessions();
  }, [isAuthenticated, fetchSessions]);

  useEffect(() => {
    const onSessionsUpdated = () => {
      void fetchSessions();
    };
    window.addEventListener(SESSIONS_UPDATED_EVENT, onSessionsUpdated);
    return () => window.removeEventListener(SESSIONS_UPDATED_EVENT, onSessionsUpdated);
  }, [fetchSessions]);

  const incompleteSessions = useMemo(
    () => sessions.filter((session) => !COMPLETE_STATES.has(session.state)),
    [sessions],
  );

  async function handleCreateSession() {
    if (!prompt.trim()) {
      setError('Prompt is required');
      return;
    }

    if (!isAuthenticated) {
      localStorage.setItem(
        'promptly.pending_session',
        JSON.stringify({
          prompt,
          intent,
          use_auto_intent: useAutoIntent,
        }),
      );
      log.info('auth.gated.redirect', { action: 'create_session' });
      onNavigate('/login');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const response = await api.createSession({
        original_prompt: prompt,
        user_intent: intent,
        use_auto_intent: useAutoIntent,
      });
      log.info('session.created', { session_id: response.session_id });
      onNavigate(`/sessions/${response.session_id}`);
    } catch (apiError) {
      setError(formatApiError(apiError));
    } finally {
      setCreating(false);
    }
  }

  return (
    <MainLayout onNavigate={onNavigate} currentPath={currentPath}>
      <div className="mb-2 md:mb-4">
        <IncompleteSessionsBanner
          sessions={incompleteSessions}
          onOpenSession={(sessionId) => onNavigate(`/sessions/${sessionId}`)}
        />
      </div>

      <DashboardWorkspace
        prompt={prompt}
        intent={intent}
        useAutoIntent={useAutoIntent}
        creating={creating}
        error={error}
        onPromptChange={setPrompt}
        onIntentChange={(nextIntent) => {
          // Any manual intent change is an explicit override, so auto-detect must turn off.
          setIntent(nextIntent);
          setUseAutoIntent(false);
        }}
        onAutoIntentChange={setUseAutoIntent}
        onCreate={() => void handleCreateSession()}
        onRequireLogin={() => {
          log.info('auth.gated.redirect', { action: 'dashboard_action' });
          onNavigate('/login');
        }}
        isAuthenticated={isAuthenticated}
        userFirstName={userFirstName}
      />
    </MainLayout>
  );
}
