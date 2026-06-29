/**
 * Startup error screen for missing frontend environment configuration.
 */

interface BootErrorScreenProps {
  title?: string;
  message: string;
  missingVars?: string[];
}

export default function BootErrorScreen({
  title = 'Frontend configuration error',
  message,
  missingVars = [],
}: BootErrorScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-black px-4 text-brand-gray-light">
      <div className="w-full max-w-2xl rounded-2xl border border-brand-border bg-brand-surface/50 p-6">
        <h1 className="mb-3 text-2xl font-semibold">{title}</h1>
        <p className="mb-4 text-sm text-red-500">{message}</p>

        {missingVars.length > 0 ? (
          <div className="mb-4 rounded-lg border border-brand-border bg-brand-black p-4">
            <p className="mb-2 text-sm text-brand-gray">Missing environment variables:</p>
            <ul className="space-y-1 text-sm">
              {missingVars.map((name) => (
                <li key={name} className="font-mono">
                  {name}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="rounded-lg border border-brand-border bg-brand-black p-4 text-sm text-brand-gray">
          <p className="mb-2">Setup checklist:</p>
          <ol className="list-decimal pl-5">
            <li>Copy <code>.env.example</code> to <code>.env</code>.</li>
            <li>Set valid values for Supabase and backend URL.</li>
            <li>Restart <code>npm run dev</code>.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
