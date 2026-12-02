import { useMemo, useState } from 'react'
import { Building2, MapPin, Plus, ScrollText, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SY'
  )
}

function formatAuditTime(createdAt: unknown): string {
  if (!createdAt) return 'Now'
  const maybeTs = createdAt as { toDate?: () => Date; seconds?: number }
  let d: Date | null = null
  if (typeof maybeTs?.toDate === 'function') d = maybeTs.toDate()
  else if (typeof maybeTs?.seconds === 'number') d = new Date(maybeTs.seconds * 1000)
  else if (typeof createdAt === 'string') d = new Date(createdAt)
  if (!d || Number.isNaN(d.getTime())) return 'Now'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function AdminOrg() {
  const {
    org,
    actingMember,
    workspaces,
    members,
    departments,
    auditLogs,
    createDepartment,
    deleteDepartment,
  } = useCrewOS()

  const [deptName, setDeptName] = useState('')
  const [deptWorkspaceId, setDeptWorkspaceId] = useState('')
  const [creatingDept, setCreatingDept] = useState(false)

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault()
    const wsId = deptWorkspaceId || workspaces[0]?.id
    if (!deptName.trim() || !wsId) return
    setCreatingDept(true)
    try {
      await createDepartment({
        workspaceId: wsId,
        name: deptName.trim(),
        accentColor: '#e85d26',
      })
      toast.success(`Department "${deptName.trim()}" created`)
      setDeptName('')
    } finally {
      setCreatingDept(false)
    }
  }

  if (!org || !actingMember) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Organization"
        meta={`${org.name} · ${workspaces.length} site${workspaces.length === 1 ? '' : 's'} · ${members.length} people`}
        actions={
          <Tag tone="green">
            <StatusDot tone="green" pulse /> {actingMember.role}
          </Tag>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sites" value={String(workspaces.length)} sub="Configured workspaces" />
        <Stat label="People" value={String(members.length)} sub="Active roster" tone="green" />
        <Stat label="Departments" value={String(departments.length)} sub="Smart Funnel rooms" />
        <Stat label="Audit events" value={String(auditLogs.length)} sub="Immutable ledger" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.25fr_0.9fr]">
        <div className="space-y-5">
          <SectionCard title="Sites" bodyClassName="divide-y divide-rule">
            {workspaces.length === 0 ? (
              <p className="p-4 text-[13px] text-muted">No workspaces created yet.</p>
            ) : (
              workspaces.map((w) => {
                const crewCount = members.filter((m) => m.workspaceIds.includes(w.id)).length
                const primaryZone = w.geofences?.[0]
                return (
                  <div key={w.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="flex size-9 items-center justify-center border border-rule bg-paper-2">
                      <MapPin className="size-4 text-orange" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-ink">
                        {w.name} <span className="font-mono text-[10px] text-muted">({w.workspaceCode8})</span>
                      </div>
                      <div className="font-mono text-[10px] text-muted">
                        {crewCount} crew · {primaryZone ? `${primaryZone.radiusMeters} m` : 'No geofence'}
                      </div>
                    </div>
                    <Tag tone={w.status === 'active' ? 'green' : 'muted'}>{w.status}</Tag>
                  </div>
                )
              })
            )}
          </SectionCard>

          <SectionCard title="Departments" eyebrow="Smart Funnel & hierarchy" bodyClassName="p-4 space-y-4">
            <form onSubmit={(e) => void handleCreateDept(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="New department name (e.g. Kitchen)"
                className="min-h-[38px] flex-1 border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <select
                value={deptWorkspaceId || workspaces[0]?.id || ''}
                onChange={(e) => setDeptWorkspaceId(e.target.value)}
                className="min-h-[38px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creatingDept || !deptName.trim()}
                className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
              >
                <Plus className="size-3.5" /> Add
              </button>
            </form>

            {departments.length === 0 ? (
              <p className="text-[12px] text-muted">No departments configured yet.</p>
            ) : (
              <ul className="divide-y divide-rule border-t border-rule">
                {departments.map((d) => (
                  <li key={d.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="text-[13px] font-medium text-ink">{d.name}</div>
                      <div className="font-mono text-[10px] text-muted">
                        {workspaceMap.get(d.workspaceId)?.name ?? 'Workspace'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteDepartment(d.id)}
                      aria-label={`Delete ${d.name}`}
                      className="p-1.5 text-muted hover:text-red"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Recent audit log" bodyClassName="divide-y divide-rule">
            {auditLogs.slice(0, 6).map((a) => (
              <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="flex size-6 items-center justify-center bg-paper-2 font-mono text-[8px] text-ink">
                  {getInitials(a.actorName)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] text-ink-2">{a.summary}</div>
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">{a.actorName}</div>
                </div>
                <span className="font-mono text-[10px] text-muted">{formatAuditTime(a.createdAt)}</span>
              </div>
            ))}
          </SectionCard>
        </div>

        <div className="space-y-5">
          <SectionCard title="Policies" bodyClassName="divide-y divide-rule">
            {[
              ['ManagerKey expiry', '60 seconds'],
              ['Clock-out PIN', org.requirePinOnClockOut ? 'Required' : 'Optional'],
              ['Grace period', `${org.gracePeriodMinutes ?? 10} min`],
              ['Rounding', org.roundingPolicy ?? 'none'],
              ['Timezone', org.timezone],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between px-4 py-3">
                <span className="flex items-center gap-2 text-[12px] text-ink-2">
                  <ScrollText className="size-3.5 text-muted" /> {k}
                </span>
                <span className="font-mono text-[10px] text-ink">{v}</span>
              </div>
            ))}
          </SectionCard>

          <div className="border border-rule bg-ink p-5 text-paper">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-orange" />
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-paper/50">Data boundary</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-paper/75">
              Crew Copilot only reads records for the sites a manager is assigned to. No cross-tenant access, no model
              training on customer data.
            </p>
            <div className="mt-4 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-paper/45">
              <Building2 className="size-3.5" /> Tenant-isolated by default
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
