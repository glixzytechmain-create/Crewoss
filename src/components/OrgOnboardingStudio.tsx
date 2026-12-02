import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Hash,
  Layers,
  ArrowLeft,
  LogOut,
  Sun,
  Moon,
  Crosshair,
  MessageCircle,
} from 'lucide-react';
import { useCrewOS } from '../context/CrewOSContext';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function OrgOnboardingStudio({ canCancel = false }: { canCancel?: boolean }) {
  const {
    user,
    clearPendingInviteFromUrl,
    createOrganization,
    setShowOrgOnboarding,
    darkMode,
    toggleDarkMode,
    logout,
    pushToast,
  } = useCrewOS();

  const [orgName, setOrgName] = useState('');
  const [ownerTitle, setOwnerTitle] = useState('Founder & Operations Owner');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'
  );
  const [firstWorkspaceName, setFirstWorkspaceName] = useState('');
  const [firstWorkspaceAddress, setFirstWorkspaceAddress] = useState('');
  const [firstWorkspaceLat, setFirstWorkspaceLat] = useState('');
  const [firstWorkspaceLng, setFirstWorkspaceLng] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [workingWeek, setWorkingWeek] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const toggleDay = (day: string) => {
    setWorkingWeek((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const captureGps = () => {
    if (!navigator.geolocation) {
      pushToast('error', 'Browser geolocation is not available on this device.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFirstWorkspaceLat(pos.coords.latitude.toFixed(6));
        setFirstWorkspaceLng(pos.coords.longitude.toFixed(6));
        pushToast('success', 'Pinned your current GPS coordinates for the first workspace.');
        setLocatingGps(false);
      },
      (err) => {
        pushToast('warning', `GPS lookup skipped: ${err.message}`);
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (orgName.trim().length < 2) {
      setCreateError('Enter an organization name (at least 2 characters).');
      return;
    }
    setCreating(true);
    try {
      const latNum = firstWorkspaceLat ? Number(firstWorkspaceLat) : undefined;
      const lngNum = firstWorkspaceLng ? Number(firstWorkspaceLng) : undefined;
      const res = await createOrganization({
        orgName,
        timezone,
        ownerTitle,
        workingWeek,
        firstWorkspaceName: firstWorkspaceName.trim() || `${orgName.trim()} HQ`,
        firstWorkspaceAddress: firstWorkspaceAddress.trim() || 'Primary Physical Site',
        firstWorkspaceLat: Number.isFinite(latNum) ? latNum : undefined,
        firstWorkspaceLng: Number.isFinite(lngNum) ? lngNum : undefined,
      });
      if (!res.ok) setCreateError(res.error || 'Could not create organization.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen crewos-obsidian-bg text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-5 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {canCancel && (
            <button
              type="button"
              onClick={() => {
                clearPendingInviteFromUrl();
                setShowOrgOnboarding(false);
              }}
              className="p-2 rounded-xl border border-slate-300 dark:border-slate-800 hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
              aria-label="Back to workspace"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center font-display font-extrabold text-sm tracking-tight shadow-md shadow-teal-500/20">
            CO
          </div>
          <span className="font-display font-bold text-lg tracking-tight">CrewOS Admin</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 mr-2">
            {user?.email}
          </span>
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle theme"
            className="p-2.5 min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-slate-800 flex items-center justify-center hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-800 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </header>

      {/* Main Centered Admin Onboarding Bento */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-5 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 space-y-6"
        >
          <p className="text-xs font-semibold tracking-wider uppercase text-teal-600 dark:text-teal-400">
            Admin Organization &amp; Workspace Launch
          </p>
          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white">
            Launch your organization with an auto-generated 8-Digit Workspace ID.
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Zero mock data. Your first workspace is created immediately with a unique 8-digit Workspace Login ID—then enroll your employees directly, build dynamic departments, and grant granular perks whenever you choose.
          </p>

          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs">
            <div className="flex items-start gap-3">
              <Hash className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Automatic 8-Digit Workspace IDs
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Manage one or multiple workspaces under your Admin account. Employees sign in strictly with their 8-digit Workspace ID, email, and password.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Admin-Created Employee Accounts + WhatsApp Share
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Employees cannot self-register. Create their credentials in People &amp; Perks and send their login pass directly to their WhatsApp in one tap.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Dynamic Departments &amp; Play the Role
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Zero preset departments. Transfer any operational perk with immutable Admin Immunity, and run every role tool across all workspaces in Play the Role.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Deny-by-Default Cloud Firestore Rules
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Every tenant record, geofence verification, leave ledger, and audit entry is enforced server-side.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 crewos-surface rounded-2xl p-6 sm:p-8 shadow-xl shadow-slate-950/10 dark:shadow-black/40"
        >
          <div className="flex items-center gap-2.5 pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
            <Building2 className="w-5 h-5 text-teal-500" />
            <div>
              <h2 className="text-base font-display font-bold text-slate-950 dark:text-white">
                Create Organization &amp; First Workspace
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generates your multi-tenant org and first 8-digit Workspace ID atomically.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Organization / Company Name
              </label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Apex Coffee Roasters, Studio K9, Harbor Logistics"
                required
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Your Title (Owner)
                </label>
                <input
                  value={ownerTitle}
                  onChange={(e) => setOwnerTitle(e.target.value)}
                  placeholder="Founder & Operations Owner"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/80 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Primary Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/80 text-sm"
                >
                  <option value="America/New_York">America/New_York (ET)</option>
                  <option value="America/Chicago">America/Chicago (CT)</option>
                  <option value="America/Denver">America/Denver (MT)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="Europe/Berlin">Europe/Berlin (CET)</option>
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                  <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                  <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
                </select>
              </div>
            </div>

            {/* First Workspace (Auto 8-Digit ID) */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-teal-500" />
                  First Workspace (Receives Auto 8-Digit ID)
                </p>
                <button
                  type="button"
                  onClick={captureGps}
                  disabled={locatingGps}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {locatingGps ? 'Locating...' : 'Pin My GPS (Optional)'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={firstWorkspaceName}
                  onChange={(e) => setFirstWorkspaceName(e.target.value)}
                  placeholder="Workspace name (e.g. Flagship HQ)"
                  className="px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 text-xs"
                />
                <input
                  value={firstWorkspaceAddress}
                  onChange={(e) => setFirstWorkspaceAddress(e.target.value)}
                  placeholder="Physical street address"
                  className="px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 text-xs"
                />
              </div>
              {(firstWorkspaceLat || firstWorkspaceLng) && (
                <p className="text-[11px] font-mono text-teal-600 dark:text-teal-400 tabular-nums">
                  GPS pinned: {firstWorkspaceLat}, {firstWorkspaceLng} (120m radius)
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Standard Operating Days
              </label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day) => {
                  const selected = workingWeek.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-teal-500 text-slate-950 border-teal-500'
                          : 'bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {createError && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 min-h-[48px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-lg shadow-teal-500/20"
            >
              {creating ? 'Provisioning Tenant & 8-Digit Workspace ID...' : 'Launch Production Organization'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
