import { useMemo, useState } from 'react'
import { Check, ShieldAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

function formatClockTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function ManagerAttendance() {
  const {
    members,
    workspaces,
    attendanceEvents,
    manualAttendanceOverride,
    reviewAttendanceCorrection,
  } = useCrewOS()

  const [overrideEmpId, setOverrideEmpId] = useState('')
  const [overrideWsId, setOverrideWsId] = useState('')
  const [overrideAction, setOverrideAction] = useState<'clock_in' | 'clock_out'>('clock_in')
  const [overrideReason, setOverrideReason] = useState('')
  const [busy, setBusy] = useState(false)

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const selectedEmpId = overrideEmpId || members[0]?.id || ''
  const selectedWsId = overrideWsId || workspaces[0]?.id || ''

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEmpId || !selectedWsId || !overrideReason.trim()) return
    setBusy(true)
    try {
      const res = await manualAttendanceOverride({
        employeeId: selectedEmpId,
        workspaceId: selectedWsId,
        action: overrideAction,
        reason: overrideReason.trim(),
      })
      if (res.ok) {
        toast.success('Manual attendance override recorded')
        setOverrideReason('')
      } else {
        toast.error(res.error || 'Override failed')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCorrection = async (eventId: string, decision: 'approved' | 'rejected') => {
    setBusy(true)
    try {
      const res = await reviewAttendanceCorrection({
        correctionEventId: eventId,
        decision,
        reviewerNote: `Reviewed by manager (${decision})`,
      })
      if (res.ok) toast.success(`Correction ${decision}`)
      else toast.error(res.error || 'Failed to review correction')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Manager"
        title="Attendance Timeline"
        meta={`${attendanceEvents.length} recorded events`}
      />

      <SectionCard title="Manual attendance override" eyebrow="Audit-logged">
        <form onSubmit={(e) => void handleOverride(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Employee"
            value={selectedEmpId}
            onChange={(e) => setOverrideEmpId(e.target.value)}
            className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
          <select
            aria-label="Workspace"
            value={selectedWsId}
            onChange={(e) => setOverrideWsId(e.target.value)}
            className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Action"
            value={overrideAction}
            onChange={(e) => setOverrideAction(e.target.value as 'clock_in' | 'clock_out')}
            className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
          >
            <option value="clock_in">Override Clock In</option>
            <option value="clock_out">Override Clock Out</option>
          </select>
          <input
            type="text"
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="Reason (required for audit)"
            className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
          />
          <button
            type="submit"
            disabled={busy || !overrideReason.trim()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
          >
            <ShieldAlert className="size-3.5" /> Record Override
          </button>
        </form>
      </SectionCard>

      <SectionCard title="Live verification feed" eyebrow="Chronological">
        {attendanceEvents.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No attendance events recorded yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {attendanceEvents.map((ev) => {
              const emp = memberMap.get(ev.employeeId)
              const site = workspaceMap.get(ev.workspaceId)
              const isDenied = ev.eventType === 'geofence_denied' || ev.eventType === 'pin_failed'
              const isCorrection = ev.eventType === 'correction_requested'
              return (
                <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="text-[14px] font-medium text-ink">
                      {emp?.displayName ?? ev.employeeId} ·{' '}
                      <span className="capitalize">{ev.eventType.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="font-mono text-[11px] text-muted">
                      {formatClockTime(ev.serverTimestampIso)} · {site?.name ?? 'Site'}
                      {typeof ev.distanceMeters === 'number' ? ` · ${Math.round(ev.distanceMeters)}m` : ''}
                      {typeof ev.accuracyMeters === 'number' ? ` (±${Math.round(ev.accuracyMeters)}m)` : ''}
                    </div>
                    {ev.reason && <div className="mt-1 text-[12px] text-ink-2">{ev.reason}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    {isCorrection && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCorrection(ev.id, 'approved')}
                          className="inline-flex h-8 items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-green hover:border-green"
                        >
                          <Check className="size-3" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCorrection(ev.id, 'rejected')}
                          className="inline-flex h-8 items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-red hover:border-red"
                        >
                          <X className="size-3" /> Reject
                        </button>
                      </>
                    )}
                    <Tag tone={isDenied ? 'red' : isCorrection ? 'amber' : 'green'}>
                      {ev.eventType.replace(/_/g, ' ')}
                    </Tag>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
