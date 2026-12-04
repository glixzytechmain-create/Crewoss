import { useMemo, useState } from 'react'
import { ArrowUpRight, Check, Copy, Loader2, Lock, RefreshCw, Send, Sparkles } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { getAuthHeader } from '@/lib/firebase'
import type { ShiftBriefResponse } from '@/types/crewos'

const SUGGESTIONS = [
  'Who is late or missing today?',
  'What is our shift coverage?',
  'Any geofence denials today?',
  'Any pending approvals?',
  'What tasks are open?',
]

interface AskCrewResult {
  intent: string
  answer: string
  evidenceRefs: string[]
  mode?: string
}

export default function Copilot() {
  const { org, members, workspaces, shifts, attendanceSessions, attendanceEvents, leaveRequests, tasks } = useCrewOS()

  const [input, setInput] = useState('')
  const [asked, setAsked] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [askResult, setAskResult] = useState<AskCrewResult | null>(null)
  const [brief, setBrief] = useState<ShiftBriefResponse | null>(null)
  const [briefLoading, setBriefLoading] = useState(false)
  const [briefGeneratedAt, setBriefGeneratedAt] = useState<string | null>(null)
  const [copiedBrief, setCopiedBrief] = useState(false)
  const [scopeWsId, setScopeWsId] = useState<string>('all')
  const [scopeDate, setScopeDate] = useState<string>(() => new Date().toISOString().slice(0, 10))

  const today = scopeDate
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])

  const evidence = useMemo(() => {
    const todayShifts = shifts.filter(
      (s) =>
        s.date === today &&
        s.status !== 'cancelled' &&
        (scopeWsId === 'all' || s.workspaceId === scopeWsId),
    )
    const activeEmpIds = new Set(
      attendanceSessions
        .filter(
          (s) =>
            (s.status === 'checked_in' || s.status === 'on_break') &&
            (scopeWsId === 'all' || s.workspaceId === scopeWsId),
        )
        .map((s) => s.employeeId),
    )
    const missingStaff = todayShifts
      .filter((s) => s.assignedMemberId && !activeEmpIds.has(s.assignedMemberId))
      .map((s) => memberMap.get(s.assignedMemberId!)?.displayName ?? 'Assigned Crew')
    const onLeaveStaff = leaveRequests
      .filter((l) => l.status === 'approved' && l.startDate <= today && l.endDate >= today)
      .map((l) => l.employeeName)
    const openTasksList = tasks
      .filter(
        (t) =>
          (t.status === 'open' || t.status === 'in_progress' || t.status === 'rework') &&
          (scopeWsId === 'all' || t.workspaceId === scopeWsId),
      )
      .map((t) => ({
        title: t.title,
        priority: t.priority,
        assigneeName: memberMap.get(t.assigneeMemberId)?.displayName ?? 'Unassigned',
      }))
    const geofenceDenials = attendanceEvents.filter(
      (e) => e.eventType === 'geofence_denied' && (scopeWsId === 'all' || e.workspaceId === scopeWsId),
    ).length
    const pendingLeaveCount = leaveRequests.filter((l) => l.status === 'pending').length
    const selectedWsName = workspaces.find((w) => w.id === scopeWsId)?.name

    return {
      scopeLabel: selectedWsName || workspaces.map((w) => w.name).join(', ') || 'All Workspaces',
      date: today,
      counts: {
        scheduled: todayShifts.length,
        checkedIn: activeEmpIds.size,
        onLeave: onLeaveStaff.length,
        missingOrLate: missingStaff.length,
        openTasks: openTasksList.length,
        pendingLeave: pendingLeaveCount,
      },
      missingStaff,
      onLeaveStaff,
      openTasks: openTasksList,
      geofenceDenials,
    }
  }, [shifts, attendanceSessions, leaveRequests, tasks, attendanceEvents, workspaces, memberMap, today])

  async function ask(q: string) {
    const trimmed = q.trim()
    if (!trimmed) return
    setInput(trimmed)
    setAsking(true)
    setAsked(trimmed)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/ask-crew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ orgId: org?.id, question: trimmed, evidence }),
      })
      const json = await res.json()
      setAskResult(json)
    } catch {
      setAskResult({
        intent: 'error',
        answer: 'Unable to reach Crew Copilot right now.',
        evidenceRefs: [],
      })
    } finally {
      setAsking(false)
    }
  }

  async function generateBrief() {
    setBriefLoading(true)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/shift-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ orgId: org?.id, ...evidence }),
      })
      const json = (await res.json()) as ShiftBriefResponse
      setBrief(json)
      setBriefGeneratedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
    } finally {
      setBriefLoading(false)
    }
  }

  async function handleCopyBrief() {
    if (!brief) return
    const text = `CrewOS Shift Brief (${evidence.scopeLabel} · ${today})\n${brief.summary}\nScheduled: ${brief.workforceStatus.scheduled} | Checked in: ${brief.workforceStatus.checkedIn} | Missing/Late: ${brief.workforceStatus.missingOrLate} | On leave: ${brief.workforceStatus.onLeave} | Open tasks: ${brief.workforceStatus.openTasks}`
    await navigator.clipboard.writeText(text)
    setCopiedBrief(true)
    window.setTimeout(() => setCopiedBrief(false), 2000)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Crew Copilot"
        title="Shift brief"
        meta="Grounded in authorized records only · chat is never used as input"
        actions={
          <Tag tone="green">
            <StatusDot tone="green" pulse /> Grounded
          </Tag>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="border border-rule bg-ink p-5 text-paper">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-orange" />
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-paper/50">Ask Copilot</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void ask(input)
              }}
              className="mt-3 flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about today's shift, anomalies or leave…"
                className="h-11 flex-1 border border-paper/20 bg-transparent px-3 text-sm text-paper outline-none placeholder:text-paper/40 focus:border-orange"
              />
              <button
                type="submit"
                aria-label="Ask Copilot"
                className="flex size-11 items-center justify-center bg-orange text-white transition-colors hover:bg-orange-2"
              >
                <Send className="size-4" />
              </button>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void ask(s)}
                  className="border border-paper/20 px-2.5 py-1 font-mono text-[10px] text-paper/70 transition-colors hover:border-paper/50 hover:text-paper"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {asking && (
            <div className="flex items-center justify-center gap-2 border border-rule bg-paper p-6">
              <Loader2 className="size-4 animate-spin text-orange" />
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                Reading authorized records…
              </span>
            </div>
          )}

          {asked && askResult && !asking && (
            <SectionCard title={`Answer · ${asked}`} bodyClassName="p-4 space-y-2">
              <p className="text-[13px] leading-relaxed text-ink-2">{askResult.answer}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex border border-rule-2 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                  {askResult.intent.replace(/_/g, ' ')}
                </span>
                {askResult.evidenceRefs?.map((ref) => (
                  <span key={ref} className="font-mono text-[9px] tracking-[0.04em] text-muted">
                    {ref}
                  </span>
                ))}
              </div>
            </SectionCard>
          )}

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
            <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-orange" />
            Crew Copilot only reads attendance, roster, task, and leave records for your sites. Crew chat is never fed
            into the model, eliminating prompt-injection risks.
          </p>

          <SectionCard title="Grounded sources" bodyClassName="divide-y divide-rule">
            {[
              {
                name: 'Attendance',
                detail: 'Signed sessions & geofence events',
                value: `${evidence.counts.checkedIn} active`,
              },
              {
                name: 'Roster',
                detail: 'Shifts scheduled today',
                value: `${evidence.counts.scheduled} shifts`,
              },
              {
                name: 'Leave & Tasks',
                detail: 'Open tasks and pending requests',
                value: `${evidence.counts.openTasks} tasks · ${evidence.counts.pendingLeave} leave`,
              },
            ].map((s) => (
              <div key={s.name} className="flex items-center gap-3 px-4 py-3">
                <StatusDot tone="green" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] text-ink">{s.name}</div>
                  <div className="font-mono text-[10px] text-muted">{s.detail}</div>
                </div>
                <span className="font-mono text-[10px] text-muted">{s.value}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
              <Lock className="size-3" /> Read-only · scoped to your sites
            </div>
          </SectionCard>
        </div>

        <div className="docket overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
            <div>
              <div className="mono-label">Daily Shift Brief</div>
              <div className="text-[12px] text-muted">{evidence.scopeLabel}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Brief workspace scope"
                value={scopeWsId}
                onChange={(e) => setScopeWsId(e.target.value)}
                className="min-h-[34px] border border-rule bg-paper px-2 font-mono text-[10px] text-ink"
              >
                <option value="all">All sites</option>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Brief date"
                value={scopeDate}
                onChange={(e) => setScopeDate(e.target.value)}
                className="min-h-[34px] border border-rule bg-paper px-2 font-mono text-[10px] text-ink"
              />
              {brief && (
                <button
                  type="button"
                  onClick={() => void handleCopyBrief()}
                  className="inline-flex min-h-[34px] items-center gap-1 border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                >
                  {copiedBrief ? <Check className="size-3 text-green" /> : <Copy className="size-3" />}
                  {copiedBrief ? 'Copied' : 'Copy'}
                </button>
              )}
              <button
                type="button"
                disabled={briefLoading}
                onClick={() => void generateBrief()}
                className="inline-flex min-h-[34px] items-center gap-1.5 bg-ink px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
              >
                <RefreshCw className={briefLoading ? 'size-3 animate-spin' : 'size-3'} />
                {briefLoading ? 'Generating…' : brief ? 'Refresh' : 'Generate brief'}
              </button>
            </div>
          </div>

          {brief ? (
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <Tag tone={brief.mode === 'gemini' ? 'green' : 'amber'}>
                  {brief.mode === 'gemini' ? 'Gemini grounded' : 'Deterministic stats'}
                </Tag>
                <span className="font-mono text-[10px] text-muted">
                  {today}
                  {briefGeneratedAt ? ` · generated ${briefGeneratedAt}` : ''}
                </span>
              </div>
              <p className="text-[14px] leading-relaxed text-ink">{brief.summary}</p>
              <div className="grid grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-3">
                {[
                  ['Scheduled', brief.workforceStatus.scheduled],
                  ['Checked in', brief.workforceStatus.checkedIn],
                  ['Missing/Late', brief.workforceStatus.missingOrLate],
                  ['On leave', brief.workforceStatus.onLeave],
                  ['Open tasks', brief.workforceStatus.openTasks],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-white p-3">
                    <div className="mono-label !text-[9px]">{label}</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-ink">{val}</div>
                  </div>
                ))}
              </div>
              {brief.suggestedActions?.length > 0 && (
                <div>
                  <div className="mono-label mb-2">Suggested actions (requires human confirmation)</div>
                  <ul className="space-y-1.5 text-[13px] text-ink-2">
                    {brief.suggestedActions.map((act, i) => (
                      <li key={i} className="border border-rule bg-paper-2 px-3 py-2">
                        <div className="font-medium text-ink">{act.title}</div>
                        <div className="text-[12px] text-muted">{act.detail}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="px-6 py-14 text-center">
              <Sparkles className="mx-auto size-6 text-muted" />
              <p className="mt-3 text-[13px] text-muted">
                Click &ldquo;Generate brief&rdquo; to compile a grounded operational snapshot from live Firestore
                records.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
