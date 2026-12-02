import { useEffect, useMemo, useState } from 'react'
import { KeyRound, RefreshCw, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { getAuthHeader } from '@/lib/firebase'
import { cn } from '@/lib/utils'

interface IssuedPinState {
  challengeId: string
  employeeName: string
  workspaceName: string
  intent: 'clock_in' | 'clock_out'
  pin: string
  expiresAtMs: number
}

export default function ManagerKeyPage() {
  const { org, actingMember, members, managerKeyRequests, updateManagerKeyRequest } = useCrewOS()

  const [issued, setIssued] = useState<IssuedPinState | null>(null)
  const [secsLeft, setSecsLeft] = useState(0)
  const [issuingId, setIssuingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const pendingChallenges = useMemo(
    () => managerKeyRequests.filter((r) => r.status === 'pending' || r.status === 'pin_issued'),
    [managerKeyRequests],
  )

  const eligibleManagerIds = useMemo(
    () =>
      members
        .filter((m) => m.role === 'owner' || m.role === 'admin' || m.role === 'manager')
        .map((m) => m.id),
    [members],
  )

  useEffect(() => {
    if (!issued) {
      setSecsLeft(0)
      return
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((issued.expiresAtMs - Date.now()) / 1000))
      setSecsLeft(remaining)
    }
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [issued])

  const handleIssuePin = async (reqId: string) => {
    if (!org || !actingMember) return
    setIssuingId(reqId)
    setError(null)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/managerkey/issue-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          challengeId: reqId,
          orgId: org.id,
          actingManagerId: actingMember.id,
          currentEligibleManagerIds: eligibleManagerIds,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to issue ManagerKey PIN.')
      }

      const challenge = managerKeyRequests.find((r) => r.id === reqId)
      const expiresAtMs = json.expiresAtIso ? new Date(json.expiresAtIso).getTime() : Date.now() + 60_000

      await updateManagerKeyRequest(reqId, {
        status: 'pin_issued',
        expiresAtIso: json.expiresAtIso,
      })

      setIssued({
        challengeId: reqId,
        employeeName: challenge?.employeeName ?? 'Crew Member',
        workspaceName: challenge?.workspaceName ?? 'Workspace',
        intent: challenge?.intent ?? 'clock_in',
        pin: String(json.pin),
        expiresAtMs,
      })

      toast.success('ManagerKey issued', {
        description: `${challenge?.employeeName ?? 'Crew'} · 60-second single-use window`,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to issue ManagerKey.'
      setError(msg)
      toast.error(msg)
    } finally {
      setIssuingId(null)
    }
  }

  if (!actingMember) return null

  const expired = issued !== null && secsLeft === 0
  const pct = issued ? Math.min(100, (secsLeft / 60) * 100) : 0
  const formattedCode = issued ? `${issued.pin.slice(0, 3)} ${issued.pin.slice(3)}` : ''
  const fmtSecs = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="ManagerKey"
        title="Issue a key"
        meta="Single use · expires in 60 seconds · server-verified GPS gate"
        actions={
          <Tag tone="orange">
            <StatusDot tone="orange" pulse /> Issuing as {actingMember.displayName}
          </Tag>
        }
      />

      {error && <div className="border border-red/30 bg-red/5 px-4 py-3 text-[13px] text-red">{error}</div>}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
        <SectionCard title="Gate requests waiting" eyebrow={`${pendingChallenges.length} active`}>
          {pendingChallenges.length === 0 ? (
            <div className="py-10 text-center">
              <KeyRound className="mx-auto size-6 text-muted" />
              <p className="mt-3 text-[13px] text-muted">
                No crew members are currently waiting at the GPS gate. When someone verifies their location on
                Attendance, their request will appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-rule">
              {pendingChallenges.map((req) => (
                <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="text-[14px] font-medium text-ink">{req.employeeName}</div>
                    <div className="font-mono text-[11px] text-muted">
                      {req.workspaceName} · {req.intent.replace('_', ' ')} · {Math.round(req.distanceMeters)}m from zone
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={issuingId === req.id}
                    onClick={() => void handleIssuePin(req.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
                  >
                    <KeyRound className="size-3.5" />
                    {issuingId === req.id ? 'Issuing…' : req.status === 'pin_issued' ? 'Reissue PIN' : 'Issue 60s PIN'}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 flex items-start gap-2 border-t border-rule pt-3 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-orange" />
            PINs are generated in-memory on the server, never logged, and bound to a verified geofence token.
          </p>
        </SectionCard>

        <div className="docket overflow-hidden">
          <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
            <span className="mono-label !text-ink">Live key</span>
            {issued && (
              <span
                className={cn(
                  'flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em]',
                  expired ? 'text-red' : 'text-orange-2',
                )}
              >
                <StatusDot tone={expired ? 'red' : 'orange'} pulse={!expired} />
                {expired ? 'Expired' : 'Active'}
              </span>
            )}
          </div>

          {issued ? (
            <>
              <div className="p-5">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="mono-label">One-time code</div>
                    <div
                      className={cn(
                        'mt-2 font-mono text-[34px] font-medium leading-none tracking-[0.16em]',
                        expired ? 'text-muted line-through' : 'text-ink',
                      )}
                    >
                      {formattedCode}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="mono-label">Expires in</div>
                    <div className={cn('mt-1 font-mono text-lg font-medium', expired ? 'text-red' : 'text-orange-2')}>
                      {fmtSecs(secsLeft)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 h-1 w-full bg-paper-3">
                  <div
                    className={cn('h-1 transition-[width] duration-1000 ease-linear', expired ? 'bg-red' : 'bg-orange')}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-muted">
                  <span>
                    {issued.employeeName} · {issued.workspaceName}
                  </span>
                  <span>{issued.intent.replace('_', ' ')}</span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-rule px-4 py-3">
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  Signed by {actingMember.displayName}
                </span>
                <button
                  type="button"
                  disabled={issuingId === issued.challengeId}
                  onClick={() => void handleIssuePin(issued.challengeId)}
                  className="inline-flex items-center gap-1.5 border border-rule-2 bg-white px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-2 transition-colors hover:border-ink hover:text-ink"
                >
                  <RefreshCw className="size-3" /> Reissue
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex size-12 items-center justify-center border border-rule bg-paper-2">
                <KeyRound className="size-5 text-muted" />
              </div>
              <p className="mt-4 max-w-[16rem] text-[13px] text-muted">
                No live key displayed. Issue a PIN for a crew member waiting at the gate.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
