import { createContext, useContext } from 'react';

/**
 * UI-only layout controls exposed to pages.
 *
 * This is intentionally small and does not expose any app data.
 * It's used for cross-cutting UX behaviors like closing the sidebar
 * after a state transition.
 */
export interface LayoutControls {
  closeSidebar: () => void;
}

const LayoutContext = createContext<LayoutControls | null>(null);

export function LayoutProvider({
  value,
  children,
}: {
  value: LayoutControls;
  children: React.ReactNode;
}) {
  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

export function useLayoutControls(): LayoutControls | null {
  return useContext(LayoutContext);
}

