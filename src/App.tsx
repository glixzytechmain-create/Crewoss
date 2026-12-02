import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router'
import Landing from '@/pages/Landing'
import Shell from '@/components/layout/Shell'

const EmployeeHome = lazy(() => import('@/pages/employee/Home'))
const Attendance = lazy(() => import('@/pages/employee/Attendance'))
const Schedule = lazy(() => import('@/pages/employee/Schedule'))
const CrewChat = lazy(() => import('@/pages/employee/Chat'))
const EmployeeLeave = lazy(() => import('@/pages/employee/Leave'))
const EmployeeTasks = lazy(() => import('@/pages/employee/Tasks'))
const EmployeeWorkstation = lazy(() => import('@/pages/employee/Workstation'))
const EmployeeProfile = lazy(() => import('@/pages/employee/Profile'))

const ManagerOverview = lazy(() => import('@/pages/manager/Overview'))
const ManagerKeyPage = lazy(() => import('@/pages/manager/ManagerKey'))
const ManagerTeam = lazy(() => import('@/pages/manager/Team'))
const Approvals = lazy(() => import('@/pages/manager/Approvals'))
const Copilot = lazy(() => import('@/pages/manager/Copilot'))
const ManagerAttendance = lazy(() => import('@/pages/manager/Attendance'))
const ManagerShifts = lazy(() => import('@/pages/manager/Shifts'))
const ManagerTasks = lazy(() => import('@/pages/manager/Tasks'))
const ManagerChannels = lazy(() => import('@/pages/manager/Channels'))
const ManagerReports = lazy(() => import('@/pages/manager/Reports'))

const AdminOrg = lazy(() => import('@/pages/admin/Org'))
const AdminPeople = lazy(() => import('@/pages/admin/People'))
const AdminWorkspaces = lazy(() => import('@/pages/admin/Workspaces'))
const AdminPolicies = lazy(() => import('@/pages/admin/Policies'))
const AdminAudit = lazy(() => import('@/pages/admin/Audit'))
const AdminAnalytics = lazy(() => import('@/pages/admin/Analytics'))

function PageFallback() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading page">
      <div className="h-8 w-48 bg-paper-3" />
      <div className="h-32 w-full bg-paper-2 border border-rule" />
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<Landing />} />

        <Route path="/app" element={<Shell surface="app" />}>
          <Route index element={<Navigate to="/app/home" replace />} />
          <Route path="home" element={<EmployeeHome />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="schedule" element={<Schedule />} />
          <Route path="chat" element={<CrewChat />} />
          <Route path="leave" element={<EmployeeLeave />} />
          <Route path="tasks" element={<EmployeeTasks />} />
          <Route path="hub" element={<EmployeeWorkstation />} />
          <Route path="profile" element={<EmployeeProfile />} />
        </Route>

        <Route path="/manager" element={<Shell surface="manager" />}>
          <Route index element={<Navigate to="/manager/overview" replace />} />
          <Route path="overview" element={<ManagerOverview />} />
          <Route path="key" element={<ManagerKeyPage />} />
          <Route path="team" element={<ManagerTeam />} />
          <Route path="approvals" element={<Approvals />} />
          <Route path="copilot" element={<Copilot />} />
          <Route path="attendance" element={<ManagerAttendance />} />
          <Route path="shifts" element={<ManagerShifts />} />
          <Route path="tasks" element={<ManagerTasks />} />
          <Route path="channels" element={<ManagerChannels />} />
          <Route path="reports" element={<ManagerReports />} />
        </Route>

        <Route path="/admin" element={<Shell surface="admin" />}>
          <Route index element={<Navigate to="/admin/org" replace />} />
          <Route path="org" element={<AdminOrg />} />
          <Route path="people" element={<AdminPeople />} />
          <Route path="workspaces" element={<AdminWorkspaces />} />
          <Route path="policies" element={<AdminPolicies />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="analytics" element={<AdminAnalytics />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
