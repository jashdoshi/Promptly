/**
 * Shared authentication form for login/signup.
 */

import { useState } from 'react';

interface AuthFormProps {
  mode: 'login' | 'signup';
  onSubmit: (email: string, password: string) => Promise<void>;
  onGoogle: () => Promise<void>;
  isSubmitting: boolean;
  error: string | null;
  switchHref: string;
}

export default function AuthForm({
  mode,
  onSubmit,
  onGoogle,
  isSubmitting,
  error,
  switchHref,
}: AuthFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const title = mode === 'login' ? 'Log in' : 'Create account';
  const submitLabel = mode === 'login' ? 'Log in' : 'Sign up';
  const switchLabel = mode === 'login' ? "Don't have an account?" : 'Already have an account?';
  const switchAction = mode === 'login' ? 'Sign up' : 'Log in';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(email, password);
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-brand-border bg-brand-surface/50 p-6 shadow-sm">
      <h1 className="mb-6 text-2xl font-semibold text-brand-gray-light">{title}</h1>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label className="mb-1 block text-sm text-brand-gray">Email</label>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-lg border border-brand-border bg-brand-black px-3 py-2 text-brand-gray-light focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm text-brand-gray">Password</label>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-lg border border-brand-border bg-brand-black px-3 py-2 text-brand-gray-light focus:outline-none"
            required
          />
        </div>

        {error ? <p className="text-sm text-red-500">{error}</p> : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-zinc-200 py-2 font-medium text-zinc-900 transition-colors hover:bg-zinc-300 disabled:opacity-60"
        >
          {isSubmitting ? 'Please wait...' : submitLabel}
        </button>
      </form>

      <button
        type="button"
        onClick={() => void onGoogle()}
        disabled={isSubmitting}
        className="mt-3 w-full rounded-lg border border-brand-border px-3 py-2 text-sm font-medium text-brand-gray-light transition-colors hover:bg-zinc-200/30 disabled:opacity-60"
      >
        Continue with Google
      </button>

      <p className="mt-5 text-sm text-brand-gray">
        {switchLabel}{' '}
        <a className="text-brand-purple" href={switchHref}>
          {switchAction}
        </a>
      </p>
    </div>
  );
}
