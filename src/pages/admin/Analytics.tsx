import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { useCrewOS } from '@/context/CrewOSContext'

export default function AdminAnalytics() {
  const { members, attendanceSessions, attendanceEvents, leaveRequests, tasks } = useCrewOS()

  const activeCount = attendanceSessions.filter(
    (s) => s.status === 'checked_in' || s.status === 'on_break',
  ).length
  const verifiedClockIns = attendanceEvents.filter((e) => e.eventType === 'clock_in').length
  const deniedAttempts = attendanceEvents.filter(
    (e) => e.eventType === 'geofence_denied' || e.eventType === 'pin_failed',
  ).length
  const openTasks = tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length
  const pendingLeave = leaveRequests.filter((l) => l.status === 'pending').length

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin" title="Org Analytics" meta="Live derived Firestore metrics" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active on-site" value={String(activeCount)} sub={`Of ${members.length} crew`} tone="green" />
        <Stat label="Verified clock-ins" value={String(verifiedClockIns)} sub="ManagerKey signed" />
        <Stat label="Blocked attempts" value={String(deniedAttempts)} sub="Geofence / PIN gate" tone="orange" />
        <Stat
          label="Open workload"
          value={`${openTasks} / ${pendingLeave}`}
          sub="Tasks / pending leave"
        />
      </div>
      <SectionCard title="Verification integrity" eyebrow="Summary">
        <p className="text-[14px] text-ink-2">
          All metrics on this page are computed live from Firestore attendance sessions, geofence verification events,
          and task/leave collections.
        </p>
      </SectionCard>
    </div>
  )
}
