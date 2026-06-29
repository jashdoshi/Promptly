/**
 * Shared shell for protected app sections.
 */

import type { ReactNode } from 'react';
import { signOut } from '../lib/supabase';
import { log } from '../lib/logger';

interface AppShellProps {
  title: string;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

export default function AppShell({ title, onNavigate, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen bg-brand-black text-brand-gray-light">
      <aside className="hidden w-64 border-r border-brand-border p-4 md:block">
        <h1 className="mb-6 text-xl font-semibold">promptly</h1>
        <nav className="space-y-2 text-sm">
          <button type="button" className="block w-full rounded px-3 py-2 text-left hover:bg-zinc-200/20" onClick={() => onNavigate('/dashboard')}>
            Dashboard
          </button>
          <button type="button" className="block w-full rounded px-3 py-2 text-left hover:bg-zinc-200/20" onClick={() => onNavigate('/library')}>
            Library
          </button>
        </nav>
      </aside>

      <div className="flex-1 p-4 md:p-8">
        <header className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-semibold">{title}</h2>
          <button
            type="button"
            className="rounded-lg border border-brand-border px-3 py-2 text-sm"
            onClick={() => {
              void signOut();
              log.info('auth.logout');
              onNavigate('/login');
            }}
          >
            Logout
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
