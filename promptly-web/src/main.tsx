import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import BootErrorScreen from './components/BootErrorScreen';
import './index.css';
import { log } from './lib/logger';

function extractMissingVarNames(message: string): string[] {
  const matches = message.matchAll(/Missing required env var:\s*([A-Z0-9_]+)/g);
  return Array.from(matches, (match) => match[1]);
}

function safeStringify(value: unknown): string {
  try {
    if (value instanceof Error) {
      return value.message;
    }
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

// Global error hooks so unexpected failures show up in:
// - browser console
// - in-app log viewer (?logs=1)
// - Vite terminal sink (when enabled)
window.addEventListener('error', (event) => {
  log.error('window.error', {
    message: event.message,
    source: event.filename,
    line: event.lineno,
    col: event.colno,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  log.error('window.unhandledrejection', {
    reason: safeStringify(event.reason),
  });
});

async function bootstrap() {
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error('Missing root element');
  }

  const root = createRoot(rootElement);

  try {
    const module = await import('./App');
    const App = module.default;

    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown startup error';
    const missingVars = extractMissingVarNames(message);

    root.render(
      <StrictMode>
        <BootErrorScreen message={message} missingVars={missingVars} />
      </StrictMode>,
    );
  }
}

void bootstrap();
