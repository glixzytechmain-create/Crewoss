import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin,
  CalendarClock,
  ClipboardList,
  MessageSquare,
  Compass,
  KeyRound,
  Sparkles,
  Building2,
  Users,
  BarChart3,
  LayoutDashboard,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  AlertTriangle,
  Search,
  PlusCircle,
  ChevronDown,
  Hash,
  Layers,
  Drama,
  ArrowLeftRight,
} from 'lucide-react';
import { CrewOSProvider, useCrewOS } from './context/CrewOSContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthPortal } from './components/AuthPortal';
import { OrgOnboardingStudio } from './components/OrgOnboardingStudio';
import { DepartmentSessionGate } from './components/DepartmentSessionGate';
import { PlayTheRoleStudio } from './components/PlayTheRoleStudio';
import { PeopleDepartmentsStudio } from './components/PeopleDepartmentsStudio';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { AttendancePanel } from './components/AttendancePanel';
import { ManagerKeyInboxPanel } from './components/ManagerKeyInboxPanel';
import { LeavePanel } from './components/LeavePanel';
import { ShiftsTasksPanel } from './components/ShiftsTasksPanel';
import { CrewChatPanel } from './components/CrewChatPanel';
import { WorkstationHubPanel } from './components/WorkstationHubPanel';
import { CrewCopilotPanel } from './components/CrewCopilotPanel';
import { ManagerOverviewPanel, type ManagerTab } from './components/ManagerOverviewPanel';
import { AdminControlPanel, type AdminSection } from './components/AdminControlPanel';

type EmployeeTab = 'attend' | 'schedule' | 'leave' | 'chat' | 'hub';
type AdminNavTab = AdminSection | 'play-role';
type DelegatedManagerTab =
  | 'overview'
  | 'attend'
  | 'people'
  | 'managerkey'
  | 'leave'
  | 'shifts'
  | 'geofences'
  | 'chat'
  | 'hub'
  | 'analytics'
  | 'copilot';

function ToastStack() {
  const { toasts, dismissToast } = useCrewOS();
  return (
    <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-xl flex items-start gap-2.5 text-xs font-medium bg-white dark:bg-[#0B1121] ${
              t.tone === 'success'
                ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : t.tone === 'error'
                  ? 'border-rose-500/40 text-rose-700 dark:text-rose-300'
                  : t.tone === 'warning'
                    ? 'border-amber-500/40 text-amber-700 dark:text-amber-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            {t.tone === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
            {t.tone === 'error' && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
            {t.tone === 'warning' && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            {t.tone === 'info' && <Info className="w-4 h-4 shrink-0 mt-0.5" />}
            <span className="flex-1 leading-relaxed">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function AuthenticatedShell() {
  const {
    user,
    org,
    userOrgs,
    activeOrgId,
    switchOrganization,
    setShowOrgOnboarding,
    actingMember,
    isAdmin,
    hasAnyDelegatedPerks,
    hasPerk,
    workspaces,
    departments,
    sessionWorkspaceId,
    activeDepartmentId,
    needsDepartmentSession,
    clearDepartmentSession,
    darkMode,
    toggleDarkMode,
    logout,
    loadingOrg,
    orgError,
    managerKeyRequests,
    leaveRequests,
  } = useCrewOS();

  const [employeeTab, setEmployeeTab] = useState<EmployeeTab>('attend');
  const [managerTab, setManagerTab] = useState<DelegatedManagerTab>('overview');
  const [adminTab, setAdminTab] = useState<AdminNavTab>('org');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const canManagePeopleSection =
    hasPerk('enroll_employees') ||
    hasPerk('manage_departments') ||
    hasPerk('manage_roles_and_perks') ||
    hasPerk('remove_employees');

  const delegatedNavItems = useMemo(() => {
    const pendingPinsCount = managerKeyRequests.filter(
      (r) =>
        (r.status === 'pending' || r.status === 'pin_issued') &&
        actingMember &&
        (r.primaryManagerId === actingMember.id || r.backupManagerIds.includes(actingMember.id))
    ).length;

    const pendingLeavesCount = leaveRequests.filter(
      (l) => l.status === 'pending' && actingMember && l.approverMemberId === actingMember.id
    ).length;

    const items: Array<{
      id: DelegatedManagerTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      count?: number;
    }> = [
      { id: 'overview', label: 'Department Overview', icon: LayoutDashboard },
      { id: 'attend', label: 'My Attendance', icon: MapPin },
    ];

    if (canManagePeopleSection) {
      items.push({ id: 'people', label: 'People & Depts', icon: Users });
    }
    if (hasPerk('issue_managerkey_pins')) {
      items.push({ id: 'managerkey', label: 'ManagerKey PINs', icon: KeyRound, count: pendingPinsCount });
    }
    if (hasPerk('approve_leave')) {
      items.push({ id: 'leave', label: 'Leave Queue', icon: CalendarClock, count: pendingLeavesCount });
    }
    if (hasPerk('manage_shifts') || hasPerk('manage_tasks')) {
      items.push({ id: 'shifts', label: 'Shifts & Tasks', icon: ClipboardList });
    }
    if (hasPerk('manage_geofences')) {
      items.push({ id: 'geofences', label: 'Geofences', icon: MapPin });
    }

    items.push({ id: 'chat', label: 'Crew Chat', icon: MessageSquare });
    items.push({ id: 'hub', label: 'Workstation Hub', icon: Compass });

    if (hasPerk('view_analytics_audit')) {
      items.push({ id: 'analytics', label: 'Analytics & Audit', icon: BarChart3 });
    }
    if (hasPerk('use_copilot')) {
      items.push({ id: 'copilot', label: 'Crew Copilot', icon: Sparkles });
    }

    return items;
  }, [actingMember, canManagePeopleSection, hasPerk, managerKeyRequests, leaveRequests]);

  // Keep delegated manager tab valid if Admin revokes a perk live
  useEffect(() => {
    if (!isAdmin && hasAnyDelegatedPerks) {
      const allowed = delegatedNavItems.some((item) => item.id === managerTab);
      if (!allowed) setManagerTab('overview');
    }
  }, [isAdmin, hasAnyDelegatedPerks, delegatedNavItems, managerTab]);

  if (orgError) {
    return (
      <div className="min-h-screen crewos-obsidian-bg flex items-center justify-center p-6">
        <div className="crewos-surface rounded-2xl p-8 max-w-md w-full space-y-4 text-center">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <h2 className="text-xl font-display font-bold text-slate-950 dark:text-white">
            Workspace Access Unavailable
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{orgError}</p>
          <div className="flex flex-col gap-2 pt-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowOrgOnboarding(true)}
                className="w-full py-2.5 min-h-[44px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold"
              >
                Create Organization
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="w-full py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingOrg || !org || !actingMember) {
    return (
      <div className="min-h-screen crewos-obsidian-bg flex flex-col items-center justify-center p-6 text-center space-y-4">
        <motion.div
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 1.4, repeat: Infinity }}
          className="w-12 h-12 rounded-2xl bg-teal-500 text-slate-950 flex items-center justify-center font-display font-extrabold text-sm shadow-lg shadow-teal-500/25"
        >
          CO
        </motion.div>
        <div>
          <p className="text-sm font-display font-bold text-slate-950 dark:text-white">
            Connecting to your workspace...
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Syncing real-time Cloud Firestore streams.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="text-xs font-semibold text-slate-500 hover:text-teal-500 pt-2"
        >
          Sign out &amp; return to login portal
        </button>
      </div>
    );
  }

  // Step-2 Department-Scoped Manager Login Gate
  if (needsDepartmentSession) {
    return (
      <>
        <DepartmentSessionGate />
        <ToastStack />
      </>
    );
  }

  const mode: 'admin' | 'manager' | 'employee' = isAdmin
    ? 'admin'
    : hasAnyDelegatedPerks
      ? 'manager'
      : 'employee';

  const lockedWsId = sessionWorkspaceId || actingMember.workspaceIds[0] || '';
  const activeWorkspace = workspaces.find((w) => w.id === lockedWsId) || workspaces[0] || null;
  const activeDepartment = departments.find((d) => d.id === activeDepartmentId) || null;
  const assignedDeptsCount = departments.filter(
    (d) =>
      (actingMember.departmentIds || []).includes(d.id) &&
      (!lockedWsId || d.workspaceId === lockedWsId)
  ).length;

  const adminPendingCount =
    managerKeyRequests.filter((r) => r.status === 'pending' || r.status === 'pin_issued').length +
    leaveRequests.filter((l) => l.status === 'pending').length;

  const adminNavItems: Array<{
    id: AdminNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'org', label: 'Organization', icon: Building2 },
    { id: 'people', label: 'People & Perks', icon: Users },
    { id: 'workspaces', label: 'Workspaces (8-ID)', icon: MapPin },
    { id: 'play-role', label: 'Play the Role', icon: Drama, count: adminPendingCount },
    { id: 'analytics', label: 'Analytics & Audit', icon: BarChart3 },
  ];

  const employeeNavItems: Array<{
    id: EmployeeTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'attend', label: 'Attend', icon: MapPin },
    { id: 'schedule', label: 'Schedule', icon: ClipboardList },
    { id: 'leave', label: 'Leave', icon: CalendarClock },
    { id: 'chat', label: 'Crew', icon: MessageSquare },
    { id: 'hub', label: 'Hub', icon: Compass },
  ];

  const handleCommandJump = (tab: string) => {
    if (mode === 'admin') {
      setAdminTab(tab as AdminNavTab);
    } else if (mode === 'manager') {
      const valid = delegatedNavItems.some((i) => i.id === tab);
      if (valid) setManagerTab(tab as DelegatedManagerTab);
    } else {
      setEmployeeTab(tab as EmployeeTab);
    }
  };

  const handleManagerOverviewJump = (next: ManagerTab) => {
    const valid = delegatedNavItems.some((i) => i.id === next);
    if (valid) {
      setManagerTab(next as DelegatedManagerTab);
    }
  };

  return (
    <div className="min-h-screen crewos-obsidian-bg text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar — ZERO Role/Surface Switcher */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#060913]/85 backdrop-blur-xl px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {mode !== 'employee' && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center font-display font-extrabold text-xs shrink-0 shadow-sm shadow-teal-500/20">
            CO
          </div>

          {isAdmin ? (
            /* Multi-Org Dropdown Switcher for Admins */
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setOrgMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 text-left min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold tracking-tight truncate max-w-[160px] sm:max-w-[240px]">
                    {org.name}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              <AnimatePresence>
                {orgMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute left-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1121] shadow-2xl p-2 z-50 space-y-1"
                  >
                    <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Your Organizations
                    </p>
                    {userOrgs.map((o) => (
                      <button
                        key={o.orgId}
                        type="button"
                        onClick={() => {
                          switchOrganization(o.orgId);
                          setOrgMenuOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between ${
                          o.orgId === activeOrgId
                            ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="truncate">{o.name}</span>
                        <span className="text-[11px] capitalize opacity-75 shrink-0 ml-2">{o.role}</span>
                      </button>
                    ))}
                    <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setOrgMenuOpen(false);
                          setShowOrgOnboarding(true);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 flex items-center gap-2"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Create New Organization
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            /* Locked Workspace & Department Context for Employees / Delegated Managers */
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-sm font-display font-bold tracking-tight truncate max-w-[140px] sm:max-w-[200px]">
                {activeWorkspace?.name || org.name}
              </p>
              {activeWorkspace?.workspaceCode8 && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 font-mono text-[11px] font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                  <Hash className="w-3 h-3" />
                  {activeWorkspace.workspaceCode8}
                </span>
              )}
              {mode === 'manager' && activeDepartment && (
                <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activeDepartment.accentColor || '#14b8a6' }}
                  />
                  {activeDepartment.name}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Center Session Indicator */}
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {mode === 'admin' && (
            <span className="font-semibold text-teal-600 dark:text-teal-400">
              Admin Control · {workspaces.length} Workspace{workspaces.length === 1 ? '' : 's'}
            </span>
          )}
          {mode === 'manager' && assignedDeptsCount > 1 && (
            <button
              type="button"
              onClick={clearDepartmentSession}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-teal-500/50 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-teal-500" />
              Switch Department
            </button>
          )}
          {mode === 'employee' && (
            <span className="font-medium text-slate-500 dark:text-slate-400">
              {actingMember.displayName} · {actingMember.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400 hover:border-teal-500/50 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Quick Jump</span>
            <span className="font-mono text-[10px] opacity-75">⌘K</span>
          </button>
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle light or dark theme"
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={logout}
            title={user?.email || 'Sign out'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Surface Layouts */}
      {mode === 'employee' ? (
        <div className="flex-1 flex flex-col">
          {/* Desktop Employee Sub-Nav */}
          <div className="hidden lg:block border-b border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-950/60 backdrop-blur">
            <div className="max-w-6xl mx-auto px-6 flex items-center gap-2 py-2">
              {employeeNavItems.map((item) => {
                const Icon = item.icon;
                const active = employeeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEmployeeTab(item.id)}
                    className={`relative z-10 px-4 py-2 rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
                      active
                        ? 'text-slate-950 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="employee-desktop-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-teal-500/15 border border-teal-500/30 -z-10"
                      />
                    )}
                    <Icon className="w-4 h-4 text-teal-500" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key={`emp-${employeeTab}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {employeeTab === 'attend' && <AttendancePanel />}
                {employeeTab === 'schedule' && <ShiftsTasksPanel mode="employee" />}
                {employeeTab === 'leave' && <LeavePanel mode="employee" />}
                {employeeTab === 'chat' && <CrewChatPanel />}
                {employeeTab === 'hub' && <WorkstationHubPanel canEdit={false} />}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Mobile-First Fixed Bottom Dock */}
          <nav
            aria-label="Employee mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#060913]/95 backdrop-blur-xl grid grid-cols-5"
          >
            {employeeNavItems.map((item) => {
              const Icon = item.icon;
              const active = employeeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEmployeeTab(item.id)}
                  className={`relative min-h-[58px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                    active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="employee-mobile-dock"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute top-0 inset-x-3 h-0.5 bg-teal-500 rounded-full"
                    />
                  )}
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        <div className="flex-1 flex relative max-w-[1480px] w-full mx-auto">
          {/* Desktop Sidebar + Mobile Drawer */}
          <aside
            className={`${
              mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 block shadow-2xl' : 'hidden'
            } lg:static lg:block w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#060913]/90 backdrop-blur-xl p-3.5 space-y-1.5 overflow-y-auto`}
          >
            <div className="px-3 py-2.5 mb-1 rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80 space-y-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {actingMember.displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
                {isAdmin
                  ? `${actingMember.role} · Full Governance`
                  : `${actingMember.permissions?.length || 0} Delegated Perks · ${actingMember.title}`}
              </p>
              {mode === 'manager' && activeDepartment && (
                <div className="pt-1.5 mt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 truncate inline-flex items-center gap-1">
                    <Layers className="w-3 h-3 shrink-0" />
                    {activeDepartment.name}
                  </span>
                  {assignedDeptsCount > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        clearDepartmentSession();
                      }}
                      className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline shrink-0"
                    >
                      Switch
                    </button>
                  )}
                </div>
              )}
            </div>

            <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {mode === 'admin' ? 'Admin Control Center' : 'Delegated Workspace'}
            </p>

            {mode === 'admin'
              ? adminNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = adminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setAdminTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`relative z-10 w-full flex items-center justify-between px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'text-slate-950 dark:text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-bg"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-teal-500/15 border border-teal-500/35 -z-10"
                        />
                      )}
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-500' : ''}`} />
                        {item.label}
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className="font-mono text-xs tabular-nums font-bold text-teal-600 dark:text-teal-400">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })
              : delegatedNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = managerTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setManagerTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`relative z-10 w-full flex items-center justify-between px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'text-slate-950 dark:text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-bg"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-teal-500/15 border border-teal-500/35 -z-10"
                        />
                      )}
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-500' : ''}`} />
                        {item.label}
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className="font-mono text-xs tabular-nums font-bold text-teal-600 dark:text-teal-400">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
          </aside>

          {/* Main Desktop Workspace Canvas */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${mode}-${mode === 'admin' ? adminTab : managerTab}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {mode === 'admin' && (
                  <>
                    {(adminTab === 'org' ||
                      adminTab === 'people' ||
                      adminTab === 'workspaces' ||
                      adminTab === 'analytics') && (
                      <AdminControlPanel section={adminTab} onNavigateSection={setAdminTab} />
                    )}
                    {adminTab === 'play-role' && <PlayTheRoleStudio />}
                  </>
                )}

                {mode === 'manager' && (
                  <>
                    {managerTab === 'overview' && (
                      <ManagerOverviewPanel onNavigate={handleManagerOverviewJump} />
                    )}
                    {managerTab === 'attend' && <AttendancePanel />}
                    {managerTab === 'people' && canManagePeopleSection && (
                      <PeopleDepartmentsStudio lockedWorkspaceId={lockedWsId} />
                    )}
                    {managerTab === 'managerkey' && hasPerk('issue_managerkey_pins') && (
                      <ManagerKeyInboxPanel />
                    )}
                    {managerTab === 'leave' && hasPerk('approve_leave') && <LeavePanel mode="manager" />}
                    {managerTab === 'shifts' && (hasPerk('manage_shifts') || hasPerk('manage_tasks')) && (
                      <ShiftsTasksPanel mode="manager" />
                    )}
                    {managerTab === 'geofences' && hasPerk('manage_geofences') && (
                      <AdminControlPanel
                        section="workspaces"
                        lockedWorkspaceId={lockedWsId}
                        onlyGeofences={true}
                      />
                    )}
                    {managerTab === 'chat' && <CrewChatPanel />}
                    {managerTab === 'hub' && <WorkstationHubPanel canEdit={hasPerk('manage_hub')} />}
                    {managerTab === 'analytics' && hasPerk('view_analytics_audit') && (
                      <AdminControlPanel section="analytics" lockedWorkspaceId={lockedWsId} />
                    )}
                    {managerTab === 'copilot' && hasPerk('use_copilot') && <CrewCopilotPanel />}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      )}

      <CommandPaletteModal open={cmdOpen} onClose={() => setCmdOpen(false)} onJump={handleCommandJump} />
      <ToastStack />
    </div>
  );
}

function CrewOSRoot() {
  const { authReady, profileReady, user, activeOrgId, showOrgOnboarding, userOrgs } = useCrewOS();

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="min-h-screen crewos-obsidian-bg flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-10 h-10 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center font-display font-extrabold text-sm">
          CO
        </div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Initializing CrewOS...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPortal />
        <ToastStack />
      </>
    );
  }

  if (!activeOrgId || showOrgOnboarding) {
    return (
      <>
        <OrgOnboardingStudio canCancel={userOrgs.length > 0 && Boolean(activeOrgId)} />
        <ToastStack />
      </>
    );
  }

  return <AuthenticatedShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <CrewOSProvider>
        <CrewOSRoot />
      </CrewOSProvider>
    </ErrorBoundary>
  );
}
