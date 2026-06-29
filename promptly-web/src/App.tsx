/**
 * Top-level application router and auth provider.
 */

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from './components/ProtectedRoute';
import LogViewer from './components/LogViewer';
import { AuthContext } from './lib/auth';
import { log } from './lib/logger';
import { useAuth } from './hooks/useAuth';
import DashboardPage from './pages/DashboardPage';
import LibraryPage from './pages/LibraryPage';
import LoginPage from './pages/LoginPage';
import SessionPage from './pages/SessionPage';
import SignupPage from './pages/SignupPage';

function normalizePath(path: string): string {
  if (!path || path === '/') {
    return '/login';
  }
  if (path.endsWith('/') && path.length > 1) {
    return path.slice(0, -1);
  }
  return path;
}

function parseSessionRoute(path: string): string | null {
  const match = path.match(/^\/sessions\/([^/]+)$/);
  return match?.[1] ?? null;
}

export default function App() {
  const auth = useAuth();
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    function handlePopState() {
      const nextPath = normalizePath(window.location.pathname);
      setPath(nextPath);
      log.info('route.changed', { path: nextPath, source: 'popstate' });
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  function navigate(nextPath: string) {
    const normalized = normalizePath(nextPath);
    if (normalized === path) {
      return;
    }
    window.history.pushState({}, '', normalized);
    setPath(normalized);
    log.info('route.changed', { path: normalized, source: 'navigate' });
  }

  const authContextValue = useMemo(
    () => ({
      isLoading: auth.isLoading,
      session: auth.session,
      isAuthenticated: auth.isAuthenticated,
    }),
    [auth.isAuthenticated, auth.isLoading, auth.session],
  );

  const sessionId = parseSessionRoute(path);
  const showLogs = new URLSearchParams(window.location.search).get('logs') === '1';

  function closeLogs() {
    const url = new URL(window.location.href);
    url.searchParams.delete('logs');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  }

  let content: ReactNode;
  if (path === '/login') {
    content = <LoginPage onNavigate={navigate} />;
  } else if (path === '/signup') {
    content = <SignupPage onNavigate={navigate} />;
  } else if (path === '/dashboard') {
    content = <DashboardPage onNavigate={navigate} currentPath={path} />;
  } else if (path === '/library') {
    content = (
      <ProtectedRoute onUnauthed={() => navigate('/login')}>
        <LibraryPage onNavigate={navigate} currentPath={path} />
      </ProtectedRoute>
    );
  } else if (sessionId) {
    content = (
      <ProtectedRoute onUnauthed={() => navigate('/login')}>
        <SessionPage sessionId={sessionId} onNavigate={navigate} currentPath={path} />
      </ProtectedRoute>
    );
  } else {
    content = <LoginPage onNavigate={navigate} />;
  }

  return (
    <AuthContext.Provider value={authContextValue}>
      {content}
      {showLogs ? <LogViewer onClose={closeLogs} /> : null}
    </AuthContext.Provider>
  );
}
