'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { betterAuthClient } from '../../lib/better-auth-client';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const result = mode === 'sign-in'
        ? await betterAuthClient.signIn.email({ email, password })
        : await betterAuthClient.signUp.email({ email, name, password });

      if (result.error) {
        setError(result.error.message || 'Authentication failed.');
        return;
      }
      router.push('/');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      background: '#0f172a',
      color: '#e2e8f0',
      fontFamily: 'system-ui',
      padding: 24,
    }}>
      <form onSubmit={submit} style={{
        width: 'min(100%, 380px)',
        display: 'grid',
        gap: 14,
        padding: 24,
        border: '1px solid #334155',
        borderRadius: 12,
        background: '#1e293b',
      }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>OpenClawfice live sync</h1>
        <p style={{ margin: 0, color: '#94a3b8' }}>
          {mode === 'sign-in' ? 'Sign in to sync this office.' : 'Create an account to sync this office.'}
        </p>
        {mode === 'sign-up' && (
          <label style={{ display: 'grid', gap: 6 }}>
            Name
            <input autoComplete="name" required value={name} onChange={event => setName(event.target.value)} />
          </label>
        )}
        <label style={{ display: 'grid', gap: 6 }}>
          Email
          <input
            autoComplete="email"
            type="email"
            required
            value={email}
            onChange={event => setEmail(event.target.value)}
          />
        </label>
        <label style={{ display: 'grid', gap: 6 }}>
          Password
          <input
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            type="password"
            minLength={8}
            required
            value={password}
            onChange={event => setPassword(event.target.value)}
          />
        </label>
        {error && <p role="alert" style={{ margin: 0, color: '#fca5a5' }}>{error}</p>}
        <button type="submit" disabled={submitting} style={{
          padding: 10,
          border: 0,
          borderRadius: 6,
          background: '#4f46e5',
          color: 'white',
          cursor: submitting ? 'wait' : 'pointer',
        }}>
          {submitting ? 'Please wait...' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
        </button>
        <button
          type="button"
          onClick={() => { setError(''); setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); }}
          style={{ border: 0, background: 'none', color: '#a5b4fc', cursor: 'pointer' }}
        >
          {mode === 'sign-in' ? 'Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </main>
  );
}
