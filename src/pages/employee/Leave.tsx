import { useMemo, useState } from 'react'
import { CalendarPlus, Info } from 'lucide-react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { calculateRequestedDays, validateLeaveSubmission } from '@/lib/leaveMath'
import type { LeaveCategory } from '@/types/crewos'

function tomorrowIso(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

export default function EmployeeLeave() {
  const { org, actingMember, leaveRequests, shifts, submitLeaveRequest } = useCrewOS()

  const myRequests = useMemo(() => {
    if (!actingMember) return []
    return leaveRequests.filter((l) => l.employeeId === actingMember.id)
  }, [actingMember, leaveRequests])

  const defaultDate = useMemo(() => tomorrowIso(), [])
  const [category, setCategory] = useState<LeaveCategory>('annual')
  const [startDate, setStartDate] = useState(defaultDate)
  const [endDate, setEndDate] = useState(defaultDate)
  const [isPartialDay, setIsPartialDay] = useState(false)
  const [hours, setHours] = useState(4)
  const [privateReason, setPrivateReason] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const teamOutCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return leaveRequests.filter(
      (l) => l.status === 'approved' && l.startDate <= today && l.endDate >= today,
    ).length
  }, [leaveRequests])

  if (!actingMember) return null

  const requestedDaysPreview = calculateRequestedDays(startDate, endDate, isPartialDay, hours)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!privateReason.trim()) {
      setError('Please enter a short reason for your manager (stored privately).')
      return
    }

    const check = validateLeaveSubmission({
      employee: actingMember,
      category,
      startDate,
      endDate: isPartialDay ? startDate : endDate,
      isPartialDay,
      hours: isPartialDay ? hours : undefined,
      existingRequests: leaveRequests,
      existingShifts: shifts,
      blackoutDates: org?.blackoutDates,
      minNoticeDays: 1,
      todayIso: new Date().toISOString().slice(0, 10),
    })

    if (!check.valid) {
      setError(check.error || 'Invalid leave request.')
      return
    }

    setSubmitting(true)
    try {
      await submitLeaveRequest({
        category,
        startDate,
        endDate: isPartialDay ? startDate : endDate,
        isPartialDay,
        hours: isPartialDay ? hours : undefined,
        privateReason: privateReason.trim(),
      })
      setPrivateReason('')
      setSuccess('Leave request submitted for manager approval.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit leave request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Leave & Time Off"
        meta={`${actingMember.annualLeaveBalance}d annual · ${actingMember.sickLeaveBalance}d sick · ${actingMember.personalLeaveBalance}d personal`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Annual balance" value={`${actingMember.annualLeaveBalance}d`} sub="Available" tone="green" />
        <Stat
          label="Sick / Personal"
          value={`${actingMember.sickLeaveBalance}d / ${actingMember.personalLeaveBalance}d`}
          sub="Remaining"
        />
        <Stat
          label="Pending"
          value={String(myRequests.filter((r) => r.status === 'pending').length)}
          sub={`${teamOutCount} teammate(s) off today`}
          tone="orange"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <SectionCard title="Request time off" eyebrow="Private reason encrypted">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div>
              <label htmlFor="leave-type" className="mono-label mb-1 block">
                Leave category
              </label>
              <select
                id="leave-type"
                value={category}
                onChange={(e) => setCategory(e.target.value as LeaveCategory)}
                className="min-h-[44px] w-full border border-rule bg-paper px-3 text-[14px] text-ink"
              >
                <option value="annual">Annual Leave ({actingMember.annualLeaveBalance}d left)</option>
                <option value="sick">Sick Leave ({actingMember.sickLeaveBalance}d left)</option>
                <option value="personal">Personal Leave ({actingMember.personalLeaveBalance}d left)</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-[13px] text-ink-2">
              <input
                type="checkbox"
                checked={isPartialDay}
                onChange={(e) => {
                  setIsPartialDay(e.target.checked)
                  if (e.target.checked) setEndDate(startDate)
                }}
                className="size-4 accent-orange"
              />
              Partial-day request (hours)
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="start-date" className="mono-label mb-1 block">
                  Start
                </label>
                <input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value)
                    if (isPartialDay || endDate < e.target.value) setEndDate(e.target.value)
                  }}
                  className="min-h-[44px] w-full border border-rule bg-paper px-3 text-[14px] text-ink"
                />
              </div>
              {isPartialDay ? (
                <div>
                  <label htmlFor="leave-hours" className="mono-label mb-1 block">
                    Hours (1–8)
                  </label>
                  <input
                    id="leave-hours"
                    type="number"
                    min={1}
                    max={8}
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value) || 4)}
                    className="min-h-[44px] w-full border border-rule bg-paper px-3 text-[14px] text-ink"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="end-date" className="mono-label mb-1 block">
                    End
                  </label>
                  <input
                    id="end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="min-h-[44px] w-full border border-rule bg-paper px-3 text-[14px] text-ink"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="leave-reason" className="mono-label mb-1 block">
                Private reason (visible only to approver)
              </label>
              <textarea
                id="leave-reason"
                rows={3}
                value={privateReason}
                onChange={(e) => setPrivateReason(e.target.value)}
                placeholder="e.g., Family travel or medical appointment"
                className="w-full border border-rule bg-paper p-3 text-[14px] text-ink"
              />
            </div>

            <div className="flex items-center justify-between border border-rule bg-paper-2 px-3 py-2 font-mono text-[11px] text-muted">
              <span>Calculated duration</span>
              <span className="font-semibold text-ink">{requestedDaysPreview} day(s)</span>
            </div>

            {error && <p className="text-[13px] text-red">{error}</p>}
            {success && <p className="text-[13px] text-green">{success}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
            >
              <CalendarPlus className="size-4" />
              {submitting ? 'Submitting…' : 'Submit request'}
            </button>
          </form>
        </SectionCard>

        <div className="space-y-5">
          <SectionCard title="My requests" eyebrow="History">
            {myRequests.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">No leave requests submitted yet.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {myRequests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="text-[14px] font-medium capitalize text-ink">
                        {r.category} · {r.daysCount}d ({r.startDate} → {r.endDate})
                      </div>
                      <div className="text-[12px] text-muted">
                        {r.reviewerComment ? `Note: ${r.reviewerComment}` : 'Private reason attached'}
                        {r.hasCoverageConflict ? ' · Coverage conflict flagged' : ''}
                      </div>
                    </div>
                    <Tag
                      tone={
                        r.status === 'approved'
                          ? 'green'
                          : r.status === 'rejected'
                            ? 'red'
                            : r.status === 'changes_requested'
                              ? 'amber'
                              : 'orange'
                      }
                    >
                      {r.status.replace('_', ' ')}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {(org?.holidays?.length || org?.blackoutDates?.length) ? (
            <SectionCard title="Org calendar notices" eyebrow="Holidays & blackouts">
              <div className="space-y-2 text-[12px] text-ink-2">
                {org?.holidays?.slice(0, 4).map((h) => (
                  <div key={h.date} className="flex items-center justify-between border-b border-rule pb-1.5">
                    <span>{h.name}</span>
                    <span className="font-mono text-muted">{h.date}</span>
                  </div>
                ))}
                {org?.blackoutDates?.slice(0, 3).map((b) => (
                  <div key={b} className="flex items-center gap-2 text-amber">
                    <Info className="size-3.5 shrink-0" />
                    <span>Blackout date: {b}</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}
        </div>
      </div>
    </div>
  )
}
