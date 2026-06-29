/**
 * Structured client-side logging helpers with in-memory buffer.
 *
 * Never pass prompt text, answer content, optimized prompt content,
 * metrics values, token counts, or sensitive user data.
 */

export type LogContext = Record<string, unknown>;

export interface LogEntry {
  level: 'info' | 'warn' | 'error';
  event: string;
  timestamp: string;
  context: LogContext;
}

const MAX_LOGS = 200;
const buffer: LogEntry[] = [];

const SHOULD_LOG_TO_TERMINAL =
  import.meta.env.DEV && String(import.meta.env.VITE_LOG_TO_TERMINAL ?? '') === '1';

const TERMINAL_RATE_LIMIT_PER_SEC = 10;
let terminalWindowStartMs = 0;
let terminalSentThisWindow = 0;
let terminalDroppedThisWindow = 0;
let terminalWarnedThisWindow = false;

function record(entry: LogEntry) {
  buffer.push(entry);
  if (buffer.length > MAX_LOGS) {
    buffer.shift();
  }
  (window as unknown as { __PROMPTLY_LOGS__?: LogEntry[] }).__PROMPTLY_LOGS__ = [...buffer];
}

function postToTerminalSink(payload: LogEntry): void {
  if (!SHOULD_LOG_TO_TERMINAL) {
    return;
  }

  const now = Date.now();
  if (terminalWindowStartMs === 0 || now - terminalWindowStartMs >= 1000) {
    terminalWindowStartMs = now;
    terminalSentThisWindow = 0;
    terminalDroppedThisWindow = 0;
    terminalWarnedThisWindow = false;
  }

  if (terminalSentThisWindow >= TERMINAL_RATE_LIMIT_PER_SEC) {
    terminalDroppedThisWindow += 1;
    if (!terminalWarnedThisWindow) {
      terminalWarnedThisWindow = true;
      // Emit a single warning per window. Do not forward this warning to the sink.
      writeInternal('warn', 'logger.rate_limited', { dropped: terminalDroppedThisWindow }, true);
    }
    return;
  }

  terminalSentThisWindow += 1;

  const body = JSON.stringify(payload);
  try {
    const hasBeacon = typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function';
    if (hasBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/__promptly_log', blob);
      return;
    }
  } catch {
    // Fall through to fetch.
  }

  void fetch('/__promptly_log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {
    // Ignore sink failures. Console + buffer still work.
  });
}

function writeInternal(
  level: 'info' | 'warn' | 'error',
  event: string,
  context?: LogContext,
  skipTerminalSink?: boolean,
): void {
  const payload: LogEntry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    context: context ?? {},
  };

  record(payload);

  if (!skipTerminalSink) {
    postToTerminalSink(payload);
  }

  if (level === 'error') {
    console.error(payload);
    return;
  }
  if (level === 'warn') {
    console.warn(payload);
    return;
  }
  console.info(payload);
}

function write(level: 'info' | 'warn' | 'error', event: string, context?: LogContext): void {
  writeInternal(level, event, context, false);
}

export function getLogBuffer(): LogEntry[] {
  return [...buffer];
}

export const log = {
  info(event: string, context?: LogContext): void {
    write('info', event, context);
  },
  warn(event: string, context?: LogContext): void {
    write('warn', event, context);
  },
  error(event: string, context?: LogContext): void {
    write('error', event, context);
  },
};
