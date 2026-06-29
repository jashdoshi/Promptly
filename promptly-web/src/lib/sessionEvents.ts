/**
 * UI-level event used to keep independent session views in sync.
 */

export const SESSIONS_UPDATED_EVENT = 'promptly:sessions-updated';

export function emitSessionsUpdated(): void {
  window.dispatchEvent(new CustomEvent(SESSIONS_UPDATED_EVENT));
}
