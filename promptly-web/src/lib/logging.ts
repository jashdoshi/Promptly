/**
 * Logging utilities for API error formatting.
 */

import type { ApiClientError } from './api';

export function formatApiError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && 'status' in error) {
    const typed = error as ApiClientError & { status?: number; code?: string };
    const status = typed.status ?? 0;
    const code = typed.code ?? 'UNKNOWN';
    return `${typed.message} (code: ${code}${status ? `, status: ${status}` : ''})`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Unexpected error';
}
