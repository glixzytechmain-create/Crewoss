import { useMemo, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { useCrewOS } from '@/context/CrewOSContext'

function csvEscape(val: unknown): string {
  const s = String(val ?? '')
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function applyRoundingPolicy(minutes: number, policy?: 'none' | '5m' | '15m'): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0
  if (policy === '5m') return Math.round(minutes / 5) * 5
  if (policy === '15m') return Math.round(minutes / 15) * 15
  return Math.round(minutes)
}

export default function ManagerReports() {
  const { org, actingMember, workspaces, members, shifts, attendanceSessions, attendanceEvents } = useCrewOS()
  const [disputeSummary, setDisputeSummary] = useState<string | null>(null)

  const today = new Date().toISOString().slice(0, 10)
  const roundingPolicy = org?.roundingPolicy ?? 'none'
  const isOrgWide = actingMember?.role === 'owner' || actingMember?.role === 'admin'
  const scopedWorkspaces = useMemo(() => {
    if (isOrgWide || !actingMember || actingMember.workspaceIds.length === 0) return workspaces
    return workspaces.filter((w) => actingMember.workspaceIds.includes(w.id))
  }, [isOrgWide, actingMember, workspaces])
  const scopedWorkspaceIds = useMemo(() => new Set(scopedWorkspaces.map((w) => w.id)), [scopedWorkspaces])
  const scopedSessions = useMemo(
    () => attendanceSessions.filter((s) => scopedWorkspaceIds.has(s.workspaceId)),
    [attendanceSessions, scopedWorkspaceIds],
  )
  const scopedEvents = useMemo(
    () => attendanceEvents.filter((e) => scopedWorkspaceIds.has(e.workspaceId)),
    [attendanceEvents, scopedWorkspaceIds],
  )

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const chartData = useMemo(() => {
    return scopedWorkspaces.map((ws) => {
      const activeCount = scopedSessions.filter(
        (s) => s.workspaceId === ws.id && (s.status === 'checked_in' || s.status === 'on_break'),
      ).length
      const scheduledCount = shifts.filter(
        (sh) => sh.workspaceId === ws.id && sh.date === today && sh.status !== 'cancelled',
      ).length
      return {
        name: ws.code || ws.name,
        verified: activeCount,
        scheduled: scheduledCount,
      }
    })
  }, [scopedWorkspaces, scopedSessions, shifts, today])

  const handleDownloadCsv = () => {
    const header = [
      'SessionID',
      'Employee',
      'Workspace',
      'Status',
      'ClockInAt',
      'ClockOutAt',
      'BreakMinutes',
      'RawNetMinutes',
      'RoundedNetMinutes',
      'PayableHours',
      'RoundingPolicy',
      'VerificationMethod',
      'DistanceMeters',
    ]
    const rows = scopedSessions.map((s) => {
      const startMs = new Date(s.clockInAt).getTime()
      const endMs = s.clockOutAt ? new Date(s.clockOutAt).getTime() : NaN
      const rawNet =
        Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
          ? Math.max(0, (endMs - startMs) / 60_000 - (s.breakMinutes ?? 0))
          : 0
      const roundedNet = applyRoundingPolicy(rawNet, roundingPolicy)
      const payableHours = (roundedNet / 60).toFixed(2)
      return [
        s.id,
        memberMap.get(s.employeeId)?.displayName ?? s.employeeId,
        workspaceMap.get(s.workspaceId)?.name ?? s.workspaceId,
        s.status,
        s.clockInAt,
        s.clockOutAt ?? '',
        s.breakMinutes,
        Math.round(rawNet),
        roundedNet,
        payableHours,
        roundingPolicy,
        s.verificationMethod,
        s.distanceMeters ?? '',
      ]
    })
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `crewos-attendance-${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDisputeSummary = () => {
    const verifiedCount = scopedSessions.filter((s) => s.verificationMethod === 'managerkey_pin').length
    const deniedCount = scopedEvents.filter(
      (e) => e.eventType === 'geofence_denied' || e.eventType === 'pin_failed',
    ).length
    const pendingCorrections = scopedEvents.filter((e) => e.eventType === 'correction_requested').length
    setDisputeSummary(
      `Payroll Dispute Audit (${today} · rounding: ${roundingPolicy}): ${verifiedCount} ManagerKey-verified session(s) on record. ${deniedCount} denied attempt(s) excluded from payable hours; ${pendingCorrections} missed-punch correction(s) pending review.`,
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Manager"
        title="Reports & Payroll"
        meta={`${scopedSessions.length} session(s) · rounding: ${roundingPolicy} · audit-backed exports`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDisputeSummary}
              className="flex min-h-[40px] items-center gap-1.5 border border-rule bg-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink hover:bg-paper-2"
            >
              <FileText className="size-3.5" />
              Dispute Summary
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="flex min-h-[40px] items-center gap-1.5 bg-ink px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
            >
              <Download className="size-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {disputeSummary && (
        <div className="border border-orange bg-orange/10 p-4 text-[13px] text-ink">
          <div className="mono-label mb-1 text-orange-2">One-click Payroll Dispute Summary</div>
          <p>{disputeSummary}</p>
        </div>
      )}

      <SectionCard title="Active crew vs scheduled today" eyebrow="Coverage chart">
        {chartData.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted">No workspaces configured yet.</p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#575349" fontSize={12} />
                <YAxis stroke="#575349" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="verified" name="On Shift" fill="#2e7d4f" />
                <Bar dataKey="scheduled" name="Scheduled" fill="#d6cfbe" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
