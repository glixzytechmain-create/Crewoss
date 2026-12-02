import { Link } from 'react-router'
import { ArrowRight, CalendarDays, Check, MessageCircle, ShieldCheck } from 'lucide-react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag, StatusDot } from '@/components/ui/StatusDot'
import { useCrewStore, getCheckedInEmployeeIds, TODAY_STR } from '@/lib/store'
import { formatClockDate, formatClockTime } from '@/lib/mockApi'
import { cn } from '@/lib/utils'

export default function EmployeeHome() {
  const clockMs = useCrewStore((s) => s.clockMs)
  const employees = useCrewStore((s) => s.employees)
  const events = useCrewStore((s) => s.events)
  const tasks = useCrewStore((s) => s.tasks)
  const leaveRequests = useCrewStore((s) => s.leaveRequests)
  const shifts = useCrewStore((s) => s.shifts)
  const sites = useCrewStore((s) => s.sites)
  const toggleTask = useCrewStore((s) => s.toggleTask)
  const clockOut = useCrewStore((s) => s.clockOut)

  const me = employees.find((e) => e.id === 'emp-1') ?? employees[0]
  const mySite = sites.find((s) => s.id === me.siteId) ?? sites[0]
  const checkedInIds = getCheckedInEmployeeIds(events)
  const isCheckedIn = checkedInIds.has(me.id)

  const myLatestClockIn = events.find(
    (e) => e.employeeId === me.id && e.type === 'clock_in' && e.status !== 'rejected'
  )
  const myTasks = tasks.filter((t) => t.assigneeId === me.id && t.shiftDate === TODAY_STR)
  const completedTasks = myTasks.filter((t) => t.completed).length
  const pendingLeave = leaveRequests.filter((l) => l.employeeId === me.id && l.status === 'pending').length
  const myTodayShift = shifts.find((s) => s.employeeId === me.id && s.date === TODAY_STR)

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title={`Good morning, ${me.name.split(' ')[0]}`}
        meta={`${formatClockDate(clockMs)} · ${mySite.name}`}
        actions={
          isCheckedIn && myLatestClockIn ? (
            <div className="flex items-center gap-2">
              <Tag tone="green">
                <StatusDot tone="green" pulse /> Checked in {formatClockTime(myLatestClockIn.timestamp)}
              </Tag>
              <button
                type="button"
                onClick={() => clockOut(me.id)}
                className="min-h-[36px] border border-rule bg-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink hover:bg-paper-2"
              >
                Clock out
              </button>
            </div>
          ) : (
            <Link
              to="/app/attendance"
              className="inline-flex min-h-[44px] items-center gap-2 bg-orange px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-white hover:bg-orange-2"
            >
              Check in now <ArrowRight className="size-3.5" />
            </Link>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today's shift" value={myTodayShift ? `${myTodayShift.startTime}–${myTodayShift.endTime}` : 'Off'} sub={mySite.name} />
        <Stat label="Leave left" value={`${me.leaveBalanceDays}d`} sub={`${pendingLeave} request pending`} tone="orange" />
        <Stat label="Tasks" value={`${completedTasks}/${myTasks.length}`} sub={`${myTasks.length - completedTasks} open today`} />
        <Stat
          label="Status"
          value={isCheckedIn && myLatestClockIn ? formatClockTime(myLatestClockIn.timestamp) : 'Not in'}
          sub={isCheckedIn ? `${mySite.name} · verified` : 'ManagerKey required'}
          tone={isCheckedIn ? 'green' : 'amber'}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_0.9fr]">
        <SectionCard
          title="Today's tasks"
          eyebrow="Checklist"
          actions={
            <Link to="/app/tasks" className="font-mono text-[11px] uppercase tracking-[0.08em] text-orange-2 hover:underline">
              All tasks
            </Link>
          }
        >
          <ul className="divide-y divide-rule">
            {myTasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                <button
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center border',
                      t.completed ? 'border-green bg-green text-white' : 'border-rule-2 bg-white'
                    )}
                  >
                    {t.completed && <Check className="size-3.5" />}
                  </span>
                  <span className={cn('text-[14px]', t.completed ? 'line-through text-muted' : 'text-ink')}>
                    {t.title}
                  </span>
                </button>
                {t.priority === 'high' && <Tag tone="orange">Priority</Tag>}
              </li>
            ))}
          </ul>
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Quick actions" eyebrow="Crew tools">
            <div className="grid gap-2">
              <Link
                to="/app/attendance"
                className="flex min-h-[44px] items-center justify-between border border-rule bg-paper px-3 py-2.5 text-[13px] font-medium text-ink hover:bg-white"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-orange" />
                  Attendance & Proof-of-Presence
                </span>
                <ArrowRight className="size-4 text-muted" />
              </Link>
              <Link
                to="/app/schedule"
                className="flex min-h-[44px] items-center justify-between border border-rule bg-paper px-3 py-2.5 text-[13px] font-medium text-ink hover:bg-white"
              >
                <span className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-ink" />
                  View weekly schedule
                </span>
                <ArrowRight className="size-4 text-muted" />
              </Link>
              <Link
                to="/app/chat"
                className="flex min-h-[44px] items-center justify-between border border-rule bg-paper px-3 py-2.5 text-[13px] font-medium text-ink hover:bg-white"
              >
                <span className="flex items-center gap-2">
                  <MessageCircle className="size-4 text-ink" />
                  Open crew chat (#downtown)
                </span>
                <ArrowRight className="size-4 text-muted" />
              </Link>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
