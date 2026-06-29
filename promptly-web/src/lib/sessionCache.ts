/**
 * In-memory cache for session/result payloads.
 *
 * Goals:
 * - Avoid UI flicker when a user revisits the same session repeatedly.
 * - Keep backend as source of truth by always revalidating in the background.
 *
 * Notes:
 * - We intentionally keep this in-memory (not localStorage) to avoid persisting
 *   prompt/result content on disk.
 */

import type { ResultResponse, SessionDetailResponse } from './types';

type CacheEntry<T> = {
  value: T;
  atMs: number;
};

const SESSION_MAX_AGE_MS = 5 * 60 * 1000;
const RESULT_MAX_AGE_MS = 10 * 60 * 1000;

const sessionCache = new Map<string, CacheEntry<SessionDetailResponse>>();
const resultCache = new Map<string, CacheEntry<ResultResponse>>();

function isFresh(entryAtMs: number, maxAgeMs: number) {
  return Date.now() - entryAtMs <= maxAgeMs;
}

export function getCachedSession(sessionId: string): SessionDetailResponse | null {
  const entry = sessionCache.get(sessionId);
  if (!entry) return null;
  if (!isFresh(entry.atMs, SESSION_MAX_AGE_MS)) return null;
  return entry.value;
}

export function setCachedSession(sessionId: string, value: SessionDetailResponse) {
  sessionCache.set(sessionId, { value, atMs: Date.now() });
}

export function getCachedResult(sessionId: string): ResultResponse | null {
  const entry = resultCache.get(sessionId);
  if (!entry) return null;
  if (!isFresh(entry.atMs, RESULT_MAX_AGE_MS)) return null;
  return entry.value;
}

export function setCachedResult(sessionId: string, value: ResultResponse) {
  resultCache.set(sessionId, { value, atMs: Date.now() });
}

export function clearCachedSession(sessionId: string) {
  sessionCache.delete(sessionId);
  resultCache.delete(sessionId);
}

