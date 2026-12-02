import { useMemo, useState } from 'react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { StatusDot } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { cn } from '@/lib/utils'

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'CR'
  )
}

function formatClock(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function Team() {
  const { members, workspaces, shifts, attendanceSessions, leaveRequests } = useCrewOS()
  const [siteFilter, setSiteFilter] = useState<string>('all')

  const today = new Date().toISOString().slice(0, 10)
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const activeSessionByEmp = useMemo(() => {
    const map = new Map<string, (typeof attendanceSessions)[number]>()
    for (const s of attendanceSessions) {
      if (s.status === 'checked_in' || s.status === 'on_break') {
        map.set(s.employeeId, s)
      }
    }
    return map
  }, [attendanceSessions])

  const todayShiftByEmp = useMemo(() => {
    const map = new Map<string, (typeof shifts)[number]>()
    for (const sh of shifts) {
      if (sh.date === today && sh.status !== 'cancelled' && sh.assignedMemberId) {
        map.set(sh.assignedMemberId, sh)
      }
    }
    return map
  }, [shifts, today])

  const onLeaveSet = useMemo(() => {
    const set = new Set<string>()
    for (const l of leaveRequests) {
      if (l.status === 'approved' && l.startDate <= today && l.endDate >= today) {
        set.add(l.employeeId)
      }
    }
    return set
  }, [leaveRequests, today])

  const filteredMembers = useMemo(() => {
    if (siteFilter === 'all') return members
    return members.filter((m) => m.workspaceIds.includes(siteFilter))
  }, [members, siteFilter])

  const onShiftCount = filteredMembers.filter((m) => activeSessionByEmp.get(m.id)?.status === 'checked_in').length
  const onBreakCount = filteredMembers.filter((m) => activeSessionByEmp.get(m.id)?.status === 'on_break').length
  const onLeaveCount = filteredMembers.filter((m) => onLeaveSet.has(m.id)).length

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Team"
        title="Directory"
        meta={`${members.length} crew · ${workspaces.length} site${workspaces.length === 1 ? '' : 's'}`}
        actions={
          <div className="flex flex-wrap border border-rule">
            <button
              type="button"
              onClick={() => setSiteFilter('all')}
              className={cn(
                'px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors',
                siteFilter === 'all' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
            >
              All
            </button>
            {workspaces.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSiteFilter(w.id)}
                className={cn(
                  'px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors',
                  siteFilter === w.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                )}
              >
                {w.code}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Headcount" value={String(filteredMembers.length)} sub="Filtered crew" />
        <Stat label="On shift" value={String(onShiftCount)} tone="green" />
        <Stat label="On break" value={String(onBreakCount)} tone="amber" />
        <Stat label="On leave" value={String(onLeaveCount)} />
      </div>

      <SectionCard
        title={`Crew · ${siteFilter === 'all' ? 'All sites' : workspaceMap.get(siteFilter)?.name ?? 'Site'}`}
        bodyClassName="overflow-x-auto"
      >
        <table className="w-full min-w-[620px] text-left">
          <thead>
            <tr className="border-b border-rule bg-paper-2">
              {['Name', 'Role', 'Site', 'Today Shift', 'Status', 'In'].map((h) => (
                <th key={h} className="px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {filteredMembers.map((m) => {
              const sess = activeSessionByEmp.get(m.id)
              const sh = todayShiftByEmp.get(m.id)
              const onLeave = onLeaveSet.has(m.id)
              const primaryWs = workspaceMap.get(m.workspaceIds[0])

              const statusTone: 'green' | 'amber' | 'red' | 'muted' = sess
                ? sess.status === 'on_break'
                  ? 'amber'
                  : 'green'
                : onLeave
                  ? 'muted'
                  : sh
                    ? 'amber'
                    : 'muted'

              const statusLabel = sess
                ? sess.status === 'on_break'
                  ? 'On break'
                  : 'On shift'
                : onLeave
                  ? 'Leave'
                  : sh
                    ? 'Scheduled'
                    : 'Off'

              return (
                <tr key={m.id} className="transition-colors hover:bg-paper">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="flex size-6 items-center justify-center bg-paper-2 font-mono text-[8px]">
                        {getInitials(m.displayName)}
                      </div>
                      <span className="whitespace-nowrap text-[12px] font-medium text-ink">{m.displayName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[12px] text-muted">{m.title}</td>
                  <td className="px-3 py-2.5 text-[12px] text-muted">{primaryWs?.name ?? '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-muted">
                    {sh ? `${sh.startTime}–${sh.endTime}` : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em]">
                      <StatusDot tone={statusTone} /> {statusLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[10px] text-muted">
                    {sess ? formatClock(sess.clockInAt) : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </SectionCard>
    </div>
  )
}
