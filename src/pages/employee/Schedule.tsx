import { useMemo } from 'react'
import { Calendar, Clock, MapPin } from 'lucide-react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { cn } from '@/lib/utils'

function getCurrentWeekDays(): { iso: string; dayLabel: string; dateLabel: string; isToday: boolean }[] {
  const now = new Date()
  const dayOfWeek = now.getDay() // 0 = Sun, 1 = Mon...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  const monday = new Date(now)
  monday.setDate(now.getDate() + diffToMonday)
  const todayIso = now.toISOString().slice(0, 10)

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const iso = d.toISOString().slice(0, 10)
    return {
      iso,
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      isToday: iso === todayIso,
    }
  })
}

function shiftDurationHours(startTime: string, endTime: string, breakMinutes: number): number {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return 0
  let mins = eh * 60 + em - (sh * 60 + sm)
  if (mins < 0) mins += 24 * 60
  return Math.max(0, (mins - breakMinutes) / 60)
}

export default function EmployeeSchedule() {
  const { actingMember, shifts, workspaces } = useCrewOS()

  const weekDays = useMemo(() => getCurrentWeekDays(), [])
  const todayIso = new Date().toISOString().slice(0, 10)

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const myShifts = useMemo(() => {
    if (!actingMember) return []
    return shifts
      .filter((s) => s.assignedMemberId === actingMember.id && s.status !== 'cancelled')
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
  }, [actingMember, shifts])

  const weekIsoSet = useMemo(() => new Set(weekDays.map((d) => d.iso)), [weekDays])
  const weekShifts = useMemo(() => myShifts.filter((s) => weekIsoSet.has(s.date)), [myShifts, weekIsoSet])

  const totalWeekHours = useMemo(
    () => weekShifts.reduce((sum, s) => sum + shiftDurationHours(s.startTime, s.endTime, s.breakMinutes), 0),
    [weekShifts],
  )
  const totalBreakMins = useMemo(() => weekShifts.reduce((sum, s) => sum + s.breakMinutes, 0), [weekShifts])
  const upcomingShifts = useMemo(() => myShifts.filter((s) => s.date >= todayIso), [myShifts, todayIso])

  if (!actingMember) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Schedule & Roster"
        meta={`${weekDays[0].dateLabel} – ${weekDays[6].dateLabel}`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Shifts this week" value={String(weekShifts.length)} sub="Assigned" tone="green" />
        <Stat label="Scheduled hours" value={`${totalWeekHours.toFixed(1)}h`} sub="Net of breaks" tone="orange" />
        <Stat label="Break total" value={`${totalBreakMins}m`} sub="Unpaid breaks" />
        <Stat label="Upcoming" value={String(upcomingShifts.length)} sub="From today" />
      </div>

      <SectionCard title="This week" eyebrow="7-day roster">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((day) => {
            const dayShifts = weekShifts.filter((s) => s.date === day.iso)
            return (
              <div
                key={day.iso}
                className={cn(
                  'flex flex-col justify-between border p-3',
                  day.isToday ? 'border-orange bg-orange/5' : 'border-rule bg-paper',
                )}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      {day.dayLabel}
                    </span>
                    {day.isToday && (
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-orange">Today</span>
                    )}
                  </div>
                  <div className="mt-0.5 font-display text-sm font-bold text-ink">{day.dateLabel}</div>
                </div>

                <div className="mt-3 space-y-2">
                  {dayShifts.length === 0 ? (
                    <div className="font-mono text-[11px] text-muted">Off</div>
                  ) : (
                    dayShifts.map((s) => {
                      const ws = workspaceMap.get(s.workspaceId)
                      return (
                        <div key={s.id} className="border border-rule bg-white p-2">
                          <div className="font-mono text-[11px] font-semibold text-ink">
                            {s.startTime}–{s.endTime}
                          </div>
                          <div className="mt-0.5 truncate text-[12px] text-ink-2">{s.title}</div>
                          <div className="mt-1 truncate font-mono text-[10px] text-muted">
                            {ws?.name ?? 'Site'}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard title="Upcoming" eyebrow="Published shifts">
        {upcomingShifts.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No upcoming shifts scheduled.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {upcomingShifts.map((s) => {
              const ws = workspaceMap.get(s.workspaceId)
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
                      <Calendar className="size-3.5 text-orange" />
                      <span>{s.date}</span>
                      <span className="text-muted">·</span>
                      <span>{s.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" /> {s.startTime}–{s.endTime} ({s.breakMinutes}m break)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" /> {ws?.name ?? 'Workspace'}
                      </span>
                    </div>
                  </div>
                  <Tag tone={s.status === 'published' ? 'green' : s.status === 'completed' ? 'muted' : 'amber'}>
                    {s.status}
                  </Tag>
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
