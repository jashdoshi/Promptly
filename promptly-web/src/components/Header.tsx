import ThemeToggle from './ThemeToggle';
import { useAuthContext } from '../lib/auth';
import { signOut } from '../lib/supabase';
import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';

const Header = ({
  onNavigate,
  onOpenMobileSidebar,
}: {
  onNavigate?: (path: string) => void;
  onOpenMobileSidebar?: () => void;
}) => {
  const { session, isAuthenticated } = useAuthContext();
  const [open, setOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const email = session?.user?.email ?? null;
  const name =
    (session?.user?.user_metadata?.full_name as string | undefined) ??
    (session?.user?.user_metadata?.name as string | undefined) ??
    null;

  useEffect(() => {
    if (!open) return;

    const onDocumentClick = (event: MouseEvent) => {
      const container = profileMenuRef.current;
      if (!container) return;
      if (event.target instanceof Node && container.contains(event.target)) return;
      setOpen(false);
    };

    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, [open]);

  return (
    <header className="flex items-center justify-between md:justify-end mb-4 md:mb-8 flex-shrink-0">
      {onOpenMobileSidebar ? (
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="md:hidden rounded-full border border-brand-border bg-brand-surface/40 p-2 text-brand-gray-light hover:bg-brand-surface/60 transition-colors"
          aria-label="Open sidebar"
          title="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
      ) : (
        <div className="md:hidden" />
      )}

      <div className="flex items-center gap-3">
        <ThemeToggle />
        {isAuthenticated ? (
          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="bg-brand-surface/50 backdrop-blur-sm border border-brand-border rounded-full flex items-center gap-2 px-4 py-2 text-sm font-medium shadow-sm hover:bg-brand-surface transition-colors text-brand-gray-light"
            >
              <span className="truncate max-w-[140px]">{name ?? email ?? 'Profile'}</span>
            </button>
            {open ? (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-brand-border bg-brand-black p-2 shadow-lg">
                <div className="px-3 py-2">
                  <div className="text-sm font-medium text-brand-gray-light">{name ?? 'User'}</div>
                  <div className="text-xs text-brand-gray truncate">{email ?? ''}</div>
                </div>
                <button
                  type="button"
                  className="w-full text-left rounded-lg px-3 py-2 text-sm text-brand-gray-light hover:bg-zinc-200/10"
                  onClick={() => {
                    void signOut();
                    setOpen(false);
                    onNavigate?.('/dashboard');
                  }}
                >
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
};

export default Header;
