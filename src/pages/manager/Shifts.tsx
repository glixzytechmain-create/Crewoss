import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

export default function ManagerShifts() {
  const { shifts, members, workspaces, teams, attendanceSessions, leaveRequests, createShift, updateShiftStatus } =
    useCrewOS()

  const today = new Date().toISOString().slice(0, 10)
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('Morning Shift')
  const [workspaceId, setWorkspaceId] = useState('')
  const [assignedMemberId, setAssignedMemberId] = useState('')
  const [date, setDate] = useState(today)
  const [startTime, setStartTime] = useState('08:00')
  const [endTime, setEndTime] = useState('16:00')
  const [breakMinutes, setBreakMinutes] = useState(30)
  const [repeatDays, setRepeatDays] = useState(1)
  const [saving, setSaving] = useState(false)

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])
  const activeEmpSet = useMemo(() => {
    const s = new Set<string>()
    for (const sess of attendanceSessions) {
      if (sess.status === 'checked_in' || sess.status === 'on_break') s.add(sess.employeeId)
    }
    return s
  }, [attendanceSessions])

  const upcomingShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.date >= today && s.status !== 'cancelled')
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
    [shifts, today],
  )

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const wsId = workspaceId || workspaces[0]?.id
    const empId = assignedMemberId || members[0]?.id
    if (!wsId || !empId || !title.trim()) return

    const targetDates = Array.from({ length: Math.max(1, repeatDays) }, (_, idx) => {
      const d = new Date(`${date}T00:00:00Z`)
      d.setUTCDate(d.getUTCDate() + idx)
      return d.toISOString().slice(0, 10)
    })

    for (const dStr of targetDates) {
      const leaveConflict = leaveRequests.find(
        (l) => l.employeeId === empId && l.status === 'approved' && l.startDate <= dStr && l.endDate >= dStr,
      )
      if (leaveConflict) {
        toast.error(`${memberMap.get(empId)?.displayName ?? 'Employee'} has approved leave on ${dStr}.`)
        return
      }
      const overlapConflict = shifts.find(
        (s) =>
          s.assignedMemberId === empId &&
          s.date === dStr &&
          s.status !== 'cancelled' &&
          s.startTime < endTime &&
          s.endTime > startTime,
      )
      if (overlapConflict) {
        toast.error(
          `Overlapping shift on ${dStr} (${overlapConflict.startTime}–${overlapConflict.endTime}).`,
        )
        return
      }
    }

    setSaving(true)
    try {
      let createdCount = 0
      for (const dStr of targetDates) {
        const res = await createShift({
          title: title.trim(),
          workspaceId: wsId,
          teamId: teams[0]?.id ?? 'general',
          assignedMemberId: empId,
          date: dStr,
          startTime,
          endTime,
          breakMinutes,
          status: 'published',
        })
        if (res.ok) createdCount += 1
      }
      if (createdCount > 0) {
        toast.success(`Published ${createdCount} shift${createdCount === 1 ? '' : 's'}`)
        setShowCreate(false)
      } else {
        toast.error('Could not create shift')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Manager"
        title="Shift Roster"
        meta={`${upcomingShifts.length} upcoming shifts`}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange"
          >
            <Plus className="size-3.5" /> New shift
          </button>
        }
      />

      {showCreate && (
        <SectionCard title="Schedule shift" eyebrow="Published to crew roster">
          <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Shift title"
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <select
              value={assignedMemberId || members[0]?.id || ''}
              onChange={(e) => setAssignedMemberId(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
            <select
              value={workspaceId || workspaces[0]?.id || ''}
              onChange={(e) => setWorkspaceId(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <input
              type="number"
              min={0}
              max={120}
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value) || 0)}
              placeholder="Break mins"
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <select
              aria-label="Repeat days"
              value={repeatDays}
              onChange={(e) => setRepeatDays(Number(e.target.value) || 1)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              <option value={1}>Single day</option>
              <option value={3}>Repeat 3 days</option>
              <option value={5}>Repeat 5 days</option>
              <option value={7}>Repeat 7 days</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Publish shift'}
            </button>
          </form>
        </SectionCard>
      )}

      <SectionCard title="Scheduled grid" eyebrow="Single source of truth">
        {upcomingShifts.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No upcoming shifts scheduled.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingShifts.map((sh) => {
              const emp = sh.assignedMemberId ? memberMap.get(sh.assignedMemberId) : undefined
              const site = workspaceMap.get(sh.workspaceId)
              const isOnShift = sh.date === today && sh.assignedMemberId ? activeEmpSet.has(sh.assignedMemberId) : false

              return (
                <div key={sh.id} className="space-y-2 border border-rule bg-paper p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-medium text-ink">{emp?.displayName ?? 'Unassigned'}</div>
                      <div className="text-[12px] text-muted">{sh.title}</div>
                    </div>
                    <Tag tone={isOnShift ? 'green' : sh.status === 'published' ? 'orange' : 'muted'}>
                      {isOnShift ? 'on shift' : sh.status}
                    </Tag>
                  </div>
                  <div className="flex items-center justify-between border-t border-rule pt-2 font-mono text-[11px] text-muted">
                    <span>
                      {sh.date} · {sh.startTime}–{sh.endTime}
                    </span>
                    <span>{site?.code ?? '—'}</span>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    {sh.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => void updateShiftStatus(sh.id, 'published')}
                        className="font-mono text-[10px] uppercase text-green hover:underline"
                      >
                        Publish
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void updateShiftStatus(sh.id, 'cancelled')}
                      className="font-mono text-[10px] uppercase text-muted hover:text-red"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Smart Coverage Radar" eyebrow="Eligible replacement candidates">
        <div className="space-y-3">
          {workspaces.map((ws) => {
            const wsShiftsToday = upcomingShifts.filter((s) => s.workspaceId === ws.id && s.date === today)
            const assignedToday = new Set(wsShiftsToday.map((s) => s.assignedMemberId).filter(Boolean))
            const eligibleCandidates = members.filter((m) => {
              if (!m.workspaceIds.includes(ws.id)) return false
              if (assignedToday.has(m.id)) return false
              const onLeave = leaveRequests.some(
                (l) => l.employeeId === m.id && l.status === 'approved' && l.startDate <= today && l.endDate >= today,
              )
              return !onLeave
            })
            return (
              <div key={ws.id} className="border border-rule bg-paper p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[14px] font-medium text-ink">{ws.name}</div>
                    <div className="font-mono text-[11px] text-muted">
                      {wsShiftsToday.length} scheduled today · {eligibleCandidates.length} eligible backup(s)
                    </div>
                  </div>
                  <Tag tone={wsShiftsToday.length === 0 ? 'amber' : 'green'}>
                    {wsShiftsToday.length === 0 ? 'Uncovered today' : 'Covered'}
                  </Tag>
                </div>
                {eligibleCandidates.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {eligibleCandidates.slice(0, 6).map((c) => (
                      <span
                        key={c.id}
                        className="border border-rule bg-white px-2 py-0.5 font-mono text-[10px] text-ink-2"
                      >
                        {c.displayName} · {c.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </SectionCard>
    </div>
  )
}
