import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Lock,
  Mail,
  Shield,
  Sparkles,
  Truck,
  UserCheck,
} from 'lucide-react';
import type { UserRoleView } from '../types/wtmp';
import type { ThemeId } from '../lib/theme';
import { ThemeSwitcherPill } from './ThemeSwitcherPill';

interface LoginPortalPageProps {
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
  selectedRole: UserRoleView;
  onSelectRole: (role: UserRoleView) => void;
  onBackToLanding: () => void;
  onEmailAuth: (mode: 'signin' | 'signup', email: string, password: string, displayName: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onDemoSignIn: () => void;
}

const PORTAL_ROLES: Array<{
  id: UserRoleView;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'Customer',
    label: 'Customer Portal',
    subtitle: 'Browse 546+ volumes, 3D Obsidian Bookshelf, Flip-Book Reader, Flex Card & Global Chat.',
    icon: <BookOpen className="w-4 h-4" />,
  },
  {
    id: 'Admin',
    label: 'Admin Command Portal',
    subtitle: 'Executive revenue analytics, category turnover, missing book approvals & role controls.',
    icon: <Shield className="w-4 h-4" />,
  },
  {
    id: 'Staff',
    label: 'Staff Warehouse Portal',
    subtitle: 'Live pack & dispatch queues, courier destination tracking, and warehouse restocking.',
    icon: <Truck className="w-4 h-4" />,
  },
];

export const LoginPortalPage: React.FC<LoginPortalPageProps> = ({
  theme,
  onChangeTheme,
  selectedRole,
  onSelectRole,
  onBackToLanding,
  onEmailAuth,
  onGoogleSignIn,
  onDemoSignIn,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [providerHelpOpen, setProviderHelpOpen] = useState(false);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6 || busy) return;
    setErrorMsg(null);
    setProviderHelpOpen(false);
    setBusy('email');
    try {
      await onEmailAuth(authMode, email.trim(), password, displayName.trim());
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to authenticate with email.';
      if (message.includes('operation-not-allowed')) {
        setProviderHelpOpen(true);
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in this Firebase project. You can enable it in the Firebase Console, or sign in instantly below via Google or Continue as Demo User.',
        );
      } else {
        setErrorMsg(message.replace(/^Firebase:\s*/i, ''));
      }
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setErrorMsg(null);
    setBusy('google');
    try {
      await onGoogleSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in popup was cancelled.';
      setErrorMsg(msg);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--header-bg)] backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            BOOK VERSE
          </button>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitcherPill theme={theme} onChange={onChangeTheme} compact />
            <button
              type="button"
              onClick={onBackToLanding}
              className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Landing
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Login & Portal Selection Workspace */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Portal Role Selection */}
          <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)] mb-1.5">
                Step 1 · Select Workspace Portal
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight">
                Enter BOOK VERSE
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-2 leading-relaxed">
                Choose which workspace portal you want to open upon signing in.
              </p>

              <div className="mt-6 space-y-3">
                {PORTAL_ROLES.map((role) => {
                  const active = selectedRole === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => onSelectRole(role.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-all ${
                        active
                          ? 'bg-[var(--bg-surface)] border-[var(--accent-primary)] shadow-sm'
                          : 'bg-transparent border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                          <span className={active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}>
                            {role.icon}
                          </span>
                          {role.label}
                        </span>
                        {active && (
                          <span className="w-5 h-5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                        {role.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
              <span>Your 3D Bookshelf and Flex Card sync automatically per session.</span>
            </div>
          </div>

          {/* Right Column: Email/Password + Google + One-Click Demo User */}
          <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] backdrop-blur-md p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">
                    Step 2 · Authenticate
                  </p>
                  <h2 className="font-serif text-2xl font-semibold mt-0.5">
                    Sign In to {selectedRole} Portal
                  </h2>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setErrorMsg(null);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      authMode === 'signin'
                        ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    Email Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setErrorMsg(null);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      authMode === 'signup'
                        ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl p-3.5 border border-[var(--accent-secondary)]/50 bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] space-y-2">
                  <p>{errorMsg}</p>
                  {providerHelpOpen && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Console tip: Firebase Console → Authentication → Sign-in method → Enable Email/Password. Or use the instant options below.
                    </p>
                  )}
                </div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-3.5 text-xs">
                {authMode === 'signup' && (
                  <div>
                    <label className="block font-medium text-[var(--text-primary)] mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Clara Vance"
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-medium text-[var(--text-primary)] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="reader@bookverse.app"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[var(--text-primary)] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity"
                >
                  {busy === 'email' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authMode === 'signin'
                    ? `Sign In with Email → ${selectedRole}`
                    : `Create Account → ${selectedRole}`}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[var(--border-subtle)]" />
                <span className="px-3 text-[11px] text-[var(--text-muted)]">
                  or choose instant access
                </span>
                <div className="flex-1 border-t border-[var(--border-subtle)]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleGoogle}
                  className="py-3 px-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold hover:border-[var(--accent-secondary)] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {busy === 'google' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserCheck className="w-4 h-4 text-[var(--accent-secondary)]" />
                  )}
                  Sign In with Google
                </button>

                <button
                  type="button"
                  onClick={onDemoSignIn}
                  className="py-3 px-4 rounded-xl bg-[var(--accent-secondary)] text-white text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
                >
                  <span>Continue as Demo User</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed pt-2 border-t border-[var(--border-subtle)]">
              One-click Demo User opens the full {selectedRole} portal immediately with curated library items, live 3D Bookshelf, 3D Flip-Book Reader, and interactive Flex Card.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
