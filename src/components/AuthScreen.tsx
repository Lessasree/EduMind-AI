import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { BookOpen, CheckCircle2, Eye, EyeOff, GraduationCap, Loader2 } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase.ts';
import { apiStartDemoSession } from '../lib/api.ts';
import type { DemoSession } from '../lib/demoSession.ts';

const HERO_IMAGE = '/src/assets/images/auth_study_hero_1798045910587.jpg';

interface AuthScreenProps {
  onDemoLogin: (session: DemoSession) => void;
}

function friendlyGoogleError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: string }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before finishing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site.';
    default:
      return err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
  }
}

export function AuthScreen({ onDemoLogin }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(friendlyGoogleError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const rawName = name.trim();
    const rawEmail = email.trim();
    const displayName = rawName || (rawEmail ? rawEmail.split('@')[0] : '') || 'Demo Student';
    const emailLabel = rawEmail || 'demo-student';

    // Password is intentionally never sent, stored, or exposed in demo mode.
    setPassword('');
    setLoading(true);
    try {
      const session = await apiStartDemoSession({
        name: displayName,
        email: emailLabel,
      });
      onDemoLogin(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enter Study AI demo. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left editorial study visual */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-gradient-to-br from-blue-950 via-indigo-950 to-violet-950">
        {!imgError && (
          <img
            src={HERO_IMAGE}
            alt="Quiet university library desk with open notebook, tablet, and blue-purple glass prism"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-indigo-950/45 to-slate-950/25" />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              Study AI
            </span>
          </div>

          <div className="max-w-lg">
            <h1 className="text-4xl font-bold leading-tight tracking-tight mb-4 text-white">
              Turn dense PDFs and notes into clear mastery.
            </h1>
            <p className="text-base text-slate-200 leading-relaxed mb-8">
              Upload lectures, generate easy-to-read summaries, practice with instant explanations,
              review flashcards, and build a study plan tailored to your weak topics.
            </p>
            <div className="space-y-3 text-sm text-slate-100">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" />
                <span>Supports PDF and DOCX lecture uploads with instant parsing</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-violet-300 shrink-0" />
                <span>Adaptive MCQs and flashcards with detailed explanations</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" />
                <span>Weak-topic tracking and personalized daily exam schedules</span>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-300">
            Personal workspace · Private student progress · Synced across devices
          </div>
        </div>
      </div>

      {/* Right auth card */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-violet-700 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Study AI
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-8">
            <div className="mb-5">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your student account'}
              </h2>
              <p className="text-sm text-slate-500 mt-1.5">
                {mode === 'login'
                  ? 'Sign in to continue studying your materials and plans.'
                  : 'Enter any details below for instant demo access to Study AI.'}
              </p>
            </div>

            {/* Segmented Mode Toggle */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 text-sm font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`py-2 text-sm font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign up
              </button>
            </div>

            {/* Clearly Identified Demo Login Notice */}
            <div className="mb-5 p-3 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 leading-relaxed">
              <span className="font-semibold">Demo Login Mode: </span>
              Enter any name, any email text, and any password to jump straight into the dashboard. No verification required and passwords are never saved.
            </div>

            <form onSubmit={handleDemoSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Name {mode === 'login' ? '(optional)' : ''}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email or username
                </label>
                <input
                  id="auth-email"
                  type="text"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter any email or username"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password (not stored)
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="off"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter any password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 transition-all cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'login' ? 'Enter Study AI (Demo)' : 'Sign Up & Start (Demo)'}</span>
              </button>
            </form>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs text-slate-500">
                <span className="bg-white px-3">or save to cloud with</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Demo mode stays in this session; Google saves across devices.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
