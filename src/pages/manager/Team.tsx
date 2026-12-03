import { useMemo, useState } from 'react'
import { Award, BellRing, Check, HeartHandshake, MapPin, ShieldX, Smile, X } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { TimePicker24 } from '@/components/ui/TimePicker24'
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
  const {
    actingMember,
    isAdmin,
    hasPerk,
    members,
    workspaces,
    departments,
    shifts,
    attendanceSessions,
    leaveRequests,
    pulseEntries,
    skills,
    kudos,
    verifySkill,
    updateMemberAssignments,
    sendProductivityPing,
    rejectAttendanceSession,
  } = useCrewOS()
  const [siteFilter, setSiteFilter] = useState<string>('all')
  const [tab, setTab] = useState<'directory' | 'culture'>('directory')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editWsIds, setEditWsIds] = useState<string[]>([])
  const [editDeptIds, setEditDeptIds] = useState<string[]>([])
  const [editWinStart, setEditWinStart] = useState('')
  const [editCoreStart, setEditCoreStart] = useState('')
  const [editCoreEnd, setEditCoreEnd] = useState('')
  const [editHalfDay, setEditHalfDay] = useState('')
  const [editWinEnd, setEditWinEnd] = useState('')
  const [savingAccess, setSavingAccess] = useState(false)

  const canManageAttendanceAccess = isAdmin || hasPerk('manage_shifts')
  const canVerifyOrPing = isAdmin || hasPerk('issue_managerkey_pins') || hasPerk('manage_shifts')

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const pendingSkills = useMemo(() => skills.filter((s) => s.status === 'self_reported'), [skills])
  const pulseCohortMet = pulseEntries.length >= 5
  const avgPulseMood = useMemo(() => {
    if (!pulseCohortMet) return 0
    return pulseEntries.reduce((sum, p) => sum + p.mood, 0) / pulseEntries.length
  }, [pulseEntries, pulseCohortMet])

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
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex border border-rule bg-paper">
              <button
                type="button"
                onClick={() => setTab('directory')}
                className={cn(
                  'px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em]',
                  tab === 'directory' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                )}
              >
                Directory
              </button>
              <button
                type="button"
                onClick={() => setTab('culture')}
                className={cn(
                  'px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em]',
                  tab === 'culture' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                )}
              >
                Pulse &amp; Skills
              </button>
            </div>
            {tab === 'directory' && (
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
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Headcount" value={String(filteredMembers.length)} sub="Filtered crew" />
        <Stat label="On shift" value={String(onShiftCount)} tone="green" />
        <Stat label="On break" value={String(onBreakCount)} tone="amber" />
        <Stat label="On leave" value={String(onLeaveCount)} />
      </div>

      {tab === 'directory' ? (
        <>
        <SectionCard
          title={`Crew · ${siteFilter === 'all' ? 'All sites' : workspaceMap.get(siteFilter)?.name ?? 'Site'}`}
          bodyClassName="overflow-x-auto"
        >
        <table className="w-full min-w-[620px] text-left">
          <thead>
            <tr className="border-b border-rule bg-paper-2">
              {[
                'Name',
                'Role',
                'Eligible Sites & Window',
                'Today Shift',
                'Status',
                'In / Pings',
                ...(canManageAttendanceAccess || canVerifyOrPing ? ['Actions'] : []),
              ].map((h) => (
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
                  <td className="px-3 py-2.5 text-[12px] text-muted">
                    <div>{primaryWs?.name ?? '—'}{m.workspaceIds.length > 1 ? ` +${m.workspaceIds.length - 1}` : ''}</div>
                    {m.attendanceWindowStart && m.attendanceWindowEnd && (
                      <div className="font-mono text-[10px] text-orange">
                        {m.attendanceWindowStart}–{m.attendanceWindowEnd}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-muted">
                    {sh ? `${sh.startTime}–${sh.endTime}` : '—'}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em]">
                      <StatusDot tone={statusTone} /> {statusLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[10px] text-muted">
                    <div>{sess ? formatClock(sess.clockInAt) : '—'}</div>
                    {sess && (sess.productivityPings?.length ?? 0) > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {sess.productivityPings!.map((p, idx) => {
                          const expired = p.status === 'pending' && new Date(p.expiresAt).getTime() <= Date.now()
                          const effectiveStatus = expired ? 'missed' : p.status
                          return (
                            <span
                              key={p.id}
                              className={cn(
                                'px-1 py-0.5 text-[9px] uppercase',
                                effectiveStatus === 'answered'
                                  ? 'bg-green/10 text-green'
                                  : effectiveStatus === 'missed'
                                    ? 'bg-red/10 text-red font-semibold'
                                    : 'bg-orange/15 text-orange',
                              )}
                            >
                              #{idx + 1} {effectiveStatus}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </td>
                  {(canManageAttendanceAccess || canVerifyOrPing) && (
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canVerifyOrPing && sess && m.id !== actingMember?.id && m.role !== 'owner' && m.role !== 'admin' && (
                          <>
                            <button
                              type="button"
                              disabled={(sess.productivityPings?.length ?? 0) >= 3}
                              onClick={async () => {
                                const res = await sendProductivityPing(sess.id)
                                if (res.ok) toast.success(`Productivity ping sent to ${m.displayName} (5m window)`)
                                else toast.error(res.error || 'Could not send ping')
                              }}
                              className="inline-flex items-center gap-1 border border-orange/50 bg-orange/5 px-2 py-1 font-mono text-[9px] uppercase text-ink hover:bg-orange/15 disabled:opacity-40"
                            >
                              <BellRing className="size-3 text-orange" /> Ping ({sess.productivityPings?.length ?? 0}/3)
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await rejectAttendanceSession(
                                  sess.id,
                                  'unpresent',
                                  'Flagged unpresent / rejected by manager',
                                )
                                if (res.ok) toast.success(`Marked ${m.displayName} unpresent / rejected`)
                                else toast.error(res.error || 'Could not reject attendance')
                              }}
                              className="inline-flex items-center gap-1 border border-red/40 bg-red/5 px-2 py-1 font-mono text-[9px] uppercase text-red hover:bg-red/10"
                            >
                              <ShieldX className="size-3" /> Unpresent
                            </button>
                          </>
                        )}
                        {canManageAttendanceAccess &&
                          (m.id !== actingMember?.id && m.role !== 'owner' && m.role !== 'admin' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(m.id)
                                setEditWsIds(m.workspaceIds)
                                setEditDeptIds(m.departmentIds)
                                setEditWinStart(m.attendanceWindowStart ?? '')
                                setEditCoreStart(m.compulsoryPeriodStart ?? '')
                                setEditCoreEnd(m.compulsoryPeriodEnd ?? '')
                                setEditHalfDay(m.halfDayCutoff ?? '')
                                setEditWinEnd(m.attendanceWindowEnd ?? '')
                              }}
                              className="inline-flex items-center gap-1 border border-rule bg-paper px-2 py-1 font-mono text-[9px] uppercase text-ink hover:border-ink"
                            >
                              <MapPin className="size-3" /> Edit
                            </button>
                          ) : (
                            <span className="font-mono text-[9px] uppercase text-muted">Locked</span>
                          ))}
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </SectionCard>

      {editingId && canManageAttendanceAccess && (
        <SectionCard
          title={`Attendance & Branch Access · ${memberMap.get(editingId)?.displayName ?? ''}`}
          eyebrow="Location & time window eligibility"
          action={
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="p-1 text-muted hover:text-ink"
              aria-label="Close access editor"
            >
              <X className="size-4" />
            </button>
          }
        >
          <div className="space-y-4">
            <div>
              <div className="mono-label mb-1.5">Eligible workspaces &amp; branches</div>
              <div className="flex flex-wrap gap-2">
                {workspaces.map((ws) => {
                  const checked = editWsIds.includes(ws.id)
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() =>
                        setEditWsIds((prev) => (checked ? prev.filter((id) => id !== ws.id) : [...prev, ws.id]))
                      }
                      className={cn(
                        'border px-3 py-1.5 font-mono text-[11px]',
                        checked ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink-2',
                      )}
                    >
                      {ws.name}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mono-label mb-1.5">Eligible branch departments</div>
              <div className="flex flex-wrap gap-2">
                {departments
                  .filter((d) => editWsIds.length === 0 || editWsIds.includes(d.workspaceId))
                  .map((d) => {
                    const checked = editDeptIds.includes(d.id)
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setEditDeptIds((prev) => (checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]))
                        }
                        className={cn(
                          'border px-3 py-1.5 font-mono text-[11px]',
                          checked ? 'border-orange bg-orange text-paper' : 'border-rule bg-paper text-ink-2',
                        )}
                      >
                        {d.name}
                      </button>
                    )
                  })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <TimePicker24
                id="att-win-start"
                label="Eligible From"
                hint="Blank = anytime"
                value={editWinStart}
                onChange={setEditWinStart}
              />
              <TimePicker24
                id="att-core-start"
                label="Compulsory Start"
                value={editCoreStart}
                onChange={setEditCoreStart}
              />
              <TimePicker24
                id="att-core-end"
                label="Compulsory End"
                value={editCoreEnd}
                onChange={setEditCoreEnd}
              />
              <TimePicker24
                id="att-half-day"
                label="Half-Day Starts At"
                value={editHalfDay}
                onChange={setEditHalfDay}
              />
              <TimePicker24
                id="att-win-end"
                label="Lock / Cutoff"
                hint="Blank = anytime"
                value={editWinEnd}
                onChange={setEditWinEnd}
              />
            </div>

            <button
              type="button"
              disabled={savingAccess}
              onClick={async () => {
                setSavingAccess(true)
                await updateMemberAssignments(editingId, {
                  workspaceIds: editWsIds,
                  departmentIds: editDeptIds,
                  attendanceWindowStart: editWinStart || '',
                  compulsoryPeriodStart: editCoreStart || '',
                  compulsoryPeriodEnd: editCoreEnd || '',
                  halfDayCutoff: editHalfDay || '',
                  attendanceWindowEnd: editWinEnd || '',
                })
                setSavingAccess(false)
                setEditingId(null)
              }}
              className="min-h-[40px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {savingAccess ? 'Saving…' : 'Save Attendance Eligibility'}
            </button>
          </div>
        </SectionCard>
      )}
        </>
      ) : (
      <div className="grid gap-5 lg:grid-cols-3">
        <SectionCard title="CrewPulse Trends" eyebrow="Min cohort 5">
          {!pulseCohortMet ? (
            <p className="py-4 text-[13px] text-muted">
              Cohort threshold not met ({pulseEntries.length}/5 responses). Individual pulse responses are suppressed to
              preserve anonymity.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
                  <Smile className="size-4 text-green" /> Average mood
                </span>
                <span className="font-mono text-2xl font-bold text-ink">{avgPulseMood.toFixed(1)} / 5</span>
              </div>
              <div className="font-mono text-[10px] text-muted">{pulseEntries.length} anonymous responses</div>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Skill Verification" eyebrow={`${pendingSkills.length} pending`}>
          {pendingSkills.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No self-reported skills awaiting verification.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {pendingSkills.slice(0, 5).map((sk) => (
                <li key={sk.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <Award className="size-3.5 text-orange" /> {sk.name}
                    </div>
                    <div className="font-mono text-[10px] text-muted">
                      {memberMap.get(sk.employeeId)?.displayName ?? 'Crew'} · {sk.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void verifySkill(sk.id, 'verified')}
                    className="inline-flex items-center gap-1 border border-rule bg-white px-2.5 py-1 font-mono text-[10px] uppercase text-green hover:border-green"
                  >
                    <Check className="size-3" /> Verify
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recent Crew Kudos" eyebrow="Team recognition">
          {kudos.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No peer kudos sent yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {kudos.slice(0, 4).map((k) => (
                <li key={k.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-ink">
                      <HeartHandshake className="size-3.5 text-orange" /> {k.fromName} → {k.toName}
                    </span>
                    <Tag tone="orange">{k.category}</Tag>
                  </div>
                  <p className="text-[12px] text-ink-2">{k.message}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
      )}
    </div>
  )
}
