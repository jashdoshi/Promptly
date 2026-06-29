import { motion } from 'framer-motion';
import { MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pin, Pencil, Plus, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import Logo from './Logo';
import { useAuthContext } from '../lib/auth';
import { log } from '../lib/logger';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { ApiClientError } from '../lib/api';
import type { SessionListItem } from '../lib/types';
import { emitSessionsUpdated } from '../lib/sessionEvents';
import Toast, { type ToastState } from './Toast';
import ConfirmDialog from './ConfirmDialog';

function sortSessionsPinnedThenNewest(items: SessionListItem[]): SessionListItem[] {
  return [...items].sort((a, b) => {
    const ap = a.pinned_at ? new Date(a.pinned_at).getTime() : 0;
    const bp = b.pinned_at ? new Date(b.pinned_at).getTime() : 0;
    if (ap !== bp) return bp - ap;
    const at = new Date(a.created_at).getTime();
    const bt = new Date(b.created_at).getTime();
    return bt - at;
  });
}

const Sidebar = ({
  onNavigate,
  collapsed,
  onToggleCollapsed,
  currentPath,
  widthPx,
}: {
  onNavigate?: (path: string) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  currentPath?: string;
  widthPx: number;
}) => {
  const { isAuthenticated } = useAuthContext();
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openMenuSessionId, setOpenMenuSessionId] = useState<string | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ sessionId: string; name: string } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<ToastState>({ open: false, message: '' });
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToast({ open: true, message });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast({ open: false, message: '' });
      toastTimerRef.current = null;
    }, 3200);
  };

  const fetchSessions = () => {
    if (!isAuthenticated) {
      setSessions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);
    log.info('sidebar.sessions.fetch.start');

    void api
      .listSessions({ include_deleted: false })
      .then((data) => {
        if (cancelled) return;
        const filtered = data.filter((s) => s.state !== 'DELETED');
        const sorted = sortSessionsPinnedThenNewest(filtered);
        setSessions(sorted);
        log.info('sidebar.sessions.fetch.success', { count: sorted.length });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as ApiClientError;
        setError('Unable to load prompts.');
        showToast('Unable to load prompts.');
        log.error('sidebar.sessions.fetch.failure', {
          code: (err as any)?.code ?? 'UNKNOWN_ERROR',
          status: (err as any)?.status ?? 0,
        });
      })
      .finally(() => {
        if (cancelled) return;
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  };

  useEffect(() => fetchSessions(), [isAuthenticated]);

  useEffect(() => {
    if (!openMenuSessionId) return;
    // Important: use a click listener (not pointerdown) so we don't interfere with
    // sidebar row navigation clicks (which can happen in the same interaction).
    const onDocumentClick = (event: MouseEvent) => {
      const el = menuRef.current;
      if (!el) return;
      if (event.target instanceof Node && el.contains(event.target)) return;
      setOpenMenuSessionId(null);
      setRenamingSessionId(null);
    };
    // Bubble phase so navigation clicks land first; then we close the menu.
    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, [openMenuSessionId]);

  const activeSessionId = useMemo(() => {
    const path = currentPath ?? '';
    const match = path.match(/^\/sessions\/([^/]+)$/);
    return match?.[1] ?? null;
  }, [currentPath]);

  return (
    <aside
      style={{ width: `${widthPx}px` }}
      className={clsx(
        // Force full-height drawer on mobile overlay and desktop layout.
        "bg-brand-black flex flex-col border-r border-brand-border transition-colors duration-300 h-screen min-h-screen h-[100dvh] min-h-[100dvh]",
        collapsed ? "p-3" : "p-4"
      )}
    >
      <div className={clsx("mb-6 flex-shrink-0", collapsed ? "flex justify-center" : "flex items-center justify-between")}>
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={clsx(
              "group rounded-xl border border-transparent p-2 transition-colors transition-shadow",
              "hover:bg-zinc-300/75 hover:border-zinc-400/90 hover:shadow-[0_0_0_1px_rgba(82,82,91,0.25)]",
              "dark:hover:bg-zinc-200/10 dark:hover:border-brand-border dark:hover:shadow-none",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            )}
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <span className="block group-hover:hidden">
              <Logo collapsed />
            </span>
            <span className="hidden h-7 w-7 items-center justify-center group-hover:flex">
              <PanelLeftOpen className="h-5 w-5 text-brand-gray-light" />
            </span>
          </button>
        ) : (
          <>
            <Logo collapsed={false} />
            <button
              type="button"
              onClick={onToggleCollapsed}
              className={clsx(
                "rounded-md p-1 text-brand-gray-light transition-colors",
                "hover:bg-zinc-200/10 focus-visible:bg-zinc-200/10",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
              )}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      <div className="mb-4 flex-shrink-0">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate?.('/dashboard')}
          title="New Chat"
          className={clsx(
            "flex items-center justify-center gap-2 border border-brand-border text-sm font-medium text-brand-gray-light transition-colors",
            collapsed
              ? "h-11 w-11 rounded-xl bg-zinc-200/10 hover:bg-zinc-200/15"
              : "w-full rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 px-3 py-2.5"
          )}
        >
          <Plus className="w-4 h-4" />
          {collapsed ? null : "New Chat"}
        </motion.button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 -mr-3">
        <div className="flex flex-col gap-1">
          {collapsed ? null : (
            <h3 className="px-3 py-1 text-xs font-semibold text-brand-gray uppercase tracking-wider">Your Prompts</h3>
          )}
          {!isAuthenticated && !collapsed ? (
            <button
              type="button"
              className="px-3 py-2 text-left text-sm text-brand-gray hover:bg-zinc-200/10 rounded-lg"
              onClick={() => {
                log.info('auth.gated.redirect', { action: 'sidebar_prompts' });
                onNavigate?.('/login');
              }}
            >
              Log in to see your prompts
            </button>
          ) : null}

          {isAuthenticated && !collapsed ? (
            <div className="flex flex-col gap-1">
              {isLoading ? (
                <div className="px-3 py-2 text-sm text-brand-gray">Loading prompts...</div>
              ) : null}
              {!isLoading && !error && sessions.length === 0 ? (
                <div className="px-3 py-2 text-sm text-brand-gray">No prompts yet.</div>
              ) : null}
              {sessions.map((session) => {
                const isActive = activeSessionId === session.session_id;
                const label = session.name ?? 'Untitled prompt';
                const isPinned = Boolean(session.pinned_at);
                return (
                  <div key={session.session_id} className="group relative">
                    <div
                      className={clsx(
                        "relative flex items-center rounded-lg transition-colors",
                        isActive ? "bg-zinc-200/10" : "hover:bg-zinc-200/10"
                      )}
                    >
                      <button
                        type="button"
                        className={clsx(
                          // The title should use as much horizontal space as possible.
                          // We only reserve space on the right when an indicator is actually visible:
                          // - Desktop hover shows the menu button
                          // - Pinned items show a pin indicator (until hover swaps to menu)
                          "w-full min-w-0 px-3 py-2.5 text-left text-sm overflow-hidden",
                          "flex items-center gap-2",
                          // Mobile: the menu is always visible, so always reserve space.
                          "pr-12 md:pr-3",
                          // Desktop: only reserve space for the menu while hovering.
                          "md:group-hover:pr-12",
                          // Desktop: pinned shows the pin indicator (until hover), so reserve a bit of space.
                          isPinned ? "md:pr-12" : null,
                          isActive ? "text-brand-gray-light" : "text-brand-gray-light"
                        )}
                        title={label}
                        onClick={() => {
                          // Ensure menus don't block navigation interaction.
                          setOpenMenuSessionId(null);
                          setRenamingSessionId(null);
                          log.info('sidebar.session.navigate', { session_id: session.session_id });
                          onNavigate?.(`/sessions/${session.session_id}`);
                        }}
                      >
                        {isPinned ? (
                          <Pin className="h-3.5 w-3.5 shrink-0 text-brand-gray md:hidden" aria-hidden="true" />
                        ) : null}
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                      </button>

                      {/* Right-side affordances are absolutely positioned so they don't permanently steal width. */}
                      {isPinned ? (
                        <span
                          className={clsx(
                            "pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 place-items-center rounded-md text-brand-gray transition-opacity md:grid",
                            "opacity-100 md:group-hover:opacity-0"
                          )}
                          title="Pinned"
                          aria-label="Pinned"
                        >
                          <Pin className="h-4 w-4" />
                        </span>
                      ) : null}
                      <button
                        type="button"
                        aria-label="Session options"
                        title="Options"
                        onClick={(e) => {
                          // Prevent the global "outside click" handler from immediately
                          // closing the menu on the same click that opens it.
                          e.stopPropagation();
                          setRenamingSessionId(null);
                          setOpenMenuSessionId((prev) => (prev === session.session_id ? null : session.session_id));
                        }}
                        className={clsx(
                          "absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-brand-gray transition-colors",
                          "hover:bg-zinc-200/10 hover:text-brand-gray-light",
                          // Mobile: always visible. Desktop: show on hover.
                          "opacity-100 md:opacity-0 md:group-hover:opacity-100"
                        )}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>

                    {openMenuSessionId === session.session_id ? (
                      <div
                        ref={menuRef}
                        className="absolute right-1 top-[44px] z-20 w-56 overflow-hidden rounded-xl border border-brand-border bg-brand-black shadow-xl"
                      >
                        {renamingSessionId === session.session_id ? (
                          <div className="p-3">
                            <label className="mb-2 block text-xs font-semibold text-brand-gray uppercase tracking-wider">
                              Rename
                            </label>
                            <input
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-gray-light outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/50"
                              autoFocus
                              maxLength={80}
                            />
                            <div className="mt-3 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                className="rounded-lg px-3 py-2 text-sm text-brand-gray hover:bg-zinc-200/10"
                                onClick={() => {
                                  setRenamingSessionId(null);
                                  setOpenMenuSessionId(null);
                                }}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                className="rounded-lg bg-zinc-200 px-3 py-2 text-sm font-medium text-zinc-900 disabled:opacity-60"
                                disabled={!renameDraft.trim()}
                                onClick={async () => {
                                  const next = renameDraft.trim();
                                  if (!next) return;
                                  try {
                                    log.info('session.rename.start', { session_id: session.session_id });
                                    await api.renameSession(session.session_id, next);
                                    log.info('session.rename.success', { session_id: session.session_id });
                                    setRenamingSessionId(null);
                                    setOpenMenuSessionId(null);
                                    fetchSessions();
                                    emitSessionsUpdated();
                                  } catch (e) {
                                    const err = e as ApiClientError;
                                    log.error('session.rename.failure', { session_id: session.session_id, code: err.code, status: err.status });
                                    setError(err.message);
                                    showToast(err.message);
                                    setRenamingSessionId(null);
                                    setOpenMenuSessionId(null);
                                  }
                                }}
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="py-1">
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-brand-gray-light hover:bg-zinc-200/10"
                              onClick={async () => {
                                try {
                                  if (isPinned) {
                                    log.info('session.unpin.start', { session_id: session.session_id });
                                    await api.unpinSession(session.session_id);
                                    log.info('session.unpin.success', { session_id: session.session_id });
                                  } else {
                                    log.info('session.pin.start', { session_id: session.session_id });
                                    await api.pinSession(session.session_id);
                                    log.info('session.pin.success', { session_id: session.session_id });
                                  }
                                  setOpenMenuSessionId(null);
                                  fetchSessions();
                                  emitSessionsUpdated();
                                } catch (e) {
                                  const err = e as ApiClientError;
                                  log.error('session.pin.failure', { session_id: session.session_id, code: err.code, status: err.status });
                                  setError(err.message);
                                  showToast(err.message);
                                  setOpenMenuSessionId(null);
                                }
                              }}
                            >
                              <Pin className="h-4 w-4" />
                              {isPinned ? 'Unpin' : 'Pin to top'}
                            </button>

                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-brand-gray-light hover:bg-zinc-200/10"
                              onClick={() => {
                                setRenameDraft(label);
                                setRenamingSessionId(session.session_id);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                              Rename
                            </button>

                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-400 hover:bg-zinc-200/10"
                              onClick={async () => {
                                setOpenMenuSessionId(null);
                                setRenamingSessionId(null);
                                setConfirmDelete({ sessionId: session.session_id, name: label });
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </nav>

      {/* Paid-plan UI intentionally omitted for now (free plan only). */}
      <Toast
        state={toast}
        onClose={() => {
          if (toastTimerRef.current) {
            window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
          }
          setToast({ open: false, message: '' });
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Delete this prompt?"
        description={confirmDelete ? `“${confirmDelete.name}” will be deleted.` : null}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        isDanger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          const target = confirmDelete;
          if (!target) return;
          setConfirmDelete(null);
          void (async () => {
            try {
              log.info('session.delete.start', { session_id: target.sessionId });
              await api.deleteSession(target.sessionId);
              log.info('session.delete.success', { session_id: target.sessionId });
              if (activeSessionId === target.sessionId) onNavigate?.('/dashboard');
              fetchSessions();
              emitSessionsUpdated();
            } catch (e) {
              const err = e as ApiClientError;
              log.error('session.delete.failure', { session_id: target.sessionId, code: err.code, status: err.status });
              setError(err.message);
              showToast(err.message);
            }
          })();
        }}
      />
    </aside>
  );
};

export default Sidebar;
