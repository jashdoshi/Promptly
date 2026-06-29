/**
 * Signup page using Supabase auth.
 */

import { useState } from 'react';
import AuthForm from '../components/AuthForm';
import { useAuthContext } from '../lib/auth';
import { signInWithGoogle, signUp } from '../lib/supabase';
import { log } from '../lib/logger';

interface SignupPageProps {
  onNavigate: (path: string) => void;
}

export default function SignupPage({ onNavigate }: SignupPageProps) {
  const { isAuthenticated, isLoading } = useAuthContext();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isLoading && isAuthenticated) {
    onNavigate('/dashboard');
    return null;
  }

  async function handlePasswordSubmit(email: string, password: string) {
    setIsSubmitting(true);
    setError(null);
    const { error: authError } = await signUp(email, password);
    if (authError) {
      setError(authError.message);
      setIsSubmitting(false);
      return;
    }
    log.info('auth.signup.success');
    onNavigate('/dashboard');
  }

  async function handleGoogle() {
    setError(null);
    const { error: authError } = await signInWithGoogle();
    if (authError) {
      setError(authError.message);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-black px-4">
      <AuthForm
        mode="signup"
        onSubmit={handlePasswordSubmit}
        onGoogle={handleGoogle}
        isSubmitting={isSubmitting}
        error={error}
        switchHref="/login"
      />
    </div>
  );
}
