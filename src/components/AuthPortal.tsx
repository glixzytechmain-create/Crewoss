import React, { useState } from 'react';
import { Link } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  Building2,
  KeyRound,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  ExternalLink,
  Hash,
  Layers,
} from 'lucide-react';
import { useCrewOS } from '@/context/CrewOSContext';
import { FIREBASE_AUTH_PROVIDERS_URL } from '@/lib/firebase';
import { Logo } from '@/components/ui/Logo';

type PortalDoor = 'workspace' | 'admin';
type AdminAuthMode = 'login' | 'signup';

export function AuthPortal() {
  const {
    pendingInviteFromUrl,
    loginAdminWithGoogle,
    loginAdminWithEmail,
    signUpAdminWithEmailFlow,
    loginWorkspaceAccount,
  } = useCrewOS();

  const [door, setDoor] = useState<PortalDoor>('workspace');
  const [adminMode, setAdminMode] = useState<AdminAuthMode>('login');

  // Workspace Login state (strictly 8-digit Workspace ID + Email + Password)
  const [wsCode8, setWsCode8] = useState('');
  const [wsEmail, setWsEmail] = useState('');
  const [wsPassword, setWsPassword] = useState('');
  const [showWsPass, setShowWsPass] = useState(false);
  const [wsSubmitting, setWsSubmitting] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsNeedsEmailSetup, setWsNeedsEmailSetup] = useState(false);

  // Admin Login / Signup state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminNeedsEmailSetup, setAdminNeedsEmailSetup] = useState(false);

  const handleWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWsError(null);
    setWsNeedsEmailSetup(false);
    setWsSubmitting(true);
    try {
      const res = await loginWorkspaceAccount({
        workspaceCode8: wsCode8,
        email: wsEmail,
        password: wsPassword,
      });
      if (!res.ok) {
        setWsError(res.error || 'Could not sign into workspace.');
        setWsNeedsEmailSetup(Boolean(res.emailPasswordDisabled));
      }
    } finally {
      setWsSubmitting(false);
    }
  };

  const handleAdminEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminNeedsEmailSetup(false);
    setAdminSubmitting(true);
    try {
      const res =
        adminMode === 'signup'
          ? await signUpAdminWithEmailFlow(adminName, adminEmail, adminPassword)
          : await loginAdminWithEmail(adminEmail, adminPassword);
      if (!res.ok) {
        setAdminError(res.error || 'Admin authentication failed.');
        setAdminNeedsEmailSetup(Boolean(res.emailPasswordDisabled));
      }
    } finally {
      setAdminSubmitting(false);
    }
  };

  const handleAdminGoogle = async () => {
    setAdminError(null);
    setAdminSubmitting(true);
    try {
      const res = await loginAdminWithGoogle();
      if (!res.ok) setAdminError(res.error || 'Google sign-in failed.');
    } finally {
      setAdminSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <header className="w-full max-w-[1160px] mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-rule">
        <Link to="/" aria-label="CrewOS home">
          <Logo />
        </Link>
        <Link
          to="/"
          className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted hover:text-ink"
        >
          ← Back to overview
        </Link>
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start sm:px-6 sm:py-10">
        {/* Left Editorial Column */}
        <div className="order-2 space-y-6 lg:order-1 lg:col-span-5">
          <span className="mono-label text-orange">Production Access · Zero Mock Data</span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.06] text-ink">
            Sign in with your 8-Digit Workspace ID or Admin Account.
          </h1>
          <p className="text-[14px] text-muted leading-relaxed">
            Employees sign in strictly with the 8-digit Workspace ID and credentials provisioned by their Admin. Admins manage one or multiple workspaces and transfer granular perks with immutable Admin Immunity.
          </p>

          <div className="docket p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Hash className="w-4 h-4 text-orange shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-ink">8-Digit Workspace Login</p>
                <p className="text-[12px] text-muted mt-0.5">
                  Every workspace auto-generates a unique 8-digit ID. No self-signup or unauthorized workspace access.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-orange shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-ink">Dynamic Departments &amp; Smart Funnel</p>
                <p className="text-[12px] text-muted mt-0.5">
                  Delegated leads select their active department session on login and moderate scoped channels.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Shield className="w-4 h-4 text-orange shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-ink">Geofenced ManagerKey Attendance</p>
                <p className="text-[12px] text-muted mt-0.5">
                  Foreground GPS + meter-radius geofences + 60-second single-use supervisor PINs.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Docket */}
        <div className="order-1 docket space-y-6 p-5 sm:p-8 lg:order-2 lg:col-span-7">
          {pendingInviteFromUrl && (
            <div className="border border-orange/40 bg-orange/5 px-4 py-3 text-xs text-ink">
              <div className="font-mono uppercase tracking-[0.08em] text-orange font-semibold">
                Organization Invite Ready
              </div>
              <p className="mt-1 text-muted">
                Sign in or create an account via the <strong>Admin Portal</strong> tab (Email or Google) to accept
                your organization invitation.
              </p>
            </div>
          )}
          {/* Door Switcher */}
          <div className="grid grid-cols-2 border border-rule bg-paper-2 p-1 rounded-[var(--radius-sharp)]">
            <button
              type="button"
              onClick={() => setDoor('workspace')}
              className={`min-h-[44px] whitespace-nowrap px-2 py-2.5 text-[10px] font-mono uppercase tracking-[0.06em] rounded-[var(--radius-sharp)] transition-colors flex items-center justify-center gap-1.5 sm:px-3 sm:text-xs sm:tracking-[0.08em] sm:gap-2 ${
                door === 'workspace' ? 'bg-ink text-paper font-bold' : 'text-muted hover:text-ink'
              }`}
            >
              <KeyRound className="hidden w-3.5 h-3.5 sm:block" />
              Workspace Login
            </button>
            <button
              type="button"
              onClick={() => setDoor('admin')}
              className={`min-h-[44px] whitespace-nowrap px-2 py-2.5 text-[10px] font-mono uppercase tracking-[0.06em] rounded-[var(--radius-sharp)] transition-colors flex items-center justify-center gap-1.5 sm:px-3 sm:text-xs sm:tracking-[0.08em] sm:gap-2 ${
                door === 'admin' ? 'bg-ink text-paper font-bold' : 'text-muted hover:text-ink'
              }`}
            >
              <Building2 className="hidden w-3.5 h-3.5 sm:block" />
              Admin Portal
            </button>
          </div>

          <AnimatePresence mode="wait">
            {door === 'workspace' ? (
              <motion.form
                key="workspace"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                onSubmit={handleWorkspaceSubmit}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">Workspace Staff Login</h2>
                  <p className="text-xs text-muted mt-0.5">
                    Enter the 8-digit Workspace ID, email, and password shared by your Admin.
                  </p>
                </div>

                <div>
                  <label className="block mono-label mb-1.5">8-Digit Workspace ID</label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={wsCode8}
                      onChange={(e) => setWsCode8(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="12345678"
                      inputMode="numeric"
                      maxLength={8}
                      required
                      className="w-full pl-9 pr-3 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] font-mono text-sm tracking-[0.2em]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block mono-label mb-1.5">Work Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={wsEmail}
                      onChange={(e) => setWsEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className="w-full pl-9 pr-3 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block mono-label mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showWsPass ? 'text' : 'password'}
                      value={wsPassword}
                      onChange={(e) => setWsPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className="w-full pl-9 pr-10 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWsPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                      aria-label="Toggle password visibility"
                    >
                      {showWsPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {wsError && (
                  <div className="p-3 border border-red/40 bg-red/5 text-red text-xs space-y-1.5 rounded-[var(--radius-sharp)]">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{wsError}</span>
                    </div>
                    {wsNeedsEmailSetup && (
                      <a
                        href={FIREBASE_AUTH_PROVIDERS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline font-semibold"
                      >
                        Enable Email/Password in Firebase Console <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={wsSubmitting}
                  className="w-full py-3 min-h-[46px] bg-orange hover:bg-orange-2 text-white font-display font-bold text-sm rounded-[var(--radius-sharp)] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {wsSubmitting ? 'Verifying Workspace Access...' : 'Sign In to Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.form>
            ) : (
              <motion.div
                key="admin"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="space-y-5"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-ink">
                      {adminMode === 'login' ? 'Organization Admin Sign In' : 'Register Organization Admin'}
                    </h2>
                    <p className="text-xs text-muted mt-0.5">
                      Create and govern organizations, workspaces, departments, and staff perks.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminMode((m) => (m === 'login' ? 'signup' : 'login'));
                      setAdminError(null);
                    }}
                    className="self-start font-mono text-[11px] uppercase tracking-[0.08em] text-orange hover:underline shrink-0 sm:self-auto"
                  >
                    {adminMode === 'login' ? 'New Admin? Sign up' : 'Have account? Sign in'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAdminGoogle}
                  disabled={adminSubmitting}
                  className="w-full py-2.5 min-h-[44px] border border-rule bg-paper-2 hover:bg-paper-3 text-ink text-sm font-semibold rounded-[var(--radius-sharp)] flex items-center justify-center gap-2 transition-colors"
                >
                  Continue with Google (Admin)
                </button>

                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-rule" />
                  <span className="px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    or email &amp; password
                  </span>
                  <div className="flex-1 border-t border-rule" />
                </div>

                <form onSubmit={handleAdminEmailSubmit} className="space-y-3.5">
                  {adminMode === 'signup' && (
                    <div>
                      <label className="block mono-label mb-1.5">Full Name</label>
                      <div className="relative">
                        <User className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={adminName}
                          onChange={(e) => setAdminName(e.target.value)}
                          placeholder="Your full name"
                          required
                          className="w-full pl-9 pr-3 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block mono-label mb-1.5">Admin Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="admin@company.com"
                        required
                        className="w-full pl-9 pr-3 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block mono-label mb-1.5">Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        required
                        minLength={6}
                        className="w-full pl-9 pr-10 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                        aria-label="Toggle admin password visibility"
                      >
                        {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {adminError && (
                    <div className="p-3 border border-red/40 bg-red/5 text-red text-xs space-y-1.5 rounded-[var(--radius-sharp)]">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{adminError}</span>
                      </div>
                      {adminNeedsEmailSetup && (
                        <a
                          href={FIREBASE_AUTH_PROVIDERS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline font-semibold"
                        >
                          Enable Email/Password in Firebase Console <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={adminSubmitting}
                    className="w-full py-3 min-h-[46px] bg-ink hover:bg-ink-2 text-paper font-display font-bold text-sm rounded-[var(--radius-sharp)] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {adminSubmitting
                      ? 'Authenticating...'
                      : adminMode === 'signup'
                        ? 'Create Admin Account'
                        : 'Sign In as Admin'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
