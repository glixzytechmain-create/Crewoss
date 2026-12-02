import { useState } from 'react'
import { Link } from 'react-router'
import { KeyRound } from 'lucide-react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { CopilotBrief } from '@/components/product/CopilotBrief'
import { ANOMALIES, APPROVALS, COVERAGE, CREW, DEMO, HEADCOUNT, SHIFTS, countStatus, type ShiftStatus } from '@/lib/data'
import { cn } from '@/lib/utils'

const STATUS: Record<ShiftStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'muted' }> = {
  'on-shift': { label: 'On shift', tone: 'green' },
  late: { label: 'Late', tone: 'amber' },
  'not-in': { label: 'Not in', tone: 'red' },
  leave: { label: 'Leave', tone: 'muted' },
  off: { label: 'Off', tone: 'muted' },
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'on-shift', label: 'On shift' },
  { id: 'late', label: 'Late' },
  { id: 'not-in', label: 'Not in' },
] as const

export default function ManagerOverview() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const rows = CREW.filter((c) => filter === 'all' || c.status === filter)
  const onShift = countStatus('on-shift')
  const late = countStatus('late')
  const notIn = countStatus('not-in')

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Manager"
        title="Dispatch"
        meta={`${DEMO.day} · ${DEMO.now} · 2 sites · ${HEADCOUNT} crew`}
        actions={
          <>
            <Link
              to="/manager/key"
              className="inline-flex h-9 items-center gap-1.5 border border-rule-2 bg-white px-3 text-[13px] font-medium transition-colors hover:border-ink"
            >
              <KeyRound className="size-3.5" /> Issue ManagerKey
            </Link>
            <Tag tone="green">
              <StatusDot tone="green" pulse /> Live
            </Tag>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="On shift" value={`${onShift}/${HEADCOUNT}`} sub="Across 2 sites" tone="green" />
        <Stat label="Late" value={String(late)} sub="Priya S. · Mia N." tone="amber" />
        <Stat label="Not in" value={String(notIn)} sub="Marco T. · key unused" tone="red" />
        <Stat label="Coverage" value={`${COVERAGE}%`} sub="Front of house short 1" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_0.9fr]">
        <SectionCard
          title="Crew status"
          action={
            <div className="flex border border-rule">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'px-2 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors',
                    filter === f.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          }
          bodyClassName="overflow-x-auto"
        >
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-rule bg-paper-2">
                {[
                  { h: 'Name', cls: '' },
                  { h: 'Role', cls: '' },
                  { h: 'Site', cls: 'hidden sm:table-cell' },
                  { h: 'Shift', cls: 'hidden md:table-cell' },
                  { h: 'Status', cls: '' },
                  { h: 'In', cls: 'hidden sm:table-cell' },
                ].map((col) => (
                  <th
                    key={col.h}
                    className={cn(
                      'px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted',
                      col.cls,
                    )}
                  >
                    {col.h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {rows.map((c) => {
                const s = STATUS[c.status]
                return (
                  <tr key={c.id} className="transition-colors hover:bg-paper">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="flex size-6 items-center justify-center bg-paper-2 font-mono text-[9px]">
                          {c.initials}
                        </div>
                        <span className="whitespace-nowrap text-[12px]">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-muted">{c.role}</td>
                    <td className="hidden px-3 py-2.5 text-[12px] text-muted sm:table-cell">{c.site}</td>
                    <td className="hidden whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-muted md:table-cell">{c.shift}</td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                        <StatusDot tone={s.tone} /> {s.label}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2.5 font-mono text-[10px] text-muted sm:table-cell">{c.checkIn ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </SectionCard>

        <div className="space-y-5">
          <CopilotBrief />

          <SectionCard
            title="Copilot · anomalies"
            action={<span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">{ANOMALIES.length} flagged</span>}
            bodyClassName="divide-y divide-rule"
          >
            {ANOMALIES.map((a) => (
              <div key={a.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
                    <StatusDot tone={a.severity === 'high' ? 'red' : 'amber'} /> {a.crew}
                  </span>
                  <Tag tone={a.severity === 'high' ? 'red' : 'amber'}>{a.severity}</Tag>
                </div>
                <div className="mt-1 text-[12px] text-ink-2">{a.title}</div>
                <div className="mt-1 text-[11px] leading-relaxed text-muted">{a.detail}</div>
                <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  Sources · {a.refs}
                </div>
              </div>
            ))}
            <div className="px-4 py-2 font-mono text-[10px] leading-relaxed text-muted">
              Reads attendance, roster and leave only. Crew chat is never used as input.
            </div>
          </SectionCard>

          <SectionCard
            title="Approvals"
            action={
              <Link to="/manager/approvals" className="font-mono text-[10px] uppercase text-muted hover:text-ink">
                All
              </Link>
            }
            bodyClassName="divide-y divide-rule"
          >
            {APPROVALS.map((a) => (
              <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex size-7 items-center justify-center bg-paper-2 font-mono text-[9px]">
                  {a.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] text-ink">
                    {a.name} <span className="text-muted">· {a.kind}</span>
                  </div>
                  <div className="font-mono text-[10px] text-muted">{a.detail}</div>
                </div>
                <span className="font-mono text-[10px] text-muted">{a.waiting}</span>
              </div>
            ))}
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Shift coverage" bodyClassName="divide-y divide-rule">
        {SHIFTS.map((s) => (
          <div
            key={s.site + s.time}
            className="grid grid-cols-[7rem_1fr_4rem] items-center gap-3 px-4 py-3 md:grid-cols-[7.5rem_11rem_1fr_4rem]"
          >
            <span className="font-mono text-[11px] text-ink">{s.time}</span>
            <span className="hidden text-[12px] text-muted md:block">
              {s.site} · {s.role}
            </span>
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 bg-paper-3">
                <div
                  className={cn(
                    'h-1.5',
                    s.coverage >= 100 ? 'bg-green' : s.coverage >= 75 ? 'bg-amber' : 'bg-red',
                  )}
                  style={{ width: `${s.coverage}%` }}
                />
              </div>
              <span className="w-8 font-mono text-[10px] text-muted">{s.coverage}%</span>
            </div>
            <span className="text-right font-mono text-[10px] text-muted">{s.crew} crew</span>
          </div>
        ))}
      </SectionCard>
    </div>
  )
}
