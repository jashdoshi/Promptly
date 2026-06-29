/**
 * Debug log viewer for inspecting client-side logs.
 */

import { useEffect, useState } from 'react';
import { getLogBuffer, type LogEntry } from '../lib/logger';

interface LogViewerProps {
  onClose: () => void;
}

export default function LogViewer({ onClose }: LogViewerProps) {
  const [logs, setLogs] = useState<LogEntry[]>(() => getLogBuffer());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setLogs(getLogBuffer());
    }, 800);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50 w-full max-w-xl rounded-xl border border-brand-border bg-brand-black p-4 text-xs text-brand-gray-light shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <strong>Client Logs</strong>
        <button type="button" className="text-brand-purple" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="max-h-64 overflow-auto space-y-2">
        {logs.length === 0 ? <div className="text-brand-gray">No logs yet.</div> : null}
        {logs.map((entry, index) => (
          <div key={`${entry.timestamp}-${index}`} className="rounded border border-brand-border p-2">
            <div className="flex items-center justify-between">
              <span className="font-mono">{entry.timestamp}</span>
              <span className="uppercase">{entry.level}</span>
            </div>
            <div className="font-semibold">{entry.event}</div>
            {Object.keys(entry.context).length > 0 ? (
              <pre className="mt-1 whitespace-pre-wrap text-[10px] text-brand-gray">
                {JSON.stringify(entry.context, null, 2)}
              </pre>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
