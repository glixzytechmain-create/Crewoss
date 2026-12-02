import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Eye, X } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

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

export default function Approvals() {
  const { leaveRequests, shiftSwaps, decideLeaveRequest, decideShiftSwap, readPrivateLeaveReason } = useCrewOS()
  const [revealedReasons, setRevealedReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const pendingSwaps = useMemo(() => shiftSwaps.filter((s) => s.status === 'requested'), [shiftSwaps])

  const pendingRequests = useMemo(() => leaveRequests.filter((l) => l.status === 'pending'), [leaveRequests])
  const decidedRequests = useMemo(() => leaveRequests.filter((l) => l.status !== 'pending'), [leaveRequests])
  const approvedCount = decidedRequests.filter((l) => l.status === 'approved').length
  const rejectedCount = decidedRequests.filter((l) => l.status === 'rejected').length

  async function decide(id: string, name: string, decision: 'approved' | 'rejected') {
    setBusyId(id)
    try {
      const res = await decideLeaveRequest(id, decision, '')
      if (res.ok) {
        if (decision === 'approved') toast.success('Leave approved', { description: name })
        else toast.error('Leave rejected', { description: name })
      } else {
        toast.error(res.error || 'Failed to decide request')
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleRevealReason(id: string) {
    if (revealedReasons[id]) return
    const reason = await readPrivateLeaveReason(id)
    setRevealedReasons((prev) => ({
      ...prev,
      [id]: reason || 'No private note attached.',
    }))
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Approvals"
        title="Leave Requests"
        meta="Private reasons encrypted · atomic leave balance ledger"
        actions={<Tag tone="orange">{pendingRequests.length} pending</Tag>}
      />

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Pending" value={String(pendingRequests.length)} tone="orange" />
        <Stat label="Approved" value={String(approvedCount)} tone="green" />
        <Stat label="Rejected" value={String(rejectedCount)} />
      </div>

      <SectionCard title="Open requests" bodyClassName="divide-y divide-rule">
        {pendingRequests.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-muted">No pending leave requests.</p>
        ) : (
          pendingRequests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex size-8 items-center justify-center bg-paper-2 font-mono text-[9px]">
                {getInitials(r.employeeName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink">
                  <span className="font-medium">{r.employeeName}</span>
                  <span className="capitalize text-muted">· {r.category}</span>
                  {r.hasCoverageConflict && (
                    <Tag tone="amber">
                      <AlertTriangle className="size-3" /> Shift conflict
                    </Tag>
                  )}
                </div>
                <div className="font-mono text-[10px] text-muted">
                  {r.startDate} → {r.endDate} · {r.daysCount} day(s)
                  {r.isPartialDay && r.hours ? ` (${r.hours}h)` : ''}
                </div>
                {revealedReasons[r.id] && (
                  <p className="mt-1.5 border border-rule bg-paper-2 px-2.5 py-1.5 text-[12px] text-ink-2">
                    Private reason: {revealedReasons[r.id]}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!revealedReasons[r.id] && (
                  <button
                    type="button"
                    onClick={() => void handleRevealReason(r.id)}
                    className="inline-flex h-8 items-center gap-1 border border-rule bg-paper px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
                  >
                    <Eye className="size-3" /> Reason
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void decide(r.id, r.employeeName, 'rejected')}
                  className="inline-flex h-8 items-center gap-1 border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:border-red hover:text-red disabled:opacity-50"
                >
                  <X className="size-3" /> Deny
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void decide(r.id, r.employeeName, 'approved')}
                  className="inline-flex h-8 items-center gap-1 bg-ink px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper transition-colors hover:bg-green disabled:opacity-50"
                >
                  <Check className="size-3" /> Approve
                </button>
              </div>
            </div>
          ))
        )}
      </SectionCard>

      <SectionCard title="ShiftSwap Approvals" eyebrow={`${pendingSwaps.length} waiting`} bodyClassName="divide-y divide-rule">
        {pendingSwaps.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13px] text-muted">No pending shift swap requests.</p>
        ) : (
          pendingSwaps.map((sw) => (
            <div key={sw.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="text-[13px] font-medium text-ink">
                  {sw.offeredByName} → {sw.claimedByName}
                </div>
                <div className="font-mono text-[10px] text-muted">
                  {sw.shiftDate} · {sw.startTime}–{sw.endTime} · {sw.shiftTitle}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === sw.id}
                  onClick={async () => {
                    setBusyId(sw.id)
                    const res = await decideShiftSwap(sw.id, 'rejected')
                    setBusyId(null)
                    if (res.ok) toast.error('Shift swap denied')
                    else toast.error(res.error || 'Failed to deny swap')
                  }}
                  className="inline-flex h-8 items-center gap-1 border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase text-muted hover:border-red hover:text-red"
                >
                  <X className="size-3" /> Deny
                </button>
                <button
                  type="button"
                  disabled={busyId === sw.id}
                  onClick={async () => {
                    setBusyId(sw.id)
                    const res = await decideShiftSwap(sw.id, 'approved')
                    setBusyId(null)
                    if (res.ok) toast.success('Shift swap approved & reassigned')
                    else toast.error(res.error || 'Failed to approve swap')
                  }}
                  className="inline-flex h-8 items-center gap-1 bg-ink px-2.5 font-mono text-[10px] uppercase text-paper hover:bg-green"
                >
                  <Check className="size-3" /> Approve
                </button>
              </div>
            </div>
          ))
        )}
      </SectionCard>

      <SectionCard title="History" bodyClassName="divide-y divide-rule">
        {decidedRequests.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13px] text-muted">No past decisions yet.</p>
        ) : (
          decidedRequests.slice(0, 10).map((r) => (
            <div key={r.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[13px] text-ink">{r.employeeName}</div>
                <div className="font-mono text-[10px] capitalize text-muted">
                  {r.category} · {r.daysCount}d ({r.startDate} → {r.endDate})
                </div>
              </div>
              <Tag tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>
                {r.status.replace('_', ' ')}
              </Tag>
            </div>
          ))
        )}
      </SectionCard>
    </div>
  )
}
