import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { cn } from '@/lib/utils'

function formatAuditTimestamp(createdAt: unknown): string {
  if (!createdAt) return 'Just now'
  const maybeTs = createdAt as { toDate?: () => Date; seconds?: number }
  let d: Date | null = null
  if (typeof maybeTs?.toDate === 'function') d = maybeTs.toDate()
  else if (typeof maybeTs?.seconds === 'number') d = new Date(maybeTs.seconds * 1000)
  else if (typeof createdAt === 'string') d = new Date(createdAt)
  if (!d || Number.isNaN(d.getTime())) return 'Just now'
  return d.toLocaleString()
}

export default function AdminAudit() {
  const { auditLogs } = useCrewOS()
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState<'all' | 'info' | 'warning' | 'security'>('all')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return auditLogs.filter((a) => {
      if (severity !== 'all' && a.severity !== severity) return false
      if (!q) return true
      return (
        a.action.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.targetType.toLowerCase().includes(q)
      )
    })
  }, [auditLogs, search, severity])

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Audit Trail"
        meta={`${filtered.length} of ${auditLogs.length} immutable entries`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, action, target…"
                className="min-h-[36px] border border-rule bg-white pl-8 pr-3 text-[12px] text-ink outline-none focus:border-ink"
              />
            </div>
            <div className="flex border border-rule bg-paper">
              {(['all', 'info', 'warning', 'security'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeverity(s)}
                  className={cn(
                    'min-h-[36px] px-2.5 font-mono text-[10px] uppercase tracking-[0.08em]',
                    severity === s ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        }
      />
      <SectionCard title="System & security audit log" eyebrow="Traceability">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No matching audit entries.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {filtered.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <div className="font-mono text-[12px] font-medium text-ink">{a.action}</div>
                  <div className="text-[13px] text-ink-2">{a.summary}</div>
                  <div className="font-mono text-[11px] text-muted">
                    {formatAuditTimestamp(a.createdAt)} · actor: {a.actorName} ({a.targetType})
                  </div>
                </div>
                <Tag tone={a.severity === 'security' ? 'red' : a.severity === 'warning' ? 'amber' : 'muted'}>
                  {a.severity}
                </Tag>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
