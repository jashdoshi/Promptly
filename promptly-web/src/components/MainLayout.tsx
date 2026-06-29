import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import Workspace from './Workspace';
import { log } from '../lib/logger';
import { LayoutProvider } from './layoutContext';

interface MainLayoutProps {
  children?: ReactNode;
  onNavigate?: (path: string) => void;
  currentPath?: string;
  onRegisterCloseSidebar?: (closeSidebar: () => void) => void;
}

const SIDEBAR_COLLAPSED_KEY = 'promptly.sidebar_collapsed';
const SIDEBAR_WIDTH_KEY = 'promptly.sidebar_width_px';
const SIDEBAR_USER_SET_KEY = 'promptly.sidebar_user_set';
const SIDEBAR_MIN_PX = 220;
const SIDEBAR_MAX_PX = 420;
const SIDEBAR_COLLAPSED_PX = 64;
const SIDEBAR_DEFAULT_EXPANDED_PX = 256;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const MainLayout = ({ children, onNavigate, currentPath, onRegisterCloseSidebar }: MainLayoutProps) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidthPx, setSidebarWidthPx] = useState<number>(SIDEBAR_DEFAULT_EXPANDED_PX);
  const [isMobile, setIsMobile] = useState(false);

  const dragStateRef = useRef<{
    startX: number;
    startWidthPx: number;
    raf: number | null;
    pendingWidthPx: number | null;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (raw === '1') {
        setSidebarCollapsed(true);
      }
      const rawWidth = localStorage.getItem(SIDEBAR_WIDTH_KEY);
      if (rawWidth) {
        const parsed = Number(rawWidth);
        if (Number.isFinite(parsed)) {
          setSidebarWidthPx(clamp(parsed, SIDEBAR_MIN_PX, SIDEBAR_MAX_PX));
        }
      }
    } catch {
      // Ignore storage errors (private mode, etc.).
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(max-width: 767px)');
    const apply = () => setIsMobile(media.matches);
    apply();
    // Safari <= 13 uses addListener/removeListener.
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    media.addListener(apply);
    return () => media.removeListener(apply);
  }, []);

  useEffect(() => {
    // Mobile-first behavior: collapse the sidebar by default on small screens, but only
    // until the user explicitly interacts (toggle or resize).
    try {
      const userSet = localStorage.getItem(SIDEBAR_USER_SET_KEY);
      if (userSet === '1') {
        return;
      }
    } catch {
      // Ignore storage errors.
    }

    if (typeof window === 'undefined') {
      return;
    }

    if (window.matchMedia('(max-width: 767px)').matches) {
      setSidebarCollapsed(true);
    }
  }, []);

  function handleToggleSidebar() {
    setSidebarCollapsed((previous) => {
      const next = !previous;
      try {
        localStorage.setItem(SIDEBAR_USER_SET_KEY, '1');
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const setSidebarCollapsedWithPersistence = useCallback((next: boolean) => {
    setSidebarCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_USER_SET_KEY, '1');
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const closeSidebar = useCallback(() => {
    setSidebarCollapsedWithPersistence(true);
  }, [setSidebarCollapsedWithPersistence]);

  useEffect(() => {
    onRegisterCloseSidebar?.(closeSidebar);
  }, [onRegisterCloseSidebar, closeSidebar]);

  const renderedSidebarWidthPx = sidebarCollapsed ? SIDEBAR_COLLAPSED_PX : sidebarWidthPx;

  const canRenderResizer = (() => {
    if (sidebarCollapsed) {
      return false;
    }
    if (typeof window === 'undefined') {
      return false;
    }
    // Resizing is a desktop affordance. Avoid showing the handle on touch devices.
    return (
      window.matchMedia('(min-width: 1024px)').matches &&
      window.matchMedia('(pointer: fine)').matches
    );
  })();

  function handlePointerDownResizer(event: React.PointerEvent<HTMLDivElement>) {
    if (sidebarCollapsed) {
      return;
    }

    const startX = event.clientX;
    const startWidth = sidebarWidthPx;
    dragStateRef.current = {
      startX,
      startWidthPx: startWidth,
      raf: null,
      pendingWidthPx: null,
    };

    // Capture pointer to keep receiving events even if the cursor leaves the handle.
    event.currentTarget.setPointerCapture(event.pointerId);

    log.info('sidebar.resize.start', { width_px: startWidth });

    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    function onPointerMove(moveEvent: PointerEvent) {
      const state = dragStateRef.current;
      if (!state) return;

      const delta = moveEvent.clientX - state.startX;
      const nextWidth = clamp(state.startWidthPx + delta, SIDEBAR_MIN_PX, SIDEBAR_MAX_PX);
      state.pendingWidthPx = nextWidth;

      if (state.raf !== null) {
        return;
      }

      state.raf = window.requestAnimationFrame(() => {
        const s = dragStateRef.current;
        if (!s) return;
        const width = s.pendingWidthPx;
        s.raf = null;
        if (typeof width === 'number') {
          setSidebarWidthPx(width);
        }
      });
    }

    function onPointerUp() {
      const state = dragStateRef.current;
      dragStateRef.current = null;

      document.body.style.userSelect = previousUserSelect;
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);

      if (typeof state?.raf === 'number') {
        window.cancelAnimationFrame(state.raf);
      }

      try {
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidthPx));
        localStorage.setItem(SIDEBAR_USER_SET_KEY, '1');
      } catch {
        // Ignore storage errors.
      }

      log.info('sidebar.resize.end', { width_px: sidebarWidthPx });
    }

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  }

  return (
    <LayoutProvider value={{ closeSidebar }}>
      <div className="flex h-screen bg-brand-black text-white antialiased">
      {!isMobile ? (
        <div className="flex flex-row">
          <Sidebar
            onNavigate={onNavigate}
            collapsed={sidebarCollapsed}
            onToggleCollapsed={handleToggleSidebar}
            currentPath={currentPath}
            widthPx={renderedSidebarWidthPx}
          />
          {canRenderResizer ? (
            <div
              role="separator"
              aria-orientation="vertical"
              onPointerDown={handlePointerDownResizer}
              className="w-[3px] cursor-col-resize touch-none bg-transparent hover:bg-brand-purple/30 transition-colors"
              title="Resize sidebar"
            />
          ) : null}
        </div>
      ) : null}

      {isMobile && !sidebarCollapsed ? (
        <div className="fixed inset-0 z-40 flex items-stretch h-[100dvh]">
          <button
            type="button"
            aria-label="Close sidebar"
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarCollapsedWithPersistence(true)}
          />
          <div className="relative z-50 h-full">
            <Sidebar
              onNavigate={(path) => {
                onNavigate?.(path);
                setSidebarCollapsedWithPersistence(true);
              }}
              collapsed={false}
              onToggleCollapsed={handleToggleSidebar}
              currentPath={currentPath}
              widthPx={Math.min(320, Math.floor(window.innerWidth * 0.82))}
            />
          </div>
        </div>
      ) : null}

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[150%] h-[80%] bg-purple-gradient-glow -z-0 pointer-events-none" />

        <main className="flex-1 flex flex-col p-4 md:p-6 lg:p-8 z-10 overflow-y-auto">
          <Header
            onNavigate={onNavigate}
            onOpenMobileSidebar={
              isMobile && sidebarCollapsed
                ? () => setSidebarCollapsedWithPersistence(false)
                : undefined
            }
          />
          {children ?? <Workspace />}
        </main>
      </div>
      </div>
    </LayoutProvider>
  );
};

export default MainLayout;
