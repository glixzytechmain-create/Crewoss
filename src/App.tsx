import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router';
import { AlertCircle, Loader2 } from 'lucide-react';
import Landing from '@/pages/Landing';
import Shell from '@/components/layout/Shell';
import { CrewOSProvider, useCrewOS } from '@/context/CrewOSContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AuthPortal } from '@/components/AuthPortal';
import { OrgOnboardingStudio } from '@/components/OrgOnboardingStudio';
import { DepartmentSessionGate } from '@/components/DepartmentSessionGate';

const EmployeeHome = lazy(() => import('@/pages/employee/Home'));
const Attendance = lazy(() => import('@/pages/employee/Attendance'));
const Schedule = lazy(() => import('@/pages/employee/Schedule'));
const CrewChat = lazy(() => import('@/pages/employee/Chat'));
const EmployeeLeave = lazy(() => import('@/pages/employee/Leave'));
const EmployeeTasks = lazy(() => import('@/pages/employee/Tasks'));
const EmployeeWorkstation = lazy(() => import('@/pages/employee/Workstation'));
const EmployeeCulture = lazy(() => import('@/pages/employee/Culture'));
const EmployeeProfile = lazy(() => import('@/pages/employee/Profile'));

const ManagerOverview = lazy(() => import('@/pages/manager/Overview'));
const ManagerKeyPage = lazy(() => import('@/pages/manager/ManagerKey'));
const ManagerTeam = lazy(() => import('@/pages/manager/Team'));
const Approvals = lazy(() => import('@/pages/manager/Approvals'));
const Copilot = lazy(() => import('@/pages/manager/Copilot'));
const ManagerAttendance = lazy(() => import('@/pages/manager/Attendance'));
const ManagerShifts = lazy(() => import('@/pages/manager/Shifts'));
const ManagerTasks = lazy(() => import('@/pages/manager/Tasks'));
const ManagerChannels = lazy(() => import('@/pages/manager/Channels'));
const ManagerReports = lazy(() => import('@/pages/manager/Reports'));

const AdminOrg = lazy(() => import('@/pages/admin/Org'));
const AdminPeople = lazy(() => import('@/pages/admin/People'));
const AdminWorkspaces = lazy(() => import('@/pages/admin/Workspaces'));
const AdminPolicies = lazy(() => import('@/pages/admin/Policies'));
const AdminAudit = lazy(() => import('@/pages/admin/Audit'));
const AdminAnalytics = lazy(() => import('@/pages/admin/Analytics'));
const EventCalendar = lazy(() => import('@/pages/shared/EventCalendar'));

function PageFallback() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading page">
      <div className="h-8 w-48 bg-paper-3" />
      <div className="h-32 w-full bg-paper-2 border border-rule" />
    </div>
  );
}

function InviteAcceptGate() {
  const { user, pendingInviteFromUrl, acceptInvite, clearPendingInviteFromUrl } = useCrewOS();
  const [fullName, setFullName] = React.useState(user?.displayName ?? '');
  const [title, setTitle] = React.useState('Crew Member');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  if (!pendingInviteFromUrl) return null;

  return (
    <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!fullName.trim()) return;
          setBusy(true);
          setErr(null);
          const res = await acceptInvite({
            orgId: pendingInviteFromUrl.orgId,
            inviteId: pendingInviteFromUrl.inviteId,
            rawToken: pendingInviteFromUrl.rawToken,
            fullName: fullName.trim(),
            title: title.trim() || 'Crew Member',
          });
          setBusy(false);
          if (!res.ok) setErr(res.error || 'Unable to accept invite.');
        }}
        className="docket p-6 max-w-md w-full space-y-4"
      >
        <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-orange">Organization Invitation</div>
        <h2 className="font-display text-xl font-bold">Complete your profile to join</h2>
        <input
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your full name"
          className="min-h-[42px] w-full border border-rule bg-paper px-3 text-sm text-ink"
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Role title (e.g. Line Cook)"
          className="min-h-[42px] w-full border border-rule bg-paper px-3 text-sm text-ink"
        />
        {err && <p className="text-xs text-red">{err}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={clearPendingInviteFromUrl}
            className="min-h-[42px] border border-rule-2 bg-white px-4 font-mono text-[10px] uppercase text-muted hover:text-ink"
          >
            Dismiss
          </button>
          <button
            type="submit"
            disabled={busy || !fullName.trim()}
            className="min-h-[42px] flex-1 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
          >
            {busy ? 'Joining…' : 'Accept Invite & Join'}
          </button>
        </div>
      </form>
    </div>
  );
}

function ProtectedSurface({
  requiredSurface,
  children,
}: {
  requiredSurface: 'app' | 'manager' | 'admin';
  children: React.ReactNode;
}) {
  const {
    user,
    authReady,
    profileReady,
    loadingOrg,
    orgError,
    userOrgs,
    activeOrgId,
    needsDepartmentSession,
    pendingInviteFromUrl,
    showOrgOnboarding,
    org,
    actingMember,
    isAdmin,
    hasAnyDelegatedPerks,
    logout,
  } = useCrewOS();

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-orange" />
          <span>Connecting CrewOS workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal />;
  }

  if (pendingInviteFromUrl) {
    return <InviteAcceptGate />;
  }

  if (showOrgOnboarding || (userOrgs.length === 0 && !activeOrgId)) {
    return <OrgOnboardingStudio canCancel={userOrgs.length > 0} />;
  }

  if (loadingOrg || !org || !actingMember) {
    return (
      <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
        <div className="docket p-6 max-w-md w-full space-y-4 text-center">
          {orgError ? (
            <>
              <AlertCircle className="w-8 h-8 text-red mx-auto" />
              <p className="text-sm font-semibold">{orgError}</p>
              <button
                type="button"
                onClick={logout}
                className="px-4 py-2 bg-ink text-paper text-xs font-bold"
              >
                Sign out &amp; try again
              </button>
            </>
          ) : (
            <div className="flex items-center justify-center gap-3 text-sm font-medium py-4">
              <Loader2 className="w-5 h-5 animate-spin text-orange" />
              <span>Loading organization data...</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (needsDepartmentSession) {
    return <DepartmentSessionGate />;
  }

  if (requiredSurface === 'admin' && !isAdmin) {
    return <Navigate to={hasAnyDelegatedPerks ? '/manager/overview' : '/app/home'} replace />;
  }
  if (requiredSurface === 'manager' && !isAdmin && !hasAnyDelegatedPerks) {
    return <Navigate to="/app/home" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <CrewOSProvider>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />

            <Route
              path="/app"
              element={
                <ProtectedSurface requiredSurface="app">
                  <Shell surface="app" />
                </ProtectedSurface>
              }
            >
              <Route index element={<Navigate to="/app/home" replace />} />
              <Route path="home" element={<EmployeeHome />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="schedule" element={<Schedule />} />
              <Route path="chat" element={<CrewChat />} />
              <Route path="leave" element={<EmployeeLeave />} />
              <Route path="tasks" element={<EmployeeTasks />} />
              <Route path="hub" element={<EmployeeWorkstation />} />
              <Route path="culture" element={<EmployeeCulture />} />
              <Route path="calendar" element={<EventCalendar />} />
              <Route path="profile" element={<EmployeeProfile />} />
            </Route>

            <Route
              path="/manager"
              element={
                <ProtectedSurface requiredSurface="manager">
                  <Shell surface="manager" />
                </ProtectedSurface>
              }
            >
              <Route index element={<Navigate to="/manager/overview" replace />} />
              <Route path="overview" element={<ManagerOverview />} />
              <Route path="key" element={<ManagerKeyPage />} />
              <Route path="team" element={<ManagerTeam />} />
              <Route path="approvals" element={<Approvals />} />
              <Route path="copilot" element={<Copilot />} />
              <Route path="attendance" element={<ManagerAttendance />} />
              <Route path="shifts" element={<ManagerShifts />} />
              <Route path="calendar" element={<EventCalendar />} />
              <Route path="tasks" element={<ManagerTasks />} />
              <Route path="channels" element={<ManagerChannels />} />
              <Route path="reports" element={<ManagerReports />} />
            </Route>

            <Route
              path="/admin"
              element={
                <ProtectedSurface requiredSurface="admin">
                  <Shell surface="admin" />
                </ProtectedSurface>
              }
            >
              <Route index element={<Navigate to="/admin/org" replace />} />
              <Route path="org" element={<AdminOrg />} />
              <Route path="people" element={<AdminPeople />} />
              <Route path="workspaces" element={<AdminWorkspaces />} />
              <Route path="calendar" element={<EventCalendar />} />
              <Route path="policies" element={<AdminPolicies />} />
              <Route path="audit" element={<AdminAudit />} />
              <Route path="analytics" element={<AdminAnalytics />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </CrewOSProvider>
    </ErrorBoundary>
  );
}
