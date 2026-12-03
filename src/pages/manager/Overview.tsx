import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Activity, AlertTriangle, Check, KeyRound, Megaphone, X } from 'lucide-react'
import { toast } from 'sonner'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

function formatClockTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function ManagerOverview() {
  const {
    actingMember,
    members,
    workspaces,
    shifts,
    attendanceSessions,
    attendanceEvents,
    leaveRequests,
    incidents,
    managerKeyRequests,
    reviewAttendanceCorrection,
    decideLeaveRequest,
    updateIncidentStatus,
    createBroadcast,
    createNotification,
  } = useCrewOS()

  const [bcastTitle, setBcastTitle] = useState('')
  const [bcastMsg, setBcastMsg] = useState('')
  const [bcastSeverity, setBcastSeverity] = useState<'info' | 'warning' | 'critical'>('info')
  const [bcastScope, setBcastScope] = useState<'org' | 'workspaces'>('org')
  const [bcastWsId, setBcastWsId] = useState('')
  const [sendingBcast, setSendingBcast] = useState(false)

  // Beyond PRD: Burnout & Fatigue Radar computed from real shifts, sessions & leave
  const burnoutSignals = useMemo(() => {
    const signals: Array<{ memberId: string; name: string; reason: string; severity: 'amber' | 'red' }> = []
    for (const m of members) {
      if (m.status !== 'active') continue
      const myShifts = shifts
        .filter((s) => s.assignedMemberId === m.id && s.status !== 'cancelled')
        .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
      const recentSessions = attendanceSessions.filter((s) => s.employeeId === m.id)
      const totalWorkedHours = recentSessions.reduce((acc, s) => {
        if (!s.clockOutAt) return acc
        const ms = new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime()
        return acc + (ms > 0 ? ms / 3_600_000 : 0)
      }, 0)

      let shortRest = false
      for (let i = 1; i < myShifts.length; i++) {
        const prevEnd = new Date(`${myShifts[i - 1].date}T${myShifts[i - 1].endTime}`).getTime()
        const nextStart = new Date(`${myShifts[i].date}T${myShifts[i].startTime}`).getTime()
        if (Number.isFinite(prevEnd) && Number.isFinite(nextStart) && nextStart > prevEnd) {
          const gapHours = (nextStart - prevEnd) / 3_600_000
          if (gapHours < 10) shortRest = true
        }
      }

      if (shortRest) {
        signals.push({
          memberId: m.id,
          name: m.displayName,
          reason: 'Short rest gap (<10h) between consecutive scheduled shifts',
          severity: 'red',
        })
      } else if (myShifts.length >= 6 || totalWorkedHours >= 44) {
        signals.push({
          memberId: m.id,
          name: m.displayName,
          reason: `${myShifts.length} shifts scheduled · ${Math.round(totalWorkedHours)}h logged`,
          severity: 'amber',
        })
      }
    }
    return signals
  }, [members, shifts, attendanceSessions])

  const openIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'resolved' && i.status !== 'closed'),
    [incidents],
  )

  const [busyId, setBusyId] = useState<string | null>(null)
  const today = new Date().toISOString().slice(0, 10)
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const todayShifts = useMemo(
    () => shifts.filter((s) => s.date === today && s.status !== 'cancelled'),
    [shifts, today],
  )

  const activeSessions = useMemo(
    () => attendanceSessions.filter((s) => s.status === 'checked_in' || s.status === 'on_break'),
    [attendanceSessions],
  )

  const activeByEmployee = useMemo(
    () => new Map(activeSessions.map((s) => [s.employeeId, s])),
    [activeSessions],
  )

  const pendingCorrections = useMemo(
    () => attendanceEvents.filter((e) => e.eventType === 'correction_requested'),
    [attendanceEvents],
  )

  const pendingLeave = useMemo(
    () => leaveRequests.filter((l) => l.status === 'pending'),
    [leaveRequests],
  )

  const pendingKeys = useMemo(
    () => managerKeyRequests.filter((k) => k.status === 'pending' || k.status === 'pin_issued'),
    [managerKeyRequests],
  )

  const lateCount = useMemo(() => {
    const now = new Date()
    return todayShifts.filter((sh) => {
      if (activeByEmployee.has(sh.assignedMemberId ?? '')) return false
      const [hh, mm] = sh.startTime.split(':').map(Number)
      if (Number.isNaN(hh) || Number.isNaN(mm)) return false
      const start = new Date()
      start.setHours(hh, mm, 0, 0)
      return now.getTime() > start.getTime() + 10 * 60_000
    }).length
  }, [todayShifts, activeByEmployee])

  const handleCorrection = async (eventId: string, decision: 'approved' | 'rejected') => {
    setBusyId(eventId)
    try {
      const res = await reviewAttendanceCorrection({
        correctionEventId: eventId,
        decision,
        reviewerNote: decision === 'approved' ? 'Approved from Manager Overview' : 'Rejected from Manager Overview',
      })
      if (res.ok) toast.success(`Correction ${decision}`)
      else toast.error(res.error || 'Failed to update correction')
    } finally {
      setBusyId(null)
    }
  }

  const handleLeave = async (requestId: string, decision: 'approved' | 'rejected') => {
    setBusyId(requestId)
    try {
      const res = await decideLeaveRequest(requestId, decision, '')
      if (res.ok) toast.success(`Leave ${decision}`)
      else toast.error(res.error || 'Failed to decide leave')
    } finally {
      setBusyId(null)
    }
  }

  if (!actingMember) return null

  return (
    <div className="space-y-5">
      {/* Top Command Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-rule bg-white px-4 py-3">
        <div>
          <div className="mono-label">{todayLabel} · Site Command</div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px]">
            <span className="font-medium text-ink">
              <strong className="text-green">{activeSessions.length}</strong>/{todayShifts.length} shifts active
            </span>
            <span className="text-rule-2">|</span>
            <span className={lateCount > 0 ? 'font-medium text-red' : 'text-muted'}>{lateCount} late</span>
            <span className="text-rule-2">|</span>
            <span className={pendingKeys.length > 0 ? 'font-medium text-orange-2' : 'text-muted'}>
              {pendingKeys.length} ManagerKey request{pendingKeys.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <Link
          to="/manager/key"
          className="inline-flex min-h-[40px] items-center gap-2 bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
        >
          <KeyRound className="size-3.5" />
          Issue ManagerKey
        </Link>
      </section>

      {/* 2-Column Dispatch & Triage */}
      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.95fr]">
        <section className="border border-rule bg-white">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <h2 className="font-display text-[15px] font-semibold text-ink">Today&apos;s Crew Dispatch</h2>
            <Link
              to="/manager/shifts"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-orange-2 hover:underline"
            >
              Full roster
            </Link>
          </div>
          <div className="overflow-x-auto">
            {todayShifts.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-muted">No shifts scheduled for today yet.</p>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-rule font-mono text-[11px] uppercase text-muted">
                    <th className="px-4 py-2">Crew</th>
                    <th className="px-3 py-2">Site</th>
                    <th className="px-3 py-2">Shift</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-4 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {todayShifts.map((sh) => {
                    const emp = sh.assignedMemberId ? memberMap.get(sh.assignedMemberId) : undefined
                    const site = workspaceMap.get(sh.workspaceId)
                    const sess = sh.assignedMemberId ? activeByEmployee.get(sh.assignedMemberId) : undefined
                    const [hh, mm] = sh.startTime.split(':').map(Number)
                    const startDt = new Date()
                    startDt.setHours(hh || 0, mm || 0, 0, 0)
                    const isLate = !sess && Date.now() > startDt.getTime() + 10 * 60_000

                    return (
                      <tr key={sh.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-ink">{emp?.displayName ?? 'Unassigned'}</div>
                          <div className="text-[11px] text-muted">{sh.title}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[12px] text-muted">{site?.code ?? '—'}</td>
                        <td className="px-3 py-2.5 font-mono text-[12px] text-ink-2">
                          {sh.startTime}–{sh.endTime}
                        </td>
                        <td className="px-3 py-2.5">
                          {sess ? (
                            <Tag tone={sess.status === 'on_break' ? 'amber' : 'green'}>
                              <StatusDot tone={sess.status === 'on_break' ? 'amber' : 'green'} />
                              {sess.status === 'on_break' ? 'Break' : `In ${formatClockTime(sess.clockInAt)}`}
                            </Tag>
                          ) : isLate ? (
                            <Tag tone="red">Late</Tag>
                          ) : (
                            <Tag tone="muted">Scheduled</Tag>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {!sess && (
                            <Link
                              to="/manager/key"
                              className="inline-block border border-rule bg-paper px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] text-ink hover:bg-paper-2"
                            >
                              Key Gate
                            </Link>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right: Triage Queue */}
        <div className="space-y-4">
          {openIncidents.length > 0 && (
            <section className="space-y-3 border border-red/30 bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-red">
                  <AlertTriangle className="size-4" />
                  SOS &amp; Incidents ({openIncidents.length})
                </h2>
              </div>
              <ul className="space-y-2.5">
                {openIncidents.slice(0, 4).map((inc) => (
                  <li key={inc.id} className="space-y-2 border border-rule bg-paper p-3">
                    <div className="flex items-center justify-between">
                      <Tag tone={inc.severity === 'critical' || inc.severity === 'high' ? 'red' : 'amber'}>
                        {inc.category.replace('_', ' ')} · {inc.severity}
                      </Tag>
                      <span className="font-mono text-[10px] uppercase text-muted">{inc.status}</span>
                    </div>
                    <div className="text-[13px] font-medium text-ink">{inc.title}</div>
                    <p className="text-[12px] text-ink-2">{inc.description}</p>
                    <div className="flex gap-2 pt-1">
                      {inc.status === 'submitted' && (
                        <button
                          type="button"
                          onClick={() => void updateIncidentStatus(inc.id, 'acknowledged')}
                          className="flex min-h-[34px] flex-1 items-center justify-center border border-rule bg-white font-mono text-[10px] uppercase text-ink hover:border-ink"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void updateIncidentStatus(inc.id, 'resolved', 'Resolved from Manager Overview')}
                        className="flex min-h-[34px] flex-1 items-center justify-center bg-ink font-mono text-[10px] uppercase text-paper hover:bg-green"
                      >
                        Resolve
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-3 border border-rule bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-ink">
                <AlertTriangle className="size-4 text-orange" />
                Attendance Corrections ({pendingCorrections.length})
              </h2>
            </div>
            {pendingCorrections.length === 0 ? (
              <p className="text-[13px] text-muted">No missed-punch corrections pending.</p>
            ) : (
              <ul className="space-y-3">
                {pendingCorrections.slice(0, 5).map((ev) => {
                  const emp = memberMap.get(ev.employeeId)
                  const site = workspaceMap.get(ev.workspaceId)
                  return (
                    <li key={ev.id} className="space-y-2 border border-rule bg-paper p-3">
                      <div className="flex items-center justify-between">
                        <Tag tone="amber">{site?.code ?? 'Site'}</Tag>
                        <span className="font-mono text-[11px] text-muted">
                          {formatClockTime(ev.serverTimestampIso)}
                        </span>
                      </div>
                      <div className="text-[13px] font-medium text-ink">{emp?.displayName ?? ev.employeeId}</div>
                      <p className="text-[12px] text-ink-2">{ev.reason || 'Missed punch correction requested.'}</p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => void handleCorrection(ev.id, 'approved')}
                          className="flex min-h-[36px] flex-1 items-center justify-center gap-1 border border-rule bg-white font-mono text-[11px] uppercase text-ink hover:bg-paper-2 disabled:opacity-50"
                        >
                          <Check className="size-3.5 text-green" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => void handleCorrection(ev.id, 'rejected')}
                          className="flex min-h-[36px] flex-1 items-center justify-center gap-1 bg-ink font-mono text-[11px] uppercase text-paper hover:bg-ink-2 disabled:opacity-50"
                        >
                          <X className="size-3.5" /> Reject
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3 border border-rule bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] font-semibold text-ink">
                Leave Approvals ({pendingLeave.length})
              </h2>
              <Link
                to="/manager/approvals"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-orange hover:underline"
              >
                All requests →
              </Link>
            </div>
            {pendingLeave.length === 0 ? (
              <p className="text-[13px] text-muted">No pending leave requests.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {pendingLeave.slice(0, 4).map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-ink">{l.employeeName}</div>
                      <div className="font-mono text-[10px] capitalize text-muted">
                        {l.category} · {l.daysCount}d ({l.startDate})
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === l.id}
                        onClick={() => void handleLeave(l.id, 'approved')}
                        aria-label={`Approve ${l.employeeName}`}
                        className="flex size-8 items-center justify-center border border-rule bg-paper text-green hover:border-green disabled:opacity-50"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === l.id}
                        onClick={() => void handleLeave(l.id, 'rejected')}
                        aria-label={`Reject ${l.employeeName}`}
                        className="flex size-8 items-center justify-center border border-rule bg-paper text-red hover:border-red disabled:opacity-50"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Beyond PRD: Burnout & Fatigue Radar */}
          <section className="space-y-3 border border-rule bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-ink">
                <Activity className="size-4 text-orange" />
                Burnout &amp; Fatigue Radar ({burnoutSignals.length})
              </h2>
            </div>
            {burnoutSignals.length === 0 ? (
              <p className="text-[13px] text-muted">No rest-gap or overtime fatigue signals detected.</p>
            ) : (
              <ul className="space-y-2">
                {burnoutSignals.slice(0, 4).map((sig) => (
                  <li key={sig.memberId} className="flex items-center justify-between gap-2 border border-rule bg-paper p-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">{sig.name}</span>
                        <Tag tone={sig.severity}>{sig.severity === 'red' ? 'Rest Gap' : 'High Load'}</Tag>
                      </div>
                      <div className="text-[11px] text-muted">{sig.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void createNotification({
                          recipientMemberId: sig.memberId,
                          type: 'shift',
                          title: 'Schedule wellness check-in',
                          summary: `${actingMember?.displayName ?? 'Manager'} noticed heavy shift load and recommends reviewing recovery/swap options.`,
                          linkTo: '/app/schedule',
                        })
                        toast.success(`Wellness ping sent to ${sig.name}`)
                      }}
                      className="shrink-0 border border-rule bg-white px-2.5 py-1 font-mono text-[10px] uppercase text-ink hover:border-ink"
                    >
                      Ping
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Beyond PRD: Live Operational Broadcast Composer */}
          <section className="space-y-3 border border-rule bg-white p-4">
            <h2 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-ink">
              <Megaphone className="size-4 text-orange" />
              Live Operational Broadcast
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!bcastTitle.trim() || !bcastMsg.trim()) return
                setSendingBcast(true)
                await createBroadcast({
                  title: bcastTitle,
                  message: bcastMsg,
                  severity: bcastSeverity,
                  scope: bcastScope,
                  workspaceIds: bcastScope === 'workspaces' && bcastWsId ? [bcastWsId] : [],
                })
                setBcastTitle('')
                setBcastMsg('')
                setSendingBcast(false)
              }}
              className="space-y-2"
            >
              <input
                type="text"
                required
                value={bcastTitle}
                onChange={(e) => setBcastTitle(e.target.value)}
                placeholder="Alert title (e.g. HVAC Maintenance 2–4 PM)"
                className="min-h-[36px] w-full border border-rule bg-paper px-2.5 text-[12px] text-ink"
              />
              <textarea
                rows={2}
                required
                value={bcastMsg}
                onChange={(e) => setBcastMsg(e.target.value)}
                placeholder="Operational instructions for crew..."
                className="w-full border border-rule bg-paper p-2 text-[12px] text-ink"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={bcastSeverity}
                  onChange={(e) => setBcastSeverity(e.target.value as 'info' | 'warning' | 'critical')}
                  className="min-h-[34px] border border-rule bg-paper px-2 text-[11px] text-ink"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
                <select
                  value={bcastScope}
                  onChange={(e) => setBcastScope(e.target.value as 'org' | 'workspaces')}
                  className="min-h-[34px] border border-rule bg-paper px-2 text-[11px] text-ink"
                >
                  <option value="org">Entire Org</option>
                  <option value="workspaces">Single Workspace</option>
                </select>
              </div>
              {bcastScope === 'workspaces' && (
                <select
                  value={bcastWsId}
                  onChange={(e) => setBcastWsId(e.target.value)}
                  className="min-h-[34px] w-full border border-rule bg-paper px-2 text-[11px] text-ink"
                >
                  <option value="">Select workspace…</option>
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="submit"
                disabled={sendingBcast || !bcastTitle.trim() || !bcastMsg.trim()}
                className="min-h-[36px] w-full bg-ink font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
              >
                {sendingBcast ? 'Publishing…' : 'Broadcast Banner'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
