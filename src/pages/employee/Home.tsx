import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  HeartHandshake,
  MapPin,
  MessageSquare,
  Plane,
  ShieldAlert,
  Smile,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import type { KudoEntry } from '@/types/crewos'
import { cn } from '@/lib/utils'

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'CR'
}

function formatClock(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function EmployeeHome() {
  const {
    org,
    actingMember,
    members,
    workspaces,
    shifts,
    tasks,
    attendanceSessions,
    leaveRequests,
    channels,
    handovers,
    updateTaskProgress,
    submitShiftHandover,
    acknowledgeShiftHandover,
    submitPulse,
    sendKudo,
  } = useCrewOS()

  const [showHandoverForm, setShowHandoverForm] = useState(false)
  const [hoCompleted, setHoCompleted] = useState('')
  const [hoPending, setHoPending] = useState('')
  const [hoNext, setHoNext] = useState('')
  const [savingHo, setSavingHo] = useState(false)
  const [pulseMood, setPulseMood] = useState(4)
  const [pulseNote, setPulseNote] = useState('')
  const [pulseSent, setPulseSent] = useState(false)
  const [kudoToId, setKudoToId] = useState('')
  const [kudoCat, setKudoCat] = useState<KudoEntry['category']>('teamwork')
  const [kudoMsg, setKudoMsg] = useState('')

  const today = todayIsoDate()

  const primaryWorkspace = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const todayShift = useMemo(() => {
    if (!actingMember) return undefined
    return (
      shifts.find(
        (s) => s.assignedMemberId === actingMember.id && s.date === today && s.status !== 'cancelled',
      ) ??
      shifts.find((s) => s.assignedMemberId === actingMember.id && s.date >= today && s.status !== 'cancelled')
    )
  }, [actingMember, shifts, today])

  const activeSession = useMemo(() => {
    if (!actingMember) return undefined
    return attendanceSessions.find(
      (s) => s.employeeId === actingMember.id && (s.status === 'checked_in' || s.status === 'on_break'),
    )
  }, [actingMember, attendanceSessions])

  const myTasks = useMemo(() => {
    if (!actingMember) return []
    return tasks.filter((t) => t.assigneeMemberId === actingMember.id)
  }, [actingMember, tasks])

  const completedTasks = myTasks.filter((t) => t.status === 'submitted' || t.status === 'verified').length

  const siteOnShiftCount = useMemo(() => {
    if (!primaryWorkspace) return 0
    return attendanceSessions.filter(
      (s) => s.workspaceId === primaryWorkspace.id && (s.status === 'checked_in' || s.status === 'on_break'),
    ).length
  }, [attendanceSessions, primaryWorkspace])

  const pendingLeaveCount = useMemo(() => {
    if (!actingMember) return 0
    return leaveRequests.filter((l) => l.employeeId === actingMember.id && l.status === 'pending').length
  }, [actingMember, leaveRequests])

  const graceWarning = useMemo(() => {
    if (!todayShift || todayShift.date !== today || activeSession) return null
    const [hh, mm] = todayShift.startTime.split(':').map(Number)
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null
    const shiftStart = new Date()
    shiftStart.setHours(hh, mm, 0, 0)
    const diffMins = Math.round((Date.now() - shiftStart.getTime()) / 60000)
    if (diffMins > 10) {
      return `Shift started ${diffMins} min ago — check in or request a correction.`
    }
    return null
  }, [todayShift, today, activeSession])

  const primaryChannel = useMemo(() => {
    if (!actingMember) return channels[0]
    return (
      channels.find((c) => c.workspaceId === primaryWorkspace?.id && c.kind === 'workspace') ??
      channels.find((c) => c.kind === 'announcement') ??
      channels[0]
    )
  }, [actingMember, channels, primaryWorkspace])

  const handleQuickToggleTask = async (taskId: string) => {
    const t = myTasks.find((item) => item.id === taskId)
    if (!t) return
    const isDone = t.status === 'submitted' || t.status === 'verified'
    const nextChecklist = t.checklistItems.map((c) => ({ ...c, done: !isDone }))
    await updateTaskProgress(t.id, isDone ? 'open' : 'submitted', nextChecklist)
  }

  if (!actingMember) return null

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={org?.name ?? 'CrewOS'}
        title={`Good day, ${actingMember.displayName.split(' ')[0]}`}
        meta={`${formattedDate} · ${primaryWorkspace?.name ?? 'Unassigned site'} · ${actingMember.title}`}
        actions={
          activeSession ? (
            <Tag tone={activeSession.status === 'on_break' ? 'amber' : 'green'}>
              <StatusDot tone={activeSession.status === 'on_break' ? 'amber' : 'green'} pulse />
              {activeSession.status === 'on_break' ? 'On break' : `Checked in · ${formatClock(activeSession.clockInAt)}`}
            </Tag>
          ) : (
            <Tag tone="orange">
              <StatusDot tone="orange" /> Not checked in
            </Tag>
          )
        }
      />

      {/* Editorial Shift Hero Banner */}
      <div className="border border-ink bg-ink p-5 text-paper sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange">
                {activeSession ? 'Active shift' : todayShift ? 'Next scheduled shift' : 'Standby'}
              </span>
              {primaryWorkspace && (
                <span className="border border-white/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper/75">
                  {primaryWorkspace.code}
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-paper sm:text-3xl">
              {todayShift
                ? `${todayShift.startTime}–${todayShift.endTime} · ${todayShift.title}`
                : primaryWorkspace
                  ? `Ready at ${primaryWorkspace.name}`
                  : 'No shift scheduled today'}
            </h2>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-paper/70">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 text-orange" />
                {primaryWorkspace?.address ?? 'No workspace assigned'}
              </span>
              {todayShift && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-orange" />
                  {todayShift.date} · {todayShift.breakMinutes}m break
                </span>
              )}
            </p>
            {graceWarning && (
              <p className="mt-2 inline-flex items-center gap-2 border border-amber/40 bg-amber/15 px-3 py-1.5 text-[12px] text-amber">
                <ShieldAlert className="size-3.5 shrink-0" />
                {graceWarning}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/app/attendance"
              className="inline-flex min-h-[44px] items-center gap-2 bg-orange px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-orange/90"
            >
              {activeSession ? 'Manage attendance' : 'Check in with ManagerKey'}
              <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/app/schedule"
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 py-2.5 text-[13px] font-medium text-paper transition-colors hover:border-white/50"
            >
              <Calendar className="size-4" /> Roster
            </Link>
          </div>
        </div>
      </div>

      {/* 2-Column Editorial Workspace */}
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <SectionCard
          title="Today's checklist"
          eyebrow={`${completedTasks}/${myTasks.length} completed`}
          action={
            <Link to="/app/tasks" className="font-mono text-[10px] uppercase tracking-[0.1em] text-orange hover:underline">
              All tasks →
            </Link>
          }
        >
          {myTasks.length === 0 ? (
            <div className="py-8 text-center">
              <Sparkles className="mx-auto size-5 text-muted" />
              <p className="mt-2 text-[13px] text-muted">No tasks assigned to you right now.</p>
            </div>
          ) : (
            <ul className="divide-y divide-rule">
              {myTasks.slice(0, 6).map((t) => {
                const done = t.status === 'submitted' || t.status === 'verified'
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => void handleQuickToggleTask(t.id)}
                      className="flex min-h-[40px] flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center border transition-colors',
                          done ? 'border-green bg-green text-white' : 'border-rule-2 bg-white hover:border-ink',
                        )}
                      >
                        {done && <Check className="size-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className={cn('truncate text-[14px]', done ? 'line-through text-muted' : 'text-ink')}>
                          {t.title}
                        </div>
                        <div className="font-mono text-[10px] text-muted">Due {t.dueDate}</div>
                      </div>
                    </button>
                    <Tag tone={t.priority === 'urgent' || t.priority === 'high' ? 'orange' : 'muted'}>
                      {t.priority}
                    </Tag>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>

        <div className="space-y-5">
          <SectionCard title="Site pulse" eyebrow={primaryWorkspace?.name ?? 'Workspace'}>
            <div className="space-y-3 text-[13px]">
              <div className="flex items-center justify-between border-b border-rule pb-2.5">
                <span className="text-muted">Crew on shift</span>
                <span className="font-mono font-semibold text-ink">{siteOnShiftCount} active</span>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2.5">
                <span className="text-muted">Workspace code</span>
                <span className="font-mono text-ink">{primaryWorkspace?.workspaceCode8 ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Leave requests</span>
                <span className="font-mono text-ink">
                  {pendingLeaveCount > 0 ? `${pendingLeaveCount} pending` : 'None pending'}
                </span>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={primaryChannel ? `#${primaryChannel.name}` : 'Team Chat'}
            eyebrow="Smart Funnel"
            action={
              <Link to="/app/chat" className="font-mono text-[10px] uppercase tracking-[0.1em] text-orange hover:underline">
                Open chat →
              </Link>
            }
          >
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center bg-ink font-mono text-[11px] text-paper">
                {getInitials(actingMember.displayName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-ink-2">
                  {primaryChannel?.description ||
                    'Workspace-wide updates and department rooms are ready in Team Chat.'}
                </p>
                <Link
                  to="/app/chat"
                  className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-orange hover:underline"
                >
                  <MessageSquare className="size-3" /> Jump to {channels.length} channel{channels.length === 1 ? '' : 's'}
                </Link>
              </div>
            </div>
          </SectionCard>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/app/leave"
              className="group border border-rule bg-white p-4 transition-colors hover:border-ink"
            >
              <Plane className="size-4 text-orange" />
              <div className="mt-2 font-display text-sm font-bold text-ink">Leave</div>
              <div className="font-mono text-[10px] text-muted">{actingMember.annualLeaveBalance}d annual left</div>
            </Link>
            <Link
              to="/app/workstation"
              className="group border border-rule bg-white p-4 transition-colors hover:border-ink"
            >
              <MapPin className="size-4 text-orange" />
              <div className="mt-2 font-display text-sm font-bold text-ink">Workstation</div>
              <div className="font-mono text-[10px] text-muted">SOPs &amp; safety hub</div>
            </Link>
          </div>
        </div>
      </div>

      {/* Digital Shift Handover (ADV-04) */}
      <SectionCard
        title="Digital Handover"
        eyebrow={primaryWorkspace?.name ?? 'Shift notes'}
        action={
          <button
            type="button"
            onClick={() => setShowHandoverForm((v) => !v)}
            className="font-mono text-[10px] uppercase tracking-[0.1em] text-orange hover:underline"
          >
            {showHandoverForm ? 'Close' : '+ Submit handover'}
          </button>
        }
      >
        {showHandoverForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!primaryWorkspace || !hoCompleted.trim()) return
              setSavingHo(true)
              try {
                await submitShiftHandover({
                  workspaceId: primaryWorkspace.id,
                  shiftDate: today,
                  completedSummary: hoCompleted.trim(),
                  pendingItems: hoPending
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  nextShiftPriorities: hoNext.trim() || undefined,
                })
                setHoCompleted('')
                setHoPending('')
                setHoNext('')
                setShowHandoverForm(false)
              } finally {
                setSavingHo(false)
              }
            }}
            className="mb-4 space-y-2.5 border border-rule bg-paper-2 p-3"
          >
            <textarea
              rows={2}
              value={hoCompleted}
              onChange={(e) => setHoCompleted(e.target.value)}
              placeholder="What was completed on this shift?"
              className="w-full border border-rule bg-white p-2.5 text-[13px] text-ink"
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <textarea
                rows={2}
                value={hoPending}
                onChange={(e) => setHoPending(e.target.value)}
                placeholder="Pending items for next shift (one per line)"
                className="w-full border border-rule bg-white p-2.5 text-[13px] text-ink"
              />
              <textarea
                rows={2}
                value={hoNext}
                onChange={(e) => setHoNext(e.target.value)}
                placeholder="Next-shift priorities or equipment notes"
                className="w-full border border-rule bg-white p-2.5 text-[13px] text-ink"
              />
            </div>
            <button
              type="submit"
              disabled={savingHo || !hoCompleted.trim()}
              className="min-h-[38px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {savingHo ? 'Submitting…' : 'Submit handover'}
            </button>
          </form>
        )}

        {(() => {
          const latest = handovers.find((h) => !primaryWorkspace || h.workspaceId === primaryWorkspace.id)
          if (!latest) {
            return (
              <p className="py-3 text-[13px] text-muted">
                No shift handover notes recorded yet for {primaryWorkspace?.name ?? 'this workspace'}.
              </p>
            )
          }
          return (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-medium text-ink">
                  From {latest.authorName} · <span className="font-mono text-[11px] text-muted">{latest.shiftDate}</span>
                </div>
                {latest.acknowledgedByMemberId ? (
                  <Tag tone="green">Acknowledged by {latest.acknowledgedByName}</Tag>
                ) : (
                  <button
                    type="button"
                    onClick={() => void acknowledgeShiftHandover(latest.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 border border-ink bg-ink px-3 font-mono text-[10px] uppercase text-paper hover:bg-orange hover:border-orange"
                  >
                    Acknowledge receipt
                  </button>
                )}
              </div>
              <p className="text-[13px] text-ink-2">{latest.completedSummary}</p>
              {latest.pendingItems.length > 0 && (
                <ul className="list-disc pl-5 text-[12px] text-muted">
                  {latest.pendingItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
              {latest.nextShiftPriorities && (
                <p className="font-mono text-[11px] text-orange">Priority: {latest.nextShiftPriorities}</p>
              )}
            </div>
          )
        })()}
      </SectionCard>

      {/* CrewPulse (ADV-03) & Crew Recognition (ADV-07) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="CrewPulse" eyebrow="Optional & anonymous">
          {pulseSent ? (
            <p className="py-4 text-[13px] text-green">
              Thank you — your anonymous pulse check-in was recorded (only shown in aggregates of 5+ responses).
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await submitPulse({
                  mood: pulseMood,
                  note: pulseNote.trim() || undefined,
                  workspaceId: primaryWorkspace?.id,
                })
                setPulseNote('')
                setPulseSent(true)
              }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
                  <Smile className="size-4 text-orange" /> How is today&apos;s workload &amp; shift flow?
                </span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPulseMood(n)}
                      className={cn(
                        'size-8 border font-mono text-[12px]',
                        pulseMood === n ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink',
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={pulseNote}
                onChange={(e) => setPulseNote(e.target.value)}
                placeholder="Optional anonymous suggestion…"
                className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <button
                type="submit"
                className="min-h-[36px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
              >
                Submit anonymous pulse
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard title="Send Crew Kudos" eyebrow="Peer recognition">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const targetId = kudoToId || members.find((m) => m.id !== actingMember.id)?.id
              if (!targetId || kudoMsg.trim().length < 2) return
              const res = await sendKudo({
                toMemberId: targetId,
                category: kudoCat,
                message: kudoMsg.trim(),
              })
              if (res.ok) {
                toast.success('Kudo sent!')
                setKudoMsg('')
              } else {
                toast.error(res.error || 'Could not send kudo')
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Teammate"
                value={kudoToId || members.find((m) => m.id !== actingMember.id)?.id || ''}
                onChange={(e) => setKudoToId(e.target.value)}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                {members
                  .filter((m) => m.id !== actingMember.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
              </select>
              <select
                aria-label="Kudo category"
                value={kudoCat}
                onChange={(e) => setKudoCat(e.target.value as KudoEntry['category'])}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                <option value="teamwork">Teamwork</option>
                <option value="safety">Safety</option>
                <option value="reliability">Reliability</option>
                <option value="craft">Craft</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={kudoMsg}
                onChange={(e) => setKudoMsg(e.target.value)}
                placeholder="Appreciate a teammate's help today…"
                className="min-h-[38px] flex-1 border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <button
                type="submit"
                disabled={kudoMsg.trim().length < 2 || members.length < 2}
                className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
              >
                <HeartHandshake className="size-3.5" /> Send
              </button>
            </div>
          </form>
        </SectionCard>
      </div>
    </div>
  )
}
