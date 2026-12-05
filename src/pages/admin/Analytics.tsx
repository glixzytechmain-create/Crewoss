import { useMemo } from 'react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

export default function AdminAnalytics() {
  const {
    members,
    workspaces,
    attendanceSessions,
    attendanceEvents,
    leaveRequests,
    tasks,
    handovers,
    skills,
  } = useCrewOS()

  const activeCount = attendanceSessions.filter(
    (s) => s.status === 'checked_in' || s.status === 'on_break',
  ).length
  const verifiedClockIns = attendanceEvents.filter((e) => e.eventType === 'clock_in').length
  const deniedAttempts = attendanceEvents.filter(
    (e) => e.eventType === 'geofence_denied' || e.eventType === 'pin_failed',
  ).length
  const openTasks = tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length
  const pendingLeave = leaveRequests.filter((l) => l.status === 'pending').length

  // Beyond PRD: Live Per-Workspace Operational Readiness Scorecard
  const workspaceScorecard = useMemo(() => {
    return workspaces.map((ws) => {
      const wsSessions = attendanceSessions.filter((s) => s.workspaceId === ws.id)
      const mkVerified = wsSessions.filter((s) => s.verificationMethod === 'managerkey_pin').length
      const mkPct = wsSessions.length > 0 ? Math.round((mkVerified / wsSessions.length) * 100) : 100

      const wsTasks = tasks.filter((t) => t.workspaceId === ws.id)
      const doneTasks = wsTasks.filter((t) => t.status === 'verified' || t.status === 'submitted').length
      const taskPct = wsTasks.length > 0 ? Math.round((doneTasks / wsTasks.length) * 100) : 100

      const wsHandovers = handovers.filter((h) => h.workspaceId === ws.id)
      const ackedHandovers = wsHandovers.filter((h) => Boolean(h.acknowledgedByMemberId)).length
      const hoPct = wsHandovers.length > 0 ? Math.round((ackedHandovers / wsHandovers.length) * 100) : 100

      const wsMembers = members.filter((m) => m.status === 'active' && m.workspaceIds.includes(ws.id))
      const verifiedSkills = skills.filter(
        (sk) => sk.status === 'verified' && wsMembers.some((m) => m.id === sk.employeeId),
      ).length

      const opPenalty = ws.operationalStatus === 'closed' ? 40 : ws.operationalStatus === 'restricted' ? 15 : 0
      const readiness = Math.max(0, Math.round((mkPct + taskPct + hoPct) / 3 - opPenalty))

      return {
        id: ws.id,
        name: ws.name,
        code: ws.code,
        status: ws.operationalStatus || 'normal',
        crewCount: wsMembers.length,
        mkPct,
        taskPct,
        hoPct,
        verifiedSkills,
        readiness,
      }
    })
  }, [workspaces, attendanceSessions, tasks, handovers, members, skills])

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin" title="Org Analytics" meta="Live derived Firestore metrics & readiness scorecard" />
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

      <SectionCard title="Site readiness" eyebrow="SLA & compliance">
        {workspaceScorecard.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No sites yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="whitespace-nowrap border-b border-rule font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  <th className="py-2 pr-3">Workspace</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="hidden py-2 px-3 sm:table-cell">Crew</th>
                  <th className="hidden py-2 px-3 md:table-cell">ManagerKey %</th>
                  <th className="hidden py-2 px-3 md:table-cell">Task SLA %</th>
                  <th className="hidden py-2 px-3 lg:table-cell">Handover Ack %</th>
                  <th className="hidden py-2 px-3 lg:table-cell">Verified Skills</th>
                  <th className="py-2 pl-3 text-right">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {workspaceScorecard.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 font-medium text-ink">
                      {row.name} <span className="font-mono text-[10px] text-muted">({row.code})</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <Tag tone={row.status === 'normal' ? 'green' : row.status === 'closed' ? 'red' : 'amber'}>
                        {row.status}
                      </Tag>
                    </td>
                    <td className="hidden py-2.5 px-3 font-mono sm:table-cell">{row.crewCount}</td>
                    <td className="hidden py-2.5 px-3 font-mono md:table-cell">{row.mkPct}%</td>
                    <td className="hidden py-2.5 px-3 font-mono md:table-cell">{row.taskPct}%</td>
                    <td className="hidden py-2.5 px-3 font-mono lg:table-cell">{row.hoPct}%</td>
                    <td className="hidden py-2.5 px-3 font-mono lg:table-cell">{row.verifiedSkills}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <Tag tone={row.readiness >= 85 ? 'green' : row.readiness >= 60 ? 'amber' : 'red'}>
                        {row.readiness}%
                      </Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Verification integrity" eyebrow="Summary">
        <p className="text-[14px] text-ink-2">
          All metrics on this page are computed live from Firestore attendance sessions, geofence verification events,
          and task/leave collections.
        </p>
      </SectionCard>
    </div>
  )
}
