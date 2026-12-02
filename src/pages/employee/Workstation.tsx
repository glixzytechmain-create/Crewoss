import { useMemo, useState } from 'react'
import { ExternalLink, Flag, MapPin, ShieldAlert } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

export default function EmployeeWorkstation() {
  const { actingMember, workspaces, resources, members, reportBrokenResource } = useCrewOS()
  const [reportedId, setReportedId] = useState<string | null>(null)

  const activeWorkspace = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const supervisor = useMemo(() => {
    if (!actingMember) return undefined
    return (
      members.find((m) => m.id === actingMember.primaryManagerId) ??
      members.find((m) => m.role === 'manager' || m.role === 'owner')
    )
  }, [actingMember, members])

  const visibleResources = useMemo(() => {
    if (!actingMember) return []
    return resources.filter((r) => {
      if (!r.active) return false
      if (r.visibilityScope === 'org') return true
      if (r.visibilityScope === 'workspace') {
        return r.visibilityTargets.some((id) => actingMember.workspaceIds.includes(id))
      }
      if (r.visibilityScope === 'team') {
        return r.visibilityTargets.some((id) => actingMember.teamIds.includes(id))
      }
      if (r.visibilityScope === 'role') {
        return r.visibilityTargets.includes(actingMember.role)
      }
      return true
    })
  }, [actingMember, resources])

  const handleReportBroken = async (id: string) => {
    await reportBrokenResource(id)
    setReportedId(id)
  }

  if (!actingMember) return null

  const primaryZone = activeWorkspace?.geofences?.[0]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Workstation"
        meta={activeWorkspace ? `${activeWorkspace.name} · ${activeWorkspace.code}` : 'No workspace assigned'}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Active site perimeter" eyebrow="Geofence">
          {activeWorkspace ? (
            <div className="space-y-3 text-[14px]">
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Address</span>
                <span className="font-medium text-ink">{activeWorkspace.address || '—'}</span>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Geofence radius</span>
                <Tag tone="green">
                  <MapPin className="size-3" /> {primaryZone ? `${primaryZone.radiusMeters}m` : 'Not set'}
                </Tag>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Coordinates</span>
                <span className="font-mono text-[12px] text-ink">
                  {primaryZone ? `${primaryZone.centerLat.toFixed(4)}, ${primaryZone.centerLng.toFixed(4)}` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Operating hours</span>
                <span className="font-mono text-[12px] text-ink">{activeWorkspace.operatingHours || 'Standard'}</span>
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-muted">No workspace assigned to your profile yet.</p>
          )}
        </SectionCard>

        <SectionCard title="Site safety & emergency" eyebrow="Protocols">
          <div className="space-y-3 text-[13px] text-ink-2">
            <div className="flex items-start gap-2.5 border border-rule bg-paper p-3">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-orange" />
              <div>
                <div className="font-medium text-ink">Emergency &amp; site protocol</div>
                <p className="text-muted">
                  {activeWorkspace?.emergencyInfo ||
                    'Follow posted site safety SOPs and check in with your supervisor for hazards.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-rule pb-2">
              <span className="text-muted">Site Supervisor</span>
              <span className="font-medium text-ink">
                {supervisor ? `${supervisor.displayName}${supervisor.whatsappPhone ? ` · ${supervisor.whatsappPhone}` : ''}` : 'Unassigned'}
              </span>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Workstation Hub" eyebrow="SOPs, links & forms">
        {visibleResources.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">
            No workstation resources published for your role or site yet.
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {visibleResources.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-medium text-ink">{r.title}</span>
                    <Tag tone={r.pinned ? 'orange' : 'muted'}>{r.resourceType}</Tag>
                    {r.brokenReported && <Tag tone="red">Broken reported</Tag>}
                  </div>
                  {r.description && <p className="mt-0.5 text-[12px] text-muted">{r.description}</p>}
                  <div className="mt-0.5 font-mono text-[10px] text-muted">{r.collectionName}</div>
                </div>
                <div className="flex items-center gap-2">
                  {r.destination && (
                    <a
                      href={r.destination.startsWith('http') ? r.destination : '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
                    >
                      Open <ExternalLink className="size-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={r.brokenReported || reportedId === r.id}
                    onClick={() => void handleReportBroken(r.id)}
                    className="inline-flex min-h-[34px] items-center gap-1 border border-rule px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-red disabled:opacity-50"
                  >
                    <Flag className="size-3" /> {r.brokenReported || reportedId === r.id ? 'Reported' : 'Flag'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
