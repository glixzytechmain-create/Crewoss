import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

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

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin" title="Audit Trail" meta={`${auditLogs.length} immutable entries`} />
      <SectionCard title="System & security audit log" eyebrow="Traceability">
        {auditLogs.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No audit entries recorded yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {auditLogs.map((a) => (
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
